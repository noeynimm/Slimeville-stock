begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.staff values ('00000000-0000-4000-8000-000000000001','TEST_A','QA1','manager',true),('00000000-0000-4000-8000-000000000002','TEST_B','QA2','staff',true);
insert into public.memberships values ('00000000-0000-4000-8000-000000000001','CentralWorld'),('00000000-0000-4000-8000-000000000002','MegaBangna');
update public.inventory set on_hand=10,low_at=5 where sku='GL001' and branch='MegaBangna';
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare k uuid:=gen_random_uuid(); m public.movements; tid uuid;
begin
 if exists(select from public.inventory where branch<>'CentralWorld') then raise exception 'rls'; end if;
 begin update public.inventory set on_hand=99; raise exception 'write allowed'; exception when insufficient_privilege then null; end;
 begin perform public.post_stock(gen_random_uuid(),'use','MegaBangna','GL001',1); raise exception 'wrong branch'; exception when others then if sqlerrm<>'access_denied' then raise; end if; end;
 perform public.post_stock(gen_random_uuid(),'opening','CentralWorld','GL001',10,null,null,'count');
 select * into m from public.post_stock(k,'reserve','CentralWorld','GL001',7,'MegaBangna');
 tid:=m.transfer_id;
 perform public.post_stock(k,'reserve','CentralWorld','GL001',7,'MegaBangna');
 if (select available from public.inventory where sku='GL001')<>3 then raise exception 'duplicate'; end if;
 begin perform public.post_stock(gen_random_uuid(),'use','CentralWorld','GL001',4); raise exception 'oversold'; exception when others then if sqlerrm<>'insufficient_stock' then raise; end if; end;
 perform public.post_stock(gen_random_uuid(),'send','CentralWorld','GL001',7,null,tid);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 if exists(select from public.movements) then raise exception 'history leak'; end if;
 begin perform public.post_stock(gen_random_uuid(),'adjust','MegaBangna','GL001',99,null,null,'test'); raise exception 'staff adjusted'; exception when others then if sqlerrm<>'review_required' then raise; end if; end;
 perform public.post_stock(gen_random_uuid(),'receive','MegaBangna','GL001',2,null,tid);
 begin perform public.post_stock(gen_random_uuid(),'receive','MegaBangna','GL001',6,null,tid); raise exception 'over receipt'; exception when others then if sqlerrm<>'invalid_receipt' then raise; end if; end;
 perform public.post_stock(gen_random_uuid(),'receive','MegaBangna','GL001',5,null,tid);
 perform public.post_stock(gen_random_uuid(),'use','MegaBangna','GL001',12);
 perform public.post_stock(gen_random_uuid(),'use','MegaBangna','GL001',5);
 if (select total from public.stock_summary where sku='GL001') is distinct from 0::bigint then raise exception 'wrong total'; end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from sv_private.line_outbox where movement in(select id from public.movements where actor='00000000-0000-4000-8000-000000000002'))<>2 then raise exception 'alert count'; end if;
 if has_table_privilege('anon','public.inventory','SELECT') then raise exception 'anon'; end if;
end $$;
rollback;
