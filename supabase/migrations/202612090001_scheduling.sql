create schema careline;
revoke all on schema careline from public, anon, authenticated;
create table careline.doctors (
  id integer primary key,
  name text not null,
  specialty text unique not null
);
create table careline.slots (
  id bigint generated always as identity primary key,
  doctor_id integer not null references careline.doctors,
  starts_at timestamptz not null,
  unique (doctor_id, starts_at)
);
create table careline.bookings (
  reference uuid primary key default gen_random_uuid(),
  operation_id uuid unique not null,
  slot_id bigint unique not null references careline.slots
);

create function public.careline_doctors(p_specialty text default null)
returns table (id integer, name text, specialty text) language sql stable security definer set search_path = '' as $$
  select d.* from careline.doctors d
  where p_specialty is null or lower(d.specialty) = lower(trim(p_specialty))
  order by d.name;
$$;

create function public.careline_open_slots(p_doctor integer)
returns table (id bigint, doctor_id integer, starts_at timestamptz) language sql stable security definer set search_path = '' as $$
  select s.* from careline.slots s where s.doctor_id = p_doctor and s.starts_at > now()
  and not exists (select from careline.bookings b where b.slot_id = s.id)
  order by s.starts_at;
$$;

create function public.careline_book(p_slot bigint, p_operation uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved careline.bookings;
begin
  if p_operation is null or p_slot is null then
    raise exception 'Missing booking parameters' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_operation::text, 0));
  select * into saved from careline.bookings where operation_id = p_operation;
  if found then
    if saved.slot_id <> p_slot then
      return jsonb_build_object('status','operation_mismatch');
    end if;
  else
    insert into careline.bookings(slot_id, operation_id)
    select id, p_operation from careline.slots where id = p_slot and starts_at > clock_timestamp()
    on conflict (slot_id) do nothing returning * into saved;
    if not found then
      return jsonb_build_object('status','unavailable');
    end if;
  end if;
  return jsonb_build_object('status','confirmed','reference',saved.reference);
end;
$$;

revoke all on function public.careline_doctors(text), public.careline_open_slots(integer),
  public.careline_book(bigint,uuid) from public, anon, authenticated;
grant execute on function public.careline_doctors(text), public.careline_open_slots(integer),
  public.careline_book(bigint,uuid) to service_role;
