-- Public inventory desk. No access to auth, staff, raw ledger, or direct table writes.
alter table public.products add column signed_by text, add column added_at timestamptz;
alter table public.movements alter column actor drop not null;
alter table public.movements add constraint signed_guest check(actor is not null or (kind in ('in','use') and length(btrim(actor_name)) between 1 and 60));
create unique index guest_request on public.movements(request_id) where actor is null;
grant usage on schema sv_private to anon;
grant select on public.products to anon;
create policy desk_read on public.products for select to anon using(true);
grant select on public.branches to anon;
create policy desk_read on public.branches for select to anon using(true);
grant select on public.inventory to anon;
create policy desk_read on public.inventory for select to anon using(true);
grant select on public.product_photos to anon;
create policy desk_read on public.product_photos for select to anon using(true);

create function sv_private.desk_signer(n text) returns text language plpgsql immutable set search_path='' as $$
begin
 if n is null or length(btrim(n)) not between 1 and 60 or n ~ '[[:cntrl:]]' or n !~ '[A-Za-z0-9ก-ฮ]' then raise exception 'invalid_signer'; end if;
 return btrim(n);
end $$;
revoke all on function sv_private.desk_signer(text) from public,anon,authenticated;

create function sv_private.desk_post(p_request uuid,p_kind text,p_branch text,p_sku text,p_qty integer,p_signer text)
returns integer language plpgsql security definer set search_path='' as $$
declare
 signer text:=sv_private.desk_signer(p_signer);
 old public.inventory; prev public.movements; balance integer; free integer; mid uuid;
begin
 if p_request is null or p_kind is null or p_kind not in ('in','use') or p_qty is null or p_qty<1 then raise exception 'invalid_input'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into prev from public.movements where actor is null and request_id=p_request;
 if found then
  if (prev.kind,prev.branch,prev.sku,prev.qty,prev.actor_name) is distinct from (p_kind,p_branch,p_sku,p_qty,signer) then raise exception 'conflict'; end if;
  return prev.after_qty;
 end if;
 select * into old from public.inventory where branch=p_branch and sku=p_sku for update;
 if not found or old.on_hand is null then raise exception 'opening_required'; end if;
 if p_kind='use' and p_qty>old.available then raise exception 'insufficient_stock'; end if;
 balance:=old.on_hand+case when p_kind='use' then -p_qty else p_qty end;
 update public.inventory set on_hand=balance where branch=p_branch and sku=p_sku;
 insert into public.movements(actor,request_id,actor_name,branch,sku,product_name,unit,kind,qty,before_qty,after_qty)
 select null,p_request,signer,p_branch,p_sku,name,unit,p_kind,p_qty,old.on_hand,balance from public.products where sku=p_sku returning id into strict mid;
 free:=balance-old.reserved;
 if (free=0 and old.available>0) or (free>0 and free<=old.low_at and old.available>old.low_at) then
  insert into sv_private.line_outbox(movement,level) values(mid,case when free=0 then 'empty' else 'low' end);
 end if;
 return balance;
end $$;
create function public.desk_post(p_request uuid,p_kind text,p_branch text,p_sku text,p_qty integer,p_signer text)
returns integer language sql security invoker set search_path='' as $$select sv_private.desk_post($1,$2,$3,$4,$5,$6)$$;

create function sv_private.desk_create(p_sku text,p_name text,p_unit text,p_category text,p_low integer,p_signer text,p_photo text default null)
returns text language plpgsql security definer set search_path='' as $$
declare k text:=upper(btrim(p_sku)); signer text:=sv_private.desk_signer(p_signer);
begin
 if k is null or k !~ '^[A-Z0-9][A-Z0-9._-]{0,63}$' or p_low<0
 or coalesce(length(btrim(p_name)),0) not between 1 and 150
 or coalesce(length(btrim(p_unit)),0) not between 1 and 30
 or coalesce(length(btrim(p_category)),0) not between 1 and 100 then raise exception 'invalid_input'; end if;
 insert into public.products(sku,name,unit,category,signed_by,added_at) values(k,btrim(p_name),btrim(p_unit),btrim(p_category),signer,clock_timestamp());
 insert into public.inventory(branch,sku,low_at,on_hand) select code,k,p_low,0 from public.branches;
 if p_photo is not null then insert into public.product_photos(sku,jpeg) values(k,p_photo); end if;
 return k;
end $$;
create function public.desk_create(p_sku text,p_name text,p_unit text,p_category text,p_low integer,p_signer text,p_photo text default null)
returns text language sql security invoker set search_path='' as $$select sv_private.desk_create($1,$2,$3,$4,$5,$6,$7)$$;

create function sv_private.desk_history() returns table(id uuid,occurred_at timestamptz,branch text,sku text,product_name text,unit text,kind text,qty integer,after_qty integer,actor_name text)
language sql stable security definer set search_path='' as $$
 select m.id,m.occurred_at,m.branch,m.sku,m.product_name,m.unit,m.kind,m.qty,m.after_qty,
 case when m.actor is null then m.actor_name when m.kind='opening' then 'ยอดเปิด' else 'ผู้ใช้เดิม' end from public.movements m
$$;
create function public.desk_history() returns table(id uuid,occurred_at timestamptz,branch text,sku text,product_name text,unit text,kind text,qty integer,after_qty integer,actor_name text)
language sql stable security invoker set search_path='' as $$select * from sv_private.desk_history()$$;
revoke all on function sv_private.desk_history() from public,anon,authenticated;
grant execute on function sv_private.desk_history() to anon;
revoke all on function sv_private.desk_create(text,text,text,text,integer,text,text) from public,anon,authenticated;
grant execute on function sv_private.desk_create(text,text,text,text,integer,text,text) to anon;
revoke all on function sv_private.desk_post(uuid,text,text,text,integer,text) from public,anon,authenticated;
grant execute on function sv_private.desk_post(uuid,text,text,text,integer,text) to anon;
revoke all on function public.desk_history() from public,anon,authenticated;
grant execute on function public.desk_history() to anon;
revoke all on function public.desk_create(text,text,text,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.desk_create(text,text,text,text,integer,text,text) to anon;
revoke all on function public.desk_post(uuid,text,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.desk_post(uuid,text,text,text,integer,text) to anon;

create function sv_private.desk_photo(p_sku text,p_jpeg text) returns void language sql security definer set search_path='' as $$
 insert into public.product_photos(sku,jpeg) values(p_sku,p_jpeg)
$$;
create function public.desk_photo(p_sku text,p_jpeg text) returns void language sql security invoker set search_path='' as $$select sv_private.desk_photo($1,$2)$$;
revoke all on function public.desk_photo(text,text),sv_private.desk_photo(text,text) from public,anon,authenticated;
grant execute on function public.desk_photo(text,text),sv_private.desk_photo(text,text) to anon;
