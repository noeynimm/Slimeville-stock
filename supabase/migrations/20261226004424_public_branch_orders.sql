-- Public branch transfers have a signed name, never a borrowed staff identity.
alter table public.transfers alter column requested_by drop not null;
alter table public.movements drop constraint signed_guest,
 add constraint signed_guest check(actor is not null or (
 length(btrim(actor_name)) between 1 and 60 and
 (kind in ('in','use') or (kind in ('reserve','send','receive') and transfer_id is not null))));

create function sv_private.branch_orders() returns table(id uuid,created timestamptz,body jsonb)
language sql stable security definer set search_path='' as $$
 select d.id,d.created,d.body-'request' from sv_private.desk_docs d where d.kind='branch_order'
$$;
create function public.branch_orders() returns table(id uuid,created timestamptz,body jsonb)
language sql stable security invoker set search_path='' as $$select * from sv_private.branch_orders()$$;

create function sv_private.branch_order(doc jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 req uuid:=(doc->>'id')::uuid; kind_in text:=doc->>'kind';
 signer text:=sv_private.desk_signer(doc->>'sign'); note text:=coalesce(doc->>'note','');
 origin_in text:=doc->>'branch'; dest text:=doc->>'destination';
 ticket sv_private.desk_docs; step int:=0; line jsonb; lines jsonb:='[]';
 product public.products; stock public.inventory; transfer uuid; n int; target text;
 next_balance int; held int; mid uuid; event jsonb; previous jsonb;
begin
 if req is null or length(doc::text)>64000 or length(note)>500 then raise exception 'invalid';end if;
 perform pg_advisory_xact_lock(hashtextextended('desk'||req::text,0));
 select body->'request' into previous from sv_private.desk_docs where id=req;
 if found then
  if previous is distinct from doc then raise exception 'conflict';end if;
  return;
 end if;
 if kind_in='order' then
  if origin_in=dest or (select count(*) from public.branches where code in (origin_in,dest) and not inactive)<>2
    or coalesce(jsonb_array_length(doc->'items'),0) not between 1 and 200
    or (select count(distinct value->>'sku') from jsonb_array_elements(doc->'items'))<>jsonb_array_length(doc->'items')
    then raise exception 'invalid';end if;
 elsif kind_in='advance' then
  select * into strict ticket from sv_private.desk_docs where id=(doc->>'order')::uuid and kind='branch_order' for update;
  step:=(ticket.body->>'stage')::int+1;
  if step>4 or step is distinct from (doc->>'stage')::int then raise exception 'stale';end if;
  origin_in:=ticket.body->>'branch';dest:=ticket.body->>'destination';
 else raise exception 'invalid';end if;
 if step in (0,3,4) then
  target:=case when step=4 then dest else origin_in end;
  for line in select value from jsonb_array_elements(case when step=0 then doc->'items' else ticket.body->'items' end) order by value->>'sku' loop
   n:=(line->>'qty')::int;
   if n is null or n<1 then raise exception 'invalid';end if;
   select * into strict product from public.products where sku=line->>'sku' and not inactive for share;
   select * into strict stock from public.inventory where branch=target and sku=product.sku for update;
   if stock.on_hand is null then raise exception 'opening_required';end if;
   next_balance:=stock.on_hand;held:=stock.reserved;
   if step=0 then
    if product.revision is distinct from (line->>'rev')::int then raise exception 'stale';end if;
    if n>stock.available then raise exception 'insufficient_stock';end if;
    if not exists(select from public.inventory where branch=dest and sku=product.sku and on_hand is not null) then raise exception 'opening_required';end if;
    insert into public.transfers(origin,destination,sku,qty,state) values(origin_in,dest,product.sku,n,'reserved') returning id into transfer;
    held:=held+n;
    lines:=lines||jsonb_build_array(jsonb_build_object('sku',product.sku,'code',coalesce(product.display_sku,product.sku),'name',product.name,'unit',product.unit,'qty',n,'transfer',transfer));
   else
    transfer:=(line->>'transfer')::uuid;
    update public.transfers set state=case when step=3 then 'sent' else 'completed' end,received=case when step=4 then n else 0 end
     where id=transfer and origin=origin_in and destination=dest and sku=product.sku and qty=n and received=0
     and state=case when step=3 then 'reserved' else 'sent' end;
    if not found then raise exception 'stale';end if;
    if step=3 then held:=held-n;next_balance:=next_balance-n;else next_balance:=next_balance+n;end if;
   end if;
   update public.inventory set on_hand=next_balance,reserved=held where branch=target and sku=product.sku;
   insert into public.movements(actor,request_id,actor_name,branch,sku,product_name,unit,kind,qty,before_qty,after_qty,transfer_id)
   values(null,gen_random_uuid(),signer,target,product.sku,product.name,product.unit,case step when 0 then 'reserve' when 3 then 'send' else 'receive' end,n,stock.on_hand,next_balance,transfer) returning id into mid;
   if step=0 and ((next_balance-held=0 and stock.available>0) or (next_balance-held>0 and next_balance-held<=stock.low_at and stock.available>stock.low_at)) then
    insert into sv_private.line_outbox(movement,level) values(mid,case when next_balance-held=0 then 'empty' else 'low' end);
   end if;
  end loop;
 end if;
 event:=jsonb_build_object('stage',step,'sign',signer,'note',note,'time',clock_timestamp());
 if step=0 then
  insert into sv_private.desk_docs(id,kind,body) values(req,'branch_order',jsonb_build_object('request',doc,'branch',origin_in,'destination',dest,'stage',0,'sign',signer,'items',lines,'events',jsonb_build_array(event)));
 else
  update sv_private.desk_docs set body=body||jsonb_build_object('stage',step,'events',(body->'events')||jsonb_build_array(event)) where id=ticket.id;
  insert into sv_private.desk_docs(id,kind,body) values(req,'branch_step',jsonb_build_object('request',doc));
 end if;
end $$;
create function public.branch_order(doc jsonb) returns void language sql security invoker set search_path='' as $$select sv_private.branch_order($1)$$;
revoke all on function public.branch_orders(), public.branch_order(jsonb),sv_private.branch_orders(),sv_private.branch_order(jsonb) from public,anon,authenticated;
grant execute on function public.branch_orders(),public.branch_order(jsonb),sv_private.branch_orders(),sv_private.branch_order(jsonb) to anon,authenticated;
