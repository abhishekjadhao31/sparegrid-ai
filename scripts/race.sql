-- Synthetic fixture only, loaded in an ephemeral cluster.
do $$
declare person text; org uuid; site uuid; listing uuid; report uuid; rid uuid; part uuid:=md5('LAB-B25')::uuid;
begin
 foreach person in array array['supplier','A','B'] loop
  insert into auth.users values(md5(person)::uuid);
  perform set_config('request.jwt.claim.sub',md5(person)::uuid::text,true);
  org:=public.onboard(person,person,'factory');
  perform private.enable_demo_catalogue(org);
  site:=(public.operations(jsonb_build_object('action','site','name',person,'latitude',60,'longitude',25))#>>'{}')::uuid;
  if person='supplier' then
   listing:=(public.operations(jsonb_build_object('action','stock','location_id',site,'part_id',part,'on_hand',5,'price',20,
    'active',true,'surplus',false,'condition','new','fulfilment_hours',1))#>>'{}')::uuid;
  else
   report:=(public.operations(jsonb_build_object('action','report','location_id',site,'part_id',part,'quantity',case when person='A' then 3 else 4 end,
    'machine','Motor','model','Test','description','Noise','requirements','{}'::jsonb,'urgency','critical','deadline',now()+interval '1 day','hourly_cost',100))#>>'{}')::uuid;
   rid:=(public.availability(jsonb_build_object('action','send','report',report,'listing',listing))#>>'{}')::uuid;
   perform set_config('request.jwt.claim.sub',md5('supplier')::uuid::text,true);
   perform public.orders(jsonb_build_object('action','confirm','request',rid,'count',5));
   perform public.orders(jsonb_build_object('action','quote','request',rid,'quantity',case when person='A' then 3 else 4 end,
    'price',20,'charges',0,'currency','EUR','prep',1,'hours',1,'valid_until',now()+interval '1 hour'));
  end if;
 end loop;
end $$;
