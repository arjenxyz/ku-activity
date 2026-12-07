-- 014_automation.sql — otomasyon motoru (AUTO-01)
--
-- Amaç: rutin işler kendiliğinden olsun.
--   * Etkinlik yaşam döngüsü: son kayıt tarihi geçince (yoksa etkinlik başlayınca)
--     kayıt kapanır, etkinlik bitince `completed` olur. Dolu etkinlik status ile
--     KAPATILMAZ: register_for_event zaten EVENT_FULL verir, bekleme listesi (WAIT-01)
--     açık kayıt durumuna ihtiyaç duyar ve bir iptal yeri yeniden açar.
--   * Süresinde ödenmeyen kayıtlar (payment_deadline_hours, varsayılan 72 saat) iptal
--     edilir; yer boşalır ve öğrenciye `registration_cancelled` (reason payment_timeout) gider.
--   * Süresi geçmiş elden ödeme QR'ları ve bekleyen kasa devirleri temizlenir.
--   * Bitişinden 30 gün geçen etkinliklerin QR şifreli kopyaları silinir.
--   * Sonraki görevlerin eklediği kancalar (automation_hooks) ayrı ayrı çalışır.
--   * Ücretsiz kota bekçisi: veritabanı 400 MB, Storage 800 MB veya Resend günlük
--     bütçesi son 7 günün 3'ünde dolduysa adminlere haftada bir `ops_alert`.
--   * `rate_limit_hit()` (PERF-01, BOT-01) ve `ops_usage()` (admin paneli).
--
-- `run_maintenance()` cron-job.org tarafından 15 dakikada bir
-- `/api/cron/maintenance` üzerinden çağrılır. Her adım idempotenttir: aynı dakikada
-- iki kez çalışırsa ikinci çalıştırma hiçbir şeyi değiştirmez (yalnızca
-- automation_runs'a bir satır yazar). Her adım kendi alt-transaction'ında çalışır;
-- biri hata verirse geri alınır, diğerleri devam eder ve hata özete yazılır.
--
-- Test için zaman yolculuğu: `set app.clock = '2027-01-01 10:00+03'`.
--
-- Numara notu: plan 012 diyordu, ancak canlıda 012/013 (kayıt onayı, etkinlik
-- görevlisi yetkileri) kullanıldığı için bu migration 014'tür.
--
-- Rollback: supabase/rollback/014_down.sql

-- ---------------------------------------------------------------------------
-- Saat (testlerde app.clock ile değiştirilebilir)
-- ---------------------------------------------------------------------------
create or replace function public._automation_now()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('app.clock', true), '')::timestamptz, now())
$$;

-- ---------------------------------------------------------------------------
-- 1. Bildirim türleri: check constraint yerine tablo + yabancı anahtar
-- ---------------------------------------------------------------------------
create table public.notification_kinds (
  kind text primary key check (kind ~ '^[a-z][a-z0-9_]{2,49}$'),
  -- true: kullanıcı kapatabilir / gecikirse anlamını yitirir (hatırlatma, değişiklik)
  optional boolean not null default false,
  -- küçük sayı = önce gönderilir (notification_outbox.priority ile aynı ölçek)
  priority integer not null default 5 check (priority between 0 and 9),
  description text not null default ''
);

insert into public.notification_kinds (kind, optional, priority, description) values
  ('registration_confirmed', false, 3, 'Ücretsiz etkinlik: kayıt tamam'),
  ('payment_due',            false, 3, 'Ücretli etkinlik: kayıt alındı, ödeme bekleniyor'),
  ('payment_reminder',       true,  5, 'Ödeme hatırlatması (bir kez)'),
  ('payment_confirmed',      false, 3, 'Ödeme onaylandı / elden teslim alındı'),
  ('payment_rejected',       false, 3, 'Dekont reddedildi'),
  ('payment_waived',         false, 3, 'Ücret muafiyeti'),
  ('registration_cancelled', false, 3, 'Kayıt iptali (admin, iade veya ödeme süresi doldu)'),
  ('refund_completed',       false, 3, 'İade tamamlandı'),
  ('event_reminder_24h',     true,  5, 'Etkinlik hatırlatması (24 saat)'),
  ('event_reminder_2h',      true,  4, 'Etkinlik hatırlatması (2 saat)'),
  ('event_changed',          true,  4, 'Saat / yer değişikliği'),
  ('event_cancelled',        false, 1, 'Etkinlik iptali'),
  ('waitlist_seat_open',     false, 2, 'Bekleme listesinde yer açıldı'),
  ('ops_alert',              false, 2, 'Adminlere: ücretsiz kota sınırına yaklaşıldı')
on conflict (kind) do nothing;

alter table public.notification_kinds enable row level security;
create policy notification_kinds_select on public.notification_kinds
  for select to authenticated using (true);
revoke all on public.notification_kinds from anon, authenticated;
grant select on public.notification_kinds to authenticated;
grant select, insert, update on public.notification_kinds to service_role;

alter table public.notification_outbox drop constraint if exists notification_outbox_kind_check;
alter table public.notification_outbox
  add constraint notification_outbox_kind_fkey
  foreign key (kind) references public.notification_kinds (kind);

-- ---------------------------------------------------------------------------
-- 2. Toplu işler için sessiz mod: set notifications.suppress = 'on'
--    (imza ve varsayılanlar 011 ile aynı; yalnızca ilk kontrol eklendi)
-- ---------------------------------------------------------------------------
create or replace function public._enqueue_notification(
  p_kind text,
  p_profile_id uuid,
  p_dedupe_key text,
  p_payload jsonb,
  p_event_id uuid default null,
  p_registration_id uuid default null,
  p_payment_id uuid default null,
  p_send_after timestamptz default now(),
  p_priority smallint default 5
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_profile_id is null or coalesce(current_setting('notifications.suppress', true), '') = 'on' then
    return;
  end if;
  insert into public.notification_outbox (
    kind, profile_id, event_id, registration_id, payment_id,
    dedupe_key, payload, send_after, priority
  ) values (
    p_kind, p_profile_id, p_event_id, p_registration_id, p_payment_id,
    p_dedupe_key, coalesce(p_payload, '{}'::jsonb), coalesce(p_send_after, now()), p_priority
  )
  on conflict (dedupe_key) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Etkinlik otomasyon ayarları (varsayılanlar bugünkü davranışı korur)
-- ---------------------------------------------------------------------------
alter table public.events
  add column payment_deadline_hours integer default 72
    check (payment_deadline_hours is null or payment_deadline_hours between 1 and 720),
  add column auto_complete boolean not null default true,
  add column status_override text
    check (status_override is null or length(status_override) between 1 and 50);

comment on column public.events.payment_deadline_hours is
  'Ödenmeyen kayıt bu kadar saat sonra otomatik iptal edilir (null = asla). AUTO-01';
comment on column public.events.auto_complete is
  'true: bitişte otomatik completed olur. AUTO-01';
comment on column public.events.status_override is
  'Doluysa otomasyon bu etkinliğin durumuna hiç dokunmaz (admin elle yönetir). AUTO-01';

-- ---------------------------------------------------------------------------
-- 4. Genel ayarlar
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{2,63}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value) values
  ('resend_daily_budget', '90'),         -- Resend Free: 100/gün; 10 pay
  ('auth_mail_reserve', '20'),           -- Supabase Auth e-postaları (kayıt, şifre) için ayrılan pay
  ('db_alert_bytes', '419430400'),       -- 400 MB (Free: 500 MB)
  ('storage_alert_bytes', '838860800'),  -- 800 MB (Free: 1 GB)
  ('custody_transfer_ttl_hours', '24'),  -- bekleyen kasa devri bu kadar saat sonra iptal
  ('qr_retention_days', '30')            -- bitişten bu kadar gün sonra QR şifreli kopyası silinir
on conflict (key) do nothing;

create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

alter table public.app_settings enable row level security;
create policy app_settings_select_admin on public.app_settings
  for select to authenticated using ((select public.is_admin()));
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to authenticated;
grant select, insert, update on public.app_settings to service_role;

create or replace function public._setting_bigint(p_key text, p_default bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::numeric::bigint end
       from public.app_settings s where s.key = p_key),
    p_default)
$$;

-- ---------------------------------------------------------------------------
-- 5. Çalıştırma kayıtları ve kancalar
-- ---------------------------------------------------------------------------
create table public.automation_runs (
  id bigint generated always as identity primary key,
  job text not null check (length(job) between 1 and 50),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  summary jsonb not null default '{}'::jsonb
);
create index automation_runs_job_finished_idx on public.automation_runs (job, finished_at desc);
create index automation_runs_started_idx on public.automation_runs (started_at);

alter table public.automation_runs enable row level security;
create policy automation_runs_select_admin on public.automation_runs
  for select to authenticated using ((select public.is_admin()));
revoke all on public.automation_runs from anon, authenticated;
grant select on public.automation_runs to authenticated;
grant select, insert, update on public.automation_runs to service_role;

-- Sonraki görevler (WAIT-01, KVKK-01, CERT-01, REP-01) kendi bakım adımlarını buraya ekler:
--   insert into public.automation_hooks (name, fn)
--   values ('waitlist', 'public._waitlist_maintenance()'::regprocedure)
--   on conflict (name) do update set fn = excluded.fn;
-- Fonksiyon parametresizdir, jsonb döndürür ve idempotent olmalıdır.
create table public.automation_hooks (
  name text primary key check (name ~ '^[a-z][a-z0-9_]{1,49}$'),
  fn regprocedure not null,
  enabled boolean not null default true,
  sort_order integer not null default 100,
  last_run_at timestamptz,
  last_ok boolean,
  last_error text
);

alter table public.automation_hooks enable row level security;
create policy automation_hooks_select_admin on public.automation_hooks
  for select to authenticated using ((select public.is_admin()));
revoke all on public.automation_hooks from anon, authenticated;
grant select on public.automation_hooks to authenticated;
grant select, insert, update on public.automation_hooks to service_role;

-- ---------------------------------------------------------------------------
-- 7. Hız sınırlayıcı (sabit pencere)
-- ---------------------------------------------------------------------------
create table public.rate_limits (
  key text not null check (length(key) between 1 and 200),
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
create index rate_limits_window_idx on public.rate_limits (window_start);

alter table public.rate_limits enable row level security;   -- politika yok: yalnızca fonksiyon
revoke all on public.rate_limits from anon, authenticated;

-- Bu çağrıyı bir isabet sayar. Pencere içindeki isabet sayısı p_max'ı AŞTIYSA true
-- döner (true = engelle). Örnek: rate_limit_hit('signup:<ip-hash>', 3600, 5).
create or replace function public.rate_limit_hit(p_key text, p_window_seconds integer, p_max integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window integer := least(greatest(coalesce(p_window_seconds, 60), 1), 86400);
  v_start timestamptz;
  v_hits integer;
begin
  if nullif(btrim(p_key), '') is null or p_max is null or p_max < 0 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  v_start := to_timestamp(floor(extract(epoch from public._automation_now()) / v_window) * v_window);
  insert into public.rate_limits as r (key, window_start, hits)
  values (left(btrim(p_key), 200), v_start, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;
  return v_hits > p_max;
end;
$$;

-- ---------------------------------------------------------------------------
-- E-posta bütçesi (Resend Free 100/gün; Supabase Auth e-postaları için pay ayrılır)
-- Gün sınırı Europe/Istanbul gece yarısıdır.
-- ---------------------------------------------------------------------------
create or replace function public.notification_send_budget()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := public._automation_now();
  v_day_start timestamptz := date_trunc('day', v_now at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
  v_budget bigint := public._setting_bigint('resend_daily_budget', 90);
  v_reserve bigint := public._setting_bigint('auth_mail_reserve', 20);
  v_sent bigint;
  v_limit bigint;
begin
  select count(*) into v_sent from public.notification_outbox o
   where o.status in ('sent', 'sending') and coalesce(o.sent_at, o.locked_at) >= v_day_start;
  v_limit := greatest(v_budget - v_reserve, 0);
  return jsonb_build_object(
    'budget', v_budget,
    'reserve', v_reserve,
    'limit', v_limit,
    'sent_today', v_sent,
    'remaining', greatest(v_limit - v_sent, 0),
    'day_start', v_day_start
  );
end;
$$;

-- Cron rotalarının kendi çalıştırmalarını kaydetmesi için (ör. notifications)
create or replace function public.log_automation_run(p_job text, p_ok boolean, p_summary jsonb, p_started_at timestamptz default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.automation_runs (job, started_at, finished_at, ok, summary)
  values (left(p_job, 50), coalesce(p_started_at, now()), now(), p_ok, coalesce(p_summary, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------------
-- 8. Kullanım özeti (admin paneli, sunucudan service role ile).
-- ---------------------------------------------------------------------------
create or replace function public._storage_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  -- Supabase'de storage.objects.metadata->>'size' bayt cinsindendir. Yerel test
  -- şemasında metadata sütunu yoksa boş döner.
  begin
    execute $q$
      select coalesce(jsonb_object_agg(bucket_id, bytes), '{}'::jsonb)
        from (select o.bucket_id, sum(coalesce((o.metadata->>'size')::bigint, 0))::bigint as bytes
                from storage.objects o group by o.bucket_id) s
    $q$ into v_result;
  exception when others then
    v_result := '{}'::jsonb;
  end;
  return coalesce(v_result, '{}'::jsonb);
end;
$$;

create or replace function public.ops_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := public._automation_now();
  v_day_start timestamptz := date_trunc('day', v_now at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
  v_month_start timestamptz := date_trunc('month', v_now at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
  v_buckets jsonb := public._storage_usage();
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'database_alert_bytes', public._setting_bigint('db_alert_bytes', 419430400),
    'storage_bytes', coalesce((select sum(value::text::bigint) from jsonb_each(v_buckets)), 0),
    'storage_alert_bytes', public._setting_bigint('storage_alert_bytes', 838860800),
    'storage_by_bucket', v_buckets,
    'outbox', coalesce((select jsonb_object_agg(status, n) from
                (select o.status, count(*) as n from public.notification_outbox o group by o.status) s), '{}'::jsonb),
    'emails_sent_today', (select count(*) from public.notification_outbox o
                           where o.status = 'sent' and o.sent_at >= v_day_start),
    'emails_sent_month', (select count(*) from public.notification_outbox o
                           where o.status = 'sent' and o.sent_at >= v_month_start),
    'email_budget', public.notification_send_budget(),
    'last_runs', coalesce((select jsonb_object_agg(job, to_jsonb(r) - 'job') from (
                    select distinct on (ar.job) ar.job, ar.started_at, ar.finished_at, ar.ok, ar.summary
                      from public.automation_runs ar
                     order by ar.job, ar.started_at desc) r), '{}'::jsonb),
    'hooks', coalesce((select jsonb_agg(jsonb_build_object('name', h.name, 'enabled', h.enabled,
                         'last_run_at', h.last_run_at, 'last_ok', h.last_ok, 'last_error', h.last_error)
                         order by h.sort_order, h.name)
                         from public.automation_hooks h), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Bakım işi
-- ---------------------------------------------------------------------------
create or replace function public.run_maintenance()
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '50s'
as $$
declare
  v_now timestamptz := public._automation_now();
  v_run_id bigint;
  v_summary jsonb := '{}'::jsonb;
  v_errors jsonb := '{}'::jsonb;
  v_count integer;
  v_count2 integer;
  v_row record;
  v_hook record;
  v_hook_result jsonb;
  v_hooks jsonb := '{}'::jsonb;
  v_alerts text[] := '{}';
  v_db_bytes bigint;
  v_storage_bytes bigint;
  v_limit bigint;
  v_full_days integer;
  v_week text;
begin
  insert into public.automation_runs (job, started_at) values ('maintenance', v_now) returning id into v_run_id;

  -- 1) Kayıt kapanışı: son kayıt tarihi geçti (yoksa etkinlik başladı)
  begin
    update public.events e
       set status = 'registration_closed'
     where e.status in ('published', 'registration_open')
       and e.status_override is null
       and coalesce(e.registration_deadline, e.starts_at) <= v_now;
    get diagnostics v_count = row_count;
    v_summary := v_summary || jsonb_build_object('registration_closed', v_count);
  exception when others then
    v_errors := v_errors || jsonb_build_object('registration_closed', sqlerrm);
  end;

  -- 2) Etkinlik bitti -> completed (ends_at; başlangıçla aynıysa başlangıç + 1 gün)
  begin
    update public.events e
       set status = 'completed'
     where e.status in ('published', 'registration_open', 'registration_closed')
       and e.auto_complete
       and e.status_override is null
       and (case when e.ends_at > e.starts_at then e.ends_at else e.starts_at + interval '1 day' end) <= v_now;
    get diagnostics v_count = row_count;
    v_summary := v_summary || jsonb_build_object('events_completed', v_count);
  exception when others then
    v_errors := v_errors || jsonb_build_object('events_completed', sqlerrm);
  end;

  -- 3) Süresinde ödenmeyen kayıtları iptal et (yer boşalır, 011 tetikleyicisi e-postayı sıraya koyar)
  begin
    v_count := 0;
    for v_row in
      select r.id, r.event_id, p.id as payment_id, e.payment_deadline_hours
        from public.event_registrations r
        join public.payments p on p.registration_id = r.id
        join public.events e on e.id = r.event_id
       where r.status <> 'cancelled'
         and p.status = 'pending'
         and p.amount_paid = 0
         and p.amount_due > 0
         and e.payment_deadline_hours is not null
         and e.status in ('published', 'registration_open', 'registration_closed')
         and e.starts_at > v_now
         and r.registered_at + make_interval(hours => e.payment_deadline_hours) <= v_now
         and not exists (select 1 from public.payment_claims c
                          where c.payment_id = p.id and c.status = 'awaiting_review')
         and not exists (select 1 from public.cash_handoffs h
                          where h.payment_id = p.id
                            and (h.consumed_at is not null or h.expires_at > v_now))
       order by r.registered_at
       for update of r, p skip locked
    loop
      update public.event_registrations
         set status = 'cancelled', cancelled_at = v_now
       where id = v_row.id and status <> 'cancelled';
      if found then
        update public.notification_outbox o
           set payload = o.payload || jsonb_build_object(
                 'reason', 'payment_timeout', 'by_admin', false,
                 'payment_deadline_hours', v_row.payment_deadline_hours)
         where o.registration_id = v_row.id and o.kind = 'registration_cancelled' and o.status = 'pending';
        insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
        values (null, 'registration.cancel', 'registration', v_row.id,
                jsonb_build_object('event_id', v_row.event_id, 'by_admin', false, 'actor', 'system',
                                   'reason', 'payment_timeout', 'payment_id', v_row.payment_id,
                                   'payment_deadline_hours', v_row.payment_deadline_hours));
        v_count := v_count + 1;
      end if;
    end loop;
    v_summary := v_summary || jsonb_build_object('unpaid_cancelled', v_count);
  exception when others then
    v_errors := v_errors || jsonb_build_object('unpaid_cancelled', sqlerrm);
  end;

  -- 4) Süresi geçmiş elden ödeme QR'ları (1 gün sonra silinir) ve bekleyen kasa devirleri
  begin
    delete from public.cash_handoffs h
     where h.consumed_at is null and h.expires_at < v_now - interval '1 day';
    get diagnostics v_count = row_count;

    v_count2 := 0;
    for v_row in
      update public.custody_transfers t
         set status = 'cancelled', note = left(btrim(t.note || ' [otomatik: süresi doldu]'), 500)
       where t.status = 'pending'
         and t.created_at + make_interval(hours => public._setting_bigint('custody_transfer_ttl_hours', 24)::integer) <= v_now
      returning t.id, t.event_id, t.amount
    loop
      insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
      values (null, 'custody.expire', 'custody_transfer', v_row.id,
              jsonb_build_object('event_id', v_row.event_id, 'amount', v_row.amount, 'actor', 'system'));
      v_count2 := v_count2 + 1;
    end loop;
    v_summary := v_summary || jsonb_build_object('cash_handoffs_deleted', v_count, 'custody_expired', v_count2);
  exception when others then
    v_errors := v_errors || jsonb_build_object('handoffs', sqlerrm);
  end;

  -- 5) Bitişinden 30 gün geçen etkinliklerde QR'ın şifreli kopyasını sil
  --    (hash ve kayıt numarası kalır: raporlar ve geçmiş bozulmaz)
  begin
    update public.event_registrations r
       set checkin_token_encrypted = null
     where r.checkin_token_encrypted is not null
       and r.event_id in (
         select e.id from public.events e
          where e.status in ('completed', 'archived')
            and e.ends_at < v_now - make_interval(days => public._setting_bigint('qr_retention_days', 30)::integer));
    get diagnostics v_count = row_count;
    v_summary := v_summary || jsonb_build_object('qr_tokens_cleared', v_count);
  exception when others then
    v_errors := v_errors || jsonb_build_object('qr_tokens_cleared', sqlerrm);
  end;

  -- 6) Kancalar: her biri kendi alt-transaction'ında; hata diğerlerini durdurmaz
  for v_hook in
    select h.name, h.fn, p.proname, n.nspname
      from public.automation_hooks h
      join pg_catalog.pg_proc p on p.oid = h.fn::oid
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where h.enabled
     order by h.sort_order, h.name
  loop
    begin
      execute format('select to_jsonb(%I.%I())', v_hook.nspname, v_hook.proname) into v_hook_result;
      v_hooks := v_hooks || jsonb_build_object(v_hook.name, coalesce(v_hook_result, 'null'::jsonb));
      update public.automation_hooks set last_run_at = v_now, last_ok = true, last_error = null
       where name = v_hook.name;
    exception when others then
      v_errors := v_errors || jsonb_build_object('hook:' || v_hook.name, sqlerrm);
      update public.automation_hooks set last_run_at = v_now, last_ok = false, last_error = left(sqlerrm, 500)
       where name = v_hook.name;
    end;
  end loop;
  v_summary := v_summary || jsonb_build_object('hooks', v_hooks);

  -- 7) Ücretsiz kota bekçisi: uyarı türü başına haftada bir e-posta
  begin
    v_db_bytes := pg_database_size(current_database());
    select coalesce(sum(value::text::bigint), 0) into v_storage_bytes from jsonb_each(public._storage_usage());
    v_limit := greatest(public._setting_bigint('resend_daily_budget', 90) - public._setting_bigint('auth_mail_reserve', 20), 1);
    select count(*) into v_full_days from (
      select (o.sent_at at time zone 'Europe/Istanbul')::date as d
        from public.notification_outbox o
       where o.status = 'sent' and o.sent_at >= v_now - interval '7 days'
       group by 1
      having count(*) >= v_limit) s;

    if v_db_bytes > public._setting_bigint('db_alert_bytes', 419430400) then
      v_alerts := v_alerts || 'database_size'::text;
    end if;
    if v_storage_bytes > public._setting_bigint('storage_alert_bytes', 838860800) then
      v_alerts := v_alerts || 'storage_size'::text;
    end if;
    if v_full_days >= 3 then
      v_alerts := v_alerts || 'email_budget'::text;
    end if;

    v_week := to_char(v_now at time zone 'Europe/Istanbul', 'IYYY-IW');
    v_count := 0;
    if cardinality(v_alerts) > 0 then
      for v_row in
        select a.alert, pr.id as profile_id
          from unnest(v_alerts) as a(alert)
          cross join public.profiles pr
         where pr.role = 'admin' and pr.is_active
      loop
        perform public._enqueue_notification(
          'ops_alert', v_row.profile_id,
          'ops-alert/' || v_row.alert || '/' || v_week || '/' || v_row.profile_id,
          jsonb_build_object(
            'alert', v_row.alert,
            'database_bytes', v_db_bytes,
            'database_alert_bytes', public._setting_bigint('db_alert_bytes', 419430400),
            'storage_bytes', v_storage_bytes,
            'storage_alert_bytes', public._setting_bigint('storage_alert_bytes', 838860800),
            'email_full_days', v_full_days,
            'email_daily_limit', v_limit
          ),
          null, null, null, now(), 2::smallint);
        v_count := v_count + 1;
      end loop;
    end if;
    v_summary := v_summary || jsonb_build_object('quota', jsonb_build_object(
      'database_bytes', v_db_bytes, 'storage_bytes', v_storage_bytes,
      'email_full_days', v_full_days, 'alerts', to_jsonb(v_alerts)));
  exception when others then
    v_errors := v_errors || jsonb_build_object('quota', sqlerrm);
  end;

  -- 8) Saklama: 90 günden eski çalıştırma kayıtları, 1 günden eski hız sayaçları
  begin
    delete from public.automation_runs where started_at < v_now - interval '90 days';
    get diagnostics v_count = row_count;
    delete from public.rate_limits where window_start < v_now - interval '1 day';
    get diagnostics v_count2 = row_count;
    v_summary := v_summary || jsonb_build_object('runs_pruned', v_count, 'rate_limits_pruned', v_count2);
  exception when others then
    v_errors := v_errors || jsonb_build_object('retention', sqlerrm);
  end;

  if v_errors <> '{}'::jsonb then
    v_summary := v_summary || jsonb_build_object('errors', v_errors);
  end if;
  update public.automation_runs
     set finished_at = clock_timestamp(), ok = (v_errors = '{}'::jsonb), summary = v_summary
   where id = v_run_id;
  return v_summary || jsonb_build_object('ok', v_errors = '{}'::jsonb, 'now', v_now);
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Yetkiler
-- ---------------------------------------------------------------------------
revoke execute on function
  public._automation_now(),
  public._setting_bigint(text, bigint),
  public.rate_limit_hit(text, integer, integer),
  public.notification_send_budget(),
  public.log_automation_run(text, boolean, jsonb, timestamptz),
  public._storage_usage(),
  public.ops_usage(),
  public.run_maintenance()
from public, anon, authenticated;

grant execute on function
  public._automation_now(),
  public.rate_limit_hit(text, integer, integer),
  public.notification_send_budget(),
  public.log_automation_run(text, boolean, jsonb, timestamptz),
  public.ops_usage(),
  public.run_maintenance()
to service_role;
-- ops_usage() yalnızca sunucudan (service role) çağrılır: admin paneli önce requireRole('admin')
-- ile oturumu doğrular. Fonksiyon yine de oturumlu admin olmayan çağrıyı reddeder.
