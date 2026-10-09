begin;
drop policy if exists sentinel_relay_select_public on public.sentinel_relay_tokens;
drop policy if exists sentinel_relay_update_public on public.sentinel_relay_tokens;
revoke all on public.sentinel_relay_tokens from public, anon, authenticated;

create or replace function public.get_relay_by_token(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.sentinel_relay_tokens;
begin
  select * into r from public.sentinel_relay_tokens where token = p_token;
  if not found then return null; end if;
  if r.expires_at <= clock_timestamp() or r.status = 'expired' then
    raise sqlstate 'PT410' using message = 'Relay link has expired';
  end if;
  return to_jsonb(r) - 'created_at';
end; $$;

create or replace function public.acknowledge_relay(p_token text, p_name text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.sentinel_relay_tokens;
begin
  if length(trim(p_name)) not between 1 and 255 or p_name is null or length(p_note) > 500 then
    raise sqlstate 'PT422' using message = 'Invalid acknowledgement';
  end if;
  update public.sentinel_relay_tokens set status = 'acknowledged', acknowledged_at = now(),
    acknowledged_by = trim(p_name), relay_notes = trim(p_note)
    where token = p_token and expires_at > clock_timestamp() and status = 'pending' returning * into r;
  if found then
    insert into public.sentinel_timeline_events(incident_id,session_id,event_type,actor,status,title,description)
    values(r.incident_id,r.session_id,'contact_acknowledged','trusted_contact','success','Contact acknowledged','Receipt confirmed.');
  end if;
  return public.get_relay_by_token(p_token);
end; $$;
revoke all on function public.get_relay_by_token(text), public.acknowledge_relay(text,text,text) from public;
grant execute on function public.get_relay_by_token(text), public.acknowledge_relay(text,text,text) to anon, authenticated, service_role;
commit;
