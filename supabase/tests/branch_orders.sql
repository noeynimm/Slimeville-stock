begin;
set local role anon;
do $$
declare
 rid uuid:=gen_random_uuid(); doc jsonb; move jsonb; i int; initial int;
begin
 if has_function_privilege('anon','public.live_admin(jsonb)','execute') or has_table_privilege('anon','public.transfers','select') then raise exception 'unexpected grant';end if;
 select count(*) into initial from public.branch_orders();
 perform public.desk_create('QA-ORDER-A','QA A','box','test',1,'QA',null);
 perform public.desk_create('QA-ORDER-B','QA B','box','test',1,'QA',null);
 perform public.desk_post(gen_random_uuid(),'in','Sukhumvit54','QA-ORDER-A',5,'QA');
 perform public.desk_post(gen_random_uuid(),'in','Sukhumvit54','QA-ORDER-B',5,'QA');
 doc:=jsonb_build_object('id',rid,'kind','order','branch','Sukhumvit54','destination','CentralWorld','sign','QA','items','[{"sku":"QA-ORDER-A","qty":3,"rev":0},{"sku":"QA-ORDER-B","qty":2,"rev":0}]'::jsonb);
 begin
  perform public.branch_order(jsonb_set(doc,'{items,1,qty}','9'));
  raise exception 'oversold';
 exception when others then if sqlerrm<>'insufficient_stock' then raise;end if;end;
 perform public.branch_order(doc);
 perform public.branch_order(doc);
 if (select count(*) from public.branch_orders())<>initial+1 or (select available from public.inventory where branch='Sukhumvit54' and sku='QA-ORDER-A')<>2 then raise exception 'reservation';end if;
 begin
  perform public.branch_order(jsonb_build_object('id',gen_random_uuid(),'order',rid,'stage',3,'kind','advance','sign','QA'));
  raise exception 'skipped stage';
 exception when others then if sqlerrm<>'stale' then raise;end if;end;
 for i in 1..4 loop
  move:=jsonb_build_object('id',gen_random_uuid(),'order',rid,'stage',i,'kind','advance','sign','QA');
  perform public.branch_order(move);
  perform public.branch_order(move);
  if (select on_hand from public.inventory where branch='Sukhumvit54' and sku='QA-ORDER-A')<>(case when i<3 then 5 else 2 end)
   or (select on_hand from public.inventory where branch='CentralWorld' and sku='QA-ORDER-A')<>(case when i<4 then 0 else 3 end) then raise exception 'wrong balances';end if;
 end loop;
 if not exists(select from public.branch_orders() where id=rid and jsonb_array_length(body->'events')=5 and not body?'request') then raise exception 'history';end if;
end $$;
rollback;
