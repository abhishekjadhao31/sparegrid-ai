begin;
alter table public.parts add manufacturer text, add manufacturer_number text;
create index on public.parts(lower(manufacturer),lower(manufacturer_number));
alter table public.inventory
 add active boolean not null default false,
 add surplus boolean not null default false,
 add fulfilment_hours integer check(fulfilment_hours between 1 and 8760),
 add check(not active or fulfilment_hours is not null);
create index on public.inventory(location_id,part_id) where active;
alter table public.breakdowns
 add machine text, add model text, add part_id uuid references public.parts,
 add manufacturer text, add part_number text, add quantity integer check(quantity>0),
 add requirements jsonb check(jsonb_typeof(requirements)='object'),
 add urgency text check(urgency in ('normal','urgent','critical')),
 add deadline timestamptz, add hourly_cost numeric(14,2) check(hourly_cost>=0 and hourly_cost<>'NaN'),
 add check(part_id is null or (length(trim(machine))>0 and machine is not null and model is not null
 and quantity is not null and urgency is not null and deadline is not null and hourly_cost is not null and requirements is not null));
create index on public.breakdowns(part_id);

create function private.tenant() returns uuid language plpgsql stable security definer set search_path='' as $$
declare org uuid;
begin
 if coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Registration required'; end if;
 select organization_id into org from public.memberships where user_id=auth.uid() order by created_at,id limit 1;
 if org is null then raise exception 'Membership required'; end if;
 return org;
end $$;
revoke all on function private.tenant() from public,anon,authenticated;

create function public.operations(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 org uuid:=private.tenant();
 action text:=payload->>'action';
 item uuid:=(payload->>'id')::uuid;
 site uuid:=(payload->>'location_id')::uuid;
 part uuid:=(payload->>'part_id')::uuid;
 demo boolean;
begin
 select is_demo into demo from public.organizations where id=org;
 if pg_column_size(payload)>24000 then raise exception 'Payload too large'; end if;
 if action='read' then
  return jsonb_build_object(
  'demo',demo,'as_of',now(),
  'sites',(select jsonb_agg(l order by name) from public.locations l where organization_id=org),
  'stock',(select jsonb_agg(i order by updated_at desc) from public.inventory i where organization_id=org),
  'reports',(select jsonb_agg(b order by created_at desc) from public.breakdowns b where organization_id=org and part_id is not null),
  'parts',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('category',c.name) order by p.code)
    from public.parts p join public.part_categories c on c.id=p.category_id where p.is_demo=demo));
 elsif action='site' then
  if length(trim(payload->>'name'))>100 or payload->>'latitude' is null or payload->>'longitude' is null then raise exception 'Invalid site'; end if;
  insert into public.locations(organization_id,name,latitude,longitude)
  values(org,trim(payload->>'name'),(payload->>'latitude')::numeric,(payload->>'longitude')::numeric) returning id into item;
 elsif action='confirm' then
  update public.inventory set last_confirmed_at=now() where organization_id=org and id=item and on_hand=(payload->>'on_hand')::int;
  if not found then raise exception 'Refresh stock'; end if;
 elsif action='remove' then
  delete from public.inventory where id=item and organization_id=org and reserved=0;
  if not found then raise exception 'Cannot remove'; end if;
 elsif action in ('stock','report') then
  if action='stock' and ((payload->>'fulfilment_hours') is null or (payload->>'price')::numeric<0) then raise exception 'Invalid stock'; end if;
  if not exists(select from public.parts where id=part and is_demo=demo)
    or not exists(select from public.locations where id=site and organization_id=org and latitude is not null)
    then raise exception 'Invalid part or site'; end if;
  if action='report' then
   if length(payload->>'manufacturer')>120 or length(payload->>'part_number')>120 or not isfinite((payload->>'deadline')::timestamptz) or (payload->>'deadline')::timestamptz<=now()
    or length(payload->>'description')>3000 or length(payload->>'machine')>120 or length(payload->>'model')>120
    or length(trim(payload->>'model'))=0 or pg_column_size(payload->'requirements')>8000 then raise exception 'Invalid report'; end if;
   insert into public.breakdowns(organization_id,location_id,part_id,machine,model,description,manufacturer,part_number,quantity,requirements,urgency,deadline,hourly_cost)
   values(org,site,part,payload->>'machine',payload->>'model',payload->>'description',payload->>'manufacturer',payload->>'part_number',
   (payload->>'quantity')::int,payload->'requirements',payload->>'urgency',(payload->>'deadline')::timestamptz,(payload->>'hourly_cost')::numeric) returning id into item;
  elsif item is null then
   insert into public.inventory(organization_id,location_id,part_id,is_demo,condition,price,currency,on_hand,fulfilment_hours,surplus,active)
   values(org,site,part,demo,payload->>'condition',(payload->>'price')::numeric,'EUR',(payload->>'on_hand')::int,
   (payload->>'fulfilment_hours')::int,(payload->>'surplus')::boolean,(payload->>'active')::boolean) returning id into item;
  else
   update public.inventory set location_id=site,condition=payload->>'condition',price=(payload->>'price')::numeric,
    last_confirmed_at=case when on_hand=(payload->>'on_hand')::int and location_id=site and condition=payload->>'condition' then last_confirmed_at end,
    on_hand=(payload->>'on_hand')::int,fulfilment_hours=(payload->>'fulfilment_hours')::int,
    surplus=(payload->>'surplus')::boolean,active=(payload->>'active')::boolean
    where organization_id=org and id=item and part_id=part and currency='EUR'
    and (reserved=0 or (location_id=site and condition=payload->>'condition'));
   if not found then raise exception 'Invalid edit'; end if;
  end if;
 else raise exception 'Invalid operation';
 end if;
 insert into public.audit_logs(organization_id,actor_id,event,details) values(org,auth.uid(),action,jsonb_build_object('id',item));
 return to_jsonb(item);
end $$;
revoke all on function public.operations(jsonb) from public,anon;
grant execute on function public.operations(jsonb) to authenticated;
commit;
