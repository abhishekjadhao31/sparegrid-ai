begin;
-- Preserve the 0010 input checks and review permissions behind a single public entry point.
alter function public.products(jsonb) set schema private;
alter function private.products(jsonb) rename to products_v10;
revoke all on function private.products_v10(jsonb) from public,anon,authenticated,service_role;

alter table public.parts add declaration text check(declaration in ('supplier','reviewed'));
alter table public.product_submissions
 add verification text check(verification in ('automatic','reviewed')),
 add review_reason text;
update public.product_submissions set verification='reviewed' where state='approved';
update public.parts p set declaration='reviewed'
 where not is_demo and exists(select from public.product_submissions s where s.part_id=p.id and s.state='approved');
alter table public.product_submissions add constraint verified_state
 check ((state='approved')=(verification is not null)) not valid;
-- The legacy review routine sets state and part_id together. Assign provenance at that boundary.
create function private.review_provenance() returns trigger language plpgsql set search_path='' as $$
begin
 if new.state='approved' and new.verification is null then
  new.verification:='reviewed';
 end if;
 return new;
end $$;
revoke all on function private.review_provenance() from public,anon,authenticated;
create trigger review_provenance before update of state on public.product_submissions
 for each row execute function private.review_provenance();
alter table public.product_submissions validate constraint verified_state;

-- These are input limits in the fixed units of each category, not engineering tolerances.
create function private.measurement_issue(p jsonb) returns text language plpgsql immutable set search_path='' as $$
declare specs jsonb:=p->'specifications'; k text; val jsonb;
begin
 if p->>'category' in ('Bearings','Seals') and (specs->>'outer_mm')::numeric <= (specs->>'bore_mm')::numeric then
  return 'Outer diameter must exceed bore. Correct the dimensions.';
 end if;
 for k,val in select * from jsonb_each(specs) loop
  if jsonb_typeof(val)='number' and (val::text)::numeric not between 0.000001 and 1000000 then
   return 'Measurement outside the supported range. Check the units.';
  end if;
 end loop;
 return null;
end $$;
revoke all on function private.measurement_issue(jsonb) from public,anon,authenticated;

create index product_exceptions on public.product_submissions(state,updated_at desc)
 where state<>'draft' and verification is distinct from 'automatic';
create index product_history on public.audit_logs(organization_id,(details->>'submission'),created_at)
 where details->>'submission' is not null;

create function public.products(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=payload->>'action'; item uuid:=(payload->>'id')::uuid;
 result jsonb; s public.product_submissions; p jsonb; issue text; cat uuid;
 existing public.parts; canonical uuid; linked boolean:=false; org uuid;
begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Registration required'; end if;
 if op='correct' then
  org:=private.tenant();
  update public.product_submissions set state='changes'
   where id=item and organization_id=org and state='pending' and review_reason is not null
   and not exists(select from public.organizations where id=org and is_demo);
  if not found then raise exception 'Cannot edit'; end if;
  insert into public.audit_logs(organization_id,actor_id,event,details)
    values(org,auth.uid(),'product.withdraw',jsonb_build_object('submission',item));
  return to_jsonb(item);
 end if;
 -- Existing pending submissions require an explicit new submission, never a silent publication.
 if op='resubmit' then
  org:=private.tenant();
  select * into strict s from public.product_submissions where id=item and organization_id=org
    and state='pending' and review_reason is null for update;
  update public.product_submissions set state='changes' where id=item;
  payload:=jsonb_build_object('action','submit','id',item,'product',s.product,'stock',s.stock);
  op:='submit';
 end if;
 -- Filter out ordinary submissions before fetching history or evidence.
 if op='queue' then
  if (auth.jwt()->'app_metadata'->'sparegrid_admin') is distinct from 'true'::jsonb
    or not exists(select from public.profiles where id=auth.uid()) then
   raise exception 'Administrator required' using errcode='42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id',x.id,'product',x.product,'state',x.state,'company',o.name,'business',o.business_info,
    'reason',x.review_reason,'blocked',private.measurement_issue(x.product) is not null
       or x.review_reason='Missing required category specifications.',
    'duplicate',matched.code,
    'history',(select jsonb_agg(jsonb_build_object('event',event,'actor',actor_id,'time',created_at,'note',details->>'note') order by created_at)
       from public.audit_logs where organization_id=x.organization_id and details->>'submission'=x.id::text))
    order by (x.state='pending') desc,x.updated_at desc)
    from public.product_submissions x join public.organizations o on o.id=x.organization_id
    left join public.parts matched on not matched.is_demo
     and private.identity_key(matched.manufacturer)=private.identity_key(x.product->>'manufacturer')
     and private.identity_key(matched.manufacturer_number)=private.identity_key(x.product->>'number')
    where x.state<>'draft' and x.verification is distinct from 'automatic'),'[]');
 end if;
 result:=private.products_v10(payload);
 if op='approve' then
  -- The administrator checks and unique index ran in v10. Roll back an unsafe override.
  select * into strict s from public.product_submissions where id=item;
  if private.measurement_issue(s.product) is not null or s.review_reason='Missing required category specifications.' then
   raise exception 'Correct technical specifications first';
  end if;
  update public.parts set declaration='reviewed' where id=s.part_id;
  return result;
 elsif op is distinct from 'submit' then return result;
 end if;

 item:=(result#>>'{}')::uuid;
 select * into strict s from public.product_submissions where id=item and state='pending' for update;
 p:=s.product;
 -- Serialize decisions for normalized identities, including simultaneous first submissions.
 perform pg_advisory_xact_lock(hashtextextended(private.identity_key(p->>'manufacturer')||':'||private.identity_key(p->>'number'),0));
 select * into existing from public.parts
  where not is_demo and private.identity_key(manufacturer)=private.identity_key(p->>'manufacturer')
    and private.identity_key(manufacturer_number)=private.identity_key(p->>'number') for share;
 select id into cat from public.part_categories where name=p->>'category';
 issue:=private.measurement_issue(p);
 if issue is null then
  if existing.id is not null and (existing.category_id is distinct from cat or existing.specifications<>p->'specifications') then
   issue:='Catalogue conflict. Check the category and specifications against '||existing.code||'.';
  elsif exists(select from public.compatibility_rules r cross join lateral jsonb_array_elements_text(r.criteria->'required') k
    where r.category_id=cat and not ((p->'specifications') ? k.value)) then
   issue:='Missing required category specifications.';
  elsif payload->>'dispute'='true' then
   issue:='Supplier disputed the catalogue information. Review the evidence.';
  elsif private.identity_key(p->>'manufacturer') in ('unknown','none','na','n/a','tbd')
    or private.identity_key(p->>'number') in ('unknown','none','na','n/a','tbd')
    or concat_ws(' ',p->>'name',p->>'manufacturer',p->>'number',p->>'description') ~* '(https?://|www[.]|<script)' then
   issue:='Unusual identity or external link in product text. Check the source.';
  end if;
 end if;
 if issue is not null then
  update public.product_submissions set review_reason=issue,note='' where id=item;
 else
  if existing.id is null then
   insert into public.part_categories(name) values(p->>'category') on conflict(name) do nothing;
   select id into strict cat from public.part_categories where name=p->>'category';
   insert into public.parts(category_id,code,name,manufacturer,manufacturer_number,description,specifications,declaration)
    values(cat,'SG-'||upper(replace(item::text,'-','')),trim(p->>'name'),trim(p->>'manufacturer'),trim(p->>'number'),
      trim(p->>'description'),p->'specifications','supplier') returning id into canonical;
  else
   canonical:=existing.id;
   linked:=true;
  end if;
  update public.product_submissions set part_id=canonical,state='approved',verification='automatic',
    note=case when linked then 'Linked to existing catalogue entry '||existing.code else '' end,review_reason=null where id=item;
  -- The same all-or-nothing transaction uses the original tenant-scoped listing path.
  perform private.products_v10(jsonb_build_object('action','list','id',item));
 end if;
 insert into public.audit_logs(organization_id,actor_id,event,details)
  values(s.organization_id,auth.uid(),case when issue is not null then 'product.review_required'
   when linked then 'product.linked' else 'product.validated' end,
   jsonb_build_object('submission',item,'part',canonical,'note',issue));
 return result;
end $$;
revoke all on function public.products(jsonb) from public,anon;
grant execute on function public.products(jsonb) to authenticated;
commit;
