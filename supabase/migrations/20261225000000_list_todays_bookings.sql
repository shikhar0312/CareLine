create function public.list_todays_bookings()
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
            bookings.area_or_village, bookings.city, bookings.source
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
