-- Keep immutable internal SKU references. A display code can change without rewriting ledger keys.
alter table public.products add column display_sku text, add column dimension text not null default '',
 add column inactive boolean not null default false, add column revision integer not null default 0;
create unique index sv_display_sku on public.products(lower(coalesce(display_sku,sku)));
alter table public.branches add column inactive boolean not null default false;
create table sv_private.desk_docs (
 id uuid primary key, kind text not null, actor uuid, body jsonb not null,
 created timestamptz not null default clock_timestamp());
alter table sv_private.desk_docs enable row level security;
revoke all on sv_private.desk_docs from public,anon,authenticated;
create policy private_docs on sv_private.desk_docs for all to authenticated using(false) with check(false);
create table public.catalog_options (
 kind text not null check(kind in ('unit','category')), label text not null check(length(trim(label)) between 1 and 100),
 primary key(kind,label));
create unique index sv_label on public.catalog_options(kind,lower(label));
alter table public.catalog_options enable row level security;
revoke all on public.catalog_options from public,anon,authenticated;
grant select on public.catalog_options to anon,authenticated;
create policy catalog_options_read on public.catalog_options for select to anon,authenticated using(true);

create function sv_private.live_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.actor is null and (exists(select from public.products where sku=new.sku and inactive)
 or exists(select from public.branches where code=new.branch and inactive)) then raise exception 'inactive'; end if;
 return new;
end $$;
revoke all on function sv_private.live_guard() from public,anon,authenticated;
create trigger live_guard before insert on public.movements for each row execute function sv_private.live_guard();

create function sv_private.live_submit(doc jsonb) returns void language plpgsql security definer set search_path='' as $$
declare rid uuid:=(doc->>'id')::uuid; k text:=doc->>'kind'; item jsonb; code text;
 signer text:=sv_private.desk_signer(doc->>'sign'); old sv_private.desk_docs;
begin
 if rid is null or length(doc::text)>280000 or length(doc->>'note')>500 then raise exception 'invalid';end if;
 perform pg_advisory_xact_lock(hashtextextended('desk'||rid::text,0));
 select * into old from sv_private.desk_docs where id=rid;
 if found then
  if old.actor is not null or old.body is distinct from (doc-'photo') then raise exception 'conflict';end if;
  return;
 end if;
 if k='create' then
  if length(doc->>'dimension')>100 or length(doc->>'vendor')>150 then raise exception 'invalid';end if;
  code:=sv_private.desk_create(doc->>'sku',doc->>'name',doc->>'unit',doc->>'category',(doc->>'low')::int,signer,doc->>'photo');
  update public.products set dimension=coalesce(doc->>'dimension','') where sku=code;
 elsif k in ('in','use') and jsonb_array_length(doc->'items') between 1 and 200 then
  for item in select value from jsonb_array_elements(doc->'items') order by value->>'sku' loop
   perform 1 from public.products where sku=item->>'sku' and not inactive and revision=(item->>'rev')::int for share;
   if not found then raise exception 'stale';end if;
   perform sv_private.desk_post(gen_random_uuid(),k,doc->>'branch',item->>'sku',(item->>'qty')::int,signer);
  end loop;
 else raise exception 'invalid';end if;
 insert into sv_private.desk_docs values(rid,k,null,doc-'photo',clock_timestamp());
end $$;
create function public.live_submit(doc jsonb) returns void language sql security invoker set search_path='' as $$select sv_private.live_submit($1)$$;
revoke all on function public.live_submit(jsonb),sv_private.live_submit(jsonb) from public,anon,authenticated;
grant execute on function public.live_submit(jsonb),sv_private.live_submit(jsonb) to anon;

create function sv_private.live_admin(doc jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare rid uuid:=(doc->>'id')::uuid; k text:=doc->>'kind'; s text:=doc->>'sku'; br text:=doc->>'branch';
 reason text:=nullif(trim(doc->>'reason'),''); old public.inventory; pr public.products;
 item jsonb; movement public.movements; dest text:=doc->>'destination'; bundle jsonb:='[]'; ticket sv_private.desk_docs; stage int;
begin
 if auth.uid() is null or not sv_private.allowed(null,array['admin']) then raise exception 'denied';end if;
 if k='read' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'time',created,'kind',kind,'body',case when actor is null then jsonb_build_object(
    'sku',upper(trim(body->>'sku')),'vendor',body->>'vendor','note',body->>'note','sign',body->>'sign','branch',body->>'branch') else body end) order by created)
    from sv_private.desk_docs),'[]');
 end if;
 if rid is null or length(doc::text)>300000 or length(doc->>'note')>500 then raise exception 'invalid';end if;
 perform pg_advisory_xact_lock(hashtextextended('desk'||rid::text,0));
 if exists(select from sv_private.desk_docs where id=rid) then raise exception 'duplicate';end if;
 if k='count' then
  select * into strict pr from public.products where sku=s and revision=(doc->>'rev')::int for share;
  select * into strict old from public.inventory where branch=br and sku=s for update;
  if old.on_hand is distinct from (doc->>'before')::int or reason is null then raise exception 'stale';end if;
  perform sv_private.post_stock(rid,case when old.on_hand is null then 'opening' else 'adjust' end,br,s,(doc->>'qty')::int,null,null,reason);
 elsif k='edit' then
  select * into strict pr from public.products where sku=s and revision=(doc->>'rev')::int for update;
  if reason is null or coalesce(length(trim(doc->>'name')),0) not between 1 and 150 or
   coalesce(length(trim(doc->>'unit')),0) not between 1 and 30 or coalesce(length(trim(doc->>'category')),0) not between 1 and 100
   or coalesce(doc->>'code','') !~ '^[A-Z0-9][A-Z0-9._-]{0,63}$' and doc->>'code' is distinct from coalesce(pr.display_sku,pr.sku)
   or length(doc->>'dimension')>100 or length(doc->>'vendor')>150 or exists(select from public.products where lower(sku)=lower(doc->>'code') and sku<>s)
   then raise exception 'invalid';end if;
  if (pr.unit<>doc->>'unit' or (doc->>'inactive')::boolean) and exists(select from public.transfers where sku=s and state in ('reserved','sent','partial')) then raise exception 'pending_transfer';end if;
  doc:=doc||jsonb_build_object('previous',to_jsonb(pr));
  update public.products set display_sku=doc->>'code',name=trim(doc->>'name'),unit=trim(doc->>'unit'),category=trim(doc->>'category'),
   dimension=coalesce(doc->>'dimension',''),inactive=(doc->>'inactive')::boolean,revision=revision+1 where sku=s;
  if doc->>'low' is not null then update public.inventory set low_at=(doc->>'low')::int where sku=s;end if;
  if doc->>'photo' is not null then insert into public.product_photos(sku,jpeg) values(s,doc->>'photo') on conflict(sku) do update set jpeg=excluded.jpeg;end if;
 elsif k='option' then
  insert into public.catalog_options values(doc->>'type',trim(doc->>'label'));
 elsif k='supplier' then
  if coalesce(length(trim(doc->>'company')),0) not between 1 and 150 or length(doc::text)>6000 then raise exception 'invalid';end if;
 elsif k='branch' then
  if coalesce(length(trim(br)),0) not between 1 and 60 then raise exception 'invalid';end if;
  lock table public.products in share mode;
  if (doc->>'new')::boolean then
   insert into public.branches(code,central,inactive) values(br,(doc->>'central')::boolean,(doc->>'inactive')::boolean);
   insert into public.inventory(branch,sku,on_hand,low_at) select br,p.sku,0,(doc->'limits'->>p.sku)::int from public.products p;
   for item in select value from jsonb_array_elements(doc->'items') order by value->>'sku' loop
    if (item->>'qty')::int=0 then continue;end if;
    if doc->>'source' is not null then
     perform sv_private.post_stock(gen_random_uuid(),'use',doc->>'source',item->>'sku',(item->>'qty')::int,null,null,'เปิดสาขา '||br);
    end if;
    perform sv_private.post_stock(gen_random_uuid(),'in',br,item->>'sku',(item->>'qty')::int,null,null,'ยอดเริ่มต้น');
   end loop;
  else
   update public.branches set central=(doc->>'central')::boolean,inactive=(doc->>'inactive')::boolean where code=br;
   if not found then raise exception 'invalid';end if;
   update public.inventory set low_at=(doc->'limits'->>sku)::int where branch=br and (doc->'limits') ? sku;
  end if;
 elsif k='purchase' then
  if coalesce(jsonb_array_length(doc->'items'),0) not between 1 and 200 or not exists(select from public.branches where code=br and not inactive) or nullif(trim(doc->>'company'),'') is null then raise exception 'invalid';end if;
  for item in select value from jsonb_array_elements(doc->'items') loop
   select * into strict pr from public.products where sku=item->>'sku' and not inactive and revision=(item->>'rev')::int;
   if coalesce((item->>'qty')::int,0)<1 then raise exception 'invalid';end if;
   bundle:=bundle||jsonb_build_array(item||jsonb_build_object('name',pr.name,'unit',pr.unit,'code',coalesce(pr.display_sku,pr.sku)));
  end loop;
  doc:=doc||jsonb_build_object('items',bundle,'stage',0);
 elsif k='purchase_receive' then
  select * into strict ticket from sv_private.desk_docs where id=(doc->>'order')::uuid and kind='purchase' and body->>'stage'='0' for update;
  for item in select value from jsonb_array_elements(ticket.body->'items') order by value->>'sku' loop
   perform 1 from public.products where sku=item->>'sku' and unit=item->>'unit' and not inactive for share;
   if not found then raise exception 'stale';end if;
   perform sv_private.post_stock(gen_random_uuid(),'in',ticket.body->>'branch',item->>'sku',(item->>'qty')::int,null,null,'PO '||ticket.id::text);
  end loop;
  update sv_private.desk_docs set body=jsonb_set(body,'{stage}','1') where id=ticket.id;
 elsif k='order' then
  if exists(select from public.branches where code in (br,dest) and inactive) then raise exception 'inactive';end if;
  if coalesce(jsonb_array_length(doc->'items'),0) not between 1 and 200 then raise exception 'invalid';end if;
  for item in select value from jsonb_array_elements(doc->'items') order by value->>'sku' loop
   select * into strict pr from public.products where sku=item->>'sku' and not inactive and revision=(item->>'rev')::int for share;
   movement:=sv_private.post_stock(gen_random_uuid(),'reserve',br,pr.sku,(item->>'qty')::int,dest,null,null);
   bundle:=bundle||jsonb_build_array(jsonb_build_object('sku',pr.sku,'code',coalesce(pr.display_sku,pr.sku),'name',pr.name,'unit',pr.unit,'qty',movement.qty,'transfer',movement.transfer_id));
  end loop;
  doc:=doc||jsonb_build_object('items',bundle,'stage',0);
 elsif k='advance' then
  select * into strict ticket from sv_private.desk_docs where id=(doc->>'order')::uuid and kind='order' for update;
  stage:=(ticket.body->>'stage')::int+1;
  if stage>4 or stage is distinct from (doc->>'stage')::int then raise exception 'stale';end if;
  if stage>=3 then
   for item in select value from jsonb_array_elements(ticket.body->'items') loop
    perform sv_private.post_stock(gen_random_uuid(),case when stage=3 then 'send' else 'receive' end,
    case when stage=3 then ticket.body->>'branch' else ticket.body->>'destination' end,item->>'sku',(item->>'qty')::int,null,(item->>'transfer')::uuid,null);
   end loop;
  end if;
  update sv_private.desk_docs set body=jsonb_set(body,'{stage}',to_jsonb(stage)) where id=ticket.id;
 else raise exception 'invalid';end if;
 insert into sv_private.desk_docs values(rid,k,auth.uid(),doc-'photo',clock_timestamp());
 return to_jsonb(rid);
end $$;
create function public.live_admin(doc jsonb) returns jsonb language sql security invoker set search_path='' as $$select sv_private.live_admin($1)$$;
revoke all on function public.live_admin(jsonb),sv_private.live_admin(jsonb) from public,anon,authenticated;
grant execute on function public.live_admin(jsonb),sv_private.live_admin(jsonb) to authenticated;
