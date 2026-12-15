'use strict'
const api='https://xylxedrolpwmpgmhutqo.supabase.co'
const key='sb_publishable_IRQvsUCQ-IBp9iTvXQU3tw_yc6nFrd_'
const $=id=>document.getElementById(id)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let sites=[],products=[],inventory=[],page=0,filter=0,version=0
async function call(path,body){
 const headers={apikey:key,'Content-Type':'application/json'}
 const result=await fetch(api+path,{method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(20000)})
 const data=await result.json().catch(()=>null)
 if(!result.ok){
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
async function reload(){
 const run=++version

 $('notice').textContent='กำลังโหลดข้อมูล…'
 try{
  const [locations,items,balances]=await Promise.all([
   rows('branches?order=central.desc,code'),
   rows('products?order=sku'),rows('inventory?order=branch,sku')])
  if(run!==version)return
  inventory=balances;products=items;sites=locations.filter(b=>inventory.some(x=>x.branch===b.code))
  const previous=$('branch').value
  $('branch').replaceChildren(new Option('ทุกสาขา',''),...sites.map(b=>new Option(b.code,b.code)))
  if(sites.some(b=>b.code===previous))$('branch').value=previous
  $('stamp').textContent='อัปเดต '+new Date().toLocaleString('th-TH',{timeZone:'Asia/Bangkok'})+' · เวลาไทย'
  $('notice').textContent=''
  reset()
 }catch{if(run===version)$('notice').textContent='โหลดข้อมูลไม่ได้ กรุณาโหลดหน้าเว็บใหม่'}

}

function reset(){page=0;filter=0;$('q').value='';render()}
$('branch').onchange=reset
$('q').oninput=()=>{page=0;render()}
let pageSize=100
function pager(el,count,index,size,change){
 const last=Math.max(1,Math.ceil(count/size))
 el.innerHTML=`<span>หน้า</span><button type="button" aria-label="หน้าก่อนหน้า" ${index===0?'disabled':''}>‹</button>
 <input aria-label="เลขหน้า" type="number" min="1" max="${last}" value="${index+1}" inputmode="numeric">
 <button type="button" aria-label="หน้าถัดไป" ${index+1>=last?'disabled':''}>›</button>
 <span>จาก ${last}</span><label>แสดง <select aria-label="จำนวนรายการต่อหน้า">${[20,50,100].map(n=>'<option '+(n===size?'selected':'')+'>'+n+'</option>').join('')}</select> รายการ</label>
 <span>ทั้งหมด ${count.toLocaleString('th-TH')} รายการ</span>`
 const [prev,next]=el.querySelectorAll('button'),input=el.querySelector('input')
 prev.onclick=()=>change(index-1,size)
 next.onclick=()=>change(index+1,size)
 input.onchange=()=>{
  const n=Math.min(last,Math.max(1,Math.trunc(Number(input.value))))
  if(n!==index+1)change(n-1,size)
  else input.value=index+1
 }
 input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
 el.querySelector('select').onchange=e=>change(0,Number(e.target.value))
}
const quantity=v=>v?.on_hand??v?.sheet_qty??null
const needsCheck=v=>quantity(v)==null||quantity(v)<0
function displayQty(v){
 const n=quantity(v)
 if(n===null)return '<span class="check">'+(v?.sheet_date?'#NUM!':'รอตรวจนับ')+'</span>'
 if(n<0)return '<span class="check">'+n+'</span>'
 return String(n)+(v.sheet_qty!=null&&v.on_hand!=null&&v.sheet_qty!==n?'<small class="ref">ชีตเดิม '+v.sheet_qty+'</small>':'')
}
function render(){
 const cols=sites.filter(s=>!$('branch').value||s.code===$('branch').value)
 const index=new Map(inventory.map(x=>[x.branch+'|'+x.sku,x]))
 const low=x=>(x?.available??quantity(x))>0&&x.low_at!=null&&(x.available??quantity(x))<=x.low_at
 const data=products.map(p=>{
  const values=cols.map(b=>index.get(b.code+'|'+p.sku))
  const pending=values.some(needsCheck)
  return {p,values,total:values.some(x=>quantity(x)==null)?'#NUM!':values.reduce((s,x)=>s+quantity(x),0),tags:[true,pending,values.some(low),values.some(x=>!needsCheck(x)&&(x.available??quantity(x))===0)]}
 })
 $('cards').innerHTML=['สินค้าทั้งหมด','ต้องตรวจนับ','ใกล้หมด','ยอดศูนย์'].map((name,i)=>
  '<button class="'+(filter===i?'on':'')+'"><i>↗</i>'+name+'<strong>'+data.filter(d=>d.tags[i]).length+'</strong><small>SKU</small></button>').join('')
 Array.from($('cards').children).forEach((btn,i)=>btn.onclick=()=>{filter=i;page=0;render()})
 const shown=data.filter(d=>d.tags[filter]&&[d.p.name,d.p.sku].join(' ').toLowerCase().includes($('q').value.trim().toLowerCase()))
 const from=page*pageSize
 const ref=inventory.find(x=>x.on_hand==null&&x.sheet_date&&cols.some(b=>b.code===x.branch))
 $('scope').textContent=cols.length+' จุดเก็บ'+(ref?' · ใช้ยอดชีต '+ref.sheet_date+' เฉพาะช่องที่ยังไม่ยืนยัน':' · ยอดคงเหลือ')
 $('grid').innerHTML=shown.length?'<table><thead><tr><th>รูป / ชื่อสินค้า / SKU</th>'+cols.map(b=>'<th>'+esc(b.code)+(b.central?'<br>คลังกลาง':'')+'</th>').join('')+'<th>รวมคงเหลือ</th></tr></thead><tbody>'+
 shown.slice(from,from+pageSize).map(({p,values,total})=>'<tr><td><div class="itemBlock"><button class="photo" data-sku="'+esc(p.sku)+'" aria-label="รูป '+esc(p.name)+'">'+'＋ รูป'+'</button><div><b>'+esc(p.name)+'</b><small>SKU '+esc(p.sku)+'</small><small>'+esc(p.category)+'</small></div></div></td>'+
 values.map((v,i)=>'<td data-label="'+esc(cols[i].code)+'" class="'+(low(v)?'low':v?.available===0?'zero':'')+'">'+displayQty(v)+(v?.reserved?'<small>จอง '+v.reserved+' · พร้อมจ่าย '+v.available+'</small>':'')+'</td>').join('')+
 '<td data-label="รวมคงเหลือ">'+total+(typeof total==='number'?' '+esc(p.unit):'')+(values.some(v=>v?.on_hand==null&&v?.sheet_date)?'<small class="ref">อ้างอิงชีต</small>':'')+'</td></tr>').join('')+'</tbody></table>':'<p>ไม่พบรายการสินค้า</p>'
 loadPhotos()
 pager($('catalogPager'),shown.length,page,pageSize,(p,n)=>{page=p;pageSize=n;render();$('grid').scrollIntoView()})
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
  try{const data=new FormData(form);if(data.has('signer')&&!data.get('signer').trim()){$('feedback').textContent='กรุณาลงชื่อ';return}await handler(data)}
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
 <label>ลงชื่อผู้ทำรายการ<input name="signer" required maxlength="60" placeholder="ชื่อหรือชื่อเล่น" autocomplete="off" pattern=".*[A-Za-z0-9ก-ฮ].*"></label>
 <small>ชื่อนี้จะแสดงในประวัติสาธารณะ ไม่ต้องใส่ข้อมูลติดต่อ</small>
 <small>สินค้าใหม่เริ่มที่ 0 ทุกสาขา จากนั้นใช้เมนูรับเข้าเพื่อเพิ่มยอด</small>
 <button class="primary">เพิ่มสินค้า</button></form>
 <datalist id="units"></datalist><datalist id="categories"></datalist>`)
 for(const [id,k] of [['units','unit'],['categories','category']]){
  for(const value of new Set(products.map(p=>p[k])))$(id).append(new Option(value,value))
 }
 save(async f=>{
  const file=f.get('photo')
  const jpeg=file?.size?await thumbnail(file):null
  const sku=await rpc('desk_create',{p_photo:jpeg,p_signer:f.get('signer').trim(),p_sku:f.get('sku').trim(),p_name:f.get('name').trim(),p_unit:f.get('unit').trim(),p_category:f.get('category').trim(),p_low:f.get('low')===''?null:Number(f.get('low'))})
  popup.close();await reload()
  $('q').value=sku;render();$('notice').textContent='เพิ่มสินค้า '+sku+' แล้ว'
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
async function loadPhotos(){
 const buttons=Array.from($('grid').querySelectorAll('.photo'))
 if(!buttons.length)return
 for(const btn of buttons)btn.onclick=()=>photoDialog(btn)
 try{
  const pics=[]
  for(let i=0;i<buttons.length;i+=20){
  if(!buttons[0].isConnected)return
  const list=buttons.slice(i,i+20).map(btn=>JSON.stringify(btn.dataset.sku)).join(',')
  pics.push(...await call('/rest/v1/product_photos?select=sku,jpeg&sku=in.('+encodeURIComponent(list)+')'))
  }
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
 panel(p.name+' · '+sku,btn.querySelector('img')?'':'<form id="editor"><label>เลือกรูปสินค้า JPG, PNG หรือ WebP ไม่เกิน 8 MB<input type="file" name="file" accept="image/jpeg,image/png,image/webp" required></label><button class="primary">บันทึกรูป</button></form>')
 const img=btn.querySelector('img')?.cloneNode()
 if(img){img.className='preview';$('panel').prepend(img)}
 else save(async f=>{
  const jpeg=await thumbnail(f.get('file'))
  await rpc('desk_photo',{p_sku:sku,p_jpeg:jpeg})
  popup.close();render()
 })
}

function stockDialog(kind='',initialSku='',initialBranch=$('branch').value){
 if(!sites.length)return
 let title=''
 panel('รับ / เบิกสินค้า',`<form id="editor">
 <label>ประเภทรายการ<select name="operation" required><option value="">เลือกประเภทรายการ</option><option value="in">รับเข้า</option><option value="use">เบิกใช้</option></select></label>
 <label>สาขาที่ทำรายการ<select name="branch" required></select></label>
 <label>สินค้า<select name="sku" required></select></label>
 <div id="stockHint" role="status"></div>
 <label id="qtyLabel">จำนวน</label><input id="stockQty" aria-labelledby="qtyLabel" name="qty" type="number" inputmode="numeric" min="1" max="2147483647" step="1" required>
 <label>ลงชื่อผู้ทำรายการ<input name="signer" required maxlength="60" placeholder="ชื่อหรือชื่อเล่น" autocomplete="off" pattern=".*[A-Za-z0-9ก-ฮ].*"></label>
 <small>ชื่อนี้จะแสดงในประวัติสาธารณะ ไม่ต้องใส่ข้อมูลติดต่อ</small>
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
  const opening=v&&v.on_hand==null
  const n=amount.valueAsNumber
  $('feedback').textContent=''
  $('stockHint').textContent=!v?'เลือกสาขาและสินค้า':opening?'ยังไม่มียอดเปิด กรุณาแจ้งผู้ดูแลเพื่อตรวจนับ':'คงเหลือ '+v.on_hand+' '+unit+' · พร้อมเบิก '+v.available+' '+unit
  $('qtyLabel').textContent='จำนวน'+title+(unit?' ('+unit+')':'')
  $('stockSave').textContent=!kind?'เลือกประเภทรายการ':'ยืนยัน'+title
  const over=v&&!opening&&kind==='use'&&n>v.available
  const valid=kind&&v&&!opening&&Number.isInteger(n)&&n>=Number(amount.min)&&!over&&n<=2147483647
  $('afterQty').textContent=over?'ยอดพร้อมเบิกไม่เพียงพอ':valid&&!opening?'หลัง'+title+' เหลือ '+(v.on_hand+(kind==='in'?n:-n))+' '+unit:''
  $('stockSave').disabled=!valid
  return valid
 }
 operation.onchange=branch.onchange=sku.onchange=()=>{amount.value='';hint()}
 amount.oninput=hint;hint()
 save(async f=>{
  if(!hint())return
  const v=balance(),br=branch.value,item=sku.value,qty=amount.valueAsNumber
  const payload={p_kind:kind,p_branch:br,p_sku:item,p_qty:qty,p_signer:f.get('signer').trim()}
  const signature=JSON.stringify(payload)
  if(pending&&pending.signature!==signature){$('feedback').textContent='กรุณาตรวจยอดล่าสุดก่อนเปลี่ยนรายการ';return}
  if(!pending)pending={signature,id:crypto.randomUUID()}
  for(const el of form.elements)el.disabled=true
  $('close').disabled=true
  try{
   await rpc('desk_post',{p_request:pending.id,...payload})
  }finally{
   $('close').disabled=false
   for(const el of form.elements)el.disabled=false
  }
  await reload()
   popup.close()
   $('q').value=item;render()
   $('notice').textContent=title+'สำเร็จ · '+br+' · '+item+' จำนวน '+qty+' '+products.find(p=>p.sku===item).unit
 })
}
$('stockAction').onclick=()=>stockDialog()

const journal=$('journal')
const types={create:'เพิ่มสินค้า',in:'รับเข้า',use:'เบิกใช้',reserve:'จองโอน',send:'ส่งออก',receive:'รับโอน',cancel:'ยกเลิกจอง',adjust:'ปรับยอด',opening:'ยอดเปิด'}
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
  const [entries,created]=await Promise.all([rows('rpc/desk_history?order=occurred_at.desc,id.desc'),rows('products?select=sku,name,unit,added_at,signed_by&added_at=not.is.null&order=added_at.desc,sku')])
  for(const p of created)entries.push({occurred_at:p.added_at,branch:'ทุกสาขา',sku:p.sku,product_name:p.name,unit:p.unit,qty:0,after_qty:0,actor_name:p.signed_by,kind:'create'})
  entries.sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at))
  if(run!==journalRun||!journal.open)return
  $('ledger').innerHTML=`<div id="filters">
   <label>สาขา<select id="jBranch"></select></label>
   <label>สินค้า / SKU<select id="jProduct"></select></label>
   <label>ประเภท<select id="jType"></select></label>
   <label>ผู้ทำรายการ<select id="jActor"></select></label>
   </div><div class="tools"><small id="jCount" role="status"></small><button id="jReset">ล้างตัวกรอง</button></div>
   <div id="jResults"></div>
   <footer class="pager" id="journalPager"></footer>`
  const source=$('jBranch'),item=$('jProduct'),kind=$('jType'),actor=$('jActor')
  source.add(new Option('ทุกสาขา',''))
  sites.forEach(b=>source.add(new Option(b.code,b.code)))
  source.value=$('branch').value
  item.add(new Option('ทุกสินค้า',''))
  products.forEach(p=>item.add(new Option(p.name+' · '+p.sku,p.sku)))
  kind.add(new Option('ไม่รวมยอดเปิด','recent'))
  kind.add(new Option('ทั้งหมดรวมยอดเปิด',''))
  Object.entries(types).forEach(([k,v])=>kind.add(new Option(v,k)))
  actor.add(new Option('ทุกคน',''))
  const by=e=>e.actor_name
  const names=new Map(entries.map(e=>[by(e),e.actor_name]))
  for(const [key,name] of names)actor.add(new Option(name,key))
  let pageNo=0,jSize=100
  function draw(){
   const filtered=entries.filter(e=>(!source.value||e.kind==='create'||source.value===e.branch)&&(!item.value||item.value===e.sku)&&(!actor.value||actor.value===by(e))&&(kind.value==='recent'?e.kind!=='opening':!kind.value||kind.value===e.kind))

   $('jCount').textContent=filtered.length+' รายการ · ล่าสุดก่อน · เวลาไทย'
   $('jResults').innerHTML=filtered.length?'<table><thead><tr><th>วันที่ / เวลา</th><th>สาขา</th><th>ประเภท</th><th>สินค้า / SKU</th><th>จำนวน</th><th>ผู้ทำรายการ</th><th>ยอดหลังทำรายการ</th></tr></thead><tbody>'+
    filtered.slice(pageNo*jSize,(pageNo+1)*jSize).map(e=>{
     const d=new Date(e.occurred_at),sign=['use','send'].includes(e.kind)?'−':['in','receive'].includes(e.kind)?'+':''
     return '<tr><td>'+thaiDate.format(d)+'<small>'+thaiTime.format(d)+'</small></td><td data-label="สาขา">'+esc(e.branch)+'</td><td data-label="ประเภท" class="'+(sign==='+'?'incoming':sign?'outgoing':'')+'">'+esc(types[e.kind]||e.kind)+'</td><td data-label="สินค้า">'+esc(e.product_name)+'<small>'+esc(e.sku)+'</small></td><td data-label="จำนวน">'+sign+esc(e.qty)+' '+esc(e.unit)+'</td><td data-label="ผู้ทำรายการ">'+esc(e.actor_name)+'</td><td data-label="ยอดหลังทำรายการ">'+esc(e.after_qty)+' '+esc(e.unit)+'</td></tr>'
    }).join('')+'</tbody></table>':'<p class="empty">ไม่พบรายการตามตัวกรอง</p>'
   pager($('journalPager'),filtered.length,pageNo,jSize,(p,n)=>{pageNo=p;jSize=n;draw();journal.scrollTop=0})
  }
  $('filters').onchange=()=>{pageNo=0;draw()}
  $('jReset').onclick=()=>{source.value=item.value=kind.value=actor.value='';pageNo=0;draw()}


  draw()
 }catch{if(run===journalRun&&journal.open)$('ledger').textContent='โหลดประวัติไม่สำเร็จ กรุณาปิดแล้วเปิดประวัติอีกครั้ง'}
}

reload()
