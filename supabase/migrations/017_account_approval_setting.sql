-- 017: Hesap onayını tek sisteme indir ve bir ayarla aç/kapat.
--
-- Canlı veritabanında iki onay sistemi üst üste uygulanmıştı:
--   * registration_status + approval_code ("KU-" önekli kod, approve_pending_registration)
--   * approval_status + account_approval_tokens (QR/kod ile admin onayı, 012_account_approval)
-- İkisi birbirinden habersiz olduğu için bekleyen bir hesabı QR ile onaylamak
-- profiles_pending_inactive_check kısıtına takılıyordu.
--
-- Bundan sonra tek kaynak approval_status'tür. registration_status yalnızca
-- uyumluluk için tutulur (bazı yardımcı fonksiyonlar hâlâ okuyor) ve bir tetikleyici
-- onu approval_status ile eşitler. "KU-" kodları ve onları kullanan fonksiyon kaldırılır.
--
-- app_settings.account_approval_required:
--   true  -> yeni kayıtlar e-posta doğrulamasından sonra admin onayı bekler (pasif)
--   false -> e-postasını doğrulayan öğrenci hemen aktif olur
-- Bu migration idempotent: tekrar çalıştırılabilir, eksik nesneler varsa ekler.

-- ---------------------------------------------------------------------------
-- 1. Kolonlar ve kısıtlar
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists approval_status text not null default 'approved';
alter table public.profiles
  add column if not exists registration_status text not null default 'approved';

alter table public.profiles drop constraint if exists profiles_approval_status_check;
alter table public.profiles
  add constraint profiles_approval_status_check
  check (approval_status in ('pending', 'approved'));

alter table public.profiles drop constraint if exists profiles_registration_status_check;
alter table public.profiles
  add constraint profiles_registration_status_check
  check (registration_status in ('pending', 'approved'));

-- Eşitleme sırasında geçici olarak tutarsız satır kalmasın diye eski kısıtı
-- kaldırıp veri düzeltildikten sonra yeniden ekliyoruz.
alter table public.profiles drop constraint if exists profiles_pending_inactive_check;

-- ---------------------------------------------------------------------------
-- 2. Ayar
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value)
values ('account_approval_required', 'true')
on conflict (key) do nothing;

create or replace function public.account_approval_required()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case when jsonb_typeof(s.value) = 'boolean' then (s.value #>> '{}')::boolean end
       from public.app_settings s where s.key = 'account_approval_required'),
    true)
$$;

revoke all on function public.account_approval_required() from public, anon, authenticated;
grant execute on function public.account_approval_required() to service_role;

-- ---------------------------------------------------------------------------
-- 3. Eski "KU-" kod sistemini kaldır
-- ---------------------------------------------------------------------------
drop function if exists public.approve_pending_registration(text, uuid, public.app_role);
drop function if exists public.approve_pending_registration(text, uuid);
drop index if exists public.profiles_approval_code_unique_idx;
alter table public.profiles drop column if exists approval_code;

-- ---------------------------------------------------------------------------
-- 4. registration_status'u approval_status'e bağla
-- ---------------------------------------------------------------------------
create or replace function public.profiles_sync_approval()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.registration_status := new.approval_status;
  return new;
end;
$$;

revoke all on function public.profiles_sync_approval() from public, anon, authenticated;

drop trigger if exists profiles_sync_approval on public.profiles;
create trigger profiles_sync_approval
  before insert or update on public.profiles
  for each row execute function public.profiles_sync_approval();

-- ---------------------------------------------------------------------------
-- 5. Yeni kullanıcı tetikleyicisi ayarı okur
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_consent text := nullif(btrim(v_meta->>'kvkk_consent_version'), '');
  v_pending boolean := public.account_approval_required();
begin
  -- Herkese açık kayıt her zaman öğrenci olur; rol/durum metadatasına güvenilmez.
  insert into public.profiles (
    id, email, full_name, student_no, department, class_year, phone,
    role, approval_status, is_active, kvkk_consent_version, kvkk_consent_at
  )
  values (
    new.id,
    new.email,
    coalesce(nullif(btrim(v_meta->>'full_name'), ''), new.email),
    nullif(btrim(v_meta->>'student_no'), ''),
    nullif(btrim(v_meta->>'department'), ''),
    nullif(btrim(v_meta->>'class_year'), ''),
    nullif(btrim(v_meta->>'phone'), ''),
    'student',
    case when v_pending then 'pending' else 'approved' end,
    not v_pending,
    v_consent,
    case when v_consent is not null then now() end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Mevcut veriyi düzelt
-- ---------------------------------------------------------------------------
-- Eski sistemde bekleyen ama yenisinde bilinmeyen hesaplar da bekleyen sayılsın.
update public.profiles
   set approval_status = 'pending'
 where registration_status = 'pending'
   and approval_status = 'approved'
   and is_active = false;

-- Onay kapalıysa bekleyen öğrenciler hemen açılır. Admin/görevli hesaplarına dokunulmaz.
do $$
begin
  if not public.account_approval_required() then
    update public.profiles
       set approval_status = 'approved',
           is_active = true
     where approval_status = 'pending'
       and role = 'student';

    if to_regclass('public.account_approval_tokens') is not null then
      execute 'delete from public.account_approval_tokens t
                using public.profiles p
               where p.id = t.profile_id and p.approval_status = ''approved''';
    end if;
  end if;
end;
$$;

-- Tetikleyici her satırda registration_status'u eşitler.
update public.profiles
   set registration_status = approval_status
 where registration_status is distinct from approval_status;

alter table public.profiles
  add constraint profiles_pending_inactive_check
  check (approval_status = 'approved' or is_active = false);
