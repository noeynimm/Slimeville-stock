begin;
set local role anon;
do $$declare k uuid:=gen_random_uuid();begin
 if has_table_privilege('anon','public.staff','select') or has_table_privilege('anon','public.movements','select') or has_table_privilege('anon','public.inventory','update') then raise exception 'permissions'; end if;
 begin perform public.desk_create('QA-ANON','Test','unit','QA',0,'   ');raise exception 'blank';exception when others then if sqlerrm<>'invalid_signer' then raise;end if;end;
 perform public.desk_create('QA-ANON','Test','unit','QA',0,'นิด');
 if (select count(*) from public.inventory where sku='QA-ANON' and on_hand=0)<>4 then raise exception 'branches'; end if;
 begin perform public.desk_post(k,'in','CentralWorld','QA-ANON',4,null);raise exception 'blank';exception when others then if sqlerrm<>'invalid_signer' then raise;end if;end;
 perform public.desk_post(k,'in','CentralWorld','QA-ANON',4,'เอ');
 perform public.desk_post(k,'in','CentralWorld','QA-ANON',4,'เอ');
 perform public.desk_post(gen_random_uuid(),'use','CentralWorld','QA-ANON',2,'บี');
 if not exists(select from public.desk_history() where sku='QA-ANON' and actor_name='บี' and after_qty=2) then raise exception 'ledger'; end if;
 begin perform public.desk_post(gen_random_uuid(),'use','CentralWorld','QA-ANON',3,'นิด');raise exception 'oversell';exception when others then if sqlerrm<>'insufficient_stock' then raise;end if;end;
end $$;
rollback;