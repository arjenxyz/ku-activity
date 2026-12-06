# Data layer (`src/lib/data/`)

Conventions every Wave C task follows.

- Route handlers: `const auth = await requireRole([...]); if (!auth.ok) return auth.response; const db = await getDb();` then call a domain module. No business logic in components.
- Domain modules live in `src/lib/data/<domain>.ts`, take `db: Db` as first argument and return plain UI-shaped objects, not raw rows. Expected failures are not thrown: return `{ ok: false, code }` or let the RPC error reach `dataErrorResponse`.
- Errors: `return dataErrorResponse(error, 'Türkçe yedek mesaj')`. Body is `{ error, code? }`; raw database messages never reach the client; unknown errors are logged and become 500. Texts live in `src/lib/i18n/error-messages.ts` (add new codes there, tr + en); clients show them with `userErrorMessage(payload)`.
- Never send mail from the data layer: migration 011 triggers on `event_registrations`, `payments` and `events` queue e-mails. Seed or bulk writes run inside an RPC/script with `set local notifications.suppress = 'on'` (honoured from migration 012).
- Multi-row writes always go through an RPC; never write two tables from TypeScript.
- Service role (`createAdminClient`) is not used in Wave C unless a spec explicitly allows it.
- IDs in URLs: accept UUID or slug for events (`getEventByIdOrSlug`). Read events only through `events-read.ts`.
- Legacy cookie demo sessions have no Supabase user. Detect them with `isLegacyDemo(user)` (`user.userId` starts with `demo-`), never with `user.demo`: real seeded demo accounts (SEC-02) have `demo === true` and must work. Data-changing handlers return `demoForbidden()` for legacy demo sessions; reads return what RLS allows an anonymous user.
- Dates: `event_days.day_date` is an Istanbul calendar date (`dateIso = '<day_date>T00:00:00+03:00'`). Format with `formatTrDateIstanbul`, never by slicing a UTC ISO string or relying on the server time zone.
- Event `status` from the database may be `draft` or `archived` (admins only); use `EventStatus` / `EVENT_STATUS_LABELS`.
- Old in-memory stores stay until CLEAN-01 deletes them; do not import them from new code.
