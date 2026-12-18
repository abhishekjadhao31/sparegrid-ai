create extension if not exists pg_trgm;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

alter table public.profiles
  alter column organization_type drop not null,
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now(),
  add constraint profile_name check (length(trim(display_name)) between 1 and 100) not valid;

create table public.organizations (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 120),
 kind text not null check(kind in ('factory','dealer','workshop')),
 is_demo boolean not null default false,
 unique(id,is_demo)
);
create table public.memberships (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 user_id uuid not null references public.profiles on delete cascade,
 role text not null check(role in ('owner','member')),
 unique(organization_id,user_id)
);
create index on public.memberships(user_id,organization_id);

create table public.locations (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 name text not null check(trim(name)<>''),
 latitude numeric check(latitude between -90 and 90),
 longitude numeric check(longitude between -180 and 180),
 check((latitude is null)=(longitude is null)),
 unique(organization_id,name), unique(organization_id,id)
);
create table public.part_categories (
 id uuid primary key default gen_random_uuid(),
 name text not null unique check(trim(name)<>'')
);
create table public.parts (
 id uuid primary key default gen_random_uuid(),
 category_id uuid not null references public.part_categories,
 code text not null unique check(trim(code)<>''),
 name text not null check(trim(name)<>''),
 specifications jsonb not null default '{}' check(jsonb_typeof(specifications)='object'),
 is_demo boolean not null default false,
 unique(id,is_demo)
);
create index on public.parts(category_id);
create index on public.parts using gin(name gin_trgm_ops);
create index on public.parts using gin(code gin_trgm_ops);
create table public.part_aliases (
 id uuid primary key default gen_random_uuid(),
 part_id uuid not null references public.parts,
 alias text not null check(trim(alias)<>''),
 unique(part_id,alias)
);
create index on public.part_aliases using gin(alias gin_trgm_ops);

create table public.compatibility_rules (
 id uuid primary key default gen_random_uuid(),
 category_id uuid not null references public.part_categories,
 name text not null check(trim(name)<>''),
 criteria jsonb not null check(jsonb_typeof(criteria)='object' and criteria <> '{}'),
 unique(category_id,name)
);
create table public.compatibility_mappings (
 id uuid primary key default gen_random_uuid(),
 part_id uuid not null references public.parts,
 candidate_id uuid not null references public.parts,
 rule_id uuid not null references public.compatibility_rules,
 evidence text not null check(trim(evidence)<>''),
 check(part_id<>candidate_id), unique(part_id,candidate_id,rule_id)
);
create index on public.compatibility_mappings(candidate_id);
create index on public.compatibility_mappings(rule_id);

create table public.inventory (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 location_id uuid not null,
 part_id uuid not null,
 is_demo boolean not null default false,
 condition text not null check(condition in ('new','used','refurbished')),
 price numeric(14,2) not null check(price>=0 and price <> 'NaN'),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 on_hand integer not null check(on_hand>=0),
 reserved integer not null default 0 check(reserved between 0 and on_hand),
 last_confirmed_at timestamptz,
 foreign key(organization_id,is_demo) references public.organizations(id,is_demo),
 foreign key(part_id,is_demo) references public.parts(id,is_demo),
 foreign key(organization_id,location_id) references public.locations(organization_id,id),
 unique(location_id,part_id,condition), unique(organization_id,id,part_id)
);
create index on public.inventory(part_id);
create table public.breakdowns (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 location_id uuid not null,
 description text not null check(trim(description)<>''),
 resolved_at timestamptz,
 foreign key(organization_id,location_id) references public.locations(organization_id,id),
 unique(organization_id,id)
);
create table public.part_requests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 breakdown_id uuid,
 part_id uuid not null references public.parts,
 quantity integer not null check(quantity>0),
 status text not null default 'open' check(status in ('open','closed','cancelled')),
 foreign key(organization_id,breakdown_id) references public.breakdowns(organization_id,id),
 unique(organization_id,id,part_id)
);
create index on public.part_requests(part_id);
create table public.reservations (
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null,
 supplier_id uuid not null,
 request_id uuid not null,
 inventory_id uuid not null,
 part_id uuid not null,
 quantity integer not null check(quantity>0),
 status text not null default 'held' check(status in ('held','released','fulfilled')),
 foreign key(requester_id,request_id,part_id) references public.part_requests(organization_id,id,part_id),
 foreign key(supplier_id,inventory_id,part_id) references public.inventory(organization_id,id,part_id),
 unique(request_id,inventory_id)
);
create index on public.reservations(requester_id);
create index on public.reservations(supplier_id,inventory_id);
create table public.notifications (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 user_id uuid not null,
 message text not null check(trim(message)<>''),
 read_at timestamptz,
 foreign key(organization_id,user_id) references public.memberships(organization_id,user_id) on delete cascade
);
create index on public.notifications(user_id,organization_id);
create table public.audit_logs (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 actor_id uuid references public.profiles on delete set null,
 event text not null check(trim(event)<>''),
 details jsonb not null default '{}' check(jsonb_typeof(details)='object')
);

create function private.touch_row() returns trigger language plpgsql set search_path='' as $$
begin
 new.updated_at := now();
 return new;
end $$;

-- Start closed even on projects with automatic public schema grants.
do $$
declare t text;
begin
 foreach t in array array['profiles','organizations','memberships','locations','part_categories','parts','part_aliases','compatibility_rules','compatibility_mappings','inventory','breakdowns','part_requests','reservations','notifications','audit_logs'] loop
  if t <> 'profiles' then
   execute format('alter table public.%I add created_at timestamptz not null default now(), add updated_at timestamptz not null default now()',t);
  end if;
  execute format('create trigger touch before update on public.%I for each row execute function private.touch_row()',t);
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format($policy$create policy permanent_accounts on public.%I as restrictive for all to authenticated
    using (not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))$policy$, t);
  execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;
create index on public.audit_logs(organization_id,created_at desc);
create index on public.audit_logs(actor_id);
create index on public.part_requests(organization_id,status);
create index on public.breakdowns(organization_id,location_id);

create policy self_memberships on public.memberships for select to authenticated using(user_id=(select auth.uid()));
create function private.belongs(org uuid, owner_only boolean default false) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select from public.memberships where organization_id=org and user_id=(select auth.uid()) and (not owner_only or role='owner'))
$$;
create policy own_org on public.organizations for select to authenticated using(private.belongs(id));
create policy tenant on public.locations for select to authenticated using(private.belongs(organization_id));
create policy tenant on public.inventory for select to authenticated using(private.belongs(organization_id));
create policy tenant on public.breakdowns for select to authenticated using(private.belongs(organization_id));
create policy tenant on public.part_requests for select to authenticated using(private.belongs(organization_id));
create policy parties on public.reservations for select to authenticated using(private.belongs(requester_id) or private.belongs(supplier_id));
create policy recipient on public.notifications for select to authenticated using(user_id=(select auth.uid()) and private.belongs(organization_id));
create policy owners on public.audit_logs for select to authenticated using(private.belongs(organization_id,true));
create policy catalogue on public.parts for select to authenticated using(true);
create policy catalogue on public.part_categories for select to authenticated using(true);
create policy catalogue on public.part_aliases for select to authenticated using(true);
create policy catalogue on public.compatibility_rules for select to authenticated using(true);
create policy catalogue on public.compatibility_mappings for select to authenticated using(true);

-- Single initial organization per account. Subsequent memberships require trusted provisioning.
create function private.onboard(person text, company text, category text) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); org uuid;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Authentication required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 if exists(select from public.memberships where user_id=uid) then raise exception 'Already onboarded'; end if;
 insert into public.profiles(id,display_name) values(uid,trim(person)) on conflict(id) do nothing;
 insert into public.organizations(name,kind) values(trim(company),category) returning id into org;
 insert into public.memberships(organization_id,user_id,role) values(org,uid,'owner');
 insert into public.audit_logs(organization_id,actor_id,event) values(org,uid,'organization.created');
 return org;
end $$;
create function public.onboard(person text, company text, category text) returns uuid
language sql security invoker set search_path='' as $$
 select private.onboard(person,company,category)
$$;
revoke all on function private.onboard(text,text,text),public.onboard(text,text,text) from public,anon;
grant execute on function private.onboard(text,text,text),public.onboard(text,text,text) to authenticated;
