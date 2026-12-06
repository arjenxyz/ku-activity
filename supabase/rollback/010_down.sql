-- Rollback for 010_sponsors_team.sql (DB-02).
-- EMERGENCY USE ONLY, before real data exists: it deletes all sponsors and
-- team members. Run before 009_down.sql and 008_down.sql.

begin;

drop trigger if exists team_applications_audit on public.team_applications;
drop trigger if exists team_openings_audit on public.team_openings;

drop table if exists public.team_members;
drop table if exists public.sponsors;

drop function if exists public._audit_row_change();

commit;
