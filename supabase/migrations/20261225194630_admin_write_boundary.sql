-- Keep the signed public in/out and creation paths. Administrative writes require live_admin.
revoke execute on function public.desk_photo(text,text),sv_private.desk_photo(text,text) from anon;
revoke execute on function public.post_stock(uuid,text,text,text,integer,text,uuid,text),sv_private.post_stock(uuid,text,text,text,integer,text,uuid,text) from authenticated;
