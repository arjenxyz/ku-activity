-- 011_notifications.sql — e-posta bildirimleri (outbox + tercihler)
--
-- Tasarım:
--   * Uygulama kodu e-posta göndermez; veritabanındaki tetikleyiciler (trigger)
--     önemli bir durum değişikliğinde `notification_outbox` tablosuna bir satır yazar.
--     Böylece kayıt/ödeme akışları hangi koddan çalışırsa çalışsın (RPC, admin
--     paneli, SQL editör) bildirim kaybolmaz ve iki kez yazılmaz.
--   * Her satırın benzersiz bir `dedupe_key` değeri vardır. Aynı olay için ikinci
--     satır `on conflict do nothing` ile yok sayılır; aynı anahtar Resend'e
--     idempotency key olarak da gönderilir (yeniden denemede çift e-posta yok).
--   * `/api/cron/notifications` (CRON_SECRET ile) önce `enqueue_due_notifications()`
--     ile hatırlatmaları sıraya koyar, sonra `claim_notifications()` ile gönderilecek
--     satırları kilitler. Bu fonksiyon gönderimden hemen önce her satırı yeniden
--     doğrular: kayıt iptal edildiyse, etkinlik kaydırıldıysa, ödeme zaten yapıldıysa,
--     kullanıcı bu tür e-postayı kapattıysa veya adres bounce/şikâyet aldıysa satır
--     `skipped` olur. Sessiz saatlerde (22:00–08:00, Europe/Istanbul) acil olmayan
--     e-postalar sabaha ertelenir.
--   * Bu tabloya yalnızca service_role yazar. Öğrenciler kendi tercih satırlarını
--     okuyup güncelleyebilir; adminler outbox'ı okuyabilir.
--
-- Rollback: supabase/rollback/011_down.sql

-- ---------------------------------------------------------------------------
-- Tercihler
-- ---------------------------------------------------------------------------
create table public.notification_preferences (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  -- Etkinlik hatırlatmaları (24 saat önce) ve ödeme hatırlatması
  reminders_enabled boolean not null default true,
  -- 2 saat kala kısa hatırlatma (reminders_enabled kapalıysa o da gitmez)
  reminder_2h_enabled boolean not null default true,
  -- Saat/yer değişikliği bildirimleri (iptal bildirimi her zaman gider)
  event_updates_enabled boolean not null default true,
  -- 22:00–08:00 arası acil olmayan e-postaları sabaha ertele
  quiet_hours_enabled boolean not null default true,
  -- E-posta dili. Sitede Türkçe dışında bir dil seçen herkes İngilizce alır.
  email_locale text not null default 'tr' check (email_locale in ('tr', 'en')),
  -- Resend webhook'u: kalıcı bounce veya spam şikâyeti. Doluysa hiçbir e-posta gitmez.
  suppressed_at timestamptz,
  suppressed_reason text,
  updated_at timestamptz not null default now()
);

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

alter table public.notification_preferences enable row level security;

create policy notification_preferences_select_own on public.notification_preferences
  for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

create policy notification_preferences_insert_own on public.notification_preferences
  for insert to authenticated
  with check (profile_id = (select auth.uid()) and suppressed_at is null and suppressed_reason is null);

create policy notification_preferences_update_own on public.notification_preferences
  for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

-- Kullanıcı suppression alanlarını kendisi temizleyemesin: yalnızca tercih sütunları yazılabilir.
revoke insert, update on public.notification_preferences from authenticated, anon;
grant select on public.notification_preferences to authenticated;
grant insert (profile_id, reminders_enabled, reminder_2h_enabled, event_updates_enabled, quiet_hours_enabled, email_locale)
  on public.notification_preferences to authenticated;
grant update (reminders_enabled, reminder_2h_enabled, event_updates_enabled, quiet_hours_enabled, email_locale)
  on public.notification_preferences to authenticated;
revoke all on public.notification_preferences from anon;

-- ---------------------------------------------------------------------------
-- Outbox
-- ---------------------------------------------------------------------------
create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'registration_confirmed',   -- ücretsiz etkinlik: kayıt tamam
    'payment_due',              -- ücretli etkinlik: kayıt alındı, ödeme bekleniyor
    'payment_reminder',         -- 48 saat sonra hâlâ ödeme yoksa tek bir hatırlatma
    'payment_confirmed',        -- havale onaylandı veya elden ödeme teslim alındı
    'payment_rejected',         -- dekont reddedildi, yeniden yükleme gerekli
    'payment_waived',           -- ücret muaf tutuldu
    'registration_cancelled',   -- kayıt başkası tarafından iptal edildi veya iade gerekiyor
    'refund_completed',         -- iade yapıldı
    'event_reminder_24h',
    'event_reminder_2h',
    'event_changed',            -- saat/yer değişti (15 dk içindeki değişiklikler tek e-postada)
    'event_cancelled',
    'waitlist_seat_open'        -- bekleme listesi henüz yok; şablon ve tür hazır
  )),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  -- Bilerek yabancı anahtar yok: etkinlik silinse bile iptal e-postası gönderilebilmeli.
  event_id uuid,
  registration_id uuid,
  payment_id uuid,
  dedupe_key text not null unique check (length(dedupe_key) between 3 and 250),
  payload jsonb not null default '{}'::jsonb,
  priority smallint not null default 5,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'skipped', 'failed', 'cancelled')),
  skip_reason text,
  send_after timestamptz not null default now(),
  attempts integer not null default 0,
  last_error text,
  locked_at timestamptz,
  resend_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index notification_outbox_due_idx
  on public.notification_outbox (priority, send_after) where status = 'pending';
create index notification_outbox_registration_idx
  on public.notification_outbox (registration_id) where registration_id is not null;
create index notification_outbox_event_profile_idx
  on public.notification_outbox (event_id, profile_id, kind);
create index notification_outbox_profile_sent_idx
  on public.notification_outbox (profile_id, sent_at) where status = 'sent';

alter table public.notification_outbox enable row level security;

create policy notification_outbox_select_admin on public.notification_outbox
  for select to authenticated
  using ((select public.is_admin()));

revoke all on public.notification_outbox from anon, authenticated;
grant select on public.notification_outbox to authenticated;

-- ---------------------------------------------------------------------------
-- Yardımcılar
-- ---------------------------------------------------------------------------

-- Etkinliğin e-postada gösterilecek anlık görüntüsü
create or replace function public._notification_event_json(p_event public.events)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'title', p_event.title,
    'slug', p_event.slug,
    'starts_at', p_event.starts_at,
    'ends_at', p_event.ends_at,
    'starts_at_epoch', extract(epoch from p_event.starts_at)::bigint,
    'location', p_event.location
  )
$$;

-- Tek giriş noktası. Aynı dedupe_key ikinci kez gelirse sessizce yok sayılır.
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
  if p_profile_id is null then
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

-- Bir kayda bağlı, henüz gönderilmemiş e-postaları iptal eder.
create or replace function public._cancel_pending_notifications(
  p_registration_id uuid,
  p_kinds text[],
  p_reason text
)
returns void
language sql
security definer
set search_path = public
as $$
  update public.notification_outbox
     set status = 'cancelled', skip_reason = p_reason
   where registration_id = p_registration_id
     and status = 'pending'
     and kind = any (p_kinds);
$$;

-- ---------------------------------------------------------------------------
-- Tetikleyici: yeni kayıt
-- (event_registrations_create_payment'tan sonra çalışır: tetikleyiciler isim
-- sırasıyla çalıştığı için ödeme satırı bu noktada vardır.)
-- ---------------------------------------------------------------------------
create or replace function public._notify_registration_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_pay public.payments%rowtype;
  v_payload jsonb;
begin
  if new.status = 'cancelled' then
    return new;
  end if;
  select * into v_event from public.events where id = new.event_id;
  if not found then
    return new;
  end if;
  select * into v_pay from public.payments where registration_id = new.id;

  v_payload := jsonb_build_object(
    'event', public._notification_event_json(v_event),
    'registration_no', new.registration_no
  );

  if found and v_pay.status not in ('paid', 'waived') and v_pay.amount_due > 0 then
    perform public._enqueue_notification(
      'payment_due', new.profile_id, 'payment-due/' || new.id,
      v_payload || jsonb_build_object('payment', jsonb_build_object(
        'amount_due', v_pay.amount_due,
        'payment_code', v_pay.payment_code,
        'iban', v_event.payment_iban
      )),
      new.event_id, new.id, v_pay.id, now(), 3::smallint
    );
  else
    perform public._enqueue_notification(
      'registration_confirmed', new.profile_id, 'registration-confirmed/' || new.id,
      v_payload, new.event_id, new.id, null, now(), 3::smallint
    );
  end if;
  return new;
end;
$$;

create trigger event_registrations_notify_insert
  after insert on public.event_registrations
  for each row execute function public._notify_registration_insert();

-- ---------------------------------------------------------------------------
-- Tetikleyici: kayıt iptali
-- Öğrenci kendi ücretsiz kaydını iptal ettiyse e-posta GÖNDERİLMEZ (ekranda gördü).
-- Başkası (admin) iptal ettiyse veya iade gerekiyorsa gönderilir.
-- ---------------------------------------------------------------------------
create or replace function public._notify_registration_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_pay public.payments%rowtype;
  v_has_pay boolean;
  v_by_other boolean;
  v_refund boolean;
begin
  if not (new.status = 'cancelled' and old.status is distinct from 'cancelled') then
    return new;
  end if;

  perform public._cancel_pending_notifications(new.id, array[
    'registration_confirmed', 'payment_due', 'payment_reminder', 'payment_confirmed',
    'payment_rejected', 'payment_waived', 'event_reminder_24h', 'event_reminder_2h',
    'event_changed'
  ], 'registration_cancelled');

  select * into v_event from public.events where id = new.event_id;
  if not found or v_event.starts_at < now() then
    return new;
  end if;
  select * into v_pay from public.payments where registration_id = new.id;
  v_has_pay := found;

  v_by_other := auth.uid() is distinct from new.profile_id;
  v_refund := v_has_pay and v_pay.amount_paid > 0 and v_pay.refund_status <> 'refunded';

  if v_by_other or v_refund then
    perform public._enqueue_notification(
      'registration_cancelled', new.profile_id,
      'registration-cancelled/' || new.id || '/' || extract(epoch from coalesce(new.cancelled_at, now()))::bigint,
      jsonb_build_object(
        'event', public._notification_event_json(v_event),
        'registration_no', new.registration_no,
        'by_admin', v_by_other,
        'refund_pending', v_refund,
        'amount_paid', case when v_has_pay then v_pay.amount_paid else 0 end
      ),
      new.event_id, new.id, case when v_has_pay then v_pay.id end, now(), 3::smallint
    );
  end if;
  return new;
end;
$$;

create trigger event_registrations_notify_update
  after update of status on public.event_registrations
  for each row execute function public._notify_registration_update();

-- ---------------------------------------------------------------------------
-- Tetikleyici: ödeme durumu
-- ---------------------------------------------------------------------------
create or replace function public._notify_payment_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg public.event_registrations%rowtype;
  v_event public.events%rowtype;
  v_base jsonb;
  v_claim_id uuid;
  v_custodian text;
begin
  select * into v_reg from public.event_registrations where id = new.registration_id;
  if not found then
    return new;
  end if;
  select * into v_event from public.events where id = new.event_id;
  v_base := jsonb_build_object(
    'event', public._notification_event_json(v_event),
    'registration_no', v_reg.registration_no
  );

  -- Ödeme tamamlandı (havale onayı veya elden teslim)
  if new.status = 'paid' and old.status is distinct from 'paid' and v_reg.status <> 'cancelled' then
    if new.method = 'cash' and new.custodian_id is not null then
      select full_name into v_custodian from public.profiles where id = new.custodian_id;
    end if;
    perform public._cancel_pending_notifications(v_reg.id, array['payment_reminder', 'payment_due'], 'payment_completed');
    perform public._enqueue_notification(
      'payment_confirmed', v_reg.profile_id, 'payment-confirmed/' || new.id,
      v_base || jsonb_build_object('payment', jsonb_build_object(
        'amount_paid', new.amount_paid,
        'method', new.method,
        'received_by', v_custodian
      )),
      new.event_id, v_reg.id, new.id, now(), 3::smallint
    );
  end if;

  -- Ücret muaf tutuldu
  if new.status = 'waived' and old.status is distinct from 'waived' and v_reg.status <> 'cancelled' then
    perform public._cancel_pending_notifications(v_reg.id, array['payment_reminder', 'payment_due'], 'payment_waived');
    perform public._enqueue_notification(
      'payment_waived', v_reg.profile_id, 'payment-waived/' || new.id,
      v_base || jsonb_build_object('payment', jsonb_build_object('note', new.note)),
      new.event_id, v_reg.id, new.id, now(), 3::smallint
    );
  end if;

  -- Dekont reddedildi: her reddedilen dekont için bir e-posta
  if new.status = 'rejected' and old.status is distinct from 'rejected' and v_reg.status <> 'cancelled' then
    select id into v_claim_id from public.payment_claims
     where payment_id = new.id and status = 'rejected'
     order by reviewed_at desc nulls last, submitted_at desc
     limit 1;
    perform public._enqueue_notification(
      'payment_rejected', v_reg.profile_id,
      'payment-rejected/' || coalesce(v_claim_id::text, new.id::text || '/' || extract(epoch from now())::bigint),
      v_base || jsonb_build_object('payment', jsonb_build_object(
        'amount_due', new.amount_due,
        'payment_code', new.payment_code,
        'iban', v_event.payment_iban,
        'reason', new.note
      )),
      new.event_id, v_reg.id, new.id, now(), 3::smallint
    );
  end if;

  -- İade tamamlandı
  if new.refund_status = 'refunded' and old.refund_status is distinct from 'refunded' then
    perform public._enqueue_notification(
      'refund_completed', v_reg.profile_id, 'refund-completed/' || new.id,
      v_base || jsonb_build_object('payment', jsonb_build_object(
        'amount_paid', new.amount_paid,
        'note', new.refund_note
      )),
      new.event_id, v_reg.id, new.id, now(), 5::smallint
    );
  end if;

  return new;
end;
$$;

create trigger payments_notify_update
  after update of status, refund_status on public.payments
  for each row execute function public._notify_payment_update();

-- ---------------------------------------------------------------------------
-- Tetikleyici: etkinlik değişti / iptal edildi
-- Saat veya yer değişirse, 15 dakika içindeki tüm düzenlemeler tek e-postada
-- toplanır (admin üç alanı tek tek kaydetse bile öğrenci bir e-posta alır).
-- `archived` durumuna geçen ve henüz başlamamış etkinlik iptal sayılır.
-- ---------------------------------------------------------------------------
create or replace function public._notify_event_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_public text[] := array['published', 'registration_open', 'registration_closed'];
  v_reg record;
  v_old jsonb;
  v_new jsonb;
  v_updated integer;
begin
  if new.starts_at < now() then
    return new;
  end if;

  -- İptal (arşive alındı ama daha başlamadı)
  if new.status = 'archived' and old.status::text = any (v_public) then
    for v_reg in
      select id, profile_id, registration_no from public.event_registrations
       where event_id = new.id and status <> 'cancelled'
    loop
      perform public._cancel_pending_notifications(v_reg.id, array[
        'payment_reminder', 'event_reminder_24h', 'event_reminder_2h', 'event_changed'
      ], 'event_cancelled');
      perform public._enqueue_notification(
        'event_cancelled', v_reg.profile_id, 'event-cancelled/' || new.id || '/' || v_reg.profile_id,
        jsonb_build_object(
          'event', public._notification_event_json(new),
          'registration_no', v_reg.registration_no,
          'refund_expected', exists (
            select 1 from public.payments p
             where p.registration_id = v_reg.id and p.amount_paid > 0 and p.refund_status <> 'refunded')
        ),
        new.id, v_reg.id, null, now(), 1::smallint
      );
    end loop;
    return new;
  end if;

  if not (new.status::text = any (v_public)) then
    return new;
  end if;
  if new.starts_at is not distinct from old.starts_at
     and new.ends_at is not distinct from old.ends_at
     and new.location is not distinct from old.location then
    return new;
  end if;

  v_old := jsonb_build_object('starts_at', old.starts_at, 'ends_at', old.ends_at, 'location', old.location);
  v_new := jsonb_build_object('starts_at', new.starts_at, 'ends_at', new.ends_at, 'location', new.location);

  for v_reg in
    select id, profile_id, registration_no from public.event_registrations
     where event_id = new.id and status <> 'cancelled'
  loop
    -- Bekleyen bir değişiklik e-postası varsa onu güncelle ("eski" değerler ilk hâlinde kalır)
    update public.notification_outbox
       set payload = jsonb_set(jsonb_set(payload, '{new}', v_new), '{event}', public._notification_event_json(new)),
           send_after = now() + interval '15 minutes'
     where event_id = new.id and profile_id = v_reg.profile_id
       and kind = 'event_changed' and status = 'pending';
    get diagnostics v_updated = row_count;
    if v_updated = 0 then
      perform public._enqueue_notification(
        'event_changed', v_reg.profile_id,
        'event-changed/' || new.id || '/' || v_reg.profile_id || '/' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
        jsonb_build_object(
          'event', public._notification_event_json(new),
          'registration_no', v_reg.registration_no,
          'old', v_old,
          'new', v_new
        ),
        new.id, v_reg.id, null, now() + interval '15 minutes', 4::smallint
      );
    end if;
  end loop;
  return new;
end;
$$;

create trigger events_notify_update
  after update of status, starts_at, ends_at, location on public.events
  for each row execute function public._notify_event_update();

-- Silinen gelecek etkinlik: kayıtlı herkese iptal e-postası (kayıtlar cascade ile silinmeden önce)
create or replace function public._notify_event_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg record;
begin
  if old.starts_at < now() or old.status::text not in ('published', 'registration_open', 'registration_closed') then
    return old;
  end if;
  for v_reg in
    select id, profile_id, registration_no from public.event_registrations
     where event_id = old.id and status <> 'cancelled'
  loop
    perform public._cancel_pending_notifications(v_reg.id, array[
      'registration_confirmed', 'payment_due', 'payment_reminder', 'event_reminder_24h',
      'event_reminder_2h', 'event_changed'
    ], 'event_cancelled');
    perform public._enqueue_notification(
      'event_cancelled', v_reg.profile_id, 'event-cancelled/' || old.id || '/' || v_reg.profile_id,
      jsonb_build_object(
        'event', public._notification_event_json(old),
        'registration_no', v_reg.registration_no,
        'refund_expected', false
      ),
      old.id, v_reg.id, null, now(), 1::smallint
    );
  end loop;
  return old;
end;
$$;

create trigger events_notify_delete
  before delete on public.events
  for each row execute function public._notify_event_delete();

-- ---------------------------------------------------------------------------
-- Zamanlanmış bildirimler (cron her 10 dakikada bir çağırır)
--   * 24 saat hatırlatması: başlangıca 24 saatten az, 3 saatten fazla kala.
--     Son 24 saatte kayıt olan atlanır (onay e-postasını zaten yeni aldı).
--   * 2 saat hatırlatması: başlangıca 2 saatten az, 15 dakikadan fazla kala.
--     Son 3 saatte kayıt olan atlanır.
--   * Ödeme hatırlatması: kayıttan 48 saat sonra hâlâ ödeme yoksa, etkinliğe
--     24 saatten fazla varken, kayıt başına yalnızca bir kez.
-- dedupe_key başlangıç saatini içerir: etkinlik kaydırılırsa yeni hatırlatma doğar,
-- eskisi gönderim anında "event_moved" ile atlanır.
-- ---------------------------------------------------------------------------
create or replace function public.enqueue_due_notifications()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_24 integer;
  v_2 integer;
  v_pay integer;
begin
  with ins as (
    insert into public.notification_outbox (kind, profile_id, event_id, registration_id, payment_id, dedupe_key, payload, priority)
    select 'event_reminder_24h', r.profile_id, e.id, r.id, p.id,
           'reminder-24h/' || r.id || '/' || extract(epoch from e.starts_at)::bigint,
           jsonb_build_object(
             'event', public._notification_event_json(e),
             'registration_no', r.registration_no,
             'payment_status', p.status,
             'payment', case when p.id is not null then jsonb_build_object(
               'amount_due', p.amount_due, 'payment_code', p.payment_code, 'iban', e.payment_iban) end
           ),
           4
      from public.event_registrations r
      join public.events e on e.id = r.event_id
      left join public.payments p on p.registration_id = r.id
     where r.status <> 'cancelled'
       and e.status in ('published', 'registration_open', 'registration_closed')
       and e.starts_at > now() + interval '3 hours'
       and e.starts_at <= now() + interval '24 hours'
       and r.registered_at <= e.starts_at - interval '24 hours'
    on conflict (dedupe_key) do nothing
    returning 1
  )
  select count(*) into v_24 from ins;

  with ins as (
    insert into public.notification_outbox (kind, profile_id, event_id, registration_id, payment_id, dedupe_key, payload, priority)
    select 'event_reminder_2h', r.profile_id, e.id, r.id, p.id,
           'reminder-2h/' || r.id || '/' || extract(epoch from e.starts_at)::bigint,
           jsonb_build_object(
             'event', public._notification_event_json(e),
             'registration_no', r.registration_no,
             'payment_status', p.status
           ),
           1
      from public.event_registrations r
      join public.events e on e.id = r.event_id
      left join public.payments p on p.registration_id = r.id
     where r.status <> 'cancelled'
       and e.status in ('published', 'registration_open', 'registration_closed')
       and e.starts_at > now() + interval '15 minutes'
       and e.starts_at <= now() + interval '2 hours'
       and r.registered_at <= e.starts_at - interval '3 hours'
    on conflict (dedupe_key) do nothing
    returning 1
  )
  select count(*) into v_2 from ins;

  with ins as (
    insert into public.notification_outbox (kind, profile_id, event_id, registration_id, payment_id, dedupe_key, payload, priority)
    select 'payment_reminder', r.profile_id, e.id, r.id, p.id,
           'payment-reminder/' || r.id,
           jsonb_build_object(
             'event', public._notification_event_json(e),
             'registration_no', r.registration_no,
             'payment', jsonb_build_object(
               'amount_due', p.amount_due, 'payment_code', p.payment_code,
               'iban', e.payment_iban, 'status', p.status)
           ),
           7
      from public.event_registrations r
      join public.events e on e.id = r.event_id
      join public.payments p on p.registration_id = r.id
     where r.status <> 'cancelled'
       and p.status in ('pending', 'rejected')
       and p.amount_due > 0
       and e.status in ('published', 'registration_open', 'registration_closed')
       and e.starts_at > now() + interval '24 hours'
       and r.registered_at <= now() - interval '48 hours'
    on conflict (dedupe_key) do nothing
    returning 1
  )
  select count(*) into v_pay from ins;

  return jsonb_build_object('reminder_24h', v_24, 'reminder_2h', v_2, 'payment_reminder', v_pay);
end;
$$;

-- ---------------------------------------------------------------------------
-- Gönderilecek satırları kilitle ve son kez doğrula.
-- Dönen her satır `sending` durumundadır; çağıran finish_notification() ile kapatır.
-- 10 dakikadan uzun `sending` kalan satır (çökmüş çalıştırma) yeniden kuyruğa döner;
-- Resend idempotency anahtarı çift gönderimi engeller.
-- ---------------------------------------------------------------------------
create or replace function public.claim_notifications(p_limit integer default 50)
returns table (
  id uuid,
  kind text,
  dedupe_key text,
  to_email text,
  full_name text,
  profile_id uuid,
  payload jsonb,
  attempts integer,
  locale text
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_row public.notification_outbox%rowtype;
  v_profile public.profiles%rowtype;
  v_pref public.notification_preferences%rowtype;
  v_has_pref boolean;
  v_reg public.event_registrations%rowtype;
  v_has_reg boolean;
  v_event public.events%rowtype;
  v_has_event boolean;
  v_pay_status text;
  v_skip text;
  v_defer timestamptz;
  v_local timestamp;
  v_quiet_kinds text[] := array['payment_reminder', 'event_reminder_24h', 'event_changed', 'refund_completed'];
  v_optional_kinds text[] := array['payment_reminder', 'event_reminder_24h', 'event_reminder_2h', 'event_changed'];
  v_returned integer := 0;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_cur jsonb;
begin
  update public.notification_outbox o
     set status = 'pending', locked_at = null
   where o.status = 'sending' and o.locked_at < now() - interval '10 minutes';

  for v_row in
    select * from public.notification_outbox o
     where o.status = 'pending' and o.send_after <= now()
     order by o.priority, o.send_after
     limit v_limit * 3
     for update skip locked
  loop
    exit when v_returned >= v_limit;
    v_skip := null;
    v_defer := null;

    select * into v_profile from public.profiles p where p.id = v_row.profile_id;
    select * into v_pref from public.notification_preferences np where np.profile_id = v_row.profile_id;
    v_has_pref := found;
    v_has_reg := false;
    v_has_event := false;
    if v_row.registration_id is not null then
      select * into v_reg from public.event_registrations r where r.id = v_row.registration_id;
      v_has_reg := found;
    end if;
    if v_row.event_id is not null then
      select * into v_event from public.events e where e.id = v_row.event_id;
      v_has_event := found;
    end if;

    -- Alıcı
    if v_profile.id is null or not v_profile.is_active
       or v_profile.email is null or btrim(v_profile.email) = '' then
      v_skip := 'no_recipient';
    elsif v_has_pref and v_pref.suppressed_at is not null then
      v_skip := 'suppressed';
    -- Tercihler (işlemsel e-postalar kapatılamaz)
    elsif v_row.kind in ('event_reminder_24h', 'event_reminder_2h', 'payment_reminder')
          and v_has_pref and not v_pref.reminders_enabled then
      v_skip := 'opted_out';
    elsif v_row.kind = 'event_reminder_2h' and v_has_pref and not v_pref.reminder_2h_enabled then
      v_skip := 'opted_out';
    elsif v_row.kind = 'event_changed' and v_has_pref and not v_pref.event_updates_enabled then
      v_skip := 'opted_out';
    -- Kayıt hâlâ geçerli mi?
    elsif v_row.kind not in ('registration_cancelled', 'refund_completed', 'event_cancelled', 'waitlist_seat_open')
          and v_row.registration_id is not null
          and (not v_has_reg or v_reg.status = 'cancelled') then
      v_skip := 'registration_cancelled';
    end if;

    -- Türe özgü kontroller
    if v_skip is null and v_row.kind in ('event_reminder_24h', 'event_reminder_2h') then
      if not v_has_event or v_event.status::text not in ('published', 'registration_open', 'registration_closed') then
        v_skip := 'event_unavailable';
      elsif extract(epoch from v_event.starts_at)::bigint <> (v_row.payload #>> '{event,starts_at_epoch}')::bigint then
        v_skip := 'event_moved';
      elsif v_row.kind = 'event_reminder_24h' and v_event.starts_at <= now() + interval '3 hours' then
        v_skip := 'too_late';
      elsif v_row.kind = 'event_reminder_2h' and v_event.starts_at <= now() + interval '10 minutes' then
        v_skip := 'too_late';
      elsif v_row.kind = 'event_reminder_24h' and exists (
        select 1 from public.notification_outbox o2
         where o2.registration_id = v_row.registration_id and o2.kind = 'event_reminder_2h'
           and o2.status in ('sent', 'sending')) then
        v_skip := 'superseded';
      end if;
    elsif v_skip is null and v_row.kind in ('payment_due', 'payment_reminder') then
      select p.status::text into v_pay_status from public.payments p where p.id = v_row.payment_id;
      if v_pay_status in ('paid', 'waived') then
        v_skip := 'already_paid';
      elsif v_row.kind = 'payment_reminder' and v_pay_status = 'claimed' then
        v_skip := 'receipt_under_review';
      elsif v_row.kind = 'payment_reminder' and (not v_has_event or v_event.starts_at <= now()) then
        v_skip := 'too_late';
      end if;
    elsif v_skip is null and v_row.kind = 'event_changed' then
      if not v_has_event or v_event.starts_at <= now() then
        v_skip := 'too_late';
      else
        v_cur := jsonb_build_object('starts_at', v_event.starts_at, 'ends_at', v_event.ends_at, 'location', v_event.location);
        if v_cur = v_row.payload -> 'old' then
          v_skip := 'no_net_change';     -- değişiklik geri alındı
        else
          v_row.payload := jsonb_set(jsonb_set(v_row.payload, '{new}', v_cur), '{event}', public._notification_event_json(v_event));
        end if;
      end if;
    end if;

    -- Sessiz saatler (Europe/Istanbul 22:00–08:00)
    if v_skip is null and v_row.kind = any (v_quiet_kinds)
       and (not v_has_pref or v_pref.quiet_hours_enabled)
       and not (v_row.kind = 'event_changed' and v_has_event and v_event.starts_at < now() + interval '12 hours') then
      -- notifications.clock yalnızca testlerde sessiz saatleri denemek için ayarlanır
      v_local := coalesce(nullif(current_setting('notifications.clock', true), '')::timestamptz, now())
                 at time zone 'Europe/Istanbul';
      if extract(hour from v_local) >= 22 or extract(hour from v_local) < 8 then
        v_defer := (date_trunc('day', v_local)
                    + case when extract(hour from v_local) >= 22 then interval '1 day' else interval '0' end
                    + interval '8 hours') at time zone 'Europe/Istanbul';
        if v_row.kind = 'event_reminder_24h' and v_has_event and v_defer > v_event.starts_at - interval '3 hours' then
          v_skip := 'quiet_hours';       -- sabah çok geç olur; 2 saat hatırlatması yeterli
          v_defer := null;
        end if;
      end if;
    end if;

    -- Hata koruması: isteğe bağlı e-postalarda kişi başı günde en fazla 4
    if v_skip is null and v_defer is null and v_row.kind = any (v_optional_kinds) and (
      select count(*) from public.notification_outbox o3
       where o3.profile_id = v_row.profile_id and o3.status = 'sent'
         and o3.sent_at > now() - interval '24 hours'
         and o3.kind = any (v_optional_kinds)) >= 4 then
      v_skip := 'daily_cap';
    end if;

    if v_skip is not null then
      update public.notification_outbox o
         set status = 'skipped', skip_reason = v_skip, locked_at = null
       where o.id = v_row.id;
    elsif v_defer is not null then
      update public.notification_outbox o
         set send_after = v_defer
       where o.id = v_row.id;
    else
      update public.notification_outbox o
         set status = 'sending', locked_at = now(), attempts = o.attempts + 1, payload = v_row.payload
       where o.id = v_row.id;
      id := v_row.id;
      kind := v_row.kind;
      dedupe_key := v_row.dedupe_key;
      to_email := btrim(v_profile.email);
      full_name := v_profile.full_name;
      profile_id := v_row.profile_id;
      payload := v_row.payload;
      attempts := v_row.attempts + 1;
      locale := case when v_has_pref then v_pref.email_locale else 'tr' end;
      v_returned := v_returned + 1;
      return next;
    end if;
  end loop;
end;
$$;

-- Gönderim sonucunu yazar. Geçici hatada üstel bekleme (5, 10, 20, 40 dk), 5 denemeden sonra `failed`.
create or replace function public.finish_notification(
  p_id uuid,
  p_resend_id text,
  p_error text,
  p_retryable boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.notification_outbox%rowtype;
begin
  select * into v_row from public.notification_outbox where id = p_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_error is null then
    update public.notification_outbox
       set status = 'sent', sent_at = now(), resend_id = p_resend_id, last_error = null, locked_at = null
     where id = p_id;
  elsif p_retryable and v_row.attempts < 5 then
    update public.notification_outbox
       set status = 'pending', locked_at = null, last_error = left(p_error, 500),
           send_after = now() + (interval '5 minutes' * power(2, greatest(v_row.attempts - 1, 0)))
     where id = p_id;
  else
    update public.notification_outbox
       set status = 'failed', locked_at = null, last_error = left(p_error, 500)
     where id = p_id;
  end if;
end;
$$;

-- Resend webhook'u: kalıcı bounce / spam şikâyeti alan adrese bir daha yazma.
create or replace function public.suppress_email_address(p_email text, p_reason text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  insert into public.notification_preferences (profile_id, suppressed_at, suppressed_reason)
  select p.id, now(), left(coalesce(p_reason, 'bounce'), 100)
    from public.profiles p
   where lower(p.email) = lower(btrim(p_email))
  on conflict (profile_id) do update
    set suppressed_at = coalesce(public.notification_preferences.suppressed_at, now()),
        suppressed_reason = excluded.suppressed_reason;
  get diagnostics v_count = row_count;

  update public.notification_outbox o
     set status = 'skipped', skip_reason = 'suppressed'
   where o.status = 'pending'
     and o.profile_id in (select p.id from public.profiles p where lower(p.email) = lower(btrim(p_email)));
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Yetkiler: her şey yalnızca service_role'a (cron ve webhook sunucu tarafı).
-- ---------------------------------------------------------------------------
revoke execute on function
  public._notification_event_json(public.events),
  public._enqueue_notification(text, uuid, text, jsonb, uuid, uuid, uuid, timestamptz, smallint),
  public._cancel_pending_notifications(uuid, text[], text),
  public._notify_registration_insert(),
  public._notify_registration_update(),
  public._notify_payment_update(),
  public._notify_event_update(),
  public._notify_event_delete(),
  public.enqueue_due_notifications(),
  public.claim_notifications(integer),
  public.finish_notification(uuid, text, text, boolean),
  public.suppress_email_address(text, text)
from public, anon, authenticated;

grant execute on function
  public.enqueue_due_notifications(),
  public.claim_notifications(integer),
  public.finish_notification(uuid, text, text, boolean),
  public.suppress_email_address(text, text)
to service_role;

grant select, insert, update on public.notification_outbox to service_role;
grant select, insert, update on public.notification_preferences to service_role;
