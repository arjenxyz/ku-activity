-- Local development seed (DB-02). NEVER run against production.
--
-- Loads the two demo events from EVENT_CATALOG_SEED (src/lib/events/catalog.ts)
-- and the five demo sponsors from src/lib/sponsors/sponsors-store.ts.
-- No users and no personal data: people's names and contacts in the demo
-- planning data are left blank. `supabase db reset` runs this file after the
-- migrations; with plain psql run it as the database owner after 001-010.
-- Re-running is safe (rows are matched by slug / name).

begin;

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
insert into public.events (
  slug, title, description, location, starts_at, ends_at, capacity, status,
  registration_deadline, registration_prefix, fee_amount, payment_iban, planning
) values
  ('abana-2027', 'Abana 2027',
   'Turizm Fakültesi öğrenci gezisi. Kayıt sonrası check-in QR kodun oluşur; etkinlik günü görevliye gösterirsin.',
   'Abana, Kastamonu', '2027-05-12T09:00:00+03:00', '2027-05-14T18:00:00+03:00', 120, 'registration_open',
   '2027-05-01T23:59:59+03:00', 'ABN-2027', 850, 'TR33 0006 1005 1978 6457 8413 26',
   '{"pricing": {"feeAmount": 850, "currency": "TRY", "feeNotes": "Katılım ücreti kayıt onayından sonra 7 gün içinde yatırılır.", "includes": ["Gidiş-dönüş otobüs", "2 gece konaklama", "Kahvaltı ve öğle yemeği", "Rehberli kültür gezisi"], "paymentIban": "TR33 0006 1005 1978 6457 8413 26", "cashPaymentEnabled": true, "cashContactName": "Lojistik sorumlusu", "cashContactNote": "Kampüs buluşmasında elden teslim"}, "transport": {"provided": true, "mode": "Otobüs", "departurePlace": "Kastamonu Üniversitesi Kuzey Kampüs", "arrivalPlace": "Abana Merkez", "durationText": "Yaklaşık 3 saat 30 dk", "feeAmount": 0, "feeBearer": "organizer", "notes": "Kalkış 08:00. Bagaj için orta boy valiz yeterlidir."}, "accommodation": {"provided": true, "placeName": "Abana Öğrenci Kampı / pansiyon", "nights": 2, "roomInfo": "4 kişilik odalar, havlu ve sabun sağlanır", "feeBearer": "organizer", "checkInText": "12 Mayıs 16:00", "checkOutText": "14 Mayıs 11:00", "notes": "Konaklama organizasyon tarafından karşılanır."}, "meals": [{"dayIndex": 0, "slot": "lunch", "providedBy": "organizer", "menu": "Paket öğle yemeği (yolda)", "notes": ""}, {"dayIndex": 0, "slot": "dinner", "providedBy": "participant", "menu": "Serbest — sahil restoranları", "notes": "Kendi ödemeniz"}, {"dayIndex": 1, "slot": "breakfast", "providedBy": "organizer", "menu": "Açık büfe kahvaltı", "notes": ""}, {"dayIndex": 1, "slot": "lunch", "providedBy": "organizer", "menu": "Balık + salata menüsü", "notes": ""}, {"dayIndex": 1, "slot": "dinner", "providedBy": "shared", "menu": "Ortak sofra / mangal", "notes": "Malzeme sponsor desteği"}, {"dayIndex": 2, "slot": "breakfast", "providedBy": "organizer", "menu": "Açık büfe kahvaltı", "notes": ""}, {"dayIndex": 2, "slot": "lunch", "providedBy": "organizer", "menu": "Dönüş paketi", "notes": ""}], "team": {"projectAdvisor": {"name": "", "title": "Proje danışmanı", "contact": ""}, "organizers": [{"name": "", "role": "Öğrenci koordinatörü"}, {"name": "", "role": "Lojistik sorumlusu"}], "emergencyContact": ""}, "sponsors": [{"name": "Turizm Fakültesi Öğrenci Kulübü", "contribution": "Organizasyon desteği", "url": ""}, {"name": "Yerel işletme sponsoru", "contribution": "Ara öğün ikramı", "url": ""}], "requirements": {"documents": ["Öğrenci kimliği", "Veli izin formu (18 yaş altı)"], "equipment": "Rahat yürüyüş ayakkabısı, yağmurluk, kişisel ilaçlar", "dressCode": "Gündüz gezileri için rahat kıyafet", "otherNotes": "Alkol taşınması yasaktır. Check-in QR kodunu yanınızda bulundurun."}, "meetingPoint": "Kuzey Kampüs otobüs durağının önü, 07:45"}'::jsonb),
  ('tanisma-2026', 'Turizm Fakültesi Tanışma',
   'Yeni dönem tanışma etkinliği. Tek günlük program; kayıt sonrası QR ile yoklama alınır.',
   'Kastamonu Üniversitesi', '2026-10-18T13:00:00+03:00', '2026-10-18T17:00:00+03:00', 200, 'published',
   '2026-10-17T23:59:59+03:00', 'TNS-2026', 0, null,
   '{"pricing": {"feeAmount": null, "currency": "TRY", "feeNotes": "Ücretsiz kampüs etkinliği", "includes": ["İkram", "Atölye malzemeleri"], "paymentIban": "", "cashPaymentEnabled": false, "cashContactName": "", "cashContactNote": ""}, "transport": {"provided": false, "mode": "", "departurePlace": "", "arrivalPlace": "", "durationText": "", "feeAmount": null, "feeBearer": "none", "notes": ""}, "accommodation": {"provided": false, "placeName": "", "nights": null, "roomInfo": "", "feeBearer": "none", "checkInText": "", "checkOutText": "", "notes": ""}, "meals": [{"dayIndex": 0, "slot": "snack", "providedBy": "organizer", "menu": "Çay / kahve ve küçük ikram", "notes": ""}], "team": {"projectAdvisor": {"name": "Fakülte Dekanlığı", "title": "Destek", "contact": ""}, "organizers": [{"name": "Öğrenci Konseyi", "role": "Organizasyon"}], "emergencyContact": ""}, "sponsors": [], "requirements": {"documents": [], "equipment": "", "dressCode": "", "otherNotes": ""}, "meetingPoint": "Fakülte konferans salonu girişi"}'::jsonb)
on conflict (slug) do nothing;

insert into public.event_days (event_id, title, day_date, sort_order)
select e.id, d.title, d.day_date::date, d.sort_order
  from (values
    ('abana-2027', 'Gün 1', '2027-05-12', 0),
    ('abana-2027', 'Gün 2', '2027-05-13', 1),
    ('abana-2027', 'Gün 3', '2027-05-14', 2),
    ('tanisma-2026', 'Etkinlik günü', '2026-10-18', 0)
  ) as d(slug, title, day_date, sort_order)
  join public.events e on e.slug = d.slug
on conflict (event_id, day_date) do nothing;

insert into public.event_activities (event_id, event_day_id, title, starts_at_label, sort_order)
select e.id, d.id, a.title, a.starts_at_label, a.sort_order
  from (values
    ('abana-2027', '2027-05-12', 'Kalkış ve yol', '08:00', 0),
    ('abana-2027', '2027-05-12', 'Sahil yürüyüşü', '15:00', 1),
    ('abana-2027', '2027-05-13', 'Kültür gezisi', '10:00', 2),
    ('abana-2027', '2027-05-14', 'Dönüş', '14:00', 3),
    ('tanisma-2026', '2026-10-18', 'Açılış ve tanışma', '13:00', 0),
    ('tanisma-2026', '2026-10-18', 'Atölye', '15:00', 1)
  ) as a(slug, day_date, title, starts_at_label, sort_order)
  join public.events e on e.slug = a.slug
  join public.event_days d on d.event_id = e.id and d.day_date = a.day_date::date
 where not exists (select 1 from public.event_activities x where x.event_id = e.id and x.title = a.title);

insert into public.event_check_cards (event_id, name, sort_order)
select e.id, c.name, c.sort_order
  from (values
    ('abana-2027', 'Otobüs bineceği', 0),
    ('abana-2027', 'Konaklama giriş', 1),
    ('abana-2027', 'Etkinlik alan giriş', 2),
    ('tanisma-2026', 'Giriş', 0)
  ) as c(slug, name, sort_order)
  join public.events e on e.slug = c.slug
 where not exists (select 1 from public.event_check_cards x where x.event_id = e.id and x.sort_order = c.sort_order);

-- ---------------------------------------------------------------------------
-- Sponsors
-- ---------------------------------------------------------------------------
insert into public.sponsors (name, url, logo_url, blurb, about, sort_order, active)
select s.name, s.url, s.logo_url, s.blurb, s.about, s.sort_order, true
  from (values
    ('Abana Seyahat', 'https://example.com/abana-seyahat', '/sponsors/abana-seyahat.svg', 'Ulaşım sponsoru',
     'Etkinlik günü otobüs ve transfer organizasyonunu destekler. Rota ve saat bilgisini ekiple paylaşır.', 0),
    ('Abana Belediyesi', 'https://example.com/abana-belediyesi', '/sponsors/abana-belediyesi.svg', 'Yerel destek',
     'Yerel izinler, alan kullanımı ve tanıtım konularında öğrenci etkinliklerine destek verir.', 1),
    ('Kastamonu Turizm', 'https://example.com/kastamonu-turizm', '/sponsors/kastamonu-turizm.svg', 'Konaklama desteği',
     'Konaklama ve turizm bilgilendirmesiyle gezi planlamasına katkı sağlar.', 2),
    ('Karadeniz Lojistik', 'https://example.com/karadeniz-lojistik', '/sponsors/karadeniz-lojistik.svg', 'Lojistik',
     'Malzeme taşıma ve saha lojistiği için operasyonel destek sunar.', 3),
    ('Sahil Cafe', 'https://example.com/sahil-cafe', '/sponsors/sahil-cafe.svg', 'İkram',
     'Ara öğün ve ikram desteğiyle katılımcı deneyimini güçlendirir.', 4)
  ) as s(name, url, logo_url, blurb, about, sort_order)
 where not exists (select 1 from public.sponsors x where x.name = s.name);

commit;
