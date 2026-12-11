-- REVIEW BEFORE RUNNING. Run in the Supabase SQL editor (or `supabase db push`).
-- Security model: RLS on every table. Clients can only touch their own layouts.
-- Scores are inserted ONLY by an Edge Function (service role), never by clients.

create table public.house_layouts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  layout jsonb not null check (pg_column_size(layout) < 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.house_layouts enable row level security;

create policy "layouts_select_own" on public.house_layouts
  for select to authenticated using (owner_id = auth.uid());
create policy "layouts_insert_own" on public.house_layouts
  for insert to authenticated with check (owner_id = auth.uid());
create policy "layouts_update_own" on public.house_layouts
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "layouts_delete_own" on public.house_layouts
  for delete to authenticated using (owner_id = auth.uid());

-- max 5 layouts per user
create or replace function public.enforce_layout_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.house_layouts where owner_id = new.owner_id) >= 5 then
    raise exception 'Layout limit reached (5)';
  end if;
  return new;
end $$;

create trigger layouts_limit before insert on public.house_layouts
  for each row execute function public.enforce_layout_limit();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger layouts_touch before update on public.house_layouts
  for each row execute function public.touch_updated_at();

-- profiles (display name used by the leaderboard and co-op)
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24)
);
alter table public.profiles enable row level security;
create policy "profiles_read" on public.profiles for select to authenticated using (true);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (user_id = auth.uid());
create policy "profiles_update_own" on public.profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- scores: readable by logged-in users, NO insert/update/delete policy for clients (Edge Function uses the service role)
create table public.scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  wave int not null check (wave between 1 and 200),
  kills int not null check (kills between 0 and 5000),
  created_at timestamptz not null default now()
);
alter table public.scores enable row level security;
create policy "scores_read" on public.scores for select to authenticated using (true);
create index scores_rank on public.scores (wave desc, kills desc);
