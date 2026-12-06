# Database tests

The database test runner applies every migration to a fresh local PostgreSQL
database, runs the SQL tests, and checks that every public table has RLS
enabled. It also creates local-only Supabase `auth`, `storage`, and role stubs.
Never point it at a hosted project.

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/ems_test npm run test:db
```

The suite includes RLS and RPC tests for registrations, payments, notifications,
two-stage registration approval, and event-staff ownership and delegation. It
runs each SQL test in a transaction and rolls back its fixtures.
