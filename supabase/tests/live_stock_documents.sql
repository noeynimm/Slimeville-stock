-- Run in an isolated copy with a configured admin. Never commit the test transaction.
begin;
set local role anon;
select public.live_submit(jsonb_build_object('id',gen_random_uuid(),'kind','create','sku','SV-ROLLBACK-TEST','name','Test','unit','box','category','test','sign','QA','low',5));
select public.live_submit(jsonb_build_object('id',gen_random_uuid(),'kind','in','branch','Sukhumvit54','sign','QA','items','[{"sku":"SV-ROLLBACK-TEST","qty":5,"rev":0}]'::jsonb));
do $$begin
 if has_function_privilege('anon','public.live_admin(jsonb)','execute') then raise exception 'bad_grant'; end if;
 begin perform public.live_submit(jsonb_build_object('id',gen_random_uuid(),'kind','use','branch','Sukhumvit54','sign','QA','items','[{"sku":"SV-ROLLBACK-TEST","qty":2,"rev":0},{"sku":"SV-ROLLBACK-TEST","qty":9,"rev":0}]'::jsonb));
 exception when others then if sqlerrm<>'insufficient_stock' then raise;end if;end;
end$$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from public.staff where active and role='admin' limit 1),true);
set local role authenticated;
select public.live_admin(jsonb_build_object('id',gen_random_uuid(),'kind','count','branch','Sukhumvit54','sku','SV-ROLLBACK-TEST','qty',6,'before',5,'rev',0,'reason','QA'));
select public.live_admin(jsonb_build_object('id',gen_random_uuid(),'kind','edit','sku','SV-ROLLBACK-TEST','name','Test2','code','SV-TEST2','unit','box','category','test','rev',0,'inactive',false,'reason','QA'));
select public.live_admin(jsonb_build_object('id',gen_random_uuid(),'kind','order','branch','Sukhumvit54','destination','CentralWorld','items','[{"sku":"SV-ROLLBACK-TEST","qty":2,"rev":1}]'::jsonb));
do $$declare ticket text;begin select e->>'id' into strict ticket from jsonb_array_elements(public.live_admin('{"kind":"read"}')) e where e->'body'->'items'->0->>'sku'='SV-ROLLBACK-TEST' and e->>'kind'='order'; for i in 1..4 loop perform public.live_admin(jsonb_build_object('id',gen_random_uuid(),'kind','advance','order',ticket,'stage',i));end loop;end$$;
select public.live_admin(jsonb_build_object('id',gen_random_uuid(),'kind','branch','branch','QA Site','new',true,'inactive',false,'central',false,'limits','{}'::jsonb));
select public.live_admin(jsonb_build_object('id',gen_random_uuid(),'kind','purchase','company','QA','branch','QA Site','items','[{"sku":"SV-ROLLBACK-TEST","qty":2,"rev":1}]'::jsonb));
do $$declare t text;begin select e->>'id' into strict t from jsonb_array_elements(public.live_admin('{"kind":"read"}')) e where e->>'kind'='purchase' and e->'body'->>'branch'='QA Site'; perform public.live_admin(jsonb_build_object('id',gen_random_uuid(),'kind','purchase_receive','order',t));end$$;
select branch,on_hand from public.inventory where sku='SV-ROLLBACK-TEST';rollback;
