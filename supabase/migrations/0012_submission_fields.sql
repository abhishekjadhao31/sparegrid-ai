begin;
-- Validate at the write boundary, including direct RPC and legacy resubmissions.
create function private.check_submission_fields() returns trigger
language plpgsql set search_path='' as $$
declare
 p jsonb := new.product;
 k text;
begin
 if new.state in ('pending','approved') then
  foreach k in array array['manufacturer','number','name','description'] loop
   if (p->>k) !~ '[[:alnum:]]' then
    raise exception 'Missing product information: %', k;
   end if;
  end loop;
  foreach k in array array['material','profile'] loop
   if (p->'specifications'->>k) !~ '[[:alnum:]]' then
    raise exception 'Missing technical specification: %', k;
   end if;
  end loop;
 end if;
 return new;
end $$;
revoke all on function private.check_submission_fields() from public,anon,authenticated;
create trigger check_submission_fields before insert or update of state,product
 on public.product_submissions for each row execute function private.check_submission_fields();
commit;
