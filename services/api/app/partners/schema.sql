pragma foreign_keys=on;
create table if not exists partner_organizations (
 id text primary key, name text not null, type text not null default 'helpline', region text, contact text, active integer not null default 1);
create table if not exists consent_records (
 id text primary key, user_id text not null, purpose text not null, scope text not null,
 granted_at integer not null, revoked_at integer, version text not null default '1');
create table if not exists partner_referrals (
 id text primary key, reference_code text not null unique, user_id text not null, incident_id text not null,
 organization_id text not null references partner_organizations(id), consent_id text not null references consent_records(id),
 status text not null check(status in ('sent','acknowledged','in_review','closed','declined','revoked')),
 shared_fields text not null, created_at integer not null, updated_at integer not null,
 request_key text not null, fingerprint text not null, delivery text not null,
 attempts integer not null default 0, due_at integer not null, unique(user_id, request_key));
create index if not exists referrals_org_status on partner_referrals(organization_id,status,created_at);
create table if not exists partner_case_events (
 id integer primary key, referral_id text not null references partner_referrals(id), actor_id text not null,
 event_type text not null, note text, created_at integer not null);
create index if not exists events_case on partner_case_events(referral_id,id);
create table if not exists partner_webhook_events(event_id text primary key, created_at integer not null);
