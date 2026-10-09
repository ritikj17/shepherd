begin;
create or replace function public.start_sentinel_session(p_user uuid, p_data jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare r public.sentinel_sessions;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  update public.sentinel_sessions set status='completed' where user_id=p_user and status in ('active','paused');
  insert into public.sentinel_sessions(user_id,incident_id,destination_name,destination_lat,destination_lng,
    start_lat,start_lng,expected_arrival,travel_mode,trusted_contact_ids,share_location,verification_timeout_seconds,
    deviation_threshold_meters,is_demo)
  select p_user,d.incident_id,d.destination_name,d.destination_lat,d.destination_lng,d.start_lat,d.start_lng,
    d.expected_arrival,d.travel_mode,d.trusted_contact_ids,d.share_location,d.verification_timeout_seconds,
    d.deviation_threshold_meters,d.is_demo
    from jsonb_populate_record(null::public.sentinel_sessions,p_data) d returning * into r;
  return to_jsonb(r);
end; $$;
revoke all on function public.start_sentinel_session(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.start_sentinel_session(uuid,jsonb) to service_role;

create or replace function public.sentinel_location_snapshot() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.sentinel_sessions set last_location = to_jsonb(new) - 'user_id' - 'id' - 'created_at'
    where id=new.session_id and user_id=new.user_id;
  if not found then raise exception 'Session unavailable'; end if;
  return new;
end; $$;
drop trigger if exists snapshot_location on public.sentinel_locations;
create trigger snapshot_location after insert on public.sentinel_locations for each row
execute function public.sentinel_location_snapshot();
-- All Sentinel writes use the API so ownership checks also cover referenced incidents and contacts.
revoke insert, update, delete on public.sentinel_sessions, public.sentinel_locations,
  public.sentinel_verifications from anon, authenticated;
commit;
