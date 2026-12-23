create table public.bookings (
    booking_date date not null,
    token integer not null check (token > 0),
    patient_name text not null check (patient_name ~ '[^[:space:]]'),
    house_or_street text not null check (house_or_street ~ '[^[:space:]]'),
    area_or_village text not null check (area_or_village ~ '[^[:space:]]'),
    city text not null check (city ~ '[^[:space:]]'),
    source text not null check (source in ('voice', 'dashboard')),
    created_at timestamptz not null,
    primary key (booking_date, token)
);

create table public.staff (
    email text primary key check (
        email <> '' and email = lower(email) and email !~ '[[:space:]]'
    )
);

alter table public.bookings enable row level security;
alter table public.staff enable row level security;

revoke all on table public.bookings, public.staff from public, anon, authenticated, service_role;
grant select, insert on table public.bookings to service_role;
grant select on table public.staff to service_role;

create function public.create_booking(
    p_patient_name text,
    p_house_or_street text,
    p_area_or_village text,
    p_city text,
    p_source text
)
returns public.bookings
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
    booking_time timestamptz := pg_catalog.clock_timestamp();
    local_date date := (booking_time at time zone 'Asia/Kolkata')::date;
    saved_booking public.bookings;
begin
    -- The first key reserves a namespace for CareLine's daily queue locks.
    perform pg_catalog.pg_advisory_xact_lock(434152, local_date - date '2000-01-01');

    insert into public.bookings (
        booking_date, token, patient_name, house_or_street, area_or_village, city, source, created_at
    )
    select local_date, coalesce(max(existing.token), 0) + 1,
        p_patient_name, p_house_or_street, p_area_or_village, p_city, p_source, booking_time
    from public.bookings as existing
    where existing.booking_date = local_date
    returning * into saved_booking;

    return saved_booking;
end;
$$;

revoke all on function public.create_booking(text, text, text, text, text)
    from public, anon, authenticated, service_role;
grant execute on function public.create_booking(text, text, text, text, text) to service_role;
