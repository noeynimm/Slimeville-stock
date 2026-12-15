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
 $('journal').close()
 $('ledger').replaceChildren()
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
const quantity=v=>v?.on_hand??v?.sheet_qty??null
const needsCheck=v=>quantity(v)==null||quantity(v)<0
function displayQty(v){
 const n=quantity(v)
 if(n===null)return '<span class="check">'+(v?.sheet_date?'ตรวจนับ':'รอตรวจนับ')+'</span>'
 if(n<0)return '<span class="check">'+n+' · ตรวจนับ</span>'
 return String(n)
}
function render(){
 const cols=sites.filter(s=>!$('branch').value||s.code===$('branch').value)
 const index=new Map(inventory.map(x=>[x.branch+'|'+x.sku,x]))
 const low=x=>(x?.available??quantity(x))>0&&x.low_at!=null&&(x.available??quantity(x))<=x.low_at
 const data=products.map(p=>{
  const values=cols.map(b=>index.get(b.code+'|'+p.sku))
  const pending=values.some(needsCheck)
  return {p,values,total:pending?'ตรวจนับ':values.reduce((s,x)=>s+quantity(x),0),tags:[true,pending,values.some(low),values.some(x=>!needsCheck(x)&&(x.available??quantity(x))===0)]}
 })
 $('cards').innerHTML=['สินค้าทั้งหมด','ต้องตรวจนับ','ใกล้หมด','ยอดศูนย์'].map((name,i)=>
  '<button class="'+(filter===i?'on':'')+'"><i>↗</i>'+name+'<strong>'+data.filter(d=>d.tags[i]).length+'</strong><small>SKU</small></button>').join('')
 Array.from($('cards').children).forEach((btn,i)=>btn.onclick=()=>{filter=i;page=0;render()})
 const shown=data.filter(d=>d.tags[filter]&&[d.p.name,d.p.sku].join(' ').toLowerCase().includes($('q').value.trim().toLowerCase()))
 const from=page*15
 const ref=inventory.find(x=>x.on_hand==null&&x.sheet_date&&cols.some(b=>b.code===x.branch))
 $('scope').textContent=cols.length+' จุดเก็บ'+(ref?' · ใช้ยอดชีต '+ref.sheet_date+' เฉพาะช่องที่ยังไม่ยืนยัน':' · ยอดคงเหลือ')
 $('grid').innerHTML=shown.length?'<table><thead><tr><th>รูป / ชื่อสินค้า / SKU</th>'+cols.map(b=>'<th>'+esc(b.code)+(b.central?'<br>คลังกลาง':'')+'</th>').join('')+'<th>รวมคงเหลือ</th></tr></thead><tbody>'+
 shown.slice(from,from+15).map(({p,values,total})=>'<tr><td><div class="itemBlock"><button class="photo" data-sku="'+esc(p.sku)+'" aria-label="รูป '+esc(p.name)+'">'+(me.role==='admin'?'＋ รูป':'ไม่มีรูป')+'</button><div><b>'+esc(p.name)+'</b><small>SKU '+esc(p.sku)+'</small><small>'+esc(p.category)+'</small></div></div></td>'+
 values.map((v,i)=>'<td data-label="'+esc(cols[i].code)+'" class="'+(low(v)?'low':v?.available===0?'zero':'')+'">'+displayQty(v)+(v?.reserved?'<small>จอง '+v.reserved+' · พร้อมจ่าย '+v.available+'</small>':'')+'</td>').join('')+
 '<td data-label="รวมคงเหลือ">'+total+(typeof total==='number'?' '+esc(p.unit):'')+(values.some(v=>v?.on_hand==null&&v?.sheet_date)?'<small class="ref">อ้างอิงชีต</small>':'')+'</td></tr>').join('')+'</tbody></table>':'<p>ไม่พบรายการสินค้า</p>'
 loadPhotos()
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
  catch(err){$('feedback').textContent=err.message==='image'?'ใช้รูป JPG, PNG หรือ WebP ไม่เกิน 8 MB':err.message==='duplicate'?'SKU นี้มีอยู่แล้ว':'บันทึกไม่สำเร็จ ตรวจข้อมูลและรีเฟรชก่อนลองใหม่'}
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
 <label>รูปสินค้า (ไม่บังคับ)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
 <small>จะสร้างสินค้าในทุกสาขา สถานะรอตรวจนับ</small>
 <button class="primary">เพิ่มสินค้า</button></form>
 <datalist id="units"></datalist><datalist id="categories"></datalist>`)
 for(const [id,k] of [['units','unit'],['categories','category']]){
  for(const value of new Set(products.map(p=>p[k])))$(id).append(new Option(value,value))
 }
 save(async f=>{
  const file=f.get('photo')
  const jpeg=file?.size?await thumbnail(file):null
  const sku=await rpc('add_product',{p_sku:f.get('sku').trim(),p_name:f.get('name').trim(),p_unit:f.get('unit').trim(),p_category:f.get('category').trim(),p_low:f.get('low')===''?null:Number(f.get('low'))})
  let failed=false
  if(jpeg)try{await upload(sku,jpeg)}catch{failed=true}
  popup.close();await reload()
  if(me){$('q').value=sku;render();$('notice').textContent='เพิ่มสินค้า '+sku+' แล้ว'+(failed?' แต่รูปยังไม่บันทึก กด ＋ รูป เพื่อลองอีกครั้ง':'')}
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

async function thumbnail(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8388608)throw Error('image')
 const source=await createImageBitmap(file).catch(()=>{throw Error('image')})
 const ratio=Math.min(1,420/Math.max(source.width,source.height))
 const canvas=document.createElement('canvas')
 canvas.width=Math.max(1,Math.round(source.width*ratio))
 canvas.height=Math.max(1,Math.round(source.height*ratio))
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(source,0,0,canvas.width,canvas.height);source.close()
 return canvas.toDataURL('image/jpeg',0.8).split(',')[1]
}
async function upload(sku,jpeg){
 const response=await fetch(api+'/rest/v1/product_photos?on_conflict=sku',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'},body:JSON.stringify({sku,jpeg,changed_at:new Date().toISOString()}),signal:AbortSignal.timeout(20000)})
 if(!response.ok)throw Error('upload')
}
async function loadPhotos(){
 const buttons=Array.from($('grid').querySelectorAll('.photo'))
 if(!buttons.length)return
 for(const btn of buttons)btn.onclick=()=>photoDialog(btn)
 try{
  const list=buttons.map(btn=>JSON.stringify(btn.dataset.sku)).join(',')
  const pics=await call('/rest/v1/product_photos?select=sku,jpeg&sku=in.('+encodeURIComponent(list)+')')
  for(const btn of buttons){
   const photo=pics.find(x=>x.sku===btn.dataset.sku)
   if(!photo)continue
   const img=new Image();img.src='data:image/jpeg;base64,'+photo.jpeg;img.alt='รูปสินค้า'
   btn.replaceChildren(img)
  }
 }catch{if(buttons[0].isConnected)$('notice').textContent='โหลดรูปไม่สำเร็จ กรุณารีเฟรช'}
}
function photoDialog(btn){
 const sku=btn.dataset.sku
 const p=products.find(x=>x.sku===sku)
 panel(p.name+' · '+sku,me.role==='admin'?'<form id="editor"><label>เลือกรูปสินค้า JPG, PNG หรือ WebP ไม่เกิน 8 MB<input type="file" name="file" accept="image/jpeg,image/png,image/webp" required></label><button class="primary">บันทึกรูป</button></form>':'')
 const img=btn.querySelector('img')?.cloneNode()
 if(img){img.className='preview';$('panel').prepend(img)}
 else if(me.role!=='admin')$('panel').textContent='ยังไม่มีรูปสินค้า'
 if(me.role==='admin')save(async f=>{
  const jpeg=await thumbnail(f.get('file'))
  await upload(sku,jpeg)
  popup.close();render()
 })
}

function stockDialog(kind='',initialSku='',initialBranch=$('branch').value){
 if(!me?.active||!sites.length)return
 let title=''
 panel('รับ / เบิกสินค้า',`<form id="editor">
 <label>ประเภทรายการ<select name="operation" required><option value="">เลือกประเภทรายการ</option><option value="in">รับเข้า</option><option value="use">เบิกใช้</option></select></label>
 <label>สาขาที่ทำรายการ<select name="branch" required></select></label>
 <label>สินค้า<select name="sku" required></select></label>
 <div id="stockHint" role="status"></div>
 <label id="qtyLabel">จำนวน</label><input id="stockQty" aria-labelledby="qtyLabel" name="qty" type="number" inputmode="numeric" min="1" max="2147483647" step="1" required>
 <div id="afterQty" aria-live="polite"></div>
 <button class="primary" id="stockSave">ยืนยันรายการ</button></form>`)
 const form=$('editor'),branch=form.elements.branch,sku=form.elements.sku,amount=$('stockQty')
 const operation=form.elements.operation
 operation.value=kind
 branch.replaceChildren(new Option('เลือกสาขา',''),...sites.map(s=>new Option(s.code,s.code)))
 branch.value=initialBranch||(sites.length===1?sites[0].code:'')
 sku.replaceChildren(new Option('เลือกสินค้า',''),...products.map(p=>new Option(p.name+' · '+p.sku,p.sku)))
 sku.value=initialSku
 let pending=null
 const balance=()=>inventory.find(x=>x.branch===branch.value&&x.sku===sku.value)
 function hint(){
  kind=operation.value
  title=kind==='in'?'รับเข้า':kind==='use'?'เบิกใช้':''
  const v=balance(),unit=products.find(p=>p.sku===sku.value)?.unit||''
  const opening=v&&v.on_hand==null,allowed=opening&&['admin','manager'].includes(me.role)
  const n=amount.valueAsNumber
  $('feedback').textContent=''
  $('stockHint').textContent=!v?'เลือกสาขาและสินค้า':opening?(allowed?'ยังไม่มียอดเปิด ให้ใส่ยอดที่นับจริงก่อนรายการนี้ แล้วจึงทำรายการแยกอีกครั้ง':'ยังไม่มียอดเปิด กรุณาให้ Admin ตรวจนับก่อน'):'คงเหลือ '+v.on_hand+' '+unit+' · พร้อมเบิก '+v.available+' '+unit
  amount.min=allowed?'0':'1'
  $('qtyLabel').textContent=(allowed?'ยอดเปิดที่ตรวจนับจริง':'จำนวน'+title)+(unit?' ('+unit+')':'')
  $('stockSave').textContent=!kind?'เลือกประเภทรายการ':allowed?'ยืนยันยอดเปิดเท่านั้น':'ยืนยัน'+title
  const over=v&&!opening&&kind==='use'&&n>v.available
  const valid=kind&&v&&(!opening||allowed)&&Number.isInteger(n)&&n>=Number(amount.min)&&!over&&n<=2147483647
  $('afterQty').textContent=over?'ยอดพร้อมเบิกไม่เพียงพอ':valid&&!opening?'หลัง'+title+' เหลือ '+(v.on_hand+(kind==='in'?n:-n))+' '+unit:''
  $('stockSave').disabled=!valid
  return valid
 }
 operation.onchange=branch.onchange=sku.onchange=()=>{amount.value='';hint()}
 amount.oninput=hint;hint()
 save(async f=>{
  if(!hint())return
  const v=balance(),br=branch.value,item=sku.value,qty=amount.valueAsNumber
  const opening=v.on_hand==null
  const payload={p_kind:opening?'opening':kind,p_branch:br,p_sku:item,p_qty:qty}
  if(opening)payload.p_reason='ตรวจนับยอดเปิดก่อนทำรายการ'
  const signature=JSON.stringify(payload)
  if(pending&&pending.signature!==signature){$('feedback').textContent='กรุณาตรวจยอดล่าสุดก่อนเปลี่ยนรายการ';return}
  if(!pending)pending={signature,id:crypto.randomUUID()}
  for(const el of form.elements)el.disabled=true
  $('close').disabled=true
  try{
   await rpc('post_stock',{p_request:pending.id,...payload})
  }finally{
   $('close').disabled=false
   for(const el of form.elements)el.disabled=false
  }
  await reload()
  if(!me)return
  if(opening){
   stockDialog(kind,item,br)
   $('feedback').textContent='บันทึกยอดเปิดแล้ว กรุณาใส่จำนวน'+title
  }else{
   popup.close()
   $('q').value=item;render()
   $('notice').textContent=title+'สำเร็จ · '+br+' · '+item+' จำนวน '+qty+' '+products.find(p=>p.sku===item).unit
  }
 })
}
$('stockAction').onclick=()=>stockDialog()

const journal=$('journal')
const types={in:'รับเข้า',use:'เบิกใช้',reserve:'จองโอน',send:'ส่งออก',receive:'รับโอน',cancel:'ยกเลิกจอง',adjust:'ปรับยอด',opening:'ยอดเปิด'}
const thaiDate=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric'})
const thaiTime=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
let journalRun=0
journal.onclose=()=>{journalRun++;$('ledger').replaceChildren()}
$('journalClose').onclick=()=>journal.close()
$('journalBtn').onclick=async()=>{
 const run=++journalRun
 $('ledger').textContent='กำลังโหลดประวัติ…'
 journal.showModal()
 try{
  const entries=await rows('movements?select=occurred_at,branch,sku,product_name,unit,kind,qty,before_qty,after_qty,actor,actor_name&order=occurred_at.desc,id.desc')
  if(run!==journalRun||!journal.open||!me)return
  $('ledger').innerHTML=`<div id="filters">
   <label>สาขา<select id="jBranch"></select></label>
   <label>สินค้า / SKU<select id="jProduct"></select></label>
   <label>ประเภท<select id="jType"></select></label>
   <label>ผู้ทำรายการ<select id="jActor"></select></label>
   </div><div class="tools"><small id="jCount" role="status"></small><button id="jReset">ล้างตัวกรอง</button></div>
   <div id="jResults"></div>
   <footer><button id="jPrev">← ก่อนหน้า</button><span id="jPage"></span><button id="jNext">ถัดไป →</button></footer>`
  const source=$('jBranch'),item=$('jProduct'),kind=$('jType'),actor=$('jActor')
  source.add(new Option('ทุกสาขาที่มีสิทธิ์',''))
  sites.forEach(b=>source.add(new Option(b.code,b.code)))
  source.value=$('branch').value
  item.add(new Option('ทุกสินค้า',''))
  products.forEach(p=>item.add(new Option(p.name+' · '+p.sku,p.sku)))
  kind.add(new Option('ไม่รวมยอดเปิด','recent'))
  kind.add(new Option('ทั้งหมดรวมยอดเปิด',''))
  Object.entries(types).forEach(([k,v])=>kind.add(new Option(v,k)))
  actor.add(new Option('ทุกคน',''))
  const by=e=>e.actor+'|'+e.actor_name
  const names=new Map(entries.map(e=>[by(e),e.actor_name]))
  for(const [key,name] of names)actor.add(new Option(name,key))
  let pageNo=0
  function draw(){
   const filtered=entries.filter(e=>(!source.value||source.value===e.branch)&&(!item.value||item.value===e.sku)&&(!actor.value||actor.value===by(e))&&(kind.value==='recent'?e.kind!=='opening':!kind.value||kind.value===e.kind))
   const pages=Math.max(1,Math.ceil(filtered.length/15))
   $('jCount').textContent=filtered.length+' รายการ · ล่าสุดก่อน · เวลาไทย'
   $('jResults').innerHTML=filtered.length?'<table><thead><tr><th>วันที่ / เวลา</th><th>สาขา</th><th>ประเภท</th><th>สินค้า / SKU</th><th>จำนวน</th><th>ผู้ทำรายการ</th><th>ยอดหลังทำรายการ</th></tr></thead><tbody>'+
    filtered.slice(pageNo*15,pageNo*15+15).map(e=>{
     const d=new Date(e.occurred_at),sign=['use','send'].includes(e.kind)?'−':['in','receive'].includes(e.kind)?'+':''
     return '<tr><td>'+thaiDate.format(d)+'<small>'+thaiTime.format(d)+'</small></td><td data-label="สาขา">'+esc(e.branch)+'</td><td data-label="ประเภท" class="'+(sign==='+'?'incoming':sign?'outgoing':'')+'">'+esc(types[e.kind]||e.kind)+'</td><td data-label="สินค้า">'+esc(e.product_name)+'<small>'+esc(e.sku)+'</small></td><td data-label="จำนวน">'+sign+esc(e.qty)+' '+esc(e.unit)+'</td><td data-label="ผู้ทำรายการ">'+esc(e.actor_name)+'</td><td data-label="ยอดหลังทำรายการ">'+esc(e.after_qty)+' '+esc(e.unit)+'</td></tr>'
    }).join('')+'</tbody></table>':'<p class="empty">ไม่พบรายการตามตัวกรอง</p>'
   $('jPage').textContent='หน้า '+(pageNo+1)+' / '+pages
   $('jPrev').disabled=pageNo===0
   $('jNext').disabled=pageNo+1>=pages
  }
  $('filters').onchange=()=>{pageNo=0;draw()}
  $('jReset').onclick=()=>{source.value=item.value=kind.value=actor.value='';pageNo=0;draw()}
  $('jPrev').onclick=()=>{pageNo--;draw();journal.scrollTop=0}
  $('jNext').onclick=()=>{pageNo++;draw();journal.scrollTop=0}
  draw()
 }catch{if(run===journalRun&&journal.open)$('ledger').textContent='โหลดประวัติไม่สำเร็จ กรุณาปิดแล้วเปิดประวัติอีกครั้ง'}
}

function recoveryUI(){
 const destination='https://noeynimm.github.io/Slimeville-stock/?v=7'
 let credential=null
 const show=id=>{for(const n of ['recover','change','signin'])$(n).hidden=n!==id}
 const back=message=>{
  credential=null
  $('change').reset()
  $('recover').reset()
  mode(false)
  show('signin')
  $('loginMsg').textContent=message
 }
 $('forgot').onclick=()=>{
  $('mail').value=$('identity').value.includes('@')?$('identity').value.trim():''
  $('password').value=''
  $('mailResult').textContent=''
  show('recover')
  $('mail').focus()
 }
 $('cancelMail').onclick=$('cancelChange').onclick=()=>back('')
 $('recover').onsubmit=async e=>{
  e.preventDefault()
  const submit=$('recover').querySelector('button')
  submit.disabled=true
  $('mailResult').textContent='กำลังส่งคำขอ…'
  try{
   await call('/auth/v1/recover?redirect_to='+encodeURIComponent(destination),{email:$('mail').value.trim().toLowerCase()},null)
   $('mailResult').textContent='หากมีบัญชีนี้ โปรดตรวจอีเมลและเปิดลิงก์ล่าสุดเพื่อตั้งรหัสผ่านใหม่'
  }catch(err){$('mailResult').textContent=err.message==='429'?'ส่งคำขอบ่อยเกินไป กรุณารอก่อนลองใหม่':'ส่งคำขอไม่สำเร็จ กรุณาลองใหม่'}
  finally{submit.disabled=false}
 }
 $('change').onsubmit=async e=>{
  e.preventDefault()
  if(!credential)return
  const password=$('replacement').value
  if(password!==$('repeat').value){$('changeResult').textContent='รหัสผ่านทั้งสองช่องไม่ตรงกัน';return}
  if(password.length<12||new TextEncoder().encode(password).length>72){$('changeResult').textContent='ใช้รหัสผ่านอย่างน้อย 12 ตัวอักษรและไม่เกิน 72 ไบต์';return}
  const btn=$('change').querySelector('button')
  btn.disabled=$('cancelChange').disabled=true
  try{
   const res=await fetch(api+'/auth/v1/user',{method:'PUT',headers:{apikey:key,Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify({password}),cache:'no-store',signal:AbortSignal.timeout(20000)})
   if(res.status===401||res.status===403){back('ลิงก์หมดอายุ กรุณาขอลิงก์ใหม่');return}
   if(!res.ok)throw Error()
   const token=credential
   back('เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบด้วยรหัสใหม่')
   await call('/auth/v1/logout?scope=global',{},token).catch(()=>{})
  }catch{$('changeResult').textContent='บันทึกไม่ได้ ลองใช้รหัสใหม่ที่ต่างจากเดิม หรือขอลิงก์ใหม่'}
  finally{btn.disabled=$('cancelChange').disabled=false}
 }
 const params=new URLSearchParams(location.hash.slice(1))
 if(!params.has('access_token')&&!params.has('error'))return
 history.replaceState(null,'',location.pathname+location.search)
 if(params.has('error')){back('ลิงก์ไม่ถูกต้องหรือหมดอายุ กรุณาขอลิงก์ใหม่');return}
 if(params.get('type')!=='recovery')return
 const token=params.get('access_token')
 $('loginMsg').textContent='กำลังตรวจสอบลิงก์…'
 $('signin').inert=true
 call('/auth/v1/user',undefined,token).then(user=>{
  if(!user?.email)throw Error()
  credential=token
  $('account').textContent=user.email
  show('change')
 }).catch(()=>back('ตรวจสอบลิงก์ไม่ได้ กรุณาขอลิงก์ใหม่')).finally(()=>{$('signin').inert=false})
}
recoveryUI()
