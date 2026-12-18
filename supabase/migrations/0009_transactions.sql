begin;
alter table public.part_requests drop constraint part_requests_status_check,
 add check(status in ('open','confirmed','quoted','reserved','ready','dispatched','delivered','issue','completed','rejected','cancelled','expired','closed')),
 add confirmed_at timestamptz, add recovered_at timestamptz,
 add delivery_method text check(length(delivery_method)<=500), add tracking text check(length(tracking)<=500),
 add arrival timestamptz check(isfinite(arrival)),
 add handover text, add estimated_benefit numeric(24,2);
create unique index one_purchase_per_breakdown on public.part_requests(breakdown_id)
 where status in ('reserved','ready','dispatched','delivered','issue','completed') and inventory_id is not null;

create table public.quotations(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.part_requests,
 revision integer not null check(revision>0),
 author_id uuid references public.profiles on delete set null,
 quantity integer not null check(quantity>0),
 unit_price numeric(14,2) not null check(unit_price>=0 and unit_price<>'NaN'),
 charges numeric(14,2) not null check(charges>=0 and charges<>'NaN'),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 total numeric(24,2) generated always as (quantity*unit_price+charges) stored not null,
 preparation_hours integer not null check(preparation_hours between 0 and 8760),
 transit_hours integer check(transit_hours between 0 and 8760),
 fulfilment_hours integer not null check(fulfilment_hours between 1 and 17520 and fulfilment_hours>=preparation_hours+coalesce(transit_hours,0)),
 valid_until timestamptz not null check(isfinite(valid_until)),
 message text check(length(message)<=500),
 status text not null default 'offered' check(status in ('offered','superseded','declined','accepted','cancelled','expired')),
 created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default now(),
 unique(request_id,revision),unique(request_id,id)
);
create unique index one_current_quote on public.quotations(request_id) where status in ('offered','accepted');
create trigger touch before update on public.quotations for each row execute function private.touch_row();
alter table public.reservations drop constraint reservations_status_check,
 add check(status in ('held','released','fulfilled','expired','cancelled')),
 add quotation_id uuid unique, add expires_at timestamptz,
 add foreign key(request_id,quotation_id) references public.quotations(request_id,id),
 add check(quotation_id is null or (expires_at is not null and expires_at>created_at));
create index holds_due on public.reservations(inventory_id,expires_at) where status='held';
alter table public.notifications add request_id uuid references public.part_requests;
create index notification_inbox on public.notifications(user_id,organization_id,created_at desc);
create index on public.notifications(request_id);

create table public.request_events(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.part_requests,
 actor_id uuid references public.profiles on delete set null,
 actor_org uuid references public.organizations,
 event text not null check(trim(event)<>''),
 note text check(length(note)<=500),
 created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default now()
);
create index on public.request_events(request_id,created_at);
alter table public.quotations enable row level security;
alter table public.request_events enable row level security;
-- RPC-only projections omit other organizations' individual identities.
revoke all on public.quotations,public.request_events from public,anon,authenticated;

create function private.record_event(req public.part_requests, label text, actor uuid, note_text text default null)
returns void language plpgsql set search_path='' as $$
declare who uuid:=case when actor is not null then auth.uid() end;
begin
 insert into public.request_events(request_id,actor_id,actor_org,event,note) values(req.id,who,actor,label,nullif(trim(note_text),''));
 insert into public.audit_logs(organization_id,actor_id,event,details)
 select org,who,label,jsonb_build_object('request',req.id,'status',req.status,'actor_org',actor)
 from unnest(array[req.organization_id,req.supplier_id]) org;
 insert into public.notifications(organization_id,user_id,request_id,message)
 select m.organization_id,m.user_id,req.id,label||' · '||p.code
 from public.memberships m join public.parts p on p.id=req.part_id
 where m.organization_id in (req.organization_id,req.supplier_id)
 and (actor is null or m.user_id<>who);
end $$;
create function private.new_request() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.inventory_id is not null then
  perform private.record_event(new,'Availability requested',new.organization_id);
 end if;
 return new;
end $$;
create trigger request_created after insert on public.part_requests for each row execute function private.new_request();

-- Existing operations RPC cannot change the identity, count or publication of held stock.
create function private.protect_hold() returns trigger language plpgsql set search_path='' as $$
begin
 if old.reserved>0 and (not new.active or new.location_id<>old.location_id or new.condition<>old.condition
   or new.part_id<>old.part_id or (new.on_hand<>old.on_hand and new.reserved=old.reserved))
 then raise exception 'Stock is reserved'; end if;
 return new;
end $$;
create trigger protect_hold before update on public.inventory for each row execute function private.protect_hold();

-- Only callers holding the listing lock may release holds.
create function private.release_hold(req public.part_requests, outcome text, actor uuid)
returns void language plpgsql set search_path='' as $$
declare units integer;
begin
 update public.reservations set status=outcome where request_id=req.id and inventory_id=req.inventory_id and status='held'
 returning quantity into strict units;
 update public.inventory set reserved=reserved-units where id=req.inventory_id;
 update public.part_requests set status=outcome where id=req.id returning * into req;
 perform private.record_event(req,case when outcome='expired' then 'Reservation expired' else 'Reservation cancelled' end,actor);
end $$;
create function private.sweep_listing(listing uuid) returns integer language plpgsql set search_path='' as $$
declare req public.part_requests; n integer:=0;
begin
 perform 1 from public.inventory where id=listing for update;
 for req in select r.* from public.part_requests r join public.reservations s on s.request_id=r.id and s.inventory_id=r.inventory_id
 where r.inventory_id=listing and r.status in ('reserved','ready') and s.status='held' and s.expires_at<=clock_timestamp()
 order by r.id for update of r loop
  perform private.release_hold(req,'expired',null);
  n:=n+1;
 end loop;
 return n;
end $$;

-- Repeat 0006 eligibility against current records, including any revised rule or mapping.
create function private.check_fit(b public.breakdowns,i public.inventory) returns void language plpgsql set search_path='' as $$
begin
 if i.part_id<>b.part_id and not exists(select from public.compatibility_mappings m join public.compatibility_rules r on r.id=m.rule_id
 join public.parts p on p.id=m.candidate_id and p.category_id=r.category_id
 where m.part_id=b.part_id and m.candidate_id=i.part_id and m.approved_at<=now()) then raise exception 'Review required'; end if;
 -- Repeat safety checks here because authenticated clients can call the RPC directly.
 if not exists(
  select from public.parts p join public.parts src on src.id=b.part_id and p.category_id=src.category_id
   join public.part_categories c on c.id=p.category_id
   cross join lateral (select src.specifications||b.requirements as required) specs
  where p.id=i.part_id and p.specifications @> specs.required and specs.required<>'{}'
   and (nullif(trim(b.manufacturer),'') is null or lower(trim(b.manufacturer))=lower(trim(src.manufacturer)))
   and (nullif(trim(b.part_number),'') is null or lower(trim(b.part_number))=lower(trim(src.manufacturer_number)))
   and not exists(select from jsonb_each(specs.required) kv where jsonb_typeof(kv.value) not in ('number','string','boolean')
     or trim(specs.required->>kv.key)='' or (kv.key ~ '_(mm|bar|v|a|kw|lpm)$|^microns$' and
        case when jsonb_typeof(kv.value)='number' then (kv.value::text)::numeric<=0 else true end))
   and specs.required ?& case regexp_replace(lower(c.name),'^demo ','')
    when 'bearings' then array['bore_mm','outer_mm','width_mm']
    when 'filters' then array['microns','pressure_bar']
    when 'belts' then array['length_mm','profile']
    when 'seals' then array['bore_mm','outer_mm','material']
    when 'electrical' then array['voltage_v','current_a']
    when 'hydraulic' then array['pressure_bar','flow_lpm'] else '{}'::text[] end
   and not exists(select from public.compatibility_rules rule
    cross join lateral jsonb_array_elements_text(rule.criteria->'required') k
    where rule.category_id=p.category_id and not (specs.required ? k.value))
 )
 then raise exception 'Check requirements'; end if;
end $$;

create function public.orders(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 org uuid:=private.tenant();
 op text:=payload->>'action';
 rid uuid:=(payload->>'request')::uuid;
 note text:=nullif(trim(payload->>'note'),'');
 r public.part_requests; b public.breakdowns; i public.inventory; q public.quotations;
 seller boolean; label text; next_state text; ts timestamptz;
 hold_hours int:=coalesce(nullif(current_setting('sparegrid.hold_hours',true),'')::int,24);
 listing uuid; released int:=0;
begin
 if length(note)>500 or pg_column_size(payload)>8000 then raise exception 'Invalid input'; end if;
 if op not in ('quote','revise','reject','issue','dispatch') then note:=null; end if;
 if op='read' then
  return jsonb_build_object('now',clock_timestamp(),
   'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'request',n.request_id,'message',n.message,
    'read',n.read_at is not null,'created',n.created_at,'incoming',p.supplier_id=org) order by n.created_at desc)
    from public.notifications n left join public.part_requests p on p.id=n.request_id
    where n.user_id=auth.uid() and n.organization_id=org),'[]'::jsonb),
   'orders',coalesce((select jsonb_agg(jsonb_build_object(
     'id',p.id,'incoming',p.supplier_id=org,'status',p.status,'created',p.created_at,
     'report',case when p.organization_id=org then p.breakdown_id end,
     'description',d.description,'reported',d.created_at,'recovered',p.recovered_at,
     'benefit',case when org=p.organization_id then p.estimated_benefit end,
     'company',o.name,'code',part.code,'required',src.code,'site',loc.name,'condition',s.condition,
     'quantity',p.quantity,'deadline',p.deadline,'urgency',p.urgency,'message',p.message,
     'available',case when s.active or org=p.supplier_id then s.on_hand-s.reserved end,
     'on_hand',case when org=p.supplier_id then s.on_hand end,'confirmed',p.confirmed_at,
     'counted',s.last_confirmed_at,'method',p.delivery_method,'tracking',p.tracking,'arrival',p.arrival,'handover',p.handover,
     'quotes',coalesce((select jsonb_agg(to_jsonb(v)-'author_id' order by v.revision desc)
        from public.quotations v where v.request_id=p.id),'[]'::jsonb),
     'hold',(select jsonb_build_object('quantity',h.quantity,'expires',h.expires_at,'created',h.created_at,'status',h.status)
        from public.reservations h where h.request_id=p.id and h.inventory_id=p.inventory_id),
     'events',coalesce((select jsonb_agg(jsonb_build_object('label',e.event,'note',e.note,'at',e.created_at)
        order by e.created_at,e.id) from public.request_events e where e.request_id=p.id),'[]'::jsonb))
     order by p.created_at desc)
    from public.part_requests p join public.breakdowns d on d.id=p.breakdown_id
    join public.inventory s on s.id=p.inventory_id join public.parts part on part.id=p.part_id
    left join public.parts src on src.id=d.part_id join public.locations loc on loc.id=s.location_id
    join public.organizations o on o.id=case when p.supplier_id=org then p.organization_id else p.supplier_id end
    where org in (p.organization_id,p.supplier_id)),'[]'::jsonb));
 end if;
 if op in ('mark','mark_all') then
  update public.notifications set read_at=clock_timestamp() where user_id=auth.uid() and organization_id=org and read_at is null
   and (op='mark_all' or id=(payload->>'notification')::uuid);
  return '"read"'::jsonb;
 end if;
 if op='sweep' then
  for listing in select distinct h.inventory_id from public.reservations h where org in (h.requester_id,h.supplier_id)
   and h.status='held' and h.expires_at<=clock_timestamp() order by h.inventory_id loop
   released:=released+private.sweep_listing(listing);
  end loop;
  return to_jsonb(released);
 end if;

 -- Match availability's lock order. All request writers take the listing before a request.
 select * into r from public.part_requests where id=rid and inventory_id is not null and org in (organization_id,supplier_id);
 if not found then raise exception 'Access denied'; end if;
 seller:=r.supplier_id=org;
 select * into strict b from public.breakdowns where id=r.breakdown_id and organization_id=r.organization_id for update;
 perform private.sweep_listing(r.inventory_id);
 select * into strict i from public.inventory where id=r.inventory_id and organization_id=r.supplier_id for update;
 select * into strict r from public.part_requests where id=rid for update;
 select * into q from public.quotations where request_id=rid order by revision desc limit 1 for update;
 ts:=clock_timestamp();
 if exists(select from public.organizations o where o.id in (r.organization_id,r.supplier_id) and o.is_demo<>i.is_demo) or i.part_id<>r.part_id then raise exception 'Partition mismatch'; end if;
 if r.status='expired' then return '"expired"'::jsonb; end if;
 if r.status='quoted' and q.valid_until<=ts then
  update public.quotations set status='expired' where id=q.id;
  update public.part_requests set status='confirmed' where id=rid returning * into r;
  perform private.record_event(r,'Quotation expired',null);
  return '"quote_expired"'::jsonb;
 end if;
 if op in ('accept','decline','revise','quote') and r.status='quoted' and
   (q.status is distinct from 'offered' or q.id is distinct from (payload->>'quote')::uuid)
 then raise exception 'Quotation changed'; end if;
 if op='confirm' and seller and r.status in ('open','confirmed','quoted') then
  if not i.active or i.on_hand-i.reserved<r.quantity then raise exception 'Insufficient stock'; end if;
  if (payload->>'count')::int is distinct from i.on_hand then raise exception 'Stock count changed'; end if;
  update public.inventory set last_confirmed_at=ts where id=i.id;
  update public.part_requests set confirmed_at=ts where id=rid;
  next_state:=case when r.status='open' then 'confirmed' else r.status end;
  label:='Supplier confirmed';
 elsif op='reject' and seller and r.status in ('open','confirmed','quoted') then
  if note is null then raise exception 'Reason required'; end if;
  next_state:='rejected';label:='Supplier rejected';
 elsif op='quote' and seller and r.status in ('confirmed','quoted') then
  if not i.active or i.on_hand-i.reserved<r.quantity then raise exception 'Insufficient stock'; end if;
  if (payload->>'quantity')::integer is distinct from r.quantity then raise exception 'Full quantity required'; end if;
  if (payload->>'valid_until')::timestamptz<=ts then raise exception 'Invalid validity'; end if;
  update public.quotations set status='superseded' where request_id=rid and status='offered';
  insert into public.quotations(request_id,revision,author_id,quantity,unit_price,currency,charges,preparation_hours,transit_hours,fulfilment_hours,valid_until,message)
  values(rid,coalesce(q.revision,0)+1,auth.uid(),r.quantity,(payload->>'price')::numeric,upper(payload->>'currency'),
   (payload->>'charges')::numeric,(payload->>'prep')::int,nullif(payload->>'transit','')::int,(payload->>'hours')::int,
   (payload->>'valid_until')::timestamptz,note);
  next_state:='quoted';label:=case when q.id is null then 'Quotation received' else 'Quotation revised' end;
 elsif op in ('revise','decline') and not seller and r.status='quoted' then
  if op='revise' and note is null then raise exception 'Reason required'; end if;
  update public.quotations set status='declined' where id=q.id;
  next_state:=case when op='revise' then 'confirmed' else 'rejected' end;
  label:=case when op='revise' then 'Revision requested' else 'Quotation declined' end;
 elsif op='accept' and not seller and r.status='quoted' then
  if payload->>'validated' is distinct from 'on' then raise exception 'Application validation required'; end if;
  if b.resolved_at is not null or b.quantity is distinct from r.quantity or r.quantity<>q.quantity or b.part_id is null
    or b.requirements is null then raise exception 'Check requirements'; end if;
  if not i.active or i.on_hand-i.reserved<r.quantity then raise exception 'Insufficient stock'; end if;
  if r.confirmed_at is null or i.last_confirmed_at is null or least(r.confirmed_at,i.last_confirmed_at)<ts-interval '24 hours'
   then raise exception 'Fresh confirmation required'; end if;
  perform private.check_fit(b,i);
  if q.valid_until<=clock_timestamp() then raise exception 'Quotation changed'; end if;
  update public.inventory set reserved=reserved+r.quantity where id=i.id and active and on_hand-reserved>=r.quantity;
  if not found then raise exception 'Insufficient stock'; end if;
  insert into public.reservations(requester_id,supplier_id,request_id,inventory_id,part_id,quantity,quotation_id,created_at,expires_at)
  values(org,r.supplier_id,rid,i.id,i.part_id,r.quantity,q.id,ts,ts+make_interval(hours=>greatest(1,least(720,hold_hours))));
  update public.quotations set status='accepted' where id=q.id;
  next_state:='reserved';label:='Stock reserved';
 elsif op='cancel' and not seller and r.status in ('open','confirmed','quoted','reserved','ready') then
  if r.status in ('reserved','ready') then
   perform private.release_hold(r,'cancelled',org);
   return '"cancelled"'::jsonb;
  end if;
  next_state:='cancelled';label:='Request cancelled';
 elsif op='ready' and seller and r.status='reserved' then
  next_state:='ready';label:='Ready for collection';
 elsif op='dispatch' and seller and r.status='ready' then
  if nullif(trim(payload->>'method'),'') is null then raise exception 'Delivery method required'; end if;
  perform private.check_fit(b,i);
  update public.reservations set status='fulfilled' where request_id=rid and inventory_id=i.id and status='held'
    and quantity=r.quantity and expires_at>clock_timestamp();
  if not found then raise exception 'No active hold'; end if;
  update public.inventory set on_hand=on_hand-r.quantity,reserved=reserved-r.quantity,last_confirmed_at=null where id=i.id;
  update public.part_requests set delivery_method=trim(payload->>'method'),tracking=nullif(payload->>'tracking',''),
   arrival=nullif(payload->>'arrival','')::timestamptz,handover=note where id=rid;
  next_state:='dispatched';label:='Part dispatched';
 elsif op='deliver' and seller and r.status='dispatched' then
  next_state:='delivered';label:='Delivery reported';
 elsif op='issue' and not seller and r.status='delivered' then
  if note is null then raise exception 'Reason required'; end if;
  next_state:='issue';label:='Quantity issue reported';
 elsif op='receive' and not seller and r.status in ('delivered','issue') then
  perform private.check_fit(b,i);
  next_state:='completed';label:='Receipt confirmed';
 elsif op='recover' and not seller and r.status='completed' and r.recovered_at is null then
  if coalesce(nullif(payload->>'usual',''),'0') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
   or coalesce(nullif(payload->>'extra',''),'0') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
   then raise exception 'Invalid estimate'; end if;
  update public.breakdowns set resolved_at=ts where id=b.id and resolved_at is null;
  if not found then raise exception 'Already recovered'; end if;
  update public.part_requests set recovered_at=ts,estimated_benefit=case when nullif(payload->>'usual','') is not null
    then b.hourly_cost*((payload->>'usual')::numeric-extract(epoch from ts-b.created_at)/3600)
      -coalesce(nullif(payload->>'extra','')::numeric,0) end where id=rid;
  next_state:='completed';label:='Machine recovery recorded';
 else raise exception 'Action unavailable'; end if;
 if next_state in ('cancelled','rejected') then
  update public.quotations set status='cancelled' where request_id=rid and status='offered';
 end if;
 update public.part_requests set status=next_state where id=rid returning * into r;
 if op='accept' then perform private.record_event(r,'Quotation accepted',org,'Requester attested application suitability'); end if;
 perform private.record_event(r,label,org,note);
 return to_jsonb(next_state);
end $$;
revoke all on function private.record_event(public.part_requests,text,uuid,text),private.new_request(),private.protect_hold(),
 private.release_hold(public.part_requests,text,uuid),private.sweep_listing(uuid),private.check_fit(public.breakdowns,public.inventory)
 from public,anon,authenticated,service_role;
revoke all on function public.orders(jsonb) from public,anon;
grant execute on function public.orders(jsonb) to authenticated;
commit;
