begin;
insert into auth.users(id,email,email_confirmed_at,confirmation_sent_at,is_anonymous) values
('00000000-0000-4000-8000-000000000011','qa-owner@example.invalid',now(),now(),false),
('00000000-0000-4000-8000-000000000012','qa-staff@example.invalid',now(),now(),false);
insert into sv_private.first_admin(email) values('qa-owner@example.invalid');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000012';
do $$begin if public.claim_owner() then raise exception 'unauthorized'; end if; end$$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000011';
do $$begin
 if not public.claim_owner() then raise exception 'claim failed'; end if;
 perform public.add_product('qa-sv','QA','box','qa',10);
 if (select count(*) from public.inventory where sku='QA-SV' and on_hand is null)<>4 then raise exception 'missing stock'; end if;
 begin perform public.add_product('QA-SV','QA','box','qa');raise exception 'duplicate'; exception when unique_violation then null;end;
end$$;
set local role service_role;
select public.manage_employee('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000012','SV1234567890','QA','staff',true,array['CentralWorld'],true);
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000012';
do $$begin
 if (select count(*) from public.inventory where sku='QA-SV')<>1 then raise exception 'scope error'; end if;
 begin perform public.add_product('QA-SV2','QA','box','qa');raise exception 'staff created'; exception when others then if sqlerrm<>'access_denied' then raise; end if;end;
end$$;
set local role service_role;
select public.manage_employee('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000012','SV1234567890','QA','staff',false,array['CentralWorld'],false);
set local role authenticated;
do $$begin if exists(select from public.products) then raise exception 'disabled'; end if;end$$;
rollback;
