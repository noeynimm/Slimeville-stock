'use strict'
const api='https://xylxedrolpwmpgmhutqo.supabase.co'
const key='sb_publishable_IRQvsUCQ-IBp9iTvXQU3tw_yc6nFrd_'
const $=id=>document.getElementById(id)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let session,me,sites=[],products=[],inventory=[],page=0,filter=0,setup=false,expiry,version=0
async function call(path,body,token=session?.access_token){
 const headers={apikey:key,'Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 const result=await fetch(api+path,{method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(20000)})
 const data=await result.json().catch(()=>null)
 if(!result.ok){
  if(result.status===401&&session&&token===session.access_token)exit('กรุณาเข้าสู่ระบบอีกครั้ง')
  throw new Error(data?.code==='23505'?'duplicate':String(result.status))
 }
 return data
}
async function rows(path){
 const result=[]
 for(let offset=0;;offset+=500){
  const chunk=await call('/rest/v1/'+path+(path.includes('?')?'&':'?')+'limit=500&offset='+offset)
  result.push(...chunk)
  if(chunk.length<500)return result
 }
}
const rpc=(name,args)=>call('/rest/v1/rpc/'+name,args)
function exit(message=''){
 const old=session
 session=me=null
 version++
 clearTimeout(expiry)
 if(old)call('/auth/v1/logout?scope=local',{},old.access_token).catch(()=>{})
 sites=[];products=[];inventory=[]
 $('popup').close()
 for(const id of ['grid','branch','panel','who','cards','stamp','scope','count','notice','feedback'])$(id).replaceChildren()
 $('q').value='';$('app').hidden=true;$('login').hidden=false
 $('signin').reset();$('loginMsg').textContent=message
}
$('logout').onclick=()=>exit()
function mode(on){
 setup=on
 $('hint').textContent=on?'เฉพาะเจ้าของอีเมลที่กำหนดไว้ เลือกรหัสผ่านอย่างน้อย 12 ตัวอักษร':'เข้าสู่ระบบสำหรับพนักงาน'
 $('submitLogin').textContent=on?'ส่งอีเมลยืนยันบัญชี':'เข้าสู่ระบบ'
 $('setup').textContent=on?'กลับไปเข้าสู่ระบบ':'เปิดบัญชี Admin ครั้งแรก'
 $('identity').type=on?'email':'text'
 $('password').autocomplete=on?'new-password':'current-password'
 $('password').value='';$('loginMsg').textContent=''
}
$('setup').onclick=()=>mode(!setup)
$('signin').onsubmit=async e=>{
 e.preventDefault()
 const identity=$('identity').value.trim().toLowerCase()
 const password=$('password').value
 $('setup').disabled=$('submitLogin').disabled=true
 $('loginMsg').textContent='กำลังตรวจสอบ…'
 try{
  if(setup){
   if(password.length<12||new TextEncoder().encode(password).length>72){$('loginMsg').textContent='ใช้รหัสผ่านอย่างน้อย 12 ตัวอักษร ไม่เกิน 72 ไบต์';return}
   await call('/auth/v1/signup',{email:identity,password})
   mode(false);$('loginMsg').textContent='ตรวจกล่องอีเมลและกดยืนยัน จากนั้นกลับมาเข้าสู่ระบบที่หน้านี้';return
  }
  const email=identity.includes('@')?identity:identity+'@staff.slimeville.invalid'
  session=await call('/auth/v1/token?grant_type=password',{email,password})
  $('password').value=''
  expiry=setTimeout(()=>exit('หมดเวลาใช้งาน กรุณาเข้าสู่ระบบใหม่'),session.expires_in*1000)
  const profile=()=>rows('staff?select=*&id=eq.'+session.user.id)
  me=(await profile())[0]
  if(!me&&identity.includes('@')&&await rpc('claim_owner',{}))me=(await profile())[0]
  if(!me?.active){exit('บัญชีนี้ยังไม่มีสิทธิ์ กรุณาติดต่อ Admin');return}
  $('login').hidden=true;$('app').hidden=false
  await reload()
 }catch(err){
  exit(err.message==='429'?'ระบบจำกัดจำนวนครั้ง กรุณารอสักครู่':setup?'ส่งอีเมลไม่ได้ ตรวจการตั้งค่าอีเมล Supabase':session?'โหลดสิทธิ์ไม่สำเร็จ กรุณาตรวจการเชื่อมต่อ':'เข้าสู่ระบบไม่ได้ ตรวจชื่อ รหัสผ่าน และการยืนยันอีเมล')
 }finally{$('setup').disabled=$('submitLogin').disabled=false}
}
async function reload(){
 const run=++version
 $('refresh').disabled=true
 $('notice').textContent='กำลังโหลดข้อมูล…'
 try{
  const [profile,locations,items,balances]=await Promise.all([
   rows('staff?select=*&id=eq.'+session.user.id),rows('branches?order=central.desc,code'),
   rows('products?order=sku'),rows('inventory?order=branch,sku')])
  if(run!==version)return
  if(!profile[0]?.active||!balances.length){exit('ไม่พบสิทธิ์สาขา กรุณาติดต่อ Admin');return}
  me=profile[0]
  $('team').hidden=$('add').hidden=me.role!=='admin'
  $('who').textContent=me.display_name+' · '+me.role
  inventory=balances;products=items;sites=locations.filter(b=>inventory.some(x=>x.branch===b.code))
  const previous=$('branch').value
  $('branch').replaceChildren(new Option('ทุกสาขาที่มีสิทธิ์',''),...sites.map(b=>new Option(b.code,b.code)))
  if(sites.some(b=>b.code===previous))$('branch').value=previous
  $('stamp').textContent='อัปเดต '+new Date().toLocaleString('th-TH',{timeZone:'Asia/Bangkok'})+' · เวลาไทย'
  $('notice').textContent=''
  reset()
 }catch{if(run===version)exit('โหลด Dashboard ไม่สำเร็จ กรุณาเข้าสู่ระบบใหม่')}
 finally{$('refresh').disabled=false}
}
$('refresh').onclick=reload
function reset(){page=0;filter=0;$('q').value='';render()}
$('branch').onchange=reset
$('q').oninput=()=>{page=0;render()}
$('prev').onclick=()=>{page--;render()}
$('next').onclick=()=>{page++;render()}
function render(){
 const cols=sites.filter(s=>!$('branch').value||s.code===$('branch').value)
 const index=new Map(inventory.map(x=>[x.branch+'|'+x.sku,x]))
 const low=x=>x?.available>0&&x.low_at!=null&&x.available<=x.low_at
 const data=products.map(p=>{
  const values=cols.map(b=>index.get(b.code+'|'+p.sku))
  const pending=values.some(v=>v?.on_hand==null)
  return {p,values,total:pending?'—':values.reduce((s,x)=>s+x.on_hand,0),tags:[true,pending,values.some(low),values.some(x=>x?.available===0)]}
 })
 $('cards').innerHTML=['สินค้าทั้งหมด','รอตรวจนับ','พร้อมจ่ายใกล้หมด','พร้อมจ่ายหมด'].map((name,i)=>
  '<button class="'+(filter===i?'on':'')+'"><i>↗</i>'+name+'<strong>'+data.filter(d=>d.tags[i]).length+'</strong><small>SKU</small></button>').join('')
 Array.from($('cards').children).forEach((btn,i)=>btn.onclick=()=>{filter=i;page=0;render()})
 const shown=data.filter(d=>d.tags[filter]&&[d.p.name,d.p.sku].join(' ').toLowerCase().includes($('q').value.trim().toLowerCase()))
 const from=page*15
 $('scope').textContent='ยอดคงเหลือจริง · '+cols.length+' จุดเก็บ · แจ้งเตือนตามยอดพร้อมจ่ายแต่ละแห่ง'
 $('grid').innerHTML=shown.length?'<table><thead><tr><th>สินค้า / SKU</th>'+cols.map(b=>'<th>'+esc(b.code)+(b.central?'<br>คลังกลาง':'')+'</th>').join('')+'<th>รวมคงเหลือ</th></tr></thead><tbody>'+
 shown.slice(from,from+15).map(({p,values,total})=>'<tr><td><b>'+esc(p.name)+'</b><small>'+esc(p.sku)+' · '+esc(p.category)+'</small></td>'+
 values.map((v,i)=>'<td data-label="'+esc(cols[i].code)+'" class="'+(low(v)?'low':v?.available===0?'zero':'')+'">'+(v?.on_hand??'—')+(v?.reserved?'<small>จอง '+v.reserved+' · พร้อมจ่าย '+v.available+'</small>':'')+'</td>').join('')+
 '<td data-label="รวมคงเหลือ">'+total+' '+esc(p.unit)+'</td></tr>').join('')+'</tbody></table>':'<p>ไม่พบรายการสินค้า</p>'
 $('count').textContent=shown.length+' รายการ · หน้า '+(page+1)+' / '+Math.max(1,Math.ceil(shown.length/15))
 $('prev').disabled=!page;$('next').disabled=from+15>=shown.length
}

const popup=$('popup')
popup.onclose=()=>{$('panel').replaceChildren()}
$('close').onclick=()=>popup.close()
function panel(title,html){
 $('heading').textContent=title
 $('panel').innerHTML=html
 $('feedback').textContent=''
 if(!popup.open)popup.showModal()
}
function save(handler){
 const form=$('editor')
 form.onsubmit=async e=>{
  e.preventDefault()
  const btn=form.querySelector('button')
  btn.disabled=true;$('feedback').textContent='กำลังบันทึก…'
  try{await handler(new FormData(form))}
  catch(err){$('feedback').textContent=err.message==='duplicate'?'SKU นี้มีอยู่แล้ว':'บันทึกไม่สำเร็จ ตรวจข้อมูลและรีเฟรชก่อนลองใหม่'}
  finally{btn.disabled=false}
 }
}
$('add').onclick=()=>{
 panel('เพิ่มสินค้าใหม่',`<form id="editor">
 <label>SKU<input name="sku" pattern="[a-zA-Z0-9][a-zA-Z0-9._\\-]{0,63}" required maxlength="64" placeholder="เช่น GL003"></label>
 <label>ชื่อสินค้า<input name="name" required maxlength="150"></label>
 <label>หน่วยสินค้า<input name="unit" required maxlength="30" list="units"></label>
 <label>หมวดหมู่<input name="category" required maxlength="100" list="categories"></label>
 <label>จุดเตือนเริ่มต้นต่อสาขา (ไม่บังคับ)<input name="low" min="0" max="2147483647" type="number" step="1"></label>
 <small>จะสร้างสินค้าในทุกสาขา สถานะรอตรวจนับ</small>
 <button class="primary">เพิ่มสินค้า</button></form>
 <datalist id="units"></datalist><datalist id="categories"></datalist>`)
 for(const [id,k] of [['units','unit'],['categories','category']]){
  for(const value of new Set(products.map(p=>p[k])))$(id).append(new Option(value,value))
 }
 save(async f=>{
  const sku=await rpc('add_product',{p_sku:f.get('sku').trim(),p_name:f.get('name').trim(),p_unit:f.get('unit').trim(),p_category:f.get('category').trim(),p_low:f.get('low')===''?null:Number(f.get('low'))})
  popup.close();await reload()
  if(me){$('q').value=sku;render();$('notice').textContent='เพิ่มสินค้า '+sku+' แล้ว'}
 })
}
$('team').onclick=()=>team()
async function team(message=''){
 panel('จัดการพนักงาน','กำลังโหลด…')
 try{
  const [staff,links]=await Promise.all([rows('staff?order=staff_code'),rows('memberships?order=staff_id,branch')])
  if(!popup.open||me?.role!=='admin')return
  panel('จัดการพนักงาน','<button class="primary" id="createPerson">＋ เพิ่มพนักงาน</button><p>'+esc(message||'ใช้รหัสพนักงานเพื่อเข้าสู่ระบบ')+'</p>')
  $('createPerson').onclick=()=>person()
  for(const a of staff){
   const branches=links.filter(m=>m.staff_id===a.id).map(m=>m.branch)
   const line=document.createElement('p')
   line.innerHTML='<b>'+esc(a.display_name)+' · '+esc(a.staff_code)+'</b><small>'+esc(a.role)+' · '+(a.active?'ใช้งาน':'ปิดบัญชี')+' · '+esc(a.role==='admin'?'ทุกสาขา':branches.join(', '))+'</small>'
   if(a.role!=='admin'){
    for(const [label,reset] of [['แก้ไขสิทธิ์',false],['รีเซ็ตรหัสผ่าน',true]]){
     const btn=document.createElement('button');btn.textContent=label;btn.onclick=()=>person(a,branches,reset);line.append(btn)
    }
   }
   $('panel').append(line)
  }
 }catch{$('feedback').textContent='โหลดรายชื่อไม่ได้'}
}
function person(a=null,branches=[],reset=false){
 const action=reset?'reset':a?'edit':'create'
 panel(reset?'รีเซ็ตรหัสผ่าน · '+a.staff_code:a?'แก้ไข · '+a.staff_code:'เพิ่มพนักงาน',`<form id="editor">
 ${reset?'':`<label>ชื่อพนักงาน<input name="name" maxlength="80" required value="${esc(a?.display_name)}"></label>
 <label>สิทธิ์<select name="role"><option value="staff">Staff</option><option value="manager" ${a?.role==='manager'?'selected':''}>Manager</option></select></label>
 <fieldset><legend>สาขาที่เข้าใช้งานได้</legend>${sites.map(s=>'<label><input type="checkbox" name="sites" value="'+esc(s.code)+'" '+(branches.includes(s.code)?'checked':'')+'>'+esc(s.code)+'</label>').join('')}</fieldset>
 <label><input type="checkbox" name="active" ${!a||a.active?'checked':''}>เปิดใช้งานบัญชี</label>`}
 ${action==='edit'?'':'<label>รหัสผ่านใหม่อย่างน้อย 12 ตัวอักษร<input name="pass" type="password" minlength="12" required autocomplete="new-password"></label><label>ยืนยันรหัสผ่าน<input name="confirm" type="password" required autocomplete="new-password"></label>'}
 <button class="primary">บันทึก</button><button type="button" id="back">กลับ</button></form>`)
 $('back').onclick=()=>team()
 save(async f=>{
  const selected=f.getAll('sites')
  if(!reset&&!selected.length){$('feedback').textContent='เลือกอย่างน้อยหนึ่งสาขา';return}
  if(f.get('pass')!==f.get('confirm')||new TextEncoder().encode(f.get('pass')||'').length>72){$('feedback').textContent='รหัสผ่านต้องตรงกันและไม่เกิน 72 ไบต์';return}
  const r=await call('/functions/v1/staff-admin',{action,id:a?.id,name:f.get('name'),role:f.get('role'),active:f.has('active'),sites:selected,password:f.get('pass')})
  if(me&&popup.open)await team('บันทึกแล้ว · รหัสพนักงาน '+r.code)
 })
}
