-- ARtWalk.Miami: shared, saved planning data for the Ike site planner (/plan).
--
-- Access model: staff only. A signed-in user can read or write plans only if their auth email is
-- listed in public.staff. Being authenticated is not enough, so open sign-ups cannot reach this data.
-- Still turn OFF public sign-ups in Supabase Auth settings.
--
-- After applying, add staff (run once per person, as the project owner):
--   insert into public.staff (email) values ('person@example.org');

create table if not exists public.staff (
  email      text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

-- RLS on with no policies: the table is unreadable except through is_staff() below.
alter table public.staff enable row level security;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.staff s
    join auth.users u on lower(u.email) = s.email
    where u.id = auth.uid()
  );
$$;

-- Supabase grants new public functions to anon by default, so revoke from anon explicitly.
revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

create or replace function public.plans_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── Plans ─────────────────────────────────────────────────────────────────────

create table if not exists public.plans (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(btrim(name)) between 1 and 120),
  -- Planning assumption for Ike kiosk Wi-Fi reach, in meters (about 100 ft per the Dec 2 Ike call).
  default_range_m  integer not null default 30 check (default_range_m between 5 and 300),
  created_by       uuid default auth.uid() references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.plan_site_ranges (
  plan_id     uuid not null references public.plans(id) on delete cascade,
  site_id     text not null check (site_id ~ '^MIA-IKE-[0-9]{3}[A-Z]$'),
  range_m     integer not null check (range_m between 5 and 300),
  updated_at  timestamptz not null default now(),
  primary key (plan_id, site_id)
);

create table if not exists public.plan_art (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.plans(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  lon         double precision not null check (lon between -180 and 180),
  lat         double precision not null check (lat between -90 and 90),
  notes       text check (notes is null or char_length(notes) <= 2000),
  created_by  uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists plan_art_plan_idx on public.plan_art (plan_id);

drop trigger if exists plans_touch on public.plans;
create trigger plans_touch before update on public.plans
  for each row execute function public.plans_touch_updated_at();

drop trigger if exists plan_site_ranges_touch on public.plan_site_ranges;
create trigger plan_site_ranges_touch before update on public.plan_site_ranges
  for each row execute function public.plans_touch_updated_at();

drop trigger if exists plan_art_touch on public.plan_art;
create trigger plan_art_touch before update on public.plan_art
  for each row execute function public.plans_touch_updated_at();

-- ── Row-level security ───────────────────────────────────────────────────────

alter table public.plans            enable row level security;
alter table public.plan_site_ranges enable row level security;
alter table public.plan_art         enable row level security;

drop policy if exists "staff manage plans" on public.plans;
create policy "staff manage plans" on public.plans
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "staff manage plan_site_ranges" on public.plan_site_ranges;
create policy "staff manage plan_site_ranges" on public.plan_site_ranges
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "staff manage plan_art" on public.plan_art;
create policy "staff manage plan_art" on public.plan_art
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- ── Realtime (so teammates see each other's changes) ─────────────────────────

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['plans', 'plan_site_ranges', 'plan_art'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
