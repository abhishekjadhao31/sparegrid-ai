begin;
alter table public.part_requests add supplier_id uuid,add inventory_id uuid,
 add deadline timestamptz,add urgency text,add message text check(length(message)<=500),
 add foreign key(supplier_id,inventory_id,part_id) references public.inventory(organization_id,id,part_id),
 add check(inventory_id is null or (supplier_id is not null and supplier_id<>organization_id and breakdown_id is not null and deadline is not null and urgency is not null)),
 add unique(breakdown_id,inventory_id);
create index on public.part_requests(supplier_id,inventory_id);
-- Supplier projection omits machine, financial data and internal report ID.
create function public.availability(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare org uuid:=private.tenant(); b public.breakdowns; i public.inventory; req uuid;
begin
 if payload->>'action'='read' then
 return (select jsonb_agg(jsonb_build_object('id',r.id,'incoming',r.supplier_id=org,
 'report',case when r.organization_id=org then r.breakdown_id end,
 'company',o.name,'code',p.code,'site',l.name,'condition',s.condition,'quantity',r.quantity,'deadline',r.deadline,'urgency',r.urgency,'message',r.message,'status',r.status) order by r.created_at desc)
 from public.part_requests r join public.parts p on p.id=r.part_id join public.inventory s on s.id=r.inventory_id
 join public.locations l on l.id=s.location_id join public.organizations o on o.id=case when r.supplier_id=org then r.organization_id else r.supplier_id end
 where r.supplier_id=org or r.organization_id=org);
 end if;
 if payload->>'action' is distinct from 'send' then raise exception 'Invalid action'; end if;
 select * into strict b from public.breakdowns where organization_id=org and id=(payload->>'report')::uuid and resolved_at is null for update;
 select id into req from public.part_requests where breakdown_id=b.id and inventory_id=(payload->>'listing')::uuid;
 if found then return to_jsonb(req); end if;
 select * into strict i from public.inventory where id=(payload->>'listing')::uuid and active and organization_id<>org
 and is_demo=(select is_demo from public.organizations where id=org) for update;
 if b.quantity is null or b.deadline<=now() or i.on_hand-i.reserved<b.quantity then raise exception 'Unavailable'; end if;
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
 insert into public.part_requests(organization_id,breakdown_id,part_id,quantity,supplier_id,inventory_id,deadline,urgency,message)
 values(org,b.id,i.part_id,b.quantity,i.organization_id,i.id,b.deadline,b.urgency,trim(payload->>'message')) returning id into req;
 insert into public.audit_logs(organization_id,actor_id,event,details) values(org,auth.uid(),'availability.sent',jsonb_build_object('id',req));
 return to_jsonb(req);
end $$;
revoke all on function public.availability(jsonb) from public,anon;
grant execute on function public.availability(jsonb) to authenticated;
commit;
