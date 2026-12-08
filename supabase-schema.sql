-- Run this SQL in Supabase Dashboard > SQL Editor.
-- Each signed-in user can read/insert/delete only their own analysis rows.
-- Do not disable RLS. Do not put secret/service_role keys in GitHub Pages.

create table if not exists public.color_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  season text not null check (season in ('spring', 'summer', 'autumn', 'winter')),
  suggested_season text not null check (suggested_season in ('spring', 'summer', 'autumn', 'winter')),
  skin_r smallint not null check (skin_r between 0 and 255),
  skin_g smallint not null check (skin_g between 0 and 255),
  skin_b smallint not null check (skin_b between 0 and 255),
  lab_l real not null,
  lab_a real not null,
  lab_b real not null,
  undertone_estimate text,
  lightness_estimate text,
  chroma_estimate text,
  notes text,
  method text not null default 'two_cheek_patch_srgb_to_lab_heuristic_v1',
  created_at timestamptz not null default now()
);

alter table public.color_analyses enable row level security;

revoke all on table public.color_analyses from anon, authenticated;
grant select, insert, delete on table public.color_analyses to authenticated;

drop policy if exists "Users can read their own color analyses" on public.color_analyses;
create policy "Users can read their own color analyses"
on public.color_analyses
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own color analyses" on public.color_analyses;
create policy "Users can insert their own color analyses"
on public.color_analyses
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own color analyses" on public.color_analyses;
create policy "Users can delete their own color analyses"
on public.color_analyses
for delete
to authenticated
using ((select auth.uid()) = user_id);

create index if not exists color_analyses_user_created_idx
on public.color_analyses (user_id, created_at desc);
