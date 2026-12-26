'use strict'
const api='https://xylxedrolpwmpgmhutqo.supabase.co'
const publishable='sb_publishable_IRQvsUCQ-IBp9iTvXQU3tw_yc6nFrd_'
;(()=>{
const root=document.getElementById('sv10'),q=s=>root.querySelector(s),main=q('main'),nav=q('nav')
const pages=['Dashboard','Products','Suppliers','Order Products','Purchase Orders','Stock In-Out','Stock Count','History','Reports','Staff Management','Settings'],icons=['layout-dashboard','package','truck','shopping-basket','clipboard-list','arrow-left-right','clipboard-check','history','chart-column','users','settings'],titles=['ภาพรวมสต๊อก','รายการสินค้าและ SKU','ผู้จำหน่าย','สั่งสินค้าระหว่างสาขา','สั่งซื้อจากผู้จำหน่าย','รับเข้าและเบิกออก','ตรวจนับและปรับยอด','ประวัติการทำรายการ','สรุปสต๊อก','พนักงานและสิทธิ์','ข้อมูลพื้นฐาน']
let token='',busy=false,expiry,ready=false
const branches=[],data=[],colors=['#b7d3df','#d3e8e1','#fceda7','#f4c8e3']
let page=0,size=20,p=0,b=0,f=0,add=false,msg='',sup=[],staff=[],history=[],orders=[],purchases=[],moves=[]
const dateTH=t=>new Date(t).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'})
const names={in:'รับเข้า',use:'เบิกออก',adjust:'ปรับยอด',opening:'ยอดเปิด',reserve:'จอง',cancel:'ยกเลิก',send:'ส่งออก',receive:'รับโอน',edit:'แก้ไขสินค้า',branch:'จัดการสาขา',option:'เพิ่มตัวเลือก',supplier:'ผู้จำหน่าย',order:'ใบสั่ง',purchase:'จัดซื้อ',advance:'สถานะใบสั่ง',purchase_receive:'รับจาก PO',count:'ตรวจนับ',create:'เพิ่มสินค้า'}
async function apiCall(path,body,jwt='',method){
 const headers={apikey:publishable,'Content-Type':'application/json'}
 if(jwt)headers.Authorization='Bearer '+jwt
 const res=await fetch(api+path,{method:method||(body?'POST':'GET'),headers,cache:'no-store',signal:AbortSignal.timeout(30000),body:body?JSON.stringify(body):undefined})
 const out=await res.json().catch(()=>null)
 if(!res.ok){
 if(res.status===401&&jwt&&token===jwt)location.reload()
 throw Error(({insufficient_stock:'จำนวนพร้อมใช้ไม่พอ',opening_required:'กรุณาให้ Admin ตรวจนับยอดเปิดก่อน',stale:'ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่',inactive:'สินค้าหรือสาขาปิดใช้งาน',pending_transfer:'มีรายการโอนค้างอยู่'})[out?.message]||(out?.code==='23505'?'รหัสหรือรายการนี้มีอยู่แล้ว':'บันทึกไม่ได้ กรุณาตรวจข้อมูลและสิทธิ์'))
 }
 return out
}
async function all(path,jwt=''){
 const out=[]
 for(let i=0;;i+=500){
 const chunk=await apiCall('/rest/v1/'+path+'&limit=500&offset='+i,null,jwt)
 if(!Array.isArray(chunk))throw Error('โหลดไม่ครบ')
 out.push(...chunk);if(chunk.length<500)return out
 }
}
const adminCall=(doc,jwt=token)=>apiCall('/rest/v1/rpc/live_admin',{doc},jwt)
async function refresh(){
 ready=false
 main.textContent='กำลังโหลดข้อมูลจาก Supabase…'
 try{
 const [loc,items,balances,photos,events,options,docs,people,members,publicOrders]=await Promise.all([
 all('branches?order=central.desc,code'),all('products?order=added_at.asc.nullsfirst,sku'),all('inventory?order=branch,sku'),
 all('product_photos?select=sku,jpeg&order=sku'),all('rpc/desk_history?order=occurred_at.desc,id.desc'),all('catalog_options?order=label'),
 token?adminCall({kind:'read'}):[],token?all('staff?select=id,display_name,staff_code,role,active&order=staff_code',token):[],token?all('memberships?order=staff_id,branch',token):[],
 all('rpc/branch_orders?order=created.desc,id.desc')])
 if(!items.length||!loc.length)throw Error()
 const previous=branches[b-1]
 branches.splice(0,branches.length,...loc.map(x=>x.code))
 b=branches.indexOf(previous)+1
 sites.splice(0,sites.length,...loc.map(x=>({name:x.code,type:types[+!x.central],status:statusList[+x.inactive],limits:Object.create(null)})))
 const bySKU=new Map(),pics=new Map(photos.map(x=>[x.sku,x.jpeg]))
 for(const v of balances){if(!bySKU.has(v.sku))bySKU.set(v.sku,new Map());bySKU.get(v.sku).set(v.branch,v)}
 data.length=0
 const journal=[],record=(time,...fields)=>journal.push([time,[dateTH(time),...fields].filter(x=>x!==undefined&&x!==null&&x!=='').join(' · ')])
 for(const x of items){
 const code=x.display_sku||x.sku,inv=branches.map(br=>bySKU.get(x.sku)?.get(br)),jpg=pics.get(x.sku)
 const levels=inv.map(t=>t?.low_at??0)
 const d=[x.name,code,x.category,x.unit,inv.map(t=>t?.on_hand??t?.sheet_qty??'รอนับ'),'',levels[0],jpg&&/^\/9j\/[A-Za-z0-9+/=]+$/.test(jpg)?'data:image/jpeg;base64,'+jpg:'',''+x.dimension,'',x.inactive]
 d.raw=x.sku;d.rev=x.revision;d.inv=inv;d.mixed=new Set(levels).size>1
 sites.forEach((site,i)=>site.limits[code]=levels[i])
 data.push(d)
 if(x.added_at)record(x.added_at,names.create,x.sku,x.name,x.unit,x.signed_by)
 }
 for(const [list,type] of [[addedCats,'category'],[addedUnits,'unit']])list.splice(0,list.length,...options.filter(x=>x.kind===type).map(x=>x.label))
 moves=[];counts.length=0;orders=[];sup=[];purchases=[]
 staff=people.map(x=>[x.staff_code,x.display_name,x.role,members.filter(m=>m.staff_id===x.id).map(m=>m.branch).join(', '),x.active?'เปิดใช้งาน':'ปิดใช้งาน'])
 for(const x of events){
 const kind=names[x.kind]||x.kind
 record(x.occurred_at,kind,x.branch,x.sku,x.product_name,fmt(x.qty),x.unit,'คงเหลือ '+fmt(x.after_qty),x.actor_name)
 if(['in','use','receive','send'].includes(x.kind))moves.push([dateTH(x.occurred_at),kind,x.branch,x.sku,x.product_name,x.qty,x.unit,x.actor_name,''])
 }
 for(const {id,kind,time,body:v} of docs){
 if(kind==='branch'){
 const site=sites[branches.indexOf(v.branch)]
 if(site)for(const k of ['address','phone','owner','date','line','note','status'])site[k]=v[k]
 }
 if(kind==='supplier')sup.push([v.company,'',v.category,v])
 if(kind==='create'||kind==='edit'){
 const item=data.find(d=>d.raw===v.sku)
 if(item){item[9]=v.vendor||'';item[5]=v.note||''}
 }
 if(kind==='order')orders.unshift([id,v.branch+' → '+v.destination,v.items.map(x=>[0,x.qty,[x.name,x.code,'',x.unit]]),v.stage,v.sign,dateTH(time),v.note])
 if(kind==='purchase')purchases.unshift({id,time,...v})
 if(kind==='count')counts.unshift([dateTH(time),v.branch,v.sku,(v.before??'รอนับ')+' → '+v.qty,v.reason,v.sign].join(' · '))
 if(!['create','in','use'].includes(kind)||v.note)record(time,names[kind],v.branch,v.sku,v.previous?.name,v.name,v.code,v.company,v.label,v.reason,v.note,v.sign)
 }
 for(const {id,created,body:v} of publicOrders){
 const route=v.branch+' → '+v.destination
 const lines=v.items.map(x=>[0,x.qty,[x.name,x.code,'',x.unit]])
 orders.push([id,route,lines,v.stage,v.sign,dateTH(created),v.events[0].note,v.events])
 for(const event of v.events)record(event.time,'ใบสั่ง '+id.slice(0,8),route,stages[event.stage],event.sign,event.note)
 }
 history=journal.sort((a,b)=>Date.parse(b[0])-Date.parse(a[0])).map(x=>x[1])
 ready=true;render()
 }catch{main.innerHTML='<p role="alert">โหลดข้อมูลไม่ได้ กรุณาตรวจการเชื่อมต่อหรือลงชื่อใหม่</p><button id="retry">โหลดอีกครั้ง</button>';q('#retry').onclick=()=>location.reload()}
}
const recoveryHome='https://noeynimm.github.io/Slimeville-stock/'
function recoveryScreen(title,body){
 root.querySelector('aside').style.display='none'
 root.style.display='block'
 root.style.maxWidth='560px'
 root.style.margin='30px auto'
 q('#backtop')?.remove()
 main.innerHTML='<h2>'+title+'</h2>'+body+'<p role="status" aria-live="polite"></p><a href="./">กลับหน้า SlimeVille Stock</a>'
}
function requestReset(message=''){
 recoveryScreen('ลืมรหัสผ่าน Admin','<form class="panel pad"><label class="full">อีเมล Admin<input type="email" name="email" autocomplete="email" required></label><button class="primary full">ส่งลิงก์ตั้งรหัสผ่านใหม่</button></form><details class="panel pad"><summary>กดลิงก์แล้วเปิดผิดหน้า?</summary><p>คัดลอกลิงก์จากปุ่มในอีเมลล่าสุดที่ยังไม่ได้เปิด วางในช่องนี้เท่านั้น ห้ามส่งให้ผู้อื่น</p><form autocomplete="off"><label class="full">ลิงก์จาก Supabase<input type="password" name="mailLink" autocomplete="off" required></label><button class="primary full">ตรวจสอบลิงก์</button></form></details>')
 const [mail,manual]=main.querySelectorAll('form'),status=q('[role=status]')
 status.textContent=message
 mail.onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 busy=true
 const button=mail.querySelector('button')
 button.disabled=true;status.textContent='กำลังส่ง…'
 try{
 await apiCall('/auth/v1/recover?redirect_to='+encodeURIComponent(recoveryHome),{email:mail.elements.email.value.trim()})
 status.textContent='หากมีบัญชีนี้ โปรดเปิดอีเมลล่าสุดจาก Supabase และตรวจโฟลเดอร์สแปมด้วย'
 setTimeout(()=>button.disabled=false,60000)
 }catch{status.textContent='ส่งไม่ได้ โปรดรอสักครู่แล้วลองใหม่';button.disabled=false}
 finally{busy=false}
 }
 manual.onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 busy=true
 try{
 const link=new URL(manual.elements.mailLink.value.trim())
 manual.reset()
 const hash=link.searchParams.get('token')
 if(link.origin!==api||link.pathname!=='/auth/v1/verify'||link.searchParams.get('type')!=='recovery'||!hash)throw Error()
 const session=await apiCall('/auth/v1/verify',{type:'recovery',token_hash:hash})
 if(!session?.access_token)throw Error()
 await newPassword(session.access_token)
 }catch{manual.reset();status.textContent='ตรวจสอบลิงก์ไม่ได้ กรุณาขอลิงก์ใหม่และใช้เฉพาะอีเมลล่าสุด'}
 finally{busy=false}
 }
}
async function newPassword(access){
 recoveryScreen('ตรวจสอบลิงก์…','')
 try{
 const user=await apiCall('/auth/v1/user',null,access)
 if(!user?.email||!user.email_confirmed_at)throw Error()
 recoveryScreen('ตั้งรหัสผ่านใหม่','<p id="account"></p><form class="panel pad"><label class="full">รหัสผ่านใหม่อย่างน้อย 12 ตัวอักษร<input name="first" type="password" minlength="12" required autocomplete="new-password"></label><label class="full">ยืนยันรหัสผ่านใหม่<input name="again" type="password" required autocomplete="new-password"></label><button class="primary full">บันทึกรหัสผ่านใหม่</button></form>')
 q('#account').textContent='ตรวจสอบว่าเป็นบัญชีของคุณ · '+user.email
 const form=q('main form'),status=q('[role=status]')
 form.onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 const password=form.elements.first.value
 if(password!==form.elements.again.value){status.textContent='รหัสผ่านทั้งสองช่องไม่ตรงกัน';return}
 if(new TextEncoder().encode(password).length>72){status.textContent='รหัสผ่านยาวเกิน 72 ไบต์';return}
 busy=true
 try{
 const saved=await apiCall('/auth/v1/user',{password},access,'PUT')
 if(saved?.id!==user.id)throw Error()
 form.reset()
 recoveryScreen('ตั้งรหัสผ่านแล้ว','<p>กลับหน้าเว็บ เลือก “เข้าสู่ระบบ Admin” แล้วใช้รหัสผ่านใหม่</p>')
 await apiCall('/auth/v1/logout?scope=global',{},access).catch(()=>{})
 access=''
 }catch{status.textContent='บันทึกไม่ได้ กรุณาใช้รหัสผ่านที่ต่างจากเดิม หรือลองขอลิงก์ใหม่'}
 finally{busy=false}
 }
 }catch{requestReset('ลิงก์หมดอายุหรือไม่ถูกต้อง กรุณาขอลิงก์ใหม่')}
}
async function acceptAdmin(session){
 if(!session?.access_token)throw Error()
 await adminCall({kind:'read'},session.access_token)
 token=session.access_token
 clearTimeout(expiry)
 expiry=setTimeout(()=>location.replace(location.pathname),Math.min(Number(session.expires_in)||1800,1800)*1000)
 msg='ยืนยันสิทธิ์ Admin แล้ว'
 await refresh()
}
function emailLogin(message=''){
 main.innerHTML='<h2>เข้าสู่ระบบผ่านอีเมล</h2><p>ใช้บัญชี Admin ที่มีอยู่แล้ว ไม่ต้องเปลี่ยนรหัสผ่าน</p><form class="panel pad"><label class="full">อีเมล Admin<input type="email" name="email" autocomplete="email" required></label><button class="primary full">ส่งลิงก์เข้าสู่ระบบ</button></form><form class="panel pad" autocomplete="off"><h3 class="full">มีอีเมลแล้ว?</h3><small class="full">คัดลอกที่อยู่ลิงก์จากปุ่ม Log In ในอีเมลล่าสุดก่อนเปิด เพื่อเลี่ยงปัญหา localhost อย่าส่งลิงก์ให้คนอื่น</small><label class="full">ลิงก์เข้าสู่ระบบจาก Supabase<input type="password" name="link" autocomplete="off" required></label><button class="primary full">ยืนยันลิงก์และเข้าสู่ระบบ</button></form><p role="status" aria-live="polite"></p><a href="./">กลับหน้าแรก</a>'
 const [send,verify]=main.querySelectorAll('form'),status=main.querySelector('[role=status]')
 status.textContent=message
 send.onsubmit=async e=>{
 e.preventDefault();if(busy)return
 busy=true
 const btn=send.querySelector('button');btn.disabled=true
 try{
 await apiCall('/auth/v1/otp?redirect_to='+encodeURIComponent(recoveryHome),{email:send.elements.email.value.trim(),create_user:false})
 status.textContent='ตรวจอีเมลล่าสุด รวมถึงโฟลเดอร์สแปม'
 setTimeout(()=>btn.disabled=false,60000)
 }catch{status.textContent='ส่งลิงก์ไม่ได้ ตรวจอีเมลแล้วลองใหม่อีกครั้งใน 1 นาที';btn.disabled=false}
 finally{busy=false}
 }
 verify.onsubmit=async e=>{
 e.preventDefault();if(busy)return
 busy=true
 try{
 const url=new URL(verify.elements.link.value.trim())
 verify.reset()
 const hash=url.searchParams.get('token')
 if(url.origin!==api||url.pathname!=='/auth/v1/verify'||!['email','magiclink'].includes(url.searchParams.get('type'))||!hash)throw Error()
 const session=await apiCall('/auth/v1/verify',{type:'email',token_hash:hash})
 await acceptAdmin(session)
 }catch{verify.reset();status.textContent='ตรวจสอบลิงก์หรือสิทธิ์ไม่ได้ กรุณาใช้ลิงก์ Log In ที่ยังไม่เปิดจากอีเมลล่าสุด'}
 finally{busy=false}
 }
}
function login(){
 main.innerHTML='<h2>Admin</h2><p>ยืนยันบัญชีผู้ดูแลเพื่อจัดการข้อมูล</p><form class="panel pad"><label class="full">อีเมล<input type="email" name="email" required autocomplete="username"></label><label class="full">รหัสผ่าน<input name="password" type="password" required autocomplete="current-password"></label><div role="alert" class="full"></div><button class="primary">เข้าสู่ระบบ Admin</button><button type="button" data-go="0">กลับ Dashboard</button></form>'
 main.insertAdjacentHTML('beforeend','<p><a href="?email_login=1">เข้าสู่ระบบผ่านลิงก์อีเมล</a></p><p><a href="?recover=1">ลืมรหัสผ่าน Admin</a></p>')
 const form=q('main form')
 form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;busy=true
 try{
 const result=await apiCall('/auth/v1/token?grant_type=password',{email:form.elements.email.value.trim(),password:form.elements.password.value})
 form.reset()
 await acceptAdmin(result)
 }catch{form.querySelector('[role=alert]').textContent='เข้าสู่ระบบไม่ได้ ลองเลือกเข้าสู่ระบบผ่านลิงก์อีเมลด้านล่าง'}
 finally{busy=false}
 }
}
function commit(form,doc,privileged=true){
 if(busy||!ready)return
 if(privileged&&!token)return login()
 const error=form.querySelector('[role=alert]')||q('#liveError')
 const signature=JSON.stringify(doc)
 if(form.lastDoc!==signature){form.lastDoc=signature;form.request=crypto.randomUUID()}
 doc.id=form.request
 busy=true;main.inert=true;error.textContent='กำลังบันทึก…'
 const result=doc.kind==='staff'?apiCall('/functions/v1/staff-admin',doc.body,token):privileged?adminCall(doc):apiCall('/rest/v1/rpc/'+(['order','advance'].includes(doc.kind)?'branch_order':'live_submit'),{doc})
 result.then(async out=>{
 msg='บันทึกสำเร็จ'+(doc.kind==='staff'?' · '+esc(out.code):'')
 if(p===5)p=7
 if(p===1)sorts[1]=3
 add=false;sourceProduct=null;mode='';editing=-1;countIndex=-1
 await refresh();window.scrollTo(0,0)
 }).catch(ex=>{
 error.textContent=ex.name==='Error'&&ex.message.length<95?ex.message:'ยังยืนยันผลไม่ได้ ตรวจประวัติก่อนลองใหม่'
 }).finally(()=>{busy=false;main.inert=false})
}
function postForm(form,v,getImage,error){
 const base={sign:v.sign.trim(),note:v.note.trim()}
 if(p===9)return commit(form,{kind:'staff',body:{action:'create',name:v.staffName,role:v.role.toLowerCase(),sites:[v.site],active:true,password:v.staffPassword}})
 if(p===2)return commit(form,{...v,kind:'supplier'})
 if(p===1){
 const d=sourceProduct,edit=d&&mode!=='copy',code=clean(v.sku).toUpperCase()
 if(!code||!clean(v.name)||!clean(v.unit)||!Number.isSafeInteger(+v.low)||+v.low<0)return error('ตรวจชื่อ SKU หน่วย และจำนวนขั้นต่ำ')
 if(data.some(x=>(!edit||x!==d)&&key(x[1])===key(code)))return error('SKU ซ้ำ')
 if(d&&!v.reason.trim())return error('กรุณาระบุเหตุผล')
 const picture=getImage()
 if(picture&&picture.length>240023)return error('รูปใหญ่เกินไป กรุณาเลือกรูปที่เล็กลง')
 return commit(form,{...base,kind:edit?'edit':'create',sku:edit?d.raw:code,code,rev:d?.rev,name:clean(v.name),category:canonical(v.category,cats().slice(1))||'อื่น ๆ',unit:canonical(v.unit,units()),low:edit&&+v.low===d[6]?null:+v.low,dimension:clean(v.dimension),vendor:clean(v.vendor),reason:v.reason,inactive:v.productState==='ปิดใช้งาน',photo:picture&&(!edit||picture!==d[7])?picture.split(',')[1]:null},!!edit)
 }
 const lines=new Map()
 for(const row of q('#lines').children){
 const raw=row.querySelector('[name=item]').value,d=data[raw],qty=Number(row.querySelector('[name=qty]').value)+(lines.get(d)?.qty||0)
 if(!d||!enabled(d)||!Number.isSafeInteger(qty)||qty<1)return error('ตรวจสอบสินค้าและจำนวน')
 lines.set(d,{sku:d.raw,qty,rev:d.rev})
 }
 const items=[...lines.values()]
 if([3,5].includes(p)){
 for(const [d,item] of lines){
 const inv=d.inv[branches.indexOf(v.from)]
 if(inv?.on_hand==null)return error(d[0]+' · ให้ Admin ยืนยันยอดใน Stock Count ก่อน')
 if((p===3||v.kind==='เบิกออก')&&inv.available<item.qty)return error(d[0]+' · จำนวนพร้อมใช้ไม่พอ')
 }
 }
 if(p===3&&v.from===v.to)return error('เลือกคนละสาขา')
 const kind=p===3?'order':p===4?'purchase':v.kind==='รับเข้า'?'in':'use'
 return commit(form,{...base,kind,items,branch:v.from,destination:v.to,company:v.company},p!==5&&p!==3)
}
function poList(){
 return purchases.map(o=>'<details class="panel pad"><summary>PO '+esc(o.id.slice(0,8))+' · '+esc(o.company)+' · '+esc(o.branch)+' · '+(o.stage?'รับครบแล้ว':'รอรับ')+'</summary><p>'+esc(dateTH(o.time))+' · '+esc(o.note)+'</p>'+o.items.map(x=>'<p>'+esc(x.code)+' · '+esc(x.name)+' · '+fmt(x.qty)+' '+esc(x.unit)+'</p>').join('')+(o.stage?'':'<button data-receive="'+esc(o.id)+'">ยืนยันรับครบทุกชิ้น</button>')+'</details>').join('')||'<p>ยังไม่มีใบสั่งซื้อ</p>'
}

const fmt=v=>typeof v==='number'?v.toLocaleString('en-US'):esc(v),now=()=>new Date().toLocaleString('th-TH',{timeZone:'Asia/Bangkok',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
function clock(){let t=q('time');if(t)t.textContent=now()+' · เวลาไทย'}
setInterval(clock,1000)
const shades=['#D3E8E1','#F4C8E3','#B7D3DF','#FCEDA7','#FFCC8B','#F7DEE1'],badge=c=>'<span class="pill" style="background:'+(shades[cats().indexOf(c)-1]||'hsl('+(cats().indexOf(c)*137%360)+' 70% 89%)')+'">'+esc(c)+'</span>'
let sorts=[0,0,0]
const sortBox=()=>pick('sort',['เรียงตามเดิม','ชื่อ ก–ฮ','ชื่อ A–Z','เพิ่มล่าสุด','หมวดหมู่'],sorts[p])
function sorted(items,all){
 const k=sorts[p],lang=k===1?'th':'en',rank=v=>(k===1?/[ก-๙]/:/[A-Za-z]/).test(v.trim()[0])?0:1
 return k?items.sort((a,b)=>k===3?all.indexOf(b)-all.indexOf(a):(k===4?a[2].localeCompare(b[2],'th'):rank(a[0])-rank(b[0]))||a[0].localeCompare(b[0],lang,{numeric:true})):items
}
const supplierFields={tax:'เลขที่ภาษี',address:'ที่อยู่',phone:'เบอร์โทร',sales:'ชื่อเซลส์',channel:'ช่องทางการติดต่อสั่งซื้อ'}
function suppliers(){
 const term=q('[name=search]').value.toLowerCase(),cat=q('[name=cat]')
 q('#suppliers').innerHTML=sorted(sup.filter(d=>(!cat.selectedIndex||cat.value===d[2])&&[d[0],d[2],...Object.values(d[3])].join(' ').toLowerCase().includes(term)),sup).map(([company,,c,v])=>'<details class="panel pad"><summary>'+esc(company)+'　'+badge(c)+'</summary>'+Object.entries({...supplierFields,note:'หมายเหตุ'}).map(([key,label])=>'<p>'+label+' · '+esc(v[key]||'—')+'</p>').join('')+'</details>').join('')||'<p>ไม่พบผู้จำหน่าย</p>'
}
const stages=['รอจัด','กำลังจัด','จัดเสร็จรอส่ง','กำลังส่ง','รับครบแล้ว'],esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),ic=s=>'<span aria-hidden="true">'+(['◫','◇','◉','▤','▧','⇄','☑','◷','▥','♧','⚙'][icons.indexOf(s)]||'✧')+'</span>',btn=(s,i)=>'<button class="primary" data-go="'+i+'">'+s+'</button>',opts=(a,x=0)=>a.map((v,i)=>'<option '+(x===i?'selected':'')+'>'+esc(v)+'</option>').join(''),pick=(n,a,x)=>'<select aria-label="'+n+'" name="'+n+'">'+opts(a,x)+'</select>',field=(l,s)=>'<label>'+l+s+'</label>',inp=(n,t='text')=>'<input required name="'+n+'" type="'+t+'" '+(t==='number'?'min="1"':'')+'>',addedCats=[],addedUnits=[],cats=()=>['ทุกหมวดหมู่',...new Set([...data.map(d=>d[2]),...addedCats])],units=()=>[...new Set([...data.map(d=>d[3]),...addedUnits])],clean=x=>x.normalize('NFC').trim().replace(/\s+/g,' '),key=x=>clean(x).toLowerCase(),canonical=(x,list)=>list.find(v=>key(v)===key(x))||clean(x),vals=d=>b?[d[4][b-1]]:d[4],sum=d=>vals(d).some(isNaN)?"รอนับ":vals(d).reduce((a,v)=>a+v,0),match=(d,k)=>!k||vals(d).some((v,i)=>k===1?v>limit(d,b?b-1:i):k===2?v>0&&v<=limit(d,b?b-1:i):v===0),ico=()=>globalThis.lucide?.createIcons({attrs:{width:17,height:17}})
nav.innerHTML=pages.map((s,i)=>(['OVERVIEW',null,null,'OPERATIONS',null,null,null,'INSIGHTS',null,'SYSTEM'][i]?'<small>'+({0:'OVERVIEW',3:'OPERATIONS',7:'INSIGHTS',9:'SYSTEM'})[i]+'</small>':'')+'<button data-go="'+i+'">'+ic(icons[i])+'<span>'+s+'<small>'+titles[i]+'</small></span></button>').join('')
q('.menu').onclick=()=>nav.classList.toggle('open')
nav.insertAdjacentHTML('beforeend','<button id="admin">เข้าสู่ระบบ Admin</button>')
const statusList=['เปิดใช้งาน','ปิดชั่วคราว','ปิดถาวร'],types=['คลังกลาง','สาขา'],sites=branches.map((name,i)=>({name,type:types[+!!i],status:statusList[0],limits:Object.create(null)}))
const active=i=>sites[i].status===statusList[0],limit=(d,i)=>sites[i].limits[d[1]]??d[6]??5
const code=i=>'BR'+String(i+1).padStart(3,'0')
const photoFields='<div class="full photoBox"><img hidden alt="ตัวอย่างรูปสินค้า"><label>รูปสินค้า<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label><small>JPG, PNG หรือ WebP ไม่เกิน 8 MB</small></div>'
function upload(box,existing=''){
 const file=box.querySelector('[name=photo]'),preview=box.querySelector('img'),submit=box.closest('form').querySelector('button:not([type=button])')
 let result=existing
 function show(){preview.hidden=!result;if(result)preview.src=result}
 show()
 file.onchange=async()=>{
 const f=file.files[0];file.setCustomValidity('');result=existing;show()
 if(!f)return
 file.disabled=submit.disabled=true
 try{
 if(f.size>8388608||!['image/png','image/jpeg','image/webp'].includes(f.type))throw Error()
 const im=await createImageBitmap(f),k=Math.min(1,480/Math.max(im.width,im.height)),canvas=document.createElement('canvas')
 canvas.width=Math.max(1,Math.round(im.width*k));canvas.height=Math.max(1,Math.round(im.height*k))
 canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);im.close()
 result=canvas.toDataURL('image/jpeg',.72);show()
 }catch{file.setCustomValidity('กรุณาเลือกรูป JPG, PNG หรือ WebP ขนาดไม่เกิน 8 MB')}
 finally{file.disabled=submit.disabled=false;file.reportValidity()}
 }
 return ()=>result
}
function product(d){
 const thumb=d[7]?'<img class="pic" alt="รูปสินค้า" src="'+d[7]+'">':'<span class="thumb" style="background:'+colors[data.indexOf(d)%4]+'">◈</span>'
 return '<div class="pair">'+(token&&[0,1].includes(p)?'<button class="picBtn" data-pic="'+data.indexOf(d)+'">'+thumb+'<small>'+(d[7]?'เปลี่ยนรูป':'เพิ่มรูป')+'</small></button>':thumb)+'<div><b>'+esc(d[0])+'</b><br><small>'+esc(d[1])+' · '+esc(d[3])+'</small>'+(enabled(d)?'':'<br><small class="inactive">ปิดใช้งาน</small>')+(p===1?'<br><small>เตือนที่ '+(d.mixed?'แยกสาขา':fmt(d[6]??0))+' '+esc(d[3])+'</small>':'')+'</div></div>'
}
async function excel(file){
 if(!file||file.size>4000000)throw Error('เลือกไฟล์ .xlsx ไม่เกิน 4 MB')
 const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer),u=i=>v.getUint16(i,true),w=i=>v.getUint32(i,true),decode=a=>new TextDecoder().decode(a)
 let end=bytes.length-22
 while(end>=0&&w(end)!==0x06054b50)end--
 if(end<0)throw Error('ต้องใช้ไฟล์ .xlsx')
 let files=new Map()
 for(let i=w(end+16);i<end&&w(i)===0x02014b50;i+=46+u(i+28)+u(i+30)+u(i+32))files.set(decode(bytes.slice(i+46,i+46+u(i+28))),i)
 async function xml(path){
 const i=files.get(path),j=w(i+42),start=j+30+u(j+26)+u(j+28)
 if(w(i+24)>5000000)throw Error('ชีตมีขนาดใหญ่เกินไป')
 let stream=new Blob([bytes.slice(start,start+w(i+20))]).stream()
 if(u(i+10)===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
 let chunks=[],len=0,reader=stream.getReader()
 while(true){let {value,done}=await reader.read();if(done)break;len+=value.length;if(len>5000000){reader.cancel();throw Error('ชีตใหญ่เกินไป')}chunks.push(value)}
 return new DOMParser().parseFromString(await new Blob(chunks).text(),'application/xml')
 }
 const strings=files.has('xl/sharedStrings.xml')?Array.from((await xml('xl/sharedStrings.xml')).querySelectorAll('si'),e=>e.textContent):[]
 const sheet=await xml('xl/worksheets/sheet1.xml')
 const rows=Array.from(sheet.querySelectorAll('row'),row=>['A','B'].map(col=>{
 let cell=row.querySelector('c[r="'+col+row.getAttribute('r')+'"]')
 if(!cell)return ''
 if(cell.querySelector('f'))throw Error('ใช้ค่าตัวเลขโดยตรงแทนสูตร')
 return (cell.getAttribute('t')==='s'?strings[Number(cell.textContent)]:cell.textContent).trim()
 })).filter(r=>r.some(Boolean))
 if(rows.shift()?.[0].toUpperCase()!=='SKU'||!rows.length)throw Error('แถวแรกต้องเป็น SKU และ จำนวน ตามด้วยข้อมูล')
 const amounts=new Map()
 for(const [sku,n] of rows){
 const ix=data.findIndex(d=>d[1].toLowerCase()===sku.toLowerCase())
 if(ix<0||!enabled(data[ix])||amounts.has(ix)||!/^\d+$/.test(n)||!Number.isSafeInteger(+n))throw Error('ตรวจสอบ SKU ซ้ำ ไม่พบ หรือจำนวนผิดที่ '+sku)
 amounts.set(ix,+n)
 }
 return amounts
}
let tab=0,editing=-1
function settings(){
 const tabs=['จัดการสาขา','หมวดหมู่','หน่วยสินค้า','การแจ้งเตือน','ทั่วไป']
 main.insertAdjacentHTML('beforeend','<div class="tabs">'+tabs.map((v,i)=>'<button data-tab="'+i+'" class="'+(i===tab?'primary':'')+'">'+v+'</button>').join('')+'</div><section id="settings"></section>')
 const host=q('#settings')
 if(tab===1||tab===2){
 const cat=tab===1,label=cat?'หมวดหมู่':'หน่วยสินค้า',list=cat?cats().slice(1):units()
 host.innerHTML='<div class="line"><h3>'+label+' · '+list.length+'</h3><button class="primary" id="newValue">＋ เพิ่ม'+label+'</button></div><div id="entry"></div>'+list.map(v=>'<div class="line panel pad">'+(cat?badge(v):'<b>'+esc(v)+'</b>')+'<small>'+data.filter(d=>d[cat?2:3]===v).length+' SKU</small></div>').join('')
 q('#newValue').onclick=()=>{
 q('#entry').innerHTML='<form class="panel pad">'+field('ชื่อ'+label+' *','<input name="valueName" maxlength="80" required>')+field('หมายเหตุ','<input name="note">')+field('ลงชื่อผู้ทำรายการ *',inp('sign'))+'<div class="full" role="alert"></div><button type="button">ยกเลิก</button><button class="primary">บันทึก'+label+'</button></form>'
 const form=q('#entry form'),err=t=>form.querySelector('[role=alert]').textContent=t
 form.elements.valueName.focus()
 form.querySelector('button').onclick=()=>q('#entry').replaceChildren()
 form.onsubmit=e=>{
 e.preventDefault()
 const a=form.elements,name=clean(a.valueName.value),sign=clean(a.sign.value)
 if(!name||!sign)return err('กรอกชื่อ'+label+' และลงชื่อผู้ทำรายการ')
 if((cat?cats():units()).some(v=>key(v)===key(name)))return err('มีชื่อ'+label+'นี้แล้ว')
 return commit(form,{kind:'option',label:name,type:cat?'category':'unit',sign,note:a.note.value.trim()})
 }
 }
 return
 }
 if(tab){host.innerHTML=[[],cats().slice(1),[...new Set(data.map(d=>d[3]))],['เตือนตามขั้นต่ำรายสินค้าและสาขา','LINE · ยังไม่เชื่อมต่อ'],['เวลาไทย · Asia/Bangkok','ใช้ Supabase · ข้อมูลจริง']][tab].map(x=>'<div class="panel pad">'+esc(x)+'</div>').join('');return}
 if(editing<0){
 host.innerHTML='<div class="line"><h3>สาขาทั้งหมด · '+sites.length+'</h3><button class="primary" data-site="'+sites.length+'">＋ เพิ่มสาขา</button></div>'+sites.map((site,i)=>'<div class="line panel pad"><div><small>'+code(i)+' · '+site.type+'</small><h3>'+esc(site.name)+'</h3></div><span class="pill" style="background:'+shades[statusList.indexOf(site.status)]+'">'+esc(site.status)+'</span><button data-site="'+i+'">แก้ไข</button></div>').join('')
 return}
 const i=editing,newSite=i===sites.length,site=sites[i]||{type:types[1],status:statusList[0]}
 const input=(key,label,type='text')=>field(label,'<input name="'+key+'" type="'+type+'" value="'+esc(site[key]||'')+'" '+(key==='name'?'required':'')+'>')
 host.innerHTML='<form class="panel pad"><h3 class="full">'+(newSite?'เพิ่มสาขา':'แก้ไขสาขา')+' · '+code(i)+'</h3>'+input('name','ชื่อสาขา *')+field('ประเภทสาขา *',pick('type',types,types.indexOf(site.type)))+input('address','ที่อยู่')+input('phone','เบอร์โทรศัพท์','tel')+input('owner','ผู้รับผิดชอบ')+input('date','วันที่เปิดสาขา','date')+input('line','ชื่อกลุ่ม LINE (ยังไม่ส่งข้อความ)')+field('สถานะ',pick('status',statusList,statusList.indexOf(site.status)))+
 (newSite?field('ยอดเริ่มต้น',pick('opening',['เริ่มที่ 0 ทุก SKU','นำเข้าจาก Excel','โอนจากสาขาอื่น']))+field('จำนวนแจ้งเตือนขั้นต่ำ',pick('policy',['ใช้ค่าเริ่มต้นของสินค้า','คัดลอกจากสาขาอื่น','กำหนดภายหลัง']))+'<div class="full" id="opening"></div><div class="full" id="copy"></div>':'')+
 '<details class="full"><summary>กำหนดขั้นต่ำเฉพาะสาขา</summary>'+field('สินค้า',pick('sku',data.map(d=>d[0]+' · '+d[1]+' · '+d[3])))+field('จำนวนขั้นต่ำ (เว้นว่างเพื่อใช้ค่าปกติ)','<input name="minimum" type="number" min="0">')+'</details>'+input('note','หมายเหตุ')+input('sign','ลงชื่อผู้ทำรายการ *')+'<small class="full">บันทึกด้วยบัญชี Admin</small><div class="full" role="alert"></div><button type="button" data-site="-1">ยกเลิก</button><button class="primary">บันทึกสาขา</button></form>'
 const form=host.querySelector('form'),a=form.elements,err=t=>host.querySelector('[role=alert]').textContent=t
 if(!newSite)a.namedItem('name').readOnly=true
 a.sign.required=true
 let limits=Object.assign(Object.create(null),site.limits),imported=null
 a.sku.onchange=()=>a.minimum.value=limits[data[a.sku.selectedIndex][1]]??''
 a.minimum.oninput=()=>{const sku=data[a.sku.selectedIndex][1];if(!a.minimum.value)delete limits[sku];else limits[sku]=+a.minimum.value}
 a.sku.onchange()
 if(newSite){
 a.policy.onchange=()=>{
 q('#copy').innerHTML=a.policy.selectedIndex===1?field('คัดลอกขั้นต่ำจาก',pick('origin',branches)):a.policy.selectedIndex===2?'ใช้ค่าของสินค้าไปก่อน แก้ไขได้ภายหลัง':''
 const copy=()=>{limits=Object.create(null);if(a.origin)data.forEach(d=>limits[d[1]]=limit(d,a.origin.selectedIndex));a.sku.onchange()}
 if(a.origin)a.origin.onchange=copy;copy()}
 a.opening.onchange=()=>{
 imported=null;err('')
 const area=q('#opening')
 area.innerHTML=['','<label>Excel ชีตแรก · A1 = SKU และ B1 = จำนวน (ช่องที่ไม่มี SKU จะเริ่มที่ 0)<input type="file" name="book" accept=".xlsx" required></label><div id="preview"></div>',field('สาขาต้นทาง',pick('source',branches))+'<div id="moves"></div><button type="button" id="plus">＋ เพิ่มรายการสินค้า</button>'][a.opening.selectedIndex]
 if(a.book)a.book.onchange=async e=>{
 const el=e.target,file=el.files[0];imported=null;q('#preview').textContent='กำลังตรวจสอบ…'
 try{const amounts=await excel(file);if(!el.isConnected||file!==el.files[0])return
 imported=amounts;q('#preview').textContent='ตรวจแล้ว '+amounts.size+' SKU · '+[...amounts].map(([k,n])=>data[k][1]+' '+fmt(n)+' '+data[k][3]).join(' / ');err('')
 }catch(ex){if(el.isConnected){q('#preview').textContent='';err(ex.message)}}}
 if(a.source){
 Array.from(a.source.options).forEach((o,k)=>o.disabled=!active(k));a.source.selectedIndex=branches.findIndex((_,k)=>active(k))
 q('#plus').onclick=()=>{const row=document.createElement('div');row.className='tabs'
 row.innerHTML='<select required name="move">'+data.map((d,k)=>enabled(d)?'<option value="'+k+'">'+esc(d[0]+' · '+d[1]+' · '+d[3])+'</option>':'').join('')+'</select>'+'<input type="number" min="1" required placeholder="จำนวน"><button type="button">ลบ</button>'
 row.querySelector('button').onclick=()=>row.remove();q('#moves').append(row)}
 q('#plus').click()}
 }
 }
 form.onsubmit=e=>{
 e.preventDefault()
 const v=Object.fromEntries(new FormData(form)),name=v.name.trim()
 if(!v.sign.trim()||!name||branches.some((n,k)=>k!==i&&n.toLowerCase()===name.toLowerCase()))return err('ตรวจชื่อผู้ทำรายการและชื่อสาขา ห้ามซ้ำหรือเว้นว่าง')
 if(Object.values(limits).some(n=>!Number.isSafeInteger(n)||n<0))return err('ขั้นต่ำต้องเป็นจำนวนเต็มตั้งแต่ 0')
 let amounts=new Map(),source=-1
 if(newSite){
 if(a.book){if(!imported)return err('กรุณาตรวจสอบไฟล์ Excel ก่อนบันทึก');amounts=imported}
 if(a.source){
 source=a.source.selectedIndex
 if(source<0||!q('#moves').children.length)return err('เลือกต้นทางและสินค้า')
 for(const row of q('#moves').children){const k=+row.querySelector('select').value,n=Number(row.querySelector('input').value)+(amounts.get(k)||0),qty=data[k][4][source]
 if(!Number.isSafeInteger(n)||!Number.isFinite(qty)||qty<n)return err('ยอดต้นทางไม่พอหรือยังไม่ตรวจนับ · '+data[k][0])
 amounts.set(k,n)}
 }
 }
 const mapped=Object.fromEntries(data.map(d=>[d.raw,limits[d[1]]??d[6]??0]))
 return commit(form,{kind:'branch',branch:name,new:newSite,central:v.type===types[0],inactive:v.status!==statusList[0],status:v.status,address:v.address,phone:v.phone,owner:v.owner,date:v.date,line:v.line,sign:v.sign,note:v.note,limits:mapped,source:branches[source],items:[...amounts].map(([k,qty])=>({sku:data[k].raw,qty}))})
 }
}
q('#backtop').onclick=()=>{q('#matrix')?.scrollTo(0,0);window.scrollTo(0,0)}
function rows(){
if(q('#matrix'))q('#matrix').scrollTop=0
let items=data.filter(d=>(p!==1||!q('[name=visibility]').selectedIndex||q('[name=visibility]').value===stateName(d))&&match(d,f)&&(!q('[name=cat]').selectedIndex||d[2]===q('[name=cat]').value)&&[...d.slice(0,3),d[8],d[9]].join(' ').toLowerCase().includes(q('[name=search]').value.toLowerCase()))
sorted(items,data);const names=b?[branches[b-1]]:branches
let end=Math.max(1,Math.ceil(items.length/size));page=Math.min(page,end-1)
q('#pager').innerHTML='<button type="button" id="prev" '+(!page?'disabled':'')+'>‹ ก่อนหน้า</button> หน้า '+(page+1)+' / '+end+' · '+items.length+' รายการ '+pick('size',[20,50,100],[20,50,100].indexOf(size))+'<button type="button" id="next" '+(page+1>=end?'disabled':'')+'>ถัดไป ›</button>'
q('#prev').onclick=()=>{page--;rows();main.scrollIntoView()}
q('#next').onclick=()=>{page++;rows();main.scrollIntoView()}
q('[name=size]').onchange=e=>{size=+e.target.value;page=0;rows()}
q('#svrows').innerHTML=items.slice(page*size,(page+1)*size).map(d=>p===1?'<div class="pr">'+product(d)+badge(d[2])+'<small><b>ขนาด</b> '+esc(d[8]||'—')+'<br><b>ร้าน / บริษัท</b> '+esc(d[9]||'—')+'<br>หมายเหตุ · '+esc(d[5]||'—')+'</small>'+actions(d)+'</div>':'<div class="row" '+(b?'style="grid-template-columns:2fr 1fr 1fr"':'')+'>'+product(d)+vals(d).map((v,i)=>'<span style="color:'+(v===0?'#bd285e':v<=limit(d,b?b-1:i)?'#a75409':'inherit')+'"><small class="mini">'+esc(names[i])+'</small>'+fmt(v)+(d.inv[b?b-1:i]?.on_hand==null?' *':'')+'</span>').join('')+'<b><small class="mini">รวม</small>'+fmt(sum(d))+'</b></div>').join('')||'<div class="pad">ไม่พบสินค้า</div>'
ico()
}

const reportNames=['ยอดคงเหลือ','รายการสินค้า','รับเข้า / เบิกออก','ใบสั่งระหว่างสาขา','ประวัติทั้งหมด']
function report(k){
 if(k===0)return [['SKU','ชื่อสินค้า','หน่วย',...branches,'รวม'],...data.map(d=>[d[1],d[0],d[3],...d[4],d[4].some(isNaN)?'รอตรวจนับ':d[4].reduce((a,b)=>a+b,0)])]
 if(k===1)return [['SKU','ชื่อสินค้า','หมวดหมู่','หน่วย','ขนาดสินค้า','ร้าน / บริษัท','ขั้นต่ำ','หมายเหตุ','สถานะ'],...data.map(d=>[d[1],d[0],d[2],d[3],d[8]||'',d[9]||'',d[6]??5,d[5]||'',stateName(d)])]
 if(k===2)return [['วันเวลา','ประเภท','สาขา','SKU','ชื่อสินค้า','จำนวน','หน่วย','ผู้บันทึก','หมายเหตุ'],...moves]
 if(k===3)return [['เลขที่','วันเวลา','ต้นทาง → ปลายทาง','สถานะ','SKU','สินค้า','จำนวน','หน่วย','ผู้สั่ง','หมายเหตุ'],...orders.flatMap(([id,path,lines,state,sign,date,note])=>lines.map(([i,n,d])=>[id,date,path,stages[state],d[1],d[0],n,d[3],sign,note]))]
 return [['วันที่ เวลา และรายละเอียด'],...history.map(x=>[x])]
}
const csv=rows=>new Blob(['\ufeff'+rows.map(r=>r.map(v=>'"'+(typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'":'')+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
function workbook(rows){
 const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xml='http://schemas.openxmlformats.org/',rel=xml+'officeDocument/2006/relationships',link=(kind,dest)=>'<Relationships xmlns="'+xml+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+dest+'"/></Relationships>'
 const letter=n=>n>26?letter(Math.floor((n-1)/26))+letter(1+(n-1)%26):String.fromCharCode(64+n)
 const files={
 '[Content_Types].xml':'<Types xmlns="'+xml+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':link('officeDocument','xl/workbook.xml'),
 'xl/workbook.xml':'<workbook xmlns="'+xml+'spreadsheetml/2006/main" xmlns:r="'+rel+'"><sheets><sheet name="SlimeVille" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+xml+'spreadsheetml/2006/main"><cols>'+rows[0].map((v,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.min(88,Math.max(15,...rows.map(r=>String(r[i]).length+4)))+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+letter(j+1)+(i+1)+'" '+(typeof v==='number'?'t="n"><v>'+v+'</v>':'t="inlineStr"><is><t xml:space="preserve">'+esc(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')+'</t></is>')+'</c>').join('')+'</row>').join('')+'</sheetData></worksheet>'}
 const parts=[],dir=[],encode=t=>new TextEncoder().encode(t),u=n=>[n&255,(n>>>8)&255],w=n=>[...u(n),...u(n>>>16)]
 let offset=0
 for(const [name,text] of Object.entries(files)){
 const bytes=encode(text),n=encode(name);let crc=-1
 for(const x of bytes){crc^=x;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 const meta=[...u(20),...u(0),...u(0),...u(0),...u(33),...w(~crc),...w(bytes.length),...w(bytes.length),...u(n.length),...u(0)]
 const header=new Uint8Array([...w(0x04034b50),...meta,...n])
 parts.push(header,bytes);dir.push(...w(0x02014b50),...u(20),...meta,...Array(10).fill(0),...w(offset),...n);offset+=header.length+bytes.length
 }
 return new Blob([...parts,new Uint8Array(dir),new Uint8Array([...w(0x06054b50),...w(0),...u(5),...u(5),...w(dir.length),...w(offset),...u(0)])],{type:mime})
}
function pdf(rows,title){
 const canv=document.createElement('canvas');canv.width=1684;canv.height=1190
 const c=canv.getContext('2d'),parts=[],offsets=[0],ids=[],encoder=new TextEncoder()
 let pos=0,y=0
 function push(b){if(typeof b==='string')b=encoder.encode(b);parts.push(b);pos+=b.length}
 function obj(id,body){offsets[id]=pos;push(id+' 0 obj\n'+body+'\nendobj\n')}
 push('%PDF-1.4\n')
 function finish(){
 const id=3+ids.length*3;ids.push(id+' 0 R')
 const raw=Uint8Array.from(atob(canv.toDataURL('image/jpeg',.92).split(',')[1]),v=>v.charCodeAt(0)),cmd='q 842 0 0 595 0 0 cm /PageImg Do Q'
 obj(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /PageImg '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>')
 offsets[id+1]=pos;push((id+1)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1684 /Height 1190 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+raw.length+' >>\nstream\n');push(raw);push('\nendstream\nendobj\n')
 obj(id+2,'<< /Length '+cmd.length+' >>\nstream\n'+cmd+'\nendstream')
 }
 const weights=rows[0].map(x=>['จำนวน','ขั้นต่ำ','หน่วย','รวม'].includes(x)?.6:['ชื่อสินค้า','SKU','ต้นทาง → ปลายทาง'].includes(x)?1.6:1),widths=weights.map(w=>w*1584/weights.reduce((a,b)=>a+b))
 const seg=new Intl.Segmenter('th',{granularity:'grapheme'})
 function wrap(v,i){let out=[],line='';for(const {segment} of seg.segment(String(v))){if(c.measureText(line+segment).width>widths[i]-18){out.push(line);line=''}line+=segment}out.push(line);return out}
 function paint(lines,h,color){c.fillStyle=color;c.fillRect(50,y,1584,h);c.fillStyle='#18364a';let x=60;lines.forEach((arr,j)=>{arr.forEach((v,i)=>c.fillText(v,x,y+26+i*27,widths[j]-16));x+=widths[j]});y+=h}
 function begin(){
 c.fillStyle='white';c.fillRect(0,0,1684,1190);c.fillStyle='#18364a';c.font='bold 32px Tahoma, sans-serif';c.fillText('SlimeVille  /  '+title,50,62);c.font='20px Tahoma, sans-serif';c.fillText('SlimeVille Stock  ·  '+now()+'  ·  หน้า '+(ids.length+1),1140,62);y=99
 const head=rows[0].map(wrap);paint(head,Math.max(...head.map(l=>l.length))*27+16,'#b5dbd2')
 }
 begin()
 rows.slice(1).forEach((r,i)=>{let lines=r.map(wrap),n=Math.max(...lines.map(l=>l.length))
 while(n){if(y+Math.min(n,30)*27+16>1140){finish();begin()}
 const count=Math.min(n,Math.floor((1140-y-16)/27));paint(lines.map(a=>a.splice(0,count)),count*27+16,i%2?'#f0f7f8':'#ffffff');n-=count}})
 finish();obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+ids.length+' /Kids ['+ids.join(' ')+'] >>')
 const start=pos;push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');offsets.slice(1).forEach(n=>push(String(n).padStart(10,'0')+' 00000 n \n'));push('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF')
 return new Blob(parts,{type:'application/pdf'})
}
function exportsUI(){
 const k=({0:0,1:1,3:3,5:2,7:4,8:0})[p]
 if(k===undefined||add)return
 const bar=document.createElement('div');bar.className='tabs exportBar'
 bar.innerHTML='<b>ดาวน์โหลดรายงาน</b>'+(p===8?pick('report',reportNames):'<small>'+reportNames[k]+' · ทั้งหมด</small>')+['Excel (.xlsx)','CSV','PDF'].map((v,i)=>'<button type="button" data-file="'+i+'">'+v+'</button>').join('')+'<small role="status"></small>'
 main.firstElementChild.after(bar)
 bar.onclick=e=>{
 const ix=e.target.dataset.file;if(ix===undefined)return
 const kind=bar.querySelector('select')?.selectedIndex??k,rows=report(kind),status=bar.lastElementChild
 try{const blob=[workbook,csv,pdf][ix](rows,reportNames[kind]),link=document.createElement('a')
 link.href=URL.createObjectURL(blob);link.download='SlimeVille-'+['stock','products','movements','orders','history'][kind]+'.'+['xlsx','csv','pdf'][ix]
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 status.textContent='สร้างไฟล์แล้ว · '+(rows.length-1)+' รายการ'
 }catch{status.textContent='สร้างไฟล์ไม่สำเร็จ กรุณาลองใหม่'}
 }
}
let seq=0
function searchBox(row,group,item){
 const input=row.querySelector('.find'),box=row.querySelector('.hits'),id='suggest'+(++seq)
 box.id=id;input.setAttribute('aria-controls',id)
 const allowed=i=>enabled(data[i])&&(!group.selectedIndex||group.value===data[i][2])
 let ids=[],cursor=-1
 function close(){box.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')}
 function select(i){const d=data[i];item.value=i;input.value=d[0]+' · '+d[1]+' · '+d[3];input.setCustomValidity('');close();row.update()}
 function show(){
 const term=item.value!==''?'':key(input.value)
 ids=data.map((d,i)=>i).filter(i=>allowed(i)&&key(data[i][0]+' '+data[i][1]).includes(term))
 ids.sort((a,b)=>Number(key(data[b][1])===term)-Number(key(data[a][1])===term))
 cursor=-1;box.hidden=false;input.setAttribute('aria-expanded','true')
 box.innerHTML=ids.length?ids.map((i,k)=>'<div role="option" id="'+id+'-'+k+'" data-hit="'+i+'">'+esc(data[i][0])+'<small>'+esc(data[i][1])+' · '+esc(data[i][3])+'</small></div>').join(''):'<div>ไม่พบสินค้าในหมวดหมู่นี้</div>'
 }
 box.onmousedown=e=>e.preventDefault()
 box.onclick=e=>{const hit=e.target.closest('[data-hit]');if(hit)select(+hit.dataset.hit)}
 input.onfocus=()=>{input.select();show()}
 input.onclick=()=>{if(box.hidden)show()}
 input.onblur=()=>setTimeout(()=>{if(document.activeElement!==input)close()},180)
 input.oninput=()=>{item.value='';input.setCustomValidity('เลือกสินค้าจากผลการค้นหา');row.update();show()}
 input.onkeydown=e=>{
 if(e.key==='Escape'){e.preventDefault();close();return}
 if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return
 e.preventDefault();if(box.hidden)show();if(!ids.length)return
 if(e.key==='Enter'){select(ids[Math.max(0,cursor)]);return}
 cursor=Math.max(0,Math.min(ids.length-1,cursor+(e.key==='ArrowDown'?1:-1)))
 Array.from(box.children).forEach((n,i)=>n.setAttribute('aria-selected',i===cursor))
 input.setAttribute('aria-activedescendant',box.children[cursor].id);box.children[cursor].scrollIntoView({block:'nearest'})
 }
 group.onchange=()=>{input.value=item.value='';input.setCustomValidity('');close();row.update()}
 group.onchange()
}


let sourceProduct=null,mode='',countIndex=-1,restoreList=null
const enabled=d=>!d[10],stateName=d=>enabled(d)?'เปิดใช้งาน':'ปิดใช้งาน'
function actions(d){
 if(!token)return '<button data-go="1" data-login="true">Admin · จัดการ</button>'
 const i=data.indexOf(d)
 return '<div class="actions">'+[['edit','แก้ไข'],['count','ปรับยอด'],['copy','คัดลอก'],['toggle',enabled(d)?'ปิดใช้งาน':'เปิดอีกครั้ง']].map(([m,t])=>'<button type="button" data-act="'+m+'" data-index="'+i+'">'+t+'</button>').join('')+'</div>'
}
function openAction(act,i){
 restoreList={page,search:q('[name=search]').value,category:q('[name=cat]').value,filter:q('[name=visibility]').selectedIndex}
 if(act==='count'){p=6;countIndex=i}
 else{sourceProduct=data[i];mode=act;add=true}
 render();window.scrollTo(0,0)
}
const pinField=''
function productEditor(form){
 const d=sourceProduct,copy=mode==='copy',a=form.elements
 const title=copy?'คัดลอกสินค้า':mode==='toggle'?(enabled(d)?'ปิดใช้งานสินค้า':'เปิดใช้งานสินค้า'):'แก้ไขสินค้า'
 const names=['name','sku','category','unit',null,'note','low',null,'dimension','vendor']
 names.forEach((n,i)=>{if(n)a[n].value=(copy&&i===1)?'':(d[i]??(i===6?5:''))})
 form.insertAdjacentHTML('afterbegin','<div class="full"><h3>'+title+' · '+esc(d[1])+'</h3><small>'+(copy?'กรอก SKU ใหม่ ยอดเริ่มต้น 0 ทุกสาขา':'เปลี่ยนหน่วยแล้วตัวเลขคงเดิม ไม่มีการแปลงจำนวนอัตโนมัติ')+'</small></div>')
 form.querySelector('button.primary').textContent=copy?'สร้างสินค้าใหม่':'บันทึกการเปลี่ยนแปลง'
 form.querySelector('[role=alert]').insertAdjacentHTML('beforebegin',(copy?'':field('สถานะ',pick('productState',['เปิดใช้งาน','ปิดใช้งาน'],mode==='toggle'?Number(enabled(d)):Number(!enabled(d)))))+field(copy?'เหตุผลที่คัดลอก *':'เหตุผลที่แก้ไข *',inp('reason'))+(copy?'':pinField))
}
const counts=[]
function stockCount(){
 const options=()=>data.map((d,i)=>'<option value="'+i+'" '+(i===countIndex?'selected':'')+'>'+esc(d[0]+' · '+d[1]+' · '+d[3]+(enabled(d)?'':' · ปิดใช้งาน'))+'</option>').join('')
 main.insertAdjacentHTML('beforeend','<form class="panel pad">'+field('สาขาที่ตรวจนับ *','<select name="siteId" required><option value="">เลือกสาขา</option>'+branches.map((n,i)=>'<option value="'+i+'" '+(i===b-1?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select>')+field('ค้นหาชื่อสินค้า / SKU','<input name="keyword" type="search" placeholder="พิมพ์เพื่อกรองรายการ">')+'<label class="full">สินค้า *<select name="stock" required><option value="">เลือกสินค้า</option>'+options()+'</select></label><div id="before" class="full"></div>'+field('ยอดจริงหลังตรวจนับ *','<input name="actual" type="number" min="0" step="1" required placeholder="กรอกยอดรวมที่นับได้">')+'<div class="notice" id="delta" aria-live="polite"></div>'+field('เหตุผลที่ปรับยอด *',inp('reason'))+field('หมายเหตุ','<input name="note">')+field('ลงชื่อผู้ตรวจนับ *',inp('sign'))+pinField+'<div role="alert" class="full"></div><button type="button" data-go="1">กลับหน้าสินค้า</button><button class="primary">ยืนยันปรับยอด</button></form><h3 style="margin-top:20px">ประวัติการตรวจนับ</h3>'+counts.map(entry=>'<div class="panel pad">'+esc(entry)+'</div>').join(''))
 const form=q('main form'),a=form.elements,err=t=>form.querySelector('[role=alert]').textContent=t
 let before
 function preview(){
 const d=data[a.stock.value],j=a.siteId.value
 before=d?.[4][j]
 q('#before').innerHTML=(d?product(d):'')+(before!==undefined?'<p>ยอดในระบบ · <b>'+fmt(before)+' '+esc(d[3])+'</b></p>':'')
 a.actual.value='';a.actual.disabled=before===undefined;err('');diff()
 }
 function diff(){
 const n=a.actual.valueAsNumber
 q('#delta').textContent=!Number.isFinite(n)?'ส่วนต่างจะแสดงเมื่อกรอกยอดจริง':!Number.isFinite(before)?'กำหนดยอดแทนค่าที่อ่านไม่ได้':'ส่วนต่าง '+(n>before?'+':'')+fmt(n-before)+' '+data[a.stock.value][3]
 }
 a.keyword.oninput=()=>{
 const matches=data.map((d,i)=>key(d[0]+' '+d[1]).includes(key(a.keyword.value))?i:-1).filter(i=>i>=0)
 a.stock.innerHTML='<option value="">'+(matches.length?'เลือกสินค้า':'ไม่พบสินค้า')+'</option>'+matches.map(i=>'<option value="'+i+'">'+esc(data[i][0]+' · '+data[i][1]+' · '+data[i][3])+'</option>').join('')
 if(matches.length===1)a.stock.selectedIndex=1
 preview()
 }
 a.siteId.onchange=a.stock.onchange=preview;a.actual.oninput=diff;preview()
 form.onsubmit=e=>{
 e.preventDefault()
 const d=data[a.stock.value],j=a.siteId.value,n=a.actual.valueAsNumber
 if(!a.sign.value.trim()||!a.reason.value.trim())return err('กรุณาลงชื่อและระบุเหตุผล')
 if(!d||j===''||d[4][j]!==before||!Number.isSafeInteger(n)||n<0)return err('ตรวจสอบสาขา สินค้า และยอดอีกครั้ง')
 if(n===before&&d.inv[j]?.on_hand!=null)return err('ยอดตรงกันอยู่แล้ว')
 return commit(form,{kind:'count',branch:branches[j],sku:d.raw,rev:d.rev,before:d.inv[j]?.on_hand??null,qty:n,reason:a.reason.value,sign:a.sign.value,note:a.note.value})
 }
}

function render(){page=0;
nav.querySelectorAll('[data-go]').forEach((el,i)=>el.classList.toggle('active',i===p))
q('#admin').textContent=token?'ออกจาก Admin':'เข้าสู่ระบบ Admin'
if(!token&&[2,4,6,9,10].includes(p))return login()
let html='<div class="line"><div><h2>'+pages[p]+'</h2><small>'+titles[p]+' · V10.6 · ข้อมูลจริง</small><time></time></div><div class="pair" style="flex-wrap:wrap">'+(p===0?pick('branch',['ทุกสาขา',...branches],b)+btn('รับ / เบิกสินค้า',5):[1,2,3,4,9].includes(p)?btn(add?'ยกเลิก':['','＋ เพิ่มสินค้า','＋ เพิ่มผู้จำหน่าย','＋ สร้างออเดอร์','＋ สร้างใบสั่งซื้อ',,,,,'＋ เพิ่มพนักงาน'][p],99):'')+'</div></div>'+(msg?'<div class="notice" role="status">'+msg+'</div>':'')
html+='<div id="liveError" role="alert"></div>'
if(p===0)html+='<div class="notice">ยอดรวมตามสาขาที่เลือก · ยังไม่ยืนยัน '+data.reduce((n,d)=>n+(b?[d.inv[b-1]]:d.inv).filter(v=>v?.on_hand==null).length,0)+' ช่อง ใช้ยอดชีตเดิมในช่องที่มีเครื่องหมาย *</div>'
if(p===0)html+='<div class="tiles">'+['ทั้งหมด','มีสาขาที่พร้อมใช้','ใกล้หมด','หมดสต๊อก'].map((s,i)=>'<button data-filter="'+i+'" aria-pressed="'+(f===i)+'" style="background:'+colors[i]+'">'+(i===1?'เกินขั้นต่ำ':s)+'<strong>'+data.filter(d=>match(d,i)).length+' <small>SKU</small></strong></button>').join('')+'</div><div class="line"><small>นับ SKU ที่เข้าเกณฑ์อย่างน้อย 1 สาขา · ใช้ขั้นต่ำรายสินค้าและสาขา</small><button data-go="3">'+ic('shopping-basket')+'ออเดอร์ค้าง '+orders.filter(o=>o[3]<4).length+' ›</button></div>'
let list=!add&&(p===0||p===1)
if(list)html+='<div class="panel"><div class="line pad"><h3>'+(p?'สินค้า':'ยอดคงเหลือ')+'</h3>'+pick('cat',cats())+sortBox()+(p===1?pick('visibility',['ทุกสถานะ','เปิดใช้งาน','ปิดใช้งาน']):'')+'<input name="search" placeholder="ค้นหาชื่อสินค้า / SKU"></div>'+(!p?'<div id="matrix" class="'+(b?'single':'')+'" tabindex="0" aria-label="ยอดคงเหลือแยกสาขา"><div class="row head" '+(b?'style="grid-template-columns:2fr 1fr 1fr"':'')+'><b>สินค้า / SKU</b>'+(b?[branches[b-1]]:branches).map(v=>'<span>'+esc(v)+'</span>').join('')+'<b>รวม</b></div>':'')+'<div id="svrows"></div>'+(p?'':'</div>')+'<div class="line pad" id="pager"></div></div>'
const line=s=>'<div class="panel pad">'+s+'</div>'
if(p===7)html+='<div class="tabs">'+pick('location',['ทุกสาขา',...branches])+pick('journalKind',['ทุกประเภท',...new Set(Object.values(names))])+'<input type="search" name="journalSearch" placeholder="ชื่อสินค้า / SKU / ผู้ทำรายการ"></div>'
if(p===3)html+='<div class="notice">ทุกคนที่มีลิงก์เห็นชื่อและหมายเหตุในใบสั่ง กรุณาใช้ชื่อเล่นและไม่ใส่ข้อมูลส่วนตัว · จองเมื่อสั่ง ตัดยอดเมื่อส่ง เพิ่มยอดเมื่อรับครบ</div>'
if(!add&&p===3){
 html+='<button id="reloadOrders">โหลดออเดอร์ล่าสุด</button>'
 if(!orders.length)html+='<p>ยังไม่มีใบสั่งระหว่างสาขา</p>'
 html+=orders.map(([id,path,lines,status,sign,date,note,events],i)=>{
 const log=events?events.map(e=>'<p>'+esc(dateTH(e.time))+' · '+stages[e.stage]+' · '+esc(e.sign)+' · '+esc(e.note||'—')+'</p>').join(''):'<p>'+esc(note||'—')+'</p>'
 const detail=lines.map(([ix,n,d])=>'<div class="line pad">'+product(d)+'<b>'+fmt(n)+' '+esc(d[3])+'</b></div>').join('')
 const actions=status<4?'<div class="line"><input name="stageSigner" required maxlength="60" aria-label="ลงชื่อผู้ทำรายการ" placeholder="ลงชื่อผู้ทำรายการ *"><input name="stageNote" maxlength="500" aria-label="หมายเหตุสถานะ" placeholder="หมายเหตุ"><button data-stage="'+i+'">'+['เริ่มจัด','จัดเสร็จ','ส่งสินค้า','ยืนยันรับ'][status]+'</button><small role="alert"></small></div>':''
 return line('<details><summary>'+esc(id.slice(0,8))+'　<span class="pill" style="background:'+['#FCEDA7','#B7D3DF','#FFCC8B','#F4C8E3','#B5DBD2'][status]+'">'+stages[status]+'</span>　'+lines.length+' รายการ · ดูรายละเอียด</summary>'+detail+log+'</details><p>'+esc(path)+' · '+esc(date)+' · '+esc(sign)+'</p>'+actions)
 }).join('')
}
if(!add&&p===2)html+='<div class="line pad"><input name="search" placeholder="ค้นหาบริษัท / เซลส์ / โทร">'+pick('cat',cats())+sortBox()+'</div><div id="suppliers"></div>'
if(!add&&p===9)html+=staff.map(d=>line(d.map(esc).join(' · '))).join('')
if(add||p===5){
let fields=p===2?field('บริษัท *',inp('company'))+field('หมวดหมู่',pick('category',cats().slice(1)))+Object.entries(supplierFields).map(([k,l])=>field(l,'<input name="'+k+'" type="'+(k==='phone'?'tel':'text')+'">')).join(''):p===9?field('ชื่อพนักงาน *',inp('staffName'))+field('สาขา',pick('site',branches))+field('สิทธิ์จำลอง',pick('role',['Staff','Manager']))+field('รหัสผ่านเริ่มต้นอย่างน้อย 12 ตัว','<input name="staffPassword" type="password" required minlength="12" autocomplete="new-password">'):p===1?field('หมวดหมู่','<input name="category" list="svcats"><datalist id="svcats">'+opts(cats().slice(1))+'</datalist>')+field('SKU *',inp('sku'))+field('ชื่อสินค้า *',inp('name'))+field('หน่วย *','<input required name="unit" list="svunits" placeholder="เลือกหรือพิมพ์หน่วย"><datalist id="svunits">'+opts(units())+'</datalist>')+field('ขนาดสินค้า','<input name="dimension" placeholder="เช่น 500 ml หรือ 12 × 18 ซม.">')+field('ร้าน / บริษัทที่สั่งซื้อ','<input name="vendor" placeholder="เลือกผู้จำหน่ายหรือพิมพ์ชื่อร้าน" list="vendorNames"><datalist id="vendorNames">'+opts([...new Set([...sup.map(x=>x[0]),...data.map(d=>d[9]).filter(Boolean)])])+'</datalist>')+field('จำนวนแจ้งเตือนเมื่อถึงขั้นต่ำ','<input name="low" required type="number" min="0" step="1" value="5">')+photoFields+(''):(p===4?field('บริษัทผู้ขาย *','<input required name="company" list="poVendors"><datalist id="poVendors">'+opts(sup.map(x=>x[0]))+'</datalist>'):p===5?field('ประเภทรายการ',pick('kind',['รับเข้า','เบิกออก'])):field('สาขาที่สั่ง',pick('to',branches,b===2?0:1)))+field(p!==3?'สาขาที่ทำรายการ':'สั่งจาก',pick('from',branches,Math.max(0,b-1)))+'<div class="full" id="lines"></div>'+ '<button type="button" id="more">＋ เพิ่มรายการสินค้า</button>'
html+='<form class="panel pad">'+fields+'<small class="full">บันทึกลงฐานข้อมูลจริง · ชื่อผู้ทำรายการทั่วไปจะแสดงในประวัติสาธารณะ ห้ามใส่ข้อมูลส่วนตัว</small>'+field('หมายเหตุ','<input name="note">')+field('ลงชื่อผู้ทำรายการ *',inp('sign'))+'<div class="full" role="alert"></div><button class="primary">ยืนยันบันทึก</button></form>'
}
if(!add&&p===4)html+=poList()
let views={7:history,8:branches.map((v,i)=>v+' · สินค้าหมด '+data.filter(d=>d[4][i]===0).length+' SKU')}
main.innerHTML=html
root.style.setProperty('--count',branches.length)
if(p===10){settings();clock();return}if(p===6){stockCount();clock();return}
main.innerHTML=html+(views[p]||[]).map(s=>line(esc(s))).join('');exportsUI()
clock()
if(p===7){
 const filters=['location','journalKind','journalSearch'].map(k=>q('[name='+k+']'))
 const filterHistory=()=>main.querySelectorAll('.panel').forEach(el=>{el.hidden=filters.some(x=>x.selectedIndex!==0&&!key(el.textContent).includes(key(x.value)))})
 filters.forEach(x=>x.oninput=filterHistory)
}
if(!add&&p<3){let refresh=p===2?suppliers:rows;q('[name=sort]').onchange=e=>{sorts[p]=e.target.selectedIndex;page=0;refresh()};if(p===2){suppliers();q('[name=search]').oninput=q('[name=cat]').onchange=suppliers}}
if(list){
if(p===1){
 const select=q('[name=visibility]')
 select.onchange=()=>{page=0;rows()}
 if(restoreList){page=restoreList.page;q('[name=search]').value=restoreList.search;select.selectedIndex=restoreList.filter
 const cat=q('[name=cat]');cat.value=restoreList.category;if(cat.selectedIndex<0)cat.selectedIndex=0;restoreList=null}
}
rows();q('[name=search]').oninput=()=>{page=0;rows()};q('[name=cat]').onchange=()=>{page=0;rows()}}
if(!p)q('[name=branch]').onchange=e=>{b=e.target.selectedIndex;render();save()}
let form=main.querySelector('form');if(p===1&&add&&sourceProduct)productEditor(form);const getImage=p===1&&add?upload(q('.photoBox'),sourceProduct?.[7]):null
if(form){
const a=form.elements
for(const sel of form.querySelectorAll('[name=from],[name=to],[name=site]')){
Array.from(sel.options).forEach((o,i)=>{if(!active(i)){o.disabled=true;o.textContent+=' · '+sites[i].status}})
if(!active(sel.selectedIndex))sel.selectedIndex=sites.findIndex((_,i)=>active(i))
sel.required=true
}
if(q('#lines')){
const append=()=>{
let row=document.createElement('div');row.className='orderline'
row.innerHTML=field('หมวดหมู่',pick('group',cats()))+'<div class="findWrap"><label>สินค้า *<input class="find" role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off" placeholder="ค้นหาชื่อสินค้า / SKU" required></label><input type="hidden" name="item"><div role="listbox" class="hits" hidden></div></div>'+field('จำนวน *',inp('qty','number'))+'<button type="button">ลบ</button>'+'<small></small>'
q('#lines').append(row)
const group=row.querySelector('select'),item=row.querySelector('[name=item]')
const info=document.createElement('div')
info.className='itemInfo';info.setAttribute('aria-live','polite');row.querySelector('small').replaceWith(info)
item.required=true
row.update=()=>{
 const d=data[item.value],qty=row.querySelector('[name=qty]')
 qty.parentNode.firstChild.nodeValue=d?'จำนวน ('+d[3]+') *':'จำนวน *'
 if(!d){info.textContent='เลือกสินค้าเพื่อดูรูปและยอดคงเหลือ';return}
 const photo=d[7]?'<img alt="'+esc(d[0])+'" src="'+d[7]+'">':'<span class="emptyPic">ยังไม่มีรูป</span>'
 info.innerHTML=photo+'<div><b>'+esc(d[0])+'</b><small>'+esc(d[1])+' · '+esc(d[3])+'</small><small>คงเหลือ '+fmt(d[4][a.from.selectedIndex]??'—')+' '+esc(d[3])+' · พร้อมใช้ '+fmt(d.inv[a.from.selectedIndex]?.available??'รอตรวจนับ')+'</small></div>'
}
searchBox(row,group,item)
const sync=()=>q('#lines').querySelectorAll('button').forEach(btn=>btn.disabled=q('#lines').children.length===1)
sync()
row.querySelector('button').onclick=()=>{row.remove();sync()}
}
append();q('#more').onclick=append
a.from.onchange=()=>Array.from(q('#lines').children).forEach(row=>row.update())
}
form.onsubmit=e=>{e.preventDefault();let v=Object.fromEntries(new FormData(form)),error=s=>form.querySelector('[role=alert]').textContent=s,action=''
if(!v.sign.trim())return error('กรุณาลงชื่อ')
return postForm(form,v,getImage,error)}
}ico()
}
root.addEventListener('click',e=>{let el=e.target.closest('button');if(!el)return;let x=el.dataset;msg=''
if(!ready||busy)return
if(el.id==='admin'||x.login){
 if(token){const current=token;token='';main.textContent='กำลังออกจากระบบ';fetch(api+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:publishable,Authorization:'Bearer '+current},keepalive:true}).catch(()=>{});location.reload();return}
 p=el.id==='admin'?0:1;add=false;nav.classList.remove('open');return login()
}
if(el.id==='reloadOrders')return refresh()
if(x.receive&&!confirm('ยืนยันว่าตรวจรับสินค้าครบทุกชิ้นแล้ว และเพิ่มยอดเข้าสต๊อกจริง?'))return
if(x.receive)return commit(el,{kind:'purchase_receive',order:x.receive})
if(x.pic!==undefined){p=1;sourceProduct=data[x.pic];mode='edit';add=true;render();q('.photoBox').scrollIntoView();return}
if(x.tab!==undefined||x.site!==undefined){if(x.tab!==undefined)tab=+x.tab;editing=+(x.site??-1);render();return}
if(x.act){openAction(x.act,+x.index);return}
if(x.go!==undefined){editing=-1;sourceProduct=null;mode='';countIndex=-1;if(x.go!=='1'&&x.go!=='99')restoreList=null}
if(x.go!==undefined){if(x.go==='99')add=!add;else{p=+x.go;add=false;f=0;nav.classList.remove('open')}}
else if(x.filter!==undefined)f=+x.filter
else if(x.stage!==undefined){
 const o=orders[x.stage],box=el.parentElement,sign=box.querySelector('[name=stageSigner]').value.trim()
 if(!sign){box.querySelector('[role=alert]').textContent='กรุณาลงชื่อผู้ทำรายการ';return}
 if(o[3]>=2&&!confirm((o[3]===2?'ยืนยันส่งและตัดยอดต้นทาง':'ยืนยันรับครบและเพิ่มยอดปลายทาง')+' · '+o[1]+' ?'))return
 return commit(box,{kind:'advance',order:o[0],stage:o[3]+1,note:box.querySelector('[name=stageNote]').value.trim(),sign},!o[7])
}
else return
render();save()})
function save(){}
const authFragment=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search)
let access=authFragment.get('access_token'),failure=authFragment.has('error')||query.has('error')
if(access||failure||authFragment.has('refresh_token'))window.history.replaceState(null,'',location.pathname)
if(access&&authFragment.get('type')==='recovery'){newPassword(access);access='';authFragment.delete('access_token');authFragment.delete('refresh_token')}
else if(access&&['magiclink','email'].includes(authFragment.get('type'))){
 const session={access_token:access,expires_in:authFragment.get('expires_in')}
 access='';authFragment.delete('access_token');authFragment.delete('refresh_token')
 acceptAdmin(session).catch(()=>emailLogin('ลิงก์ใช้ไม่ได้หรือบัญชีไม่มีสิทธิ์ Admin'))
}
else if(query.has('email_login'))emailLogin()
else if(failure||query.has('recover')||query.has('code'))requestReset(failure?'ลิงก์ไม่ถูกต้องหรือหมดอายุ กรุณาขอใหม่':'')
else refresh()
})()
