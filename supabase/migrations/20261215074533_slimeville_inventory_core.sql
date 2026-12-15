create schema sv_private;
revoke all on schema sv_private from public, anon, authenticated;
grant usage on schema sv_private to authenticated;

create table public.branches(code text primary key, central boolean not null default false);
insert into public.branches values ('Sukhumvit54',true),('Sukhumvit49',false),('CentralWorld',false),('MegaBangna',false);
create table public.products(sku text primary key check(btrim(sku)<>''), name text not null check(btrim(name)<>''), unit text not null check(btrim(unit)<>''), category text not null);
create table public.staff(
 id uuid primary key references auth.users(id), staff_code text unique not null check(btrim(staff_code)<>''),
 display_name text not null check(length(btrim(display_name)) between 1 and 80),
 role text not null default 'staff' check(role in ('admin','manager','staff')), active boolean not null default false);
create table public.memberships(staff_id uuid references public.staff, branch text references public.branches, primary key(staff_id,branch));
create index memberships_branch on public.memberships(branch);
create table public.inventory(
 branch text references public.branches,sku text references public.products,
 on_hand integer check(on_hand>=0), reserved integer not null default 0 check(reserved between 0 and coalesce(on_hand,0)),
 available integer generated always as (on_hand-reserved) stored,
 low_at integer check(low_at>=0),primary key(branch,sku));
create index inventory_sku on public.inventory(sku);
create table public.transfers(
 id uuid primary key default gen_random_uuid(),origin text not null references public.branches,
 destination text not null references public.branches,sku text not null references public.products,
 qty integer not null check(qty>0), received integer not null default 0 check(received between 0 and qty),
 state text not null check(state in ('reserved','sent','partial','completed','cancelled')),
 requested_by uuid not null references public.staff,created_at timestamptz not null default now(),check(origin<>destination));
create index transfers_origin on public.transfers(origin,state);
create index transfers_dest on public.transfers(destination,state);
create index transfers_staff on public.transfers(requested_by);
create index transfers_sku on public.transfers(sku);
create table public.movements(
 id uuid primary key default gen_random_uuid(), actor uuid not null references public.staff,request_id uuid not null,
 actor_name text not null,branch text not null references public.branches,sku text not null references public.products,
 product_name text not null,unit text not null,kind text not null check(kind in ('opening','in','use','adjust','reserve','cancel','send','receive')),
 qty integer not null check(qty>=0), before_qty integer, after_qty integer not null check(after_qty>=0),
 transfer_id uuid references public.transfers, reason text, occurred_at timestamptz not null default clock_timestamp(),
 unique(actor,request_id));
create index movements_source on public.movements(branch,sku,occurred_at desc);
create index movements_time on public.movements(occurred_at desc);
create index movements_product on public.movements(sku,occurred_at desc);
create index movements_transfer on public.movements(transfer_id);
create table sv_private.line_outbox(
 movement uuid primary key references public.movements,level text not null check(level in ('low','empty')),
 queued_at timestamptz not null default now(), delivered_at timestamptz);
alter table sv_private.line_outbox enable row level security;
revoke all on sv_private.line_outbox from public,anon,authenticated;
create policy internal_only on sv_private.line_outbox for all to authenticated using(false) with check(false);

create function sv_private.allowed(b text default null,roles text[] default array['admin','manager','staff'])
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.staff s where s.id=auth.uid() and s.active and s.role=any(roles)
 and (s.role='admin' or exists(select from public.memberships m where m.staff_id=s.id and (b is null or m.branch=b))))
$$;
revoke all on function sv_private.allowed(text,text[]) from public,anon,authenticated;
grant execute on function sv_private.allowed(text,text[]) to authenticated;
alter table public.branches enable row level security;
revoke all on public.branches from public,anon,authenticated;
grant select on public.branches to authenticated;
create policy scoped_read on public.branches for select to authenticated using ((select sv_private.allowed()));
alter table public.products enable row level security;
revoke all on public.products from public,anon,authenticated;
grant select on public.products to authenticated;
create policy scoped_read on public.products for select to authenticated using ((select sv_private.allowed()));
alter table public.staff enable row level security;
revoke all on public.staff from public,anon,authenticated;
grant select on public.staff to authenticated;
create policy scoped_read on public.staff for select to authenticated using ((select sv_private.allowed(null,array['admin'])) or (id=(select auth.uid()) and active));
alter table public.memberships enable row level security;
revoke all on public.memberships from public,anon,authenticated;
grant select on public.memberships to authenticated;
create policy scoped_read on public.memberships for select to authenticated using ((select sv_private.allowed(null,array['admin'])) or (staff_id=(select auth.uid()) and sv_private.allowed(branch)));
alter table public.inventory enable row level security;
revoke all on public.inventory from public,anon,authenticated;
grant select on public.inventory to authenticated;
create policy scoped_read on public.inventory for select to authenticated using (sv_private.allowed(branch));
alter table public.transfers enable row level security;
revoke all on public.transfers from public,anon,authenticated;
grant select on public.transfers to authenticated;
create policy scoped_read on public.transfers for select to authenticated using (sv_private.allowed(origin) or sv_private.allowed(destination));
alter table public.movements enable row level security;
revoke all on public.movements from public,anon,authenticated;
grant select on public.movements to authenticated;
create policy scoped_read on public.movements for select to authenticated using (sv_private.allowed(branch));
create view public.stock_summary with(security_invoker=true) as
 select sku, count(*) as locations,count(on_hand) as verified,
 case when count(*)=count(on_hand) then sum(on_hand) end as total,
 case when count(*)=count(on_hand) then sum(available) end as available
 from public.inventory group by sku;
revoke all on public.stock_summary from public,anon,authenticated;
grant select on public.stock_summary to authenticated;
create function sv_private.post_stock(p_request uuid,p_kind text,p_branch text,p_sku text,p_qty integer,p_destination text default null,p_transfer uuid default null,p_reason text default null)
returns public.movements language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); person text; old public.inventory; t public.transfers; e public.movements;
 next_qty integer; held integer; after_free integer;
begin
 if not sv_private.allowed(p_branch) or p_branch is null then raise exception 'access_denied'; end if;
 if p_request is null or p_kind is null or p_sku is null or p_qty is null or p_qty<0
 or (p_qty=0 and p_kind not in ('opening','adjust')) or length(p_reason)>500
 or (p_kind='reserve')<>(p_destination is not null)
 or (p_kind in ('send','cancel','receive'))<>(p_transfer is not null)
 then raise exception 'invalid_input'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_request::text,0));
 select * into e from public.movements where actor=u and request_id=p_request;
 if found then
  if (e.kind,e.branch,e.sku,e.qty,e.reason) is distinct from (p_kind,p_branch,p_sku,p_qty,p_reason)
  or (p_kind='reserve' and not exists(select from public.transfers where id=e.transfer_id and destination=p_destination))
  or (p_transfer is not null and p_transfer<>e.transfer_id) then raise exception 'request_conflict'; end if;
  return e;
 end if;
 select display_name into strict person from public.staff where id=u and active;
 if p_transfer is not null then
  select * into t from public.transfers where id=p_transfer and sku=p_sku
   and (case when p_kind='receive' then destination else origin end)=p_branch for update;
  if not found then raise exception 'invalid_transfer'; end if;
 end if;
 select * into old from public.inventory where branch=p_branch and sku=p_sku for update;
 if not found or (old.on_hand is null)<>(p_kind='opening') then raise exception 'check_opening_balance'; end if;
 next_qty:=old.on_hand; held:=old.reserved;
 case p_kind
 when 'opening','adjust' then
  if not sv_private.allowed(p_branch,array['manager','admin']) or nullif(btrim(p_reason),'') is null then raise exception 'review_required'; end if;
  next_qty:=p_qty;
 when 'in' then next_qty:=next_qty+p_qty;
 when 'use' then next_qty:=next_qty-p_qty;
 when 'reserve' then
  if p_destination=p_branch or not exists(select from public.inventory where branch=p_destination and sku=p_sku and on_hand is not null)
  then raise exception 'invalid_destination'; end if;
  insert into public.transfers(origin,destination,sku,qty,state,requested_by)
  values(p_branch,p_destination,p_sku,p_qty,'reserved',u) returning * into t;
  held:=held+p_qty;
 when 'cancel','send' then
  if t.state<>'reserved' or t.qty<>p_qty then raise exception 'invalid_transfer'; end if;
  held:=held-p_qty;
  if p_kind='send' then next_qty:=next_qty-p_qty; end if;
  update public.transfers set state=case when p_kind='send' then 'sent' else 'cancelled' end where id=t.id;
 when 'receive' then
  if t.state not in ('sent','partial') or p_qty>t.qty-t.received then raise exception 'invalid_receipt'; end if;
  next_qty:=next_qty+p_qty;
  update public.transfers set received=received+p_qty,state=case when received+p_qty=qty then 'completed' else 'partial' end where id=t.id;
 else raise exception 'invalid_kind';
 end case;
 if next_qty<held or held<0 then raise exception 'insufficient_stock'; end if;
 update public.inventory set on_hand=next_qty,reserved=held where branch=p_branch and sku=p_sku;
 insert into public.movements(actor,request_id,actor_name,branch,sku,product_name,unit,kind,qty,before_qty,after_qty,transfer_id,reason)
 select u,p_request,person,p_branch,p_sku,name,unit,p_kind,p_qty,old.on_hand,next_qty,t.id,p_reason from public.products where sku=p_sku returning * into strict e;
 after_free:=next_qty-held;
 if (after_free=0 and old.available>0) or (after_free>0 and after_free<=old.low_at and old.available>old.low_at) then
  insert into sv_private.line_outbox(movement,level) values(e.id,case when after_free=0 then 'empty' else 'low' end);
 end if;
 return e;
end $$;
create function public.post_stock(p_request uuid,p_kind text,p_branch text,p_sku text,p_qty integer,p_destination text default null,p_transfer uuid default null,p_reason text default null)
returns public.movements language sql security invoker set search_path='' as $$
 select sv_private.post_stock(p_request,p_kind,p_branch,p_sku,p_qty,p_destination,p_transfer,p_reason)
$$;
revoke all on function public.post_stock(uuid,text,text,text,integer,text,uuid,text) from public,anon,authenticated;
grant execute on function public.post_stock(uuid,text,text,text,integer,text,uuid,text) to authenticated;
revoke all on function sv_private.post_stock(uuid,text,text,text,integer,text,uuid,text) from public,anon,authenticated;
grant execute on function sv_private.post_stock(uuid,text,text,text,integer,text,uuid,text) to authenticated;
