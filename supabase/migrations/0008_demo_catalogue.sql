begin;

-- Operator-only enrollment. Installing the migration changes no organization's mode.
create function private.enable_demo_catalogue(target_org uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare already_demo boolean;
begin
  select is_demo into strict already_demo from public.organizations
    where id=target_org for update;
  if already_demo then return target_org; end if;
  if not exists(select from public.memberships where organization_id=target_org and role='owner') then
    raise exception 'Organization must have an owner';
  end if;
  if exists(select from public.inventory where organization_id=target_org)
    or exists(select from public.breakdowns where organization_id=target_org)
    or exists(select from public.part_requests where organization_id=target_org or supplier_id=target_org)
    or exists(select from public.reservations where requester_id=target_org or supplier_id=target_org)
  then raise exception 'Use a dedicated test organization without business records'; end if;
  update public.organizations set is_demo=true where id=target_org;
  insert into public.audit_logs(organization_id,event,details)
    values(target_org,'catalogue.demo_enabled',jsonb_build_object('operator',current_user));
  return target_org;
end $$;
revoke all on function private.enable_demo_catalogue(uuid) from public,anon,authenticated,service_role;

-- Match the same earliest membership used by private.tenant() for direct reads
-- and the security-invoker catalogue RPC. Keep existing restrictive policies.
alter policy catalogue on public.parts using (
  is_demo = (select o.is_demo from public.memberships m
    join public.organizations o on o.id=m.organization_id
    where m.user_id=(select auth.uid()) order by m.created_at,m.id limit 1)
);
alter policy catalogue on public.part_aliases using (
  exists(select from public.parts p where p.id=part_id)
);
alter policy catalogue on public.compatibility_mappings using (
  exists(select from public.parts p where p.id=part_id)
  and exists(select from public.parts p where p.id=candidate_id)
);
commit;
