import { createClient } from 'npm:@supabase/supabase-js@2'
const headers = {
 'Access-Control-Allow-Origin':'*',
 'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
 'Access-Control-Allow-Methods':'POST, OPTIONS',
 'Cache-Control':'no-store'
}
const respond=(status:number,data:object={error:'request_denied'})=>Response.json(data,{status,headers})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return respond(405)
 try{
  const jwt=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if(!jwt)return respond(401)
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:{user},error}=await db.auth.getUser(jwt)
  if(error||!user)return respond(401)
  const caller=await db.from('staff').select('id').eq('id',user.id).eq('role','admin').eq('active',true).single()
  if(!caller.data)return respond(403)
  const {action,id,name,role,sites,password,active}=await req.json()
  if(!['create','edit','reset'].includes(action))return respond(400)
  if(action!=='edit'&&(typeof password!=='string'||password.length<12||new TextEncoder().encode(password).length>72))return respond(400)
  let uid=id,code=''
  if(action!=='create'){
   const {data}=await db.from('staff').select('staff_code,role').eq('id',id).single()
   if(!data||data.role==='admin'||!/^SV[A-F0-9]{10}$/.test(data.staff_code))return respond(403)
   code=data.staff_code
   if(action==='reset'){
    const result=await db.auth.admin.updateUserById(uid,{password})
    return result.error?respond(400):respond(200,{code})
   }
  }
  if(typeof name!=='string'||!name.trim()||name.length>80||typeof active!=='boolean'||!['staff','manager'].includes(role)||!Array.isArray(sites)||!sites.length||sites.length>4||sites.some(s=>typeof s!=='string'))return respond(400)
  if(action==='create'){
   code='SV'+crypto.randomUUID().replaceAll('-','').slice(0,10).toUpperCase()
   const result=await db.auth.admin.createUser({email:code.toLowerCase()+'@staff.slimeville.invalid',password,email_confirm:true})
   if(result.error||!result.data.user)return respond(400)
   uid=result.data.user.id
  }
  const saved=await db.rpc('manage_employee',{p_admin:user.id,p_user:uid,p_code:code,p_name:name,p_role:role,p_sites:sites,p_active:active,p_create:action==='create'})
  if(saved.error){
   if(action==='create')await db.auth.admin.deleteUser(uid)
   return respond(400)
  }
  return respond(200,{code})
 }catch{return respond(400)}
})
