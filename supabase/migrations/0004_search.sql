begin;
alter table public.compatibility_mappings add reviewed_by uuid references public.profiles, add approved_at timestamptz,
 add check((approved_at is null)=(reviewed_by is null));
create index on public.compatibility_mappings(reviewed_by);
-- Only trusted catalogue administrators may record signed engineering decisions.
create function public.catalogue(payload jsonb) returns jsonb language plpgsql stable security invoker set search_path=pg_catalog,extensions,public as $$
declare q text:=left(trim(payload->>'q'),160); source uuid:=(payload->>'source')::uuid;
begin
 return (select jsonb_agg(jsonb_build_object('id',p.id,
 'aliases',coalesce(a.names,'{}'::text[]),
 'fuzzy',greatest(similarity(q,p.code),similarity(q,p.name),similarity(q,p.manufacturer_number),word_similarity(p.name,q),a.score),
 'rules',(select jsonb_agg(criteria) from public.compatibility_rules where category_id=p.category_id),
 'evidence',(select m.evidence from public.compatibility_mappings m join public.compatibility_rules r on r.id=m.rule_id
 where m.part_id=source and m.candidate_id=p.id and m.approved_at<=now() and r.category_id=p.category_id order by m.approved_at desc limit 1)
 ) order by p.code) from public.parts p
 left join lateral(select array_agg(alias) names,max(similarity(q,alias)) score from public.part_aliases where part_id=p.id) a on true
 where p.is_demo=(select is_demo from public.parts where id=source));
end $$;
revoke all on function public.catalogue(jsonb) from public,anon;
grant execute on function public.catalogue(jsonb) to authenticated;
commit;
