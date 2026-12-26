alter table public.bookings
    drop constraint bookings_source_check,
    add constraint bookings_source_check check (source in ('online', 'voice', 'dashboard')),
    add column request_id uuid unique;

create function public.create_booking(
    p_patient_name text,
    p_house_or_street text,
    p_area_or_village text,
    p_city text,
    p_source text,
    p_request_id uuid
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
    if p_request_id is not null then
        -- A retry can arrive after midnight, so lock its request ID before the date lock.
        perform pg_catalog.pg_advisory_xact_lock(434153, pg_catalog.hashtext(p_request_id::text));
        select * into saved_booking from public.bookings where request_id = p_request_id;

        if found then
            if (saved_booking.patient_name, saved_booking.house_or_street,
                saved_booking.area_or_village, saved_booking.city, saved_booking.source)
                is distinct from
                (p_patient_name, p_house_or_street, p_area_or_village, p_city, p_source) then
                raise unique_violation using message = 'Booking request ID already used';
            end if;
            return saved_booking;
        end if;
    end if;

    perform pg_catalog.pg_advisory_xact_lock(434152, local_date - date '2000-01-01');

    insert into public.bookings (
        booking_date, token, patient_name, house_or_street, area_or_village, city,
        source, created_at, request_id
    )
    select local_date, coalesce(max(existing.token), 0) + 1,
        p_patient_name, p_house_or_street, p_area_or_village, p_city,
        p_source, booking_time, p_request_id
    from public.bookings as existing
    where existing.booking_date = local_date
    returning * into saved_booking;

    return saved_booking;
end;
$$;

-- Keep the established staff and voice RPC signature.
create or replace function public.create_booking(
    p_patient_name text,
    p_house_or_street text,
    p_area_or_village text,
    p_city text,
    p_source text
)
returns public.bookings
language sql
volatile
security invoker
set search_path = ''
as $$
    select * from public.create_booking(
        p_patient_name, p_house_or_street, p_area_or_village, p_city, p_source, null::uuid
    );
$$;

revoke all on function public.create_booking(text, text, text, text, text, uuid)
    from public, anon, authenticated, service_role;
grant execute on function public.create_booking(text, text, text, text, text, uuid)
    to service_role;

create or replace function public.list_todays_bookings()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
    with today as (
        select (pg_catalog.statement_timestamp() at time zone 'Asia/Kolkata')::date
            as booking_date
    ),
    queue as (
        select bookings.token, bookings.patient_name, bookings.house_or_street,
            bookings.area_or_village, bookings.city, bookings.source, bookings.created_at
        from public.bookings
        join today using (booking_date)
    )
    select pg_catalog.jsonb_build_object(
        'booking_date', today.booking_date,
        'bookings', coalesce(
            (select pg_catalog.jsonb_agg(queue order by queue.token) from queue),
            '[]'::jsonb
        )
    )
    from today;
$$;

revoke all on function public.list_todays_bookings()
    from public, anon, authenticated, service_role;
grant execute on function public.list_todays_bookings() to service_role;

notify pgrst, 'reload schema';
