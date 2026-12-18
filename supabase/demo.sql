-- Explicit opt-in synthetic fixtures. Never sourced from real businesses or manufacturers.
begin;
insert into public.part_categories(id,name)
select md5('sg-demo-category-'||i)::uuid,'DEMO '||(array['Bearings','Motors','Belts','Seals','Filters'])[i]
from generate_series(1,5) i on conflict(id) do nothing;
insert into public.organizations(id,name,kind,is_demo)
select md5('sg-demo-org-'||i)::uuid,'DEMO Organization '||i,(array['factory','dealer','workshop'])[1+i%3],true
from generate_series(1,20) i on conflict(id) do nothing;
insert into public.locations(id,organization_id,name)
select md5('sg-demo-site-'||i)::uuid,md5('sg-demo-org-'||i)::uuid,'DEMO Site '||i
from generate_series(1,20) i on conflict(id) do nothing;
insert into public.parts(id,category_id,code,name,specifications,is_demo)
select md5('sg-demo-part-'||i)::uuid,md5('sg-demo-category-'||(1+i%5))::uuid,'DEMO-'||i,
 'DEMO '||(array['Bearing','Motor','Belt','Seal','Filter'])[1+i%5]||' '||i,
 jsonb_build_object((array['bore_mm','power_kw','length_mm','diameter_mm','microns'])[1+i%5],1+i%29),true
from generate_series(1,100) i on conflict(id) do nothing;
insert into public.inventory(id,organization_id,location_id,part_id,is_demo,condition,price,currency,on_hand,reserved,last_confirmed_at)
select md5('sg-demo-stock-'||i)::uuid,md5('sg-demo-org-'||site)::uuid,md5('sg-demo-site-'||site)::uuid,
 md5('sg-demo-part-'||(1+i%100))::uuid,true,(array['new','used','refurbished'])[1+i%3],
 15+i*1.25,'EUR',1+i%12,0,'2026-01-01T00:00:00Z'
from (select i,1+(i+i/100)%20 as site from generate_series(0,199) i) listings
on conflict(id) do nothing;
commit;
