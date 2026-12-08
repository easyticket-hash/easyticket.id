(() => {
'use strict';
const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n)||0);
const parseDate=v=>{if(!v)return null;const x=String(v);return new Date(x.includes('T')?x:x.replace(' ','T')+'Z')};
const date=v=>{const d=parseDate(v);return d&&!Number.isNaN(+d)?d.toLocaleString('id-ID',{timeZone:'Asia/Makassar',dateStyle:'medium',timeStyle:'short'}):'—'};
const day=v=>{const d=parseDate(v);return d&&!Number.isNaN(+d)?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Makassar'}).format(d):''};
const status=s=>({pending:'Menunggu persetujuan',approved:'Disetujui',rejected:'Ditolak',cancelled:'Dibatalkan',paid:'Lunas',awaiting_payment_verification:'Menunggu verifikasi pembayaran',simulation_completed:'Selesai · simulasi',pending_simulation:'Menunggu · simulasi',simulation_processing:'Diproses · simulasi',valid:'Belum check-in',checked_in:'Sudah check-in',expired:'Hangus',published:'Tayang',draft:'Draft'})[s]||s||'—';
const badge=(label,tone='')=>'<span class="badge '+tone+'">'+esc(label)+'</span>';
let data=null, active='overview', loading=false, promoEditing=null, scanner=null, selectedWisata=null, mediaBusy=false;
const pages={},tableState={},titles={overview:['Dashboard','Pantau penjualan tiket, pendapatan, dan aktivitas operasional bisnis Anda.'],account:['Akun Saya','Kelola profil kontak dan keamanan akun bisnis Anda.'],destinations:['Wisata Saya','Kelola informasi wisata yang terhubung ke bisnis Anda.'],schedule:['Jadwal Operasional','Atur hari dan jam buka untuk setiap wisata.'],withdraw:['Penarikan Dana','Ajukan pencairan dan pantau status penarikan dana.'],staff:['Daftar Staff','Kelola akun petugas dan akses check-in destinasi Anda.'],tickets:['Daftar Tiket','Kelola katalog tiket, harga, dan status tiket Anda.'],promos:['Daftar Promo','Ajukan dan pantau promo tiket melalui persetujuan Super Admin.'],transactions:['Riwayat Transaksi','Telusuri pesanan customer dan status pembayaran.'],checkin:['Validasi / Check-in','Validasi e-ticket dan pantau kunjungan wisata.']};
function notice(text){$('notice').textContent=text||'';}
async function api(path,method='GET',body){const r=await fetch(path,{method,cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'Permintaan belum berhasil.'),{status:r.status});return j;}
function closeNav(){ $('merchantNav').classList.remove('open');$('navScrim').classList.add('hidden');$('navToggle').setAttribute('aria-expanded','false'); }
function choose(key){if(!titles[key])return;active=key;sessionStorage.setItem('easyticket.merchant.section',key);document.querySelectorAll('[data-tab]').forEach(b=>{const selected=b.dataset.tab===key;b.classList.toggle('active',selected);selected?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});document.querySelectorAll('[id^="tab-"]').forEach(s=>s.classList.toggle('hidden',s.id!=='tab-'+key));$('pageTitle').textContent=key==='overview'&&data?.merchant?.businessName?'Halo, '+data.merchant.businessName:titles[key][0];$('breadcrumb').textContent=titles[key][0];$('pageDescription').textContent=titles[key][1];if(key!=='checkin')stopScanner();closeNav();window.scrollTo({top:0});}
function stat(label,value,hint){return '<article class="stat"><span>'+esc(label)+'</span><b>'+esc(value)+'</b><small>'+esc(hint||'')+'</small></article>'}
function empty(text){return '<p class="empty">'+esc(text)+'</p>'}
function actions(type,id,options){return '<details class="action-menu"><summary aria-label="Aksi '+esc(type)+' '+id+'">⋮</summary><div class="action-pop"><strong>Aksi</strong>'+options.map(([action,label])=>'<button type="button" data-action="'+action+'" data-type="'+type+'" data-id="'+id+'"'+(action==='archive'||action==='cancel'?' class="danger"':'')+'>'+esc(label)+'</button>').join('')+'</div></details>'}
function table(target,headers,rows){const per=tableState[target]||10,total=rows.length;pages[target]=Math.max(1,Math.min(pages[target]||1,Math.max(1,Math.ceil(total/per))));const page=pages[target],slice=rows.slice((page-1)*per,page*per);$(target).innerHTML='<div class="table"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+ (slice.length?slice.map(cols=>'<tr>'+cols.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'" class="empty">Belum ada data yang sesuai.</td></tr>')+'</tbody></table></div><div class="pagination"><span>Menampilkan '+(total?(page-1)*per+1:0)+'–'+Math.min(page*per,total)+' dari '+total+' data</span><div><label>Per halaman <select data-size="'+target+'">'+[10,20,50].map(n=>'<option'+(per===n?' selected':'')+'>'+n+'</option>').join('')+'</select></label><button type="button" data-page="'+target+'" data-step="-1"'+(page===1?' disabled':'')+' aria-label="Halaman sebelumnya">‹</button><span>'+page+' / '+Math.max(1,Math.ceil(total/per))+'</span><button type="button" data-page="'+target+'" data-step="1"'+(page*per>=total?' disabled':'')+' aria-label="Halaman berikutnya">›</button></div></div>';}
const place=id=>data.destinations.find(d=>d.id===Number(id));const ticket=id=>data.tickets.find(t=>t.id===Number(id));
function renderTables(){
 const dq=$('destinationSearch').value.toLowerCase();table('destinationTable',['Nama Wisata','Lokasi','Status','Tiket','Diperbarui','Aksi'],data.destinations.filter(d=>(d.name+' '+d.city).toLowerCase().includes(dq)).map(d=>['<b>'+esc(d.name)+'</b><small>'+esc(d.category)+'</small>',esc(d.city),badge(status(d.status),d.status==='published'?'good':''),String(data.tickets.filter(t=>t.destinationId===d.id).length),date(d.updatedAt),actions('destination',d.id,[['detail','◎ Detail'],['edit','✎ Edit']])]));
 const tq=$('ticketSearch').value.toLowerCase(),tf=$('ticketFilter').value;table('ticketTable',['Nama Tiket','Wisata','Harga Reguler','Harga Promo','Status','Dibuat','Diperbarui','Aksi'],data.tickets.filter(t=>(t.name+' '+(place(t.destinationId)?.name||'')).toLowerCase().includes(tq)&&(tf===''||String(t.active)===tf)).map(t=>['<b>'+esc(t.name)+'</b>',esc(place(t.destinationId)?.name),money(t.price),t.promoPrice?money(t.promoPrice):'—',badge(t.active?'Aktif':'Nonaktif',t.active?'good':''),date(t.createdAt),date(t.updatedAt),actions('ticket',t.id,[['detail','◎ Detail'],['edit','✎ Edit'],...(t.active?[['archive','Hapus / Nonaktifkan']]:[])])]));
 const pq=$('promoSearch').value.toLowerCase();table('activePromoTable',['Promo','Tiket / Wisata','Harga Reguler','Harga Promo','Status','Aksi'],data.tickets.filter(t=>t.promoPrice&&(t.promoLabel+' '+t.name).toLowerCase().includes(pq)).map(t=>[esc(t.promoLabel||'Promo'),esc(t.name)+'<small>'+esc(place(t.destinationId)?.name)+'</small>',money(t.price),money(t.promoPrice),badge(t.active?'Aktif':'Tiket nonaktif',t.active?'good':''),actions('appliedPromo',t.id,[['detail','◎ Detail'],['edit','Ajukan Perubahan']])]));table('promoTable',['Promo','Tiket / Wisata','Harga Promo','Status Pengajuan','Dibuat','Aksi'],data.promoRequests.filter(p=>(p.promoLabel+' '+ticket(p.ticketId)?.name).toLowerCase().includes(pq)).map(p=>['<b>'+esc(p.promoLabel)+'</b>',esc(ticket(p.ticketId)?.name||'Tiket #'+p.ticketId)+'<small>'+esc(place(p.destinationId)?.name)+'</small>',money(p.requestedPromoPrice),badge(status(p.status),p.status==='approved'?'good':''),date(p.createdAt),actions('promo',p.id,[['detail','◎ Detail'],...(p.status==='pending'?[['edit','✎ Edit'],['cancel','Hapus / Batalkan']]:[])])]));
 const q=$('transactionSearch').value.toLowerCase(),f=$('transactionFilter').value;const orders=data.bookings.filter(b=>(b.orderCode+' '+b.buyerName).toLowerCase().includes(q)&&(!f||(f==='real'?b.status==='paid':f==='simulation'?/simulat/.test(b.status):b.status===f)));
 table('transactionTable',['Customer / Pesanan','Tanggal Pesanan','Status','Kunjungan','Jumlah Tiket','Total Penjualan','Aksi'],orders.map(b=>['<b>'+esc(b.buyerName)+'</b><small>'+esc(b.orderCode)+'</small>',date(b.createdAt),badge(status(b.status),b.status==='paid'?'good':''),esc(b.visitDate),String(data.ticketSales.filter(t=>t.bookingId===b.id).length),money(b.subtotal),actions('booking',b.id,[['detail','◎ Detail']])]));
}
function render(){
 $('merchantName').textContent=data.merchant.businessName;$('merchantEmail').textContent=data.merchant.email;document.querySelector('.avatar').textContent=data.merchant.businessName.charAt(0).toUpperCase();$('sideEarned').textContent=money(data.revenue.merchantEarned);$('sideBalance').textContent=money(data.balance);$('sideHeld').textContent=money(data.payouts.filter(p=>['pending','approved'].includes(p.status)).reduce((n,p)=>n+p.amount,0));$('available').textContent=money(data.balance);$('updatedAt').textContent='Diperbarui '+new Date().toLocaleTimeString('id-ID',{timeZone:'Asia/Makassar',hour:'2-digit',minute:'2-digit'})+' WITA';
 const paid=data.bookings.filter(b=>b.status==='paid'&&!/simula|testing/i.test(b.paymentMethod||'')),real=data.ticketSales.filter(t=>!t.simulated&&t.paymentStatus==='paid'),today=day(new Date().toISOString());const todayIncome=real.filter(t=>t.status==='checked_in'&&day(t.checkedInAt)===today).reduce((n,t)=>n+t.merchantNetAmount,0);
 $('overviewStats').innerHTML=stat('Total Tiket',data.tickets.length+' Tiket','Jenis tiket yang terdaftar')+stat('Promo Aktif',data.tickets.filter(t=>t.active&&t.promoPrice).length+' Promo','Promo yang sudah diterapkan')+stat('Pendapatan Hari Ini',money(todayIncome),'Tiket lunas yang check-in hari ini')+stat('Transaksi Lunas Hari Ini',paid.filter(b=>day(b.paidAt||b.createdAt)===today).length+' Transaksi','Pembayaran nyata · WITA')+stat('Tiket Terpakai · Simulasi',data.revenue.simulationCheckIns+' Tiket','Semua tiket simulasi yang sudah check-in')+stat('Pendapatan · Simulasi',money(data.revenue.simulationRevenue),'Estimasi bersih dari check-in simulasi');
 $('transactionStats').innerHTML=stat('Pesanan Lunas Nyata',paid.length+' Pesanan','Seluruh periode')+stat('Tiket Terjual',real.length+' Tiket','E-ticket dari pesanan lunas')+stat('Nilai Penjualan Tiket',money(paid.reduce((n,b)=>n+b.subtotal,0)),'Nilai penjualan sebelum komisi')+stat('Pendapatan Check-in',money(data.revenue.merchantEarned),'Hak merchant dari check-in valid')+stat('Pendapatan Check-in · Simulasi',money(data.revenue.simulationRevenue),data.revenue.simulationCheckIns+' tiket terpakai · tanpa pencairan');
 const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setUTCDate(d.getUTCDate()-6+i);const key=day(d.toISOString());return {key,label:d.toLocaleDateString('id-ID',{timeZone:'Asia/Makassar',day:'numeric',month:'short'}),sum:paid.filter(b=>day(b.paidAt||b.createdAt)===key).reduce((n,b)=>n+b.subtotal,0)}}),max=Math.max(...days.map(d=>d.sum),1);
 $('salesChart').innerHTML=days.map(d=>'<div class="chart-col"><span>'+esc(money(d.sum))+'</span><div class="bar-track"><i style="height:'+(d.sum/max*100)+'%"></i></div><small>'+esc(d.label)+'</small></div>').join('');$('salesChart').setAttribute('aria-label','Penjualan tujuh hari, WITA: '+days.map(d=>d.label+' '+money(d.sum)).join('; '));
 const grouped=new Map();real.forEach(t=>grouped.set(t.ticketName,(grouped.get(t.ticketName)||0)+1));$('topTickets').innerHTML=[...grouped].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,n],i)=>'<div class="row"><span><span class="rank">'+(i+1)+'</span>'+esc(name)+'</span><b>'+n+' tiket</b></div>').join('')||empty('Belum ada penjualan tiket lunas.');
 const used=data.ticketSales.filter(t=>t.status==='checked_in'&&days.some(d=>d.key===day(t.checkedInAt)));
 const usedSimulation=used.filter(t=>t.simulated).length;
 $('usedTickets').innerHTML='<div class="big-number">'+used.length+'<small>tiket sudah check-in</small></div><p class="small">'+(used.length-usedSimulation)+' nyata · '+usedSimulation+' simulasi</p>';
 $('todoList').innerHTML=[['Pengajuan harga / promo',[...data.priceRequests,...data.promoRequests].filter(p=>p.status==='pending').length,'promos'],['Menunggu verifikasi pembayaran',data.bookings.filter(b=>b.status==='awaiting_payment_verification').length,'transactions'],['Destinasi belum tayang',data.destinations.filter(d=>d.status!=='published').length,'destinations']].map(([name,n,key])=>'<button class="todo" data-go="'+key+'"><span>'+name+'</span><b>'+n+' →</b></button>').join('');
 for(const k of ['businessName','contactName','email','whatsapp'])$('profileForm').elements[k].value=data.merchant[k]||'';
 const options=data.destinations.map(d=>'<option value="'+d.id+'">'+esc(d.name)+'</option>').join('')||'<option value="">Belum ada wisata</option>';
 const prev=$('scheduleDestination').value;$('scheduleDestination').innerHTML=options;if(place(prev))$('scheduleDestination').value=prev;renderSchedule();
 $('destinationSelect').innerHTML=options;$('ticketForm').elements.destinationId.innerHTML=options;
 $('payoutList').innerHTML=data.payouts.map(p=>'<div class="row"><div><b>'+money(p.amount)+'</b><small>'+esc(p.bankName)+' · '+esc(p.accountNumber)+'</small><small>'+date(p.createdAt)+'</small></div>'+badge(p.status==='paid'?'Sudah dicairkan':status(p.status),p.status==='paid'?'good':'')+'</div>').join('')||empty('Belum ada pengajuan pencairan.');
 renderTables();renderWisata();renderCheckin();document.dispatchEvent(new CustomEvent('merchant-ready'));
}
const week=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
function renderSchedule(){const d=place($('scheduleDestination').value),text=d?.openingInfo||'';$('currentSchedule').textContent='Informasi saat ini: '+(text||'Belum diatur');$('scheduleDays').innerHTML=week.map((name,i)=>{const matched=text.match(new RegExp(name+' (Tutup|([0-2][0-9]:[0-5][0-9])–([0-2][0-9]:[0-5][0-9]))'));return '<div class="schedule-row"><label class="day-switch"><input type="checkbox" name="day'+i+'"'+(matched&&matched[1]!=='Tutup'?' checked':'')+(d?'':' disabled')+'>'+name+'</label><label>Jam Buka<input type="time" name="open'+i+'" value="'+(matched?.[2]||'08:00')+'"'+(matched&&matched[1]!=='Tutup'?'':' disabled')+' required></label><label>Jam Tutup<input type="time" name="close'+i+'" value="'+(matched?.[3]||'17:00')+'"'+(matched&&matched[1]!=='Tutup'?'':' disabled')+' required></label></div>'}).join('');$('scheduleForm').querySelector('button').disabled=!d;}
function renderCheckin(){const history=data.ticketSales.filter(t=>t.status==='checked_in').sort((a,b)=>String(b.checkedInAt||'').localeCompare(String(a.checkedInAt||'')));
 const lastPage=Math.max(1,Math.ceil(history.length/10));
 const page=pages.checkinHistory=Math.max(1,Math.min(pages.checkinHistory||1,lastPage));
 $('checkinHistoryTop').innerHTML=lastPage>1?'<div class="pagination"><span>Halaman '+page+' dari '+lastPage+' · '+history.length+' check-in</span><div><button type="button" data-page="checkinHistory" data-step="-1" aria-label="Halaman sebelumnya" '+(page===1?'disabled':'')+'>‹</button><button type="button" data-page="checkinHistory" data-step="1" aria-label="Halaman berikutnya" '+(page===lastPage?'disabled':'')+'>›</button></div></div>':'';
 $('checkinHistory').innerHTML=history.slice((page-1)*10,page*10).map(t=>'<div class="row"><span><b>'+esc(t.buyerName)+'</b><small>'+esc(t.ticketName)+' · '+esc(t.orderCode)+'</small><small>'+date(t.checkedInAt)+' · '+esc(t.checkedInBy)+'</small></span>'+badge(t.simulated?'Simulasi':'Check-in valid',t.simulated?'':'good')+'</div>').join('')||empty('Belum ada check-in.');
 $('dailyVisitSummary').innerHTML=data.dailyVisitSummary.map(r=>'<div class="row"><span><b>'+esc(r.visitDate)+' · '+esc(r.destinationName)+'</b><small>'+r.checkedIn+' check-in · '+r.awaitingVisit+' belum hadir · '+r.noShow+' hangus</small></span><b>'+money(r.merchantRevenue)+'</b>'+(r.simulationCheckIns?'<small>'+r.simulationCheckIns+' simulasi · '+money(r.simulationRevenue)+'</small>':'')+'</div>').join('')||empty('Belum ada kunjungan.');}
active=sessionStorage.getItem('easyticket.merchant.section')||'overview';if(!titles[active])active='overview';
async function load(){if(loading)return;loading=true;$('refresh').disabled=true;try{const identity=await api('/api/merchant/auth');if(identity.role==='checkin'){location.replace('/merchant/checkin/');return}data=await api('/api/merchant/portal');$('login').classList.add('hidden');$('app').classList.remove('hidden');document.body.classList.add('signed-in');render();choose(active);}catch(e){if(e.status===401){$('login').classList.remove('hidden');$('app').classList.add('hidden');document.body.classList.remove('signed-in')}else notice('Data belum diperbarui: '+e.message);}finally{loading=false;$('refresh').disabled=false;}}
function fill(form,row,keys){keys.forEach(k=>{if(form.elements[k])form.elements[k].value=row[k]??''})}
function detail(title,rows){$('detailBody').innerHTML='<h3>'+esc(title)+'</h3><dl>'+rows.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v??'—')+'</dd>').join('')+'</dl>';$('detailDialog').showModal();}
function renderTicketPricePreview(){
 const form=$('ticketForm'), current=ticket(form.elements.id.value);
 if(!current){$('ticketPricePreview').textContent='Tiket baru langsung aktif setelah disimpan.';return;}
 const percent=Number(form.elements.priceIncreasePercent.value||0);
 const next=Math.floor((current.price*(10000+Math.round(percent*100))+5000)/10000);
 $('ticketPricePreview').textContent='Harga saat ini '+money(current.price)+' · Harga baru '+money(next)+'. '+'Harga baru berlaku setelah disimpan.';
}
function openTicket(t){
 const form=$('ticketForm');
 form.reset();
 $('ticketEditorTitle').textContent=t?'Edit Tiket':'Tambah Tiket';
 form.elements.destinationId.disabled=!!t;
 form.elements.price.disabled=!!t;
 form.elements.priceIncreasePercent.disabled=!t;
 $('ticketInitialPrice').classList.toggle('hidden',!!t);
 $('ticketPriceChange').classList.toggle('hidden',!t);
 if(t)fill(form,t,['id','destinationId','name','description']);
 renderTicketPricePreview();
 $('ticketDialog').showModal();
}
$('ticketForm').elements.priceIncreasePercent.addEventListener('input',renderTicketPricePreview);
function openPromo(p){promoEditing=p||null;$('requestForm').reset();$('promoEditorTitle').textContent=p?'Edit Pengajuan Promo':'Tambah Promo';$('ticketSelect').innerHTML=data.tickets.map(t=>'<option value="'+t.id+'">'+esc(t.name)+' · '+esc(place(t.destinationId)?.name)+' · '+money(t.price)+'</option>').join('')||'<option value="">Belum ada tiket</option>';$('ticketSelect').disabled=!!p;if(p){$('requestForm').elements.id.value=p.id;$('ticketSelect').value=p.ticketId;$('requestForm').elements.value.value=p.requestedPromoPrice;$('requestForm').elements.label.value=p.promoLabel;$('requestForm').elements.note.value=p.note||'';}$('promoDialog').showModal();}
async function mutate(form,path,method,payload,dialog){const button=form.querySelector('button[type=submit],button:not([type])');if(button)button.disabled=true;try{const result=await api(path,method,payload);if(dialog)$(dialog).close();await load();notice(result.message||'Perubahan tersimpan.');return true}catch(e){notice(e.message);const d=dialog&&$(dialog);if(d?.open){let message=d.querySelector('.dialog-error');if(!message){message=document.createElement('p');message.className='dialog-error notice';message.setAttribute('role','alert');d.prepend(message)}message.textContent=e.message}return false}finally{if(button)button.disabled=false;}}
$('loginForm').onsubmit=async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;try{const j=await api('/api/merchant/auth','POST',Object.fromEntries(new FormData(e.currentTarget)));if(j.role==='checkin'){location.assign('/merchant/checkin/');return}await load();}catch(e){$('loginNotice').textContent=e.message}finally{b.disabled=false}};
$('logout').onclick=async()=>{try{await api('/api/merchant/auth','DELETE');data=null;stopScanner();await load()}catch(e){notice(e.message)}};$('refresh').onclick=()=>load();
$('navToggle').onclick=()=>{const open=!$('merchantNav').classList.contains('open');$('merchantNav').classList.toggle('open',open);$('navScrim').classList.toggle('hidden',!open);$('navToggle').setAttribute('aria-expanded',String(open))};$('navScrim').onclick=closeNav;
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeNav();document.querySelectorAll('details[open]').forEach(d=>d.open=false)}});
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.tab)));
document.addEventListener('click',async e=>{const go=e.target.closest('[data-go]');if(go)choose(go.dataset.go);if(e.target.closest('[data-close]')){const d=e.target.closest('dialog');d.close();d.querySelector('.dialog-error')?.remove()}
 const paging=e.target.closest('[data-page]');if(paging){pages[paging.dataset.page]=(pages[paging.dataset.page]||1)+Number(paging.dataset.step);if(paging.dataset.page==="checkinHistory"){renderCheckin();const buttons=[...$("checkinHistoryTop").querySelectorAll("button:not(:disabled)")];(buttons.find(button=>button.dataset.step===paging.dataset.step)||buttons[0])?.focus();}else renderTables()}
 const b=e.target.closest('[data-action]');if(!b||!data)return;const id=Number(b.dataset.id),type=b.dataset.type,action=b.dataset.action;b.closest('details')?.removeAttribute('open');
 if(type==='destination'){const d=place(id);if(!d)return;if(action==='schedule'){choose('schedule');$('scheduleDestination').value=id;renderSchedule();return;}if(action==='edit'){openWisataEditor(d)}else detail(d.name,[['Lokasi',d.city],['Alamat',d.address],['Status',status(d.status)],['Jam operasional',d.openingInfo],['Deskripsi',d.description]]);}
 if(type==='ticket'){const t=ticket(id);if(!t)return;if(action==='detail')detail(t.name,[['Wisata',place(t.destinationId)?.name],['Harga reguler',money(t.price)],['Harga promo',t.promoPrice?money(t.promoPrice):'—'],['Status',t.active?'Aktif':'Nonaktif'],['Deskripsi',t.description]]);if(action==='edit')openTicket(t);if(action==='archive'&&confirm('Nonaktifkan tiket "'+t.name+'"? Tiket tidak lagi dijual; riwayat transaksi tetap tersimpan.')){b.disabled=true;try{const j=await api('/api/merchant/portal','POST',{action:'archiveTicket',id});await load();notice(j.message)}catch(e){notice(e.message)}finally{b.disabled=false}}}
 if(type==='appliedPromo'){const t=ticket(id);if(action==='detail')detail(t.promoLabel||'Promo',[['Tiket',t.name],['Harga promo',money(t.promoPrice)],['Status',t.active?'Aktif':'Tiket nonaktif'],['Pengelolaan','Perubahan melalui pengajuan baru; penonaktifan promo ditangani Super Admin.']]);if(action==='edit'){openPromo();$('ticketSelect').value=t.id;$('requestForm').elements.label.value=t.promoLabel;$('requestForm').elements.value.value=t.promoPrice;}}
 if(type==='promo'){const p=data.promoRequests.find(x=>x.id===id);if(!p)return;if(action==='detail')detail(p.promoLabel,[['Tiket',ticket(p.ticketId)?.name],['Harga promo',money(p.requestedPromoPrice)],['Status',status(p.status)],['Catatan',p.note],['Catatan Admin',p.reviewNote]]);if(action==='edit')openPromo(p);if(action==='cancel'&&confirm('Batalkan pengajuan promo ini? Harga promo yang sudah aktif tidak berubah.')){b.disabled=true;try{const j=await api('/api/merchant/requests','PATCH',{type:'promo',action:'cancel',id});await load();notice(j.message)}catch(e){notice(e.message)}finally{b.disabled=false}}}
 if(type==='booking'){const order=data.bookings.find(x=>x.id===id);if(order)detail(order.orderCode,[['Customer',order.buyerName],['Email',order.buyerEmail],['Telepon',order.buyerPhone],['Status',status(order.status)],['Tanggal kunjungan',order.visitDate],['Total harga',money(order.subtotal)],['Tiket',data.ticketSales.filter(t=>t.bookingId===id).map(t=>t.ticketName+' · '+status(t.status)).join('\n')||'Belum diterbitkan']]);}
});
document.addEventListener('change',e=>{if(e.target.dataset.size){tableState[e.target.dataset.size]=Number(e.target.value);pages[e.target.dataset.size]=1;renderTables()}});
for(const id of ['destinationSearch','ticketSearch','promoSearch','transactionSearch'])$(id).oninput=()=>{for(const k in pages)pages[k]=1;renderTables()};for(const id of ['ticketFilter','transactionFilter'])$(id).onchange=()=>{for(const k in pages)pages[k]=1;renderTables()};
$('newTicket').onclick=()=>data.destinations.length?openTicket():notice('Belum ada wisata. Hubungi Super Admin untuk menautkan destinasi bisnis Anda.');$('newPromo').onclick=()=>data.tickets.length?openPromo():notice('Belum ada tiket untuk diajukan promo.');
$('ticketForm').onsubmit=e=>{e.preventDefault();const f=e.currentTarget,p=Object.fromEntries(new FormData(f));mutate(f,'/api/merchant/portal','POST',{...p,action:p.id?'editTicket':'createTicket'},'ticketDialog')};
$('destinationForm').onsubmit=async e=>{
 e.preventDefault();const f=e.currentTarget,b=f.querySelector('[type=submit]');if(mediaBusy)return;b.disabled=true;mediaBusy=true;$('wisataEditNotice').textContent='Menyimpan perubahan…';
 try{
  const p=Object.fromEntries(new FormData(f)),file=f.elements.logoFile.files[0];delete p.logoFile;
  if(file){await uploadWisataImage(Number(p.id),file,'logo');data=await api('/api/merchant/portal');}
  p.coverImage=place(p.id)?.coverImage||'';p.mediaRevision=data.destinationMedia[p.id]?.revision||'';
  await api('/api/merchant/portal','PUT',p);$('wisataEditor').classList.add('hidden');$('wisataOverview').classList.remove('hidden');await load();notice('Informasi wisata diperbarui.');
 }catch(error){$('wisataEditNotice').textContent=error.message}finally{mediaBusy=false;b.disabled=false;}
};
$('requestForm').onsubmit=e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.currentTarget));mutate(e.currentTarget,'/api/merchant/requests',promoEditing?'PATCH':'POST',{...p,type:'promo',...(promoEditing?{id:promoEditing.id,action:'edit'}:{})},'promoDialog')};
$('profileForm').onsubmit=e=>{e.preventDefault();mutate(e.currentTarget,'/api/merchant/portal','PUT',{...Object.fromEntries(new FormData(e.currentTarget)),action:'profile'})};
$('scheduleDestination').onchange=renderSchedule;$('scheduleDays').onchange=e=>{const row=e.target.closest('.schedule-row');if(e.target.type==='checkbox')row.querySelectorAll('input[type=time]').forEach(i=>i.disabled=!e.target.checked)};
$('scheduleForm').onsubmit=e=>{e.preventDefault();const f=e.currentTarget,lines=[];const oldSchedule=place($('scheduleDestination').value)?.openingInfo||'';if(oldSchedule&&!week.some(name=>oldSchedule.includes(name+' '))&&!confirm('Ganti informasi jam operasional saat ini dengan jadwal mingguan yang Anda atur?'))return;for(let i=0;i<7;i++){if(f.elements['day'+i].checked){const o=f.elements['open'+i].value,c=f.elements['close'+i].value;if(c<=o){notice('Jam tutup harus setelah jam buka untuk '+week[i]+'.');return}lines.push(week[i]+' '+o+'–'+c)}else lines.push(week[i]+' Tutup')}mutate(f,'/api/merchant/portal','PUT',{action:'schedule',id:$('scheduleDestination').value,openingInfo:lines.join('; ')})};
$('payoutForm').onsubmit=e=>{e.preventDefault();mutate(e.currentTarget,'/api/merchant/payouts','POST',Object.fromEntries(new FormData(e.currentTarget))).then(ok=>{if(ok)e.target.reset()})};
$('passwordForm').onsubmit=e=>{e.preventDefault();if(e.currentTarget.elements.newPassword.value!==e.currentTarget.elements.confirmPassword.value){notice('Konfirmasi kata sandi belum sama.');return}mutate(e.currentTarget,'/api/merchant/auth','PUT',Object.fromEntries(new FormData(e.currentTarget))).then(ok=>{if(ok)e.target.reset()})};
function stopScanner(){scanner?.stop();$('scannerVideo').hidden=true;$('startScanner').hidden=false;$('stopScanner').hidden=true;}
$('startScanner').onclick=async()=>{try{if(!window.QrScanner)throw Error('Scanner belum tersedia; masukkan kode tiket secara manual.');window.QrScanner.WORKER_PATH='/qr-scanner-worker.min.js';$('scannerVideo').hidden=false;if(!scanner)scanner=new window.QrScanner($('scannerVideo'),result=>{$('checkinForm').elements.code.value=typeof result==='string'?result:result.data;stopScanner();$('checkinForm').requestSubmit()},{preferredCamera:'environment',highlightScanRegion:true});await scanner.start();$('startScanner').hidden=true;$('stopScanner').hidden=false;$('checkinNotice').textContent='Arahkan kamera ke QR e-ticket.'}catch(e){stopScanner();$('checkinNotice').textContent=e.message+' Pastikan izin kamera aktif.'}};$('stopScanner').onclick=stopScanner;
$('checkinForm').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;try{const j=await api('/api/merchant/checkin','POST',Object.fromEntries(new FormData(f)));$('checkinNotice').textContent=j.message+' · '+j.orderCode;f.reset();await load()}catch(e){$('checkinNotice').textContent=e.message}finally{b.disabled=false}};

function wisataMedia(id){return data.destinationMedia?.[id]||{gallery:[],logo:'',acronym:'',revision:''};}
function renderWisata(){
 const prev=selectedWisata;selectedWisata=place(prev)?.id||data.destinations[0]?.id||null;
 $('wisataSelect').innerHTML=data.destinations.map(d=>'<option value="'+d.id+'">'+esc(d.name)+'</option>').join('')||'<option value="">Belum ada wisata</option>';
 $('wisataSelect').value=selectedWisata||'';const d=place(selectedWisata);
 $('wisataEmpty').classList.toggle('hidden',!!d);$('wisataOverview').classList.toggle('hidden',!d);$('wisataEditor').classList.add('hidden');$('wisataPublicLink').classList.toggle('hidden',!d||d.status!=='published');
 if(!d)return;
 $('wisataPublicLink').href='/destination/'+encodeURIComponent(d.slug)+'/';
 const m=wisataMedia(d.id);$('wisataName').textContent=d.name;
 $('wisataActions').innerHTML=actions('destination',d.id,[['edit','✎ Edit Wisata'],['schedule','◷ Atur Jadwal Operasional']]);
 $('wisataGallery').innerHTML=m.gallery.length?m.gallery.map((url,i)=>'<article class="wisata-photo"><button class="photo-open" type="button" data-wisata-photo="'+i+'" aria-label="Perbesar foto '+(i+1)+'"><img src="'+esc(url)+'" alt="'+esc(d.name)+' — foto '+(i+1)+'" loading="lazy"></button><div class="wisata-photo-tools"><button type="button" data-wisata-media="cover" data-index="'+i+'" class="'+(url===d.coverImage?'is-cover':'')+'" aria-label="'+(url===d.coverImage?'Foto utama':'Jadikan foto utama')+'">'+(url===d.coverImage?'★ Foto Utama':'☆ Jadikan Utama')+'</button><button type="button" data-wisata-media="remove" data-index="'+i+'" class="danger">Hapus</button></div></article>').join(''):empty('Belum ada foto wisata. Upload foto pertama Anda.');
 const values=[['Nama Wisata',d.name],['Akronim Wisata',m.acronym||'Belum diatur'],['Kategori',d.category],['Kota',d.city],['Alamat Wisata',d.address||'Belum diatur'],['Deskripsi Singkat',d.description||'Belum diatur'],['Deskripsi Lengkap',d.aboutExperience||'Belum diatur'],['Jam Operasional',d.openingInfo||'Belum diatur'],['Status Publikasi',status(d.status)],['Pemilik Wisata',data.merchant.businessName],['Jumlah Tiket',data.tickets.filter(t=>t.destinationId===d.id).length+' tiket']];
 $('wisataDetails').innerHTML='<dt>Logo Wisata</dt><dd>'+(m.logo?'<img class="wisata-logo" src="'+esc(m.logo)+'" alt="Logo '+esc(d.name)+'"><button type="button" class="logo-remove" data-wisata-media="removeLogo">Hapus Logo</button>':'<span class="small">Belum diunggah</span>')+'</dd>'+values.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('');
}
function openWisataEditor(d){
 if(mediaBusy)return;selectedWisata=d.id;$('wisataSelect').value=d.id;
 const category=$('destinationForm').elements.category;if(![...category.options].some(o=>o.value===d.category)){const o=document.createElement('option');o.textContent=d.category;o.value=d.category;category.append(o);}
 fill($('destinationForm'),d,['id','name','city','address','category','coverImage','description','aboutExperience','openingInfo']);
 $('destinationForm').elements.acronym.value=wisataMedia(d.id).acronym;$('destinationForm').elements.logoFile.value='';
 const logo=wisataMedia(d.id).logo;$('wisataLogoPreview').hidden=!logo;if(logo)$('wisataLogoPreview').src=logo;
 $('wisataEditNotice').textContent='';$('wisataOverview').classList.add('hidden');$('wisataEditor').classList.remove('hidden');$('wisataEditor').scrollIntoView({behavior:'smooth',block:'start'});
}
async function uploadWisataImage(id,file,kind){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('Gunakan JPG, PNG, atau WebP dengan ukuran maksimal 8 MB.');
 const form=new FormData();form.set('destinationId',id);form.set('kind',kind);form.set('image',file);form.set('revision',wisataMedia(id).revision);
 const r=await fetch('/api/merchant/destination-media',{method:'POST',body:form});const j=await r.json();if(!r.ok)throw Error(j.error||'Upload gagal.');return j;
}
$('wisataSelect').onchange=()=>{if(mediaBusy){$('wisataSelect').value=selectedWisata;return}selectedWisata=Number($('wisataSelect').value);renderWisata()};
$('cancelWisataEdit').onclick=()=>{if(!mediaBusy)renderWisata()};
$('destinationForm').elements.logoFile.onchange=e=>{const file=e.target.files[0];if(!file)return;const preview=$('wisataLogoPreview');if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){$('wisataEditNotice').textContent='Gunakan logo JPG, PNG, atau WebP maksimal 8 MB.';e.target.value='';return}const reader=new FileReader();reader.onload=()=>{preview.src=reader.result;preview.hidden=false};reader.readAsDataURL(file)};
$('wisataHeroForm').onsubmit=async e=>{
 e.preventDefault();
 const form=e.currentTarget,file=form.elements.image.files[0],id=selectedWisata;
 if(!file||!id||mediaBusy)return;
 const button=form.querySelector('button');
 mediaBusy=true;button.disabled=true;
 try{await uploadWisataImage(id,file,'hero');form.reset();await load();$('wisataMediaNotice').textContent='Foto hero berhasil disimpan.';}
 catch(error){$('wisataMediaNotice').textContent=error.message;}
 finally{mediaBusy=false;button.disabled=false;}
};
$('wisataUpload').onchange=async e=>{
 const files=[...e.target.files],id=selectedWisata;if(!files.length||!id||mediaBusy)return;
 if(files.length+wisataMedia(id).gallery.length>12){$('wisataMediaNotice').textContent='Maksimal 12 foto per wisata.';e.target.value='';return}
 mediaBusy=true;e.target.disabled=true;let completed=0;
 try{for(const file of files){$('wisataMediaNotice').textContent='Mengunggah foto '+(completed+1)+' dari '+files.length+'…';await uploadWisataImage(id,file,'gallery');data=await api('/api/merchant/portal');completed++;}await load();$('wisataMediaNotice').textContent=completed+' foto berhasil diunggah.'}
 catch(error){await load();$('wisataMediaNotice').textContent=completed+' foto tersimpan. '+error.message}
 finally{mediaBusy=false;e.target.disabled=false;e.target.value='';}
};
document.addEventListener('click',async e=>{
 const photo=e.target.closest('[data-wisata-photo]');if(photo&&data){const d=place(selectedWisata),url=wisataMedia(selectedWisata).gallery[Number(photo.dataset.wisataPhoto)];$('detailBody').innerHTML='<h3>'+esc(d.name)+'</h3><img class="wisata-lightbox" src="'+esc(url)+'" alt="'+esc(d.name)+'">';$('detailDialog').showModal();}
 const button=e.target.closest('[data-wisata-media]');if(!button||mediaBusy||!data)return;
 const action=button.dataset.wisataMedia,id=selectedWisata,url=wisataMedia(id).gallery[Number(button.dataset.index)];
 if(action==='remove'&&!confirm('Hapus foto ini dari galeri wisata? Jika ini foto utama, foto berikutnya akan dipilih otomatis.'))return;
 if(action==='removeLogo'&&!confirm('Hapus logo dari tampilan wisata ini?'))return;
 mediaBusy=true;button.disabled=true;
 try{const result=await api('/api/merchant/destination-media','PATCH',{destinationId:id,action,url,revision:wisataMedia(id).revision});await load();$('wisataMediaNotice').textContent=result.message;}
 catch(error){$('wisataMediaNotice').textContent=error.message}
 finally{mediaBusy=false;button.disabled=false;}
});

load();
})();
