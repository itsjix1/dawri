-- Phase 5: ratings.
-- After a booking is done, its customer can rate the technician once (1–5 stars and an
-- optional comment). The technician's rating_avg / rating_count are recalculated here,
-- in the database, so the app can never write a fake average.
--
--   1. ratings table (one per booking) + RLS + grants
--   2. _recompute_technician_rating() (internal) and rate_booking()
--   3. Customers may read the rating summary of THEIR technician

-- 1. Table -------------------------------------------------------------------------------------
create table public.ratings (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null unique references public.bookings (id) on delete cascade,
  customer_id   uuid not null references public.profiles (id) on delete cascade,
  technician_id uuid not null references public.technician_profiles (id) on delete cascade,
  stars         smallint not null check (stars between 1 and 5),
  comment       text check (comment is null or char_length(comment) <= 500),
  created_at    timestamptz not null default now()
);
create index ratings_technician_idx on public.ratings (technician_id, created_at desc);

alter table public.ratings enable row level security;

create policy "ratings: customers read own" on public.ratings
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "ratings: technicians read about them" on public.ratings
  for select to authenticated using (technician_id = (select auth.uid()));
create policy "ratings: admins read all" on public.ratings
  for select to authenticated using (public.is_admin());

-- Read only: ratings are added by rate_booking().
grant select on public.ratings to authenticated;

-- 2. Functions -----------------------------------------------------------------------------------
create or replace function public._recompute_technician_rating(p_technician_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.technician_profiles tp
  set rating_avg   = s.avg_stars,
      rating_count = s.n
  from (
    select round(avg(stars)::numeric, 1) as avg_stars, count(*)::int as n
    from public.ratings where technician_id = p_technician_id
  ) s
  where tp.id = p_technician_id;
$$;

create or replace function public.rate_booking(p_booking_id uuid, p_stars int, p_comment text default null)
returns public.ratings
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  b   public.bookings;
  r   public.ratings;
begin
  select * into b from public.bookings where id = p_booking_id;
  if not found or b.customer_id is distinct from uid then
    raise exception 'BOOKING_NOT_FOUND' using errcode = '42501';
  end if;
  if b.status <> 'done' or b.technician_id is null then
    raise exception 'NOT_RATEABLE' using errcode = 'P0001';
  end if;
  if p_stars is null or p_stars not between 1 and 5 then
    raise exception 'INVALID_RATING' using errcode = '22023';
  end if;
  if exists (select 1 from public.ratings where booking_id = b.id) then
    raise exception 'ALREADY_RATED' using errcode = 'P0001';
  end if;

  insert into public.ratings (booking_id, customer_id, technician_id, stars, comment)
  values (b.id, uid, b.technician_id, p_stars, nullif(trim(left(p_comment, 500)), ''))
  returning * into r;

  perform public._recompute_technician_rating(b.technician_id);
  return r;
end;
$$;

revoke execute on function public._recompute_technician_rating(uuid) from public, anon, authenticated;
revoke execute on function public.rate_booking(uuid, int, text) from public, anon;
grant execute on function public.rate_booking(uuid, int, text) to authenticated;

-- 3. Customers see their technician's rating (to show it on the booking) -------------------------
create policy "technician_profiles: customers read their technician" on public.technician_profiles
  for select to authenticated using (
    exists (
      select 1 from public.bookings b
      where b.technician_id = technician_profiles.id and b.customer_id = (select auth.uid())
    )
  );

-- The customer's screen reloads live when their rating is saved.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.ratings;
  end if;
end;
$$;
