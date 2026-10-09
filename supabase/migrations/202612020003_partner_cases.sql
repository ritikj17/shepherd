begin;
create table if not exists partner_organizations (
 id text primary key, name text not null, type text not null default 'helpline', region text, contact text, active boolean not null default true);
create table if not exists consent_records (
 id text primary key, user_id text not null, purpose text not null, scope jsonb not null,
 granted_at integer not null, revoked_at integer, version text not null default '1');
create table if not exists partner_referrals (
 id text primary key, reference_code text not null unique, user_id text not null, incident_id text not null,
 organization_id text not null references partner_organizations(id), consent_id text not null references consent_records(id),
 status text not null check(status in ('sent','acknowledged','in_review','closed','declined','revoked')),
 shared_fields jsonb not null, created_at integer not null, updated_at integer not null,
 request_key text not null, fingerprint text not null, delivery text not null,
 attempts integer not null default 0, due_at integer not null, unique(user_id, request_key));
create index if not exists referrals_org_status on partner_referrals(organization_id,status,created_at);
create table if not exists partner_case_events (
 id bigint generated always as identity primary key, referral_id text not null references partner_referrals(id), actor_id text not null,
 event_type text not null, note text, created_at integer not null);
create index if not exists events_case on partner_case_events(referral_id,id);
create table if not exists partner_webhook_events(event_id text primary key, created_at integer not null);

create table if not exists partner_users (
 id uuid primary key default gen_random_uuid(), organization_id text not null references partner_organizations(id),
 auth_user_id uuid not null references auth.users(id) on delete cascade, role text not null check(role in ('admin','case_worker','viewer')),
 active boolean not null default true, unique(organization_id,auth_user_id));
alter table partner_organizations enable row level security;
alter table partner_users enable row level security;
alter table partner_referrals enable row level security;
alter table partner_case_events enable row level security;
alter table consent_records enable row level security;
alter table partner_webhook_events enable row level security;
-- Direct client access would bypass the auditable case API.
revoke all on partner_organizations,partner_users,partner_referrals,partner_case_events,
 consent_records,partner_webhook_events from public,anon,authenticated;
grant select,insert,update,delete on partner_organizations,partner_users,partner_referrals,partner_case_events,
 consent_records,partner_webhook_events to service_role;
grant usage,select on sequence partner_case_events_id_seq to service_role;

create or replace function public.create_shepherd_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 insert into public.profiles(id,display_name) values(new.id,left(new.raw_user_meta_data->>'display_name',255))
 on conflict(id) do nothing;
 return new;
end; $$;
revoke all on function public.create_shepherd_profile() from public,anon,authenticated;
drop trigger if exists shepherd_profile on auth.users;
create trigger shepherd_profile after insert on auth.users for each row execute function public.create_shepherd_profile();
insert into public.profiles(id) select id from auth.users on conflict(id) do nothing;
commit;
