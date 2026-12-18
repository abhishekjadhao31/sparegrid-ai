begin;
create function public.market(payload jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare org uuid:=private.tenant();
begin
 return (select jsonb_agg(jsonb_build_object('id',i.id,'part_id',i.part_id,'available',i.on_hand-i.reserved,
 'condition',i.condition,'surplus',i.surplus,'price',i.price,'currency',i.currency,'fulfilment_hours',i.fulfilment_hours,
 'updated_at',i.updated_at,'last_confirmed_at',i.last_confirmed_at,'is_demo',i.is_demo,
 'company',o.name,'site',l.name,'latitude',l.latitude,'longitude',l.longitude) order by i.id)
 from public.inventory i join public.locations l on l.id=i.location_id join public.organizations o on o.id=i.organization_id
 where i.active and i.on_hand>i.reserved and i.organization_id<>org and l.latitude is not null
 and i.is_demo=(select is_demo from public.organizations where id=org));
end $$;
revoke all on function public.market(jsonb) from public,anon;
grant execute on function public.market(jsonb) to authenticated;
commit;
