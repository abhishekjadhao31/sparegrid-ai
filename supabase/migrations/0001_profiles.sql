create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  organization_type text not null check (organization_type in ('factory','dealer','workshop'))
);
alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;
create policy read_own_profile on public.profiles for select to authenticated using ((select auth.uid()) = id);
