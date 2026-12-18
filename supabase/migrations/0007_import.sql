begin;
create function public.import_stock(payload jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare row_data jsonb; n int:=0;
begin
 if jsonb_array_length(payload) not between 1 and 100 then raise exception 'Invalid batch'; end if;
 for row_data in select value from jsonb_array_elements(payload) loop
  if row_data->>'action' is distinct from 'stock' or row_data?'id' then raise exception 'Insert only'; end if;
  perform public.operations(row_data);
  n:=n+1;
 end loop;
 return to_jsonb(n);
end $$;
revoke all on function public.import_stock(jsonb) from public,anon;
grant execute on function public.import_stock(jsonb) to authenticated;
commit;
