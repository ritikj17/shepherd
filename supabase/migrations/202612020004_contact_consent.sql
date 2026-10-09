begin;
alter table public.trusted_contacts add column if not exists recipient_verified boolean not null default false;
alter table public.trusted_contacts add column if not exists invitation_hash text;
alter table public.trusted_contacts add column if not exists invitation_expires timestamptz;
create unique index if not exists trusted_contacts_invitation on public.trusted_contacts(invitation_hash);
-- Recipient consent is managed by the server after a token-bearing confirmation.
revoke insert,update on public.trusted_contacts from anon,authenticated;
commit;
