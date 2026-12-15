create unique index products_normalized on public.products(upper(btrim(sku)));
create table sv_private.first_admin(email text primary key, claimed uuid unique references public.staff);
create table sv_private.admin_log(id bigint generated always as identity primary key,actor uuid not null,action text not null,subject text not null,at timestamptz not null default now());
alter table sv_private.first_admin enable row level security;
alter table sv_private.admin_log enable row level security;
revoke all on sv_private.first_admin,sv_private.admin_log from public,anon,authenticated;
create policy internal on sv_private.first_admin to authenticated using(false) with check(false);
create policy internal on sv_private.admin_log to authenticated using(false) with check(false);

create function sv_private.claim_owner() returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); mail text;
begin
 select lower(email) into mail from auth.users where id=u and email_confirmed_at is not null
 and confirmation_sent_at is not null and email_confirmed_at>=confirmation_sent_at and not is_anonymous;
 if mail is null or exists(select from public.staff where role='admin') then return false; end if;
 perform 1 from sv_private.first_admin where email=mail and claimed is null for update;
 if not found then return false; end if;
 insert into public.staff values(u,'ADMIN01','Admin','admin',true);
 update sv_private.first_admin set claimed=u where email=mail;
 insert into sv_private.admin_log(actor,action,subject) values(u,'bootstrap','ADMIN01');
 return true;
end $$;
create function public.claim_owner() returns boolean language sql security invoker set search_path='' as $$select sv_private.claim_owner()$$;

create function sv_private.add_product(p_sku text,p_name text,p_unit text,p_category text,p_low integer default null)
returns text language plpgsql security definer set search_path='' as $$
declare k text:=upper(btrim(p_sku));
begin
 if not sv_private.allowed(null,array['admin']) then raise exception 'access_denied'; end if;
 if k is null or k !~ '^[A-Z0-9][A-Z0-9._-]{0,63}$' or p_low<0
 or coalesce(length(btrim(p_name)),0) not between 1 and 150
 or coalesce(length(btrim(p_unit)),0) not between 1 and 30
 or coalesce(length(btrim(p_category)),0) not between 1 and 100 then raise exception 'invalid_input'; end if;
 insert into public.products values(k,btrim(p_name),btrim(p_unit),btrim(p_category));
 insert into public.inventory(branch,sku,low_at) select code,k,p_low from public.branches;
 insert into sv_private.admin_log(actor,action,subject) values(auth.uid(),'create_product',k);
 return k;
end $$;
create function public.add_product(p_sku text,p_name text,p_unit text,p_category text,p_low integer default null)
returns text language sql security invoker set search_path='' as $$ select sv_private.add_product(p_sku,p_name,p_unit,p_category,p_low) $$;

revoke all on function sv_private.claim_owner() from public,anon,authenticated;
grant execute on function sv_private.claim_owner() to authenticated;
revoke all on function sv_private.add_product(text,text,text,text,integer) from public,anon,authenticated;
grant execute on function sv_private.add_product(text,text,text,text,integer) to authenticated;
revoke all on function public.claim_owner() from public,anon,authenticated;
grant execute on function public.claim_owner() to authenticated;
revoke all on function public.add_product(text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.add_product(text,text,text,text,integer) to authenticated;

-- Only the verified staff-management Edge Function may call this RPC.
create function public.manage_employee(p_admin uuid,p_user uuid,p_code text,p_name text,p_role text,p_active boolean,p_sites text[],p_create boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select from public.staff where id=p_admin and active and role='admin')
 or p_user=p_admin or p_role not in ('staff','manager') or coalesce(cardinality(p_sites),0)=0
 or p_code !~ '^SV[A-F0-9]{10}$' then raise exception 'denied'; end if;
 if p_create then
  insert into public.staff values(p_user,p_code,btrim(p_name),p_role,p_active);
 else
  update public.staff set display_name=btrim(p_name),role=p_role,active=p_active
  where id=p_user and staff_code=p_code and role<>'admin';
  if not found then raise exception 'denied'; end if;
  delete from public.memberships where staff_id=p_user;
 end if;
 insert into public.memberships select p_user,unnest(p_sites);
 insert into sv_private.admin_log(actor,action,subject) values(p_admin,case when p_create then 'create_staff' else 'edit_staff' end,p_code);
end $$;
revoke all on function public.manage_employee(uuid,uuid,text,text,text,boolean,text[],boolean) from public,anon,authenticated;
grant execute on function public.manage_employee(uuid,uuid,text,text,text,boolean,text[],boolean) to service_role;
grant select,insert,update on public.staff to service_role;
grant select,insert,delete on public.memberships to service_role;
grant usage on schema sv_private to service_role;
grant insert on sv_private.admin_log to service_role;
