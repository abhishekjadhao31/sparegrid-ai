-- Synthetic catalogue for isolated demos and evaluation only. No supplier or approval assertions.
begin;
insert into public.part_categories(id,name) values(md5('sg-demo-category-1')::uuid,'DEMO Bearings'),(md5('sg-demo-category-5')::uuid,'DEMO Filters') on conflict(id) do nothing;
insert into public.parts(id,category_id,code,name,manufacturer,manufacturer_number,specifications,is_demo)
select md5(code)::uuid,md5('sg-demo-category-'||category)::uuid,code,name,'DEMO Maker',code,spec::jsonb,true from (values
('LAB-B25','DEMO sealed bearing',1,'{"bore_mm":25,"outer_mm":52,"width_mm":15}'),
('LAB-B26','DEMO sealed bearing',1,'{"bore_mm":26,"outer_mm":52,"width_mm":15}'),
('LAB-B27','DEMO sealed bearing',1,'{"bore_mm":25}'),
('LAB-F10','DEMO hydraulic filter',5,'{"pressure_bar":10,"microns":20}'),
('LAB-F20','DEMO air filter',5,'{"pressure_bar":2,"microns":30}'),
('LAB-F30','DEMO oil filter',5,'{"pressure_bar":5,"microns":30}')
) x(code,name,category,spec) on conflict(id) do nothing;
insert into public.part_aliases(part_id,alias) values(md5('LAB-B25')::uuid,'axis roller') on conflict do nothing;
commit;
