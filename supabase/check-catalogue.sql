-- Read-only SQL Editor diagnostic. Match the owner UUIDs to Authentication > Users.
-- Rows numbered 1 are the active memberships in the application.
select m.user_id, m.organization_id, o.name, o.kind, m.role,
       row_number() over(partition by m.user_id order by m.created_at,m.id) as membership_order,
       o.is_demo,
       (select count(*) from public.locations l where l.organization_id=o.id) as saved_sites,
       (select count(*) from public.locations l where l.organization_id=o.id and latitude is not null and longitude is not null) as usable_sites,
       (select count(*) from public.parts p where p.is_demo=o.is_demo) as matching_parts,
       exists(select from public.parts p where p.is_demo=o.is_demo and p.code='LAB-B25') as lab_b25
from public.memberships m join public.organizations o on o.id=m.organization_id
order by m.user_id,membership_order;

select proname,prosecdef as definer,
       has_function_privilege('authenticated',oid,'EXECUTE') as authenticated_execute,
       has_function_privilege('anon',oid,'EXECUTE') as anonymous_execute
from pg_proc where pronamespace='public'::regnamespace
and proname in ('operations','catalogue','market','availability','import_stock','onboard');

select tablename,rowsecurity from pg_tables where schemaname='public'
and tablename in ('locations','organizations','memberships','parts','inventory','breakdowns','part_requests');
