-- ARtWalk.Miami: artist and gallery registry, plus submissions to open calls (e.g. the 2027 ARtWalk call).
--
-- Privacy model: these tables hold contact details, so NO public access at all. The public form writes through
-- the Next.js API route using the service-role key (which bypasses RLS). Only staff (public.staff, migration 003)
-- can read or edit rows with a normal login. Requires migration 003 (is_staff, plans_touch_updated_at).

create table if not exists public.registrants (
  id                 uuid primary key default gen_random_uuid(),
  kind               text not null check (kind in ('artist', 'gallery', 'collective')),
  name               text not null check (char_length(btrim(name)) between 1 and 120),
  contact_name       text check (contact_name is null or char_length(contact_name) <= 120),
  email              text not null check (char_length(email) between 5 and 254 and email like '%_@_%._%'),
  email_key          text generated always as (lower(btrim(email))) stored,
  phone              text check (phone is null or char_length(phone) <= 40),
  neighborhood       text check (neighborhood is null or char_length(neighborhood) <= 120),
  links              text[] not null default '{}' check (cardinality(links) <= 5),
  languages          text[] not null default '{}' check (cardinality(languages) <= 6),
  bio                text check (bio is null or char_length(bio) <= 1000),
  mediums            text[] not null default '{}' check (cardinality(mediums) <= 12),
  -- [{ "name": "...", "type": "gallery|nonprofit|collective|school|other" }]
  affiliations       jsonb not null default '[]'
                       check (jsonb_typeof(affiliations) = 'array' and jsonb_array_length(affiliations) <= 8),
  causes             text[] not null default '{}' check (cardinality(causes) <= 16),
  causes_other       text check (causes_other is null or char_length(causes_other) <= 300),
  nonprofits_interest text check (nonprofits_interest is null or char_length(nonprofits_interest) <= 600),
  -- true when they agreed to stay in the registry for future calls and nonprofit/cause introductions
  registry_opt_in    boolean not null default false,
  source             text check (source is null or source ~ '^[a-z0-9-]{1,30}$'),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (email_key)
);

create table if not exists public.program_submissions (
  id                uuid primary key default gen_random_uuid(),
  registrant_id     uuid not null references public.registrants(id) on delete cascade,
  program           text not null check (program ~ '^[a-z0-9-]{1,40}$'),
  work_title        text check (work_title is null or char_length(work_title) <= 160),
  work_description  text not null check (char_length(btrim(work_description)) between 1 and 1500),
  -- storage paths inside the private "submission-images" bucket
  image_paths       text[] not null default '{}' check (cardinality(image_paths) <= 3),
  rights_confirmed  boolean not null check (rights_confirmed),
  contact_ok        boolean not null check (contact_ok),
  accepted_terms_at timestamptz not null default now(),
  status            text not null default 'new'
                      check (status in ('new', 'reviewing', 'shortlisted', 'selected', 'declined', 'withdrawn')),
  staff_notes       text check (staff_notes is null or char_length(staff_notes) <= 4000),
  ip_hash           text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  -- re-submitting updates the same row instead of creating duplicates
  unique (registrant_id, program)
);

create index if not exists program_submissions_program_idx on public.program_submissions (program, created_at desc);
create index if not exists program_submissions_ip_idx on public.program_submissions (ip_hash, created_at);

drop trigger if exists registrants_touch on public.registrants;
create trigger registrants_touch before update on public.registrants
  for each row execute function public.plans_touch_updated_at();

drop trigger if exists program_submissions_touch on public.program_submissions;
create trigger program_submissions_touch before update on public.program_submissions
  for each row execute function public.plans_touch_updated_at();

alter table public.registrants         enable row level security;
alter table public.program_submissions enable row level security;

drop policy if exists "staff manage registrants" on public.registrants;
create policy "staff manage registrants" on public.registrants
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "staff manage program_submissions" on public.program_submissions;
create policy "staff manage program_submissions" on public.program_submissions
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Private bucket for portfolio images (uploaded through short-lived signed URLs issued by the API route).
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'submission-images', 'submission-images', false, 8388608,
      array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
    )
    on conflict (id) do nothing;
  end if;
end $$;
