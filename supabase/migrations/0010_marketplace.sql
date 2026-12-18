begin;
create function private.identity_key(v text) returns text language sql immutable strict set search_path='' as $$
 select lower(regexp_replace(v,'[[:space:]_-]+','','g'))
$$;
create unique index genuine_identity on public.parts(private.identity_key(manufacturer),private.identity_key(manufacturer_number))
 where not is_demo and manufacturer is not null and manufacturer_number is not null;
alter table public.parts add description text;

alter table public.organizations add business_info text check(length(business_info)<=500);
create table public.sourcing_needs(
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations,
 requirement text not null check(length(trim(requirement)) between 1 and 500),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index on public.sourcing_needs(organization_id,created_at);
alter table public.sourcing_needs enable row level security;
revoke all on public.sourcing_needs from public,anon,authenticated;
grant select on public.sourcing_needs to authenticated;
create policy own on public.sourcing_needs for select to authenticated using(private.belongs(organization_id));

create table public.product_submissions(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 author uuid not null references public.profiles,
 state text not null check(state in ('draft','pending','changes','approved','rejected')),
 product jsonb not null,
 stock jsonb not null,
 part_id uuid references public.parts,
 check((state='approved')=(part_id is not null)),
 note text not null default '',
 listed_at timestamptz,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index on public.product_submissions(organization_id,updated_at);
create index on public.product_submissions(state);
create index on public.product_submissions(author);
create index on public.product_submissions(part_id);
create trigger touch before update on public.product_submissions for each row execute function private.touch_row();
alter table public.product_submissions enable row level security;
revoke all on public.product_submissions from public,anon,authenticated;
grant select on public.product_submissions to authenticated;
create policy own on public.product_submissions for select to authenticated using(private.belongs(organization_id));

create function public.products(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a text:=payload->>'action'; uid uuid:=auth.uid(); org uuid;
 admin boolean:=coalesce(auth.jwt()->'app_metadata'->'sparegrid_admin'='true'::jsonb,false);
 item uuid:=(payload->>'id')::uuid; s public.product_submissions;
 p jsonb:=payload->'product'; b jsonb:=payload->'stock'; decision text;
 memo text:=coalesce(trim(payload->>'note'),''); cat uuid; canonical uuid;
 fields text[]; k text; v jsonb; row_input jsonb;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or octet_length(payload::text)>200000 then raise exception 'Invalid request'; end if;
 if a in ('queue','approve','reject','changes') then
  if not admin or not exists(select from public.profiles where id=uid) then raise exception 'Administrator required' using errcode='42501'; end if;
  if a='queue' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'product',x.product,'state',x.state,'company',o.name,'business',o.business_info,
     'duplicate',(select code from public.parts where not is_demo and private.identity_key(manufacturer)=private.identity_key(x.product->>'manufacturer')
       and private.identity_key(manufacturer_number)=private.identity_key(x.product->>'number')),
     'history',(select jsonb_agg(jsonb_build_object('event',event,'actor',actor_id,'time',created_at,'note',details->>'note') order by created_at)
       from public.audit_logs where organization_id=x.organization_id and details->>'submission'=x.id::text))
     order by (x.state='pending') desc,x.updated_at desc)
     from public.product_submissions x join public.organizations o on o.id=x.organization_id where x.state<>'draft'),'[]');
  end if;
  select * into strict s from public.product_submissions where id=item for update;
  org:=s.organization_id;
  if s.state<>'pending' or s.author=uid or exists(select from public.memberships where organization_id=org and user_id=uid)
    or length(memo)>500 or (a<>'approve' and memo='') then raise exception 'Review forbidden'; end if;
  p:=s.product;
  if a='approve' then
   if exists(select from public.organizations where id=org and is_demo) then raise exception 'Sample workspace'; end if;
   insert into public.part_categories(name) values(p->>'category') on conflict(name) do nothing;
   select id into strict cat from public.part_categories where name=p->>'category';
   insert into public.parts(category_id,code,name,manufacturer,manufacturer_number,description,specifications)
    values(cat,'SG-'||upper(left(item::text,8)),p->>'name',p->>'manufacturer',p->>'number',p->>'description',p->'specifications')
    returning id into canonical;
  end if;
  update public.product_submissions set state=case a when 'approve' then 'approved' when 'reject' then 'rejected' else 'changes' end,
   note=memo,part_id=canonical where id=item;
 else
  org:=private.tenant();
  if a='read' then return coalesce((select jsonb_agg(x order by updated_at desc) from public.product_submissions x where organization_id=org),'[]'); end if;
  if exists(select from public.organizations where id=org and is_demo) then raise exception 'Sample workspace'; end if;
  if a='profile' then return (select to_jsonb(business_info) from public.organizations where id=org); end if;
  if a='business' then
   if not private.belongs(org,true) or length(memo) not between 1 and 500 then raise exception 'Owner required'; end if;
   update public.organizations set business_info=memo where id=org;
   insert into public.audit_logs(organization_id,actor_id,event) values(org,uid,'business.updated');
   return 'true';
  elsif a='needs' then
   return coalesce((select jsonb_agg(n order by created_at desc) from public.sourcing_needs n where organization_id=org),'[]');
  elsif a='need' then
   insert into public.sourcing_needs(organization_id,requirement) values(org,memo) returning id into item;
   return to_jsonb(item);
  elsif a='clear' then
   delete from public.sourcing_needs where id=item and organization_id=org;
   if not found then raise exception 'Unknown requirement'; end if;
   return 'true';
  end if;
  if a='bulk' then
   if coalesce(jsonb_array_length(payload->'rows'),0) not between 1 and 50 then raise exception 'Invalid batch'; end if;
   for row_input in select value from jsonb_array_elements(payload->'rows') loop
    perform public.products(jsonb_build_object('action','draft','product',row_input->'product','stock',row_input->'stock'));
   end loop;
   return 'true';
  end if;
  if item is not null then
   select * into strict s from public.product_submissions where id=item and organization_id=org for update;
  end if;
  if a='list' and s.state='approved' and s.listed_at is null then
   perform public.operations(s.stock||jsonb_build_object('action','stock','part_id',s.part_id));
   update public.product_submissions set listed_at=now() where id=item;
  elsif a in ('draft','submit','stock') then
   if item is not null and s.state not in ('draft','changes','pending','approved') then raise exception 'Closed'; end if;
   if a='stock' then
    if s.state is null or s.listed_at is not null then raise exception 'No editable stock'; end if;
    p:=s.product;
   elsif s.state in ('pending','approved') then raise exception 'Product locked'; end if;
   if not coalesce(jsonb_typeof(p)='object' and jsonb_typeof(b)='object' and jsonb_typeof(p->'specifications')='object'
     and octet_length(p::text)<12000 and octet_length(b::text)<1000
     and jsonb_typeof(b->'active')='boolean' and b->>'currency'='EUR'
     and b->>'condition' in ('new','used','refurbished') and (b->>'on_hand')::int>=0
     and (b->>'price')::numeric between 0 and 999999999999 and scale((b->>'price')::numeric)<=2
     and (b->>'fulfilment_hours')::int between 1 and 8760
     and exists(select from public.locations where organization_id=org and id=(b->>'location_id')::uuid and latitude is not null),false)
    then raise exception 'Invalid listing'; end if;
   b:=jsonb_build_object('location_id',b->>'location_id','currency','EUR','price',(b->>'price')::numeric,
       'on_hand',(b->>'on_hand')::int,'condition',b->>'condition','fulfilment_hours',(b->>'fulfilment_hours')::int,
       'surplus',false,'active',b->'active');
   foreach k in array array['name','manufacturer','number','description','category'] loop
    if jsonb_typeof(p->k) is distinct from 'string' or length(trim(p->>k)) not between 1 and (case when k='description' then 1500 else 120 end)
      or private.identity_key(p->>k)='' then raise exception 'Incomplete definition'; end if;
   end loop;
   foreach k in array array['photo','datasheet'] loop
    if (p ? k and jsonb_typeof(p->k)<>'string') or (coalesce(p->>k,'')<>'' and (length(p->>k)>1500 or p->>k !~ '^https://[^[:space:]]+$')) then raise exception 'Invalid evidence'; end if;
   end loop;
   fields:=case p->>'category'
    when 'Bearings' then array['bore_mm','outer_mm','width_mm']
    when 'Filters' then array['microns','pressure_bar']
    when 'Belts' then array['length_mm','profile']
    when 'Seals' then array['bore_mm','outer_mm','material']
    when 'Electrical' then array['voltage_v','current_a']
    when 'Hydraulic' then array['pressure_bar','flow_lpm'] end;
   if fields is null or (p->'specifications')-fields <> '{}' then raise exception 'Invalid category'; end if;
   foreach k in array fields loop
    v:=p->'specifications'->k;
    if v is null and (a='draft' or (a='stock' and s.state='draft')) then continue; end if;
    if k in ('material','profile') then
     if jsonb_typeof(v) is distinct from 'string' or length(trim(v#>>'{}')) not between 1 and 100 then raise exception 'Invalid specification'; end if;
    elsif jsonb_typeof(v) is distinct from 'number' or (v::text)::numeric<=0 then raise exception 'Invalid measurement'; end if;
   end loop;
   decision:=case when a='submit' then 'pending' else 'draft' end;
   if item is null then
    insert into public.product_submissions(organization_id,author,state,product,stock) values(org,uid,decision,p,b) returning id into item;
   elsif a='stock' then update public.product_submissions set stock=b where id=item;
   else update public.product_submissions set product=p,stock=b,state=decision,author=uid where id=item;
   end if;
  else raise exception 'Invalid action'; end if;
 end if;
 insert into public.audit_logs(organization_id,actor_id,event,details) values(org,uid,'product.'||a,jsonb_build_object('submission',item,'note',memo,'part',canonical));
 return to_jsonb(item);
end $$;
revoke all on function public.products(jsonb) from public,anon;
grant execute on function public.products(jsonb) to authenticated;

-- Only opaque invalidations travel through Realtime. No row images of business data.
create table public.workspace_updates(id uuid primary key references public.organizations,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.workspace_updates enable row level security;
revoke all on public.workspace_updates from public,anon,authenticated;
grant select on public.workspace_updates to authenticated;
create policy own on public.workspace_updates for select to authenticated using(private.belongs(id));
create function private.invalidate_workspace() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.workspace_updates(id) values(coalesce(new.organization_id,old.organization_id))
 on conflict(id) do update set updated_at=clock_timestamp();
 return null;
end $$;
revoke all on function private.invalidate_workspace() from public,anon,authenticated;
create trigger changed after insert or update or delete on public.inventory for each row execute function private.invalidate_workspace();
create trigger changed after insert or update on public.notifications for each row execute function private.invalidate_workspace();
create trigger changed after insert or update on public.product_submissions for each row execute function private.invalidate_workspace();
do $$begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
  alter publication supabase_realtime add table public.workspace_updates;
 end if;
end$$;
commit;
