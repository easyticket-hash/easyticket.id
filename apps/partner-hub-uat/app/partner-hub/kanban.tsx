'use client';
import {useRef,useState} from 'react';
type Entry={id:string;stage:string;owner_id:number|null;owner_name?:string;version:number;body:any;destination_status?:string;publication?:string};
const lanes=[
 {id:'assignment',title:'Assignment',subtitle:'Tetapkan penanggung jawab',stages:['Unassigned','Assigned'],target:'Assigned',color:'purple'},
 {id:'followup',title:'Follow-up',subtitle:'Kontak dan tindak lanjut',stages:['Follow-up'],target:'Follow-up',color:'blue'},
 {id:'negotiation',title:'Negosiasi',subtitle:'Bahas penawaran kerja sama',stages:['Negotiation'],target:'Negotiation',color:'yellow'},
 {id:'confirmed',title:'Kerja sama dikonfirmasi',subtitle:'Lanjutkan persiapan merchant',stages:['Partnership Confirmed'],target:'Partnership Confirmed',color:'green'},
 {id:'onboarding',title:'Onboarding & revisi',subtitle:'Profil, tiket dan dokumen',stages:['Onboarding','Revision Required'],target:'Onboarding',color:'pink'},
 {id:'ready',title:'Siap diajukan',subtitle:'Kelengkapan listing wajib terpenuhi',stages:['Ready for Listing'],target:'Ready for Listing',color:'purple'},
 {id:'publication',title:'Review & publikasi',subtitle:'Dikelola melalui Super Admin',stages:['Super Admin Review','Approved','Published & Live','Unpublished','Rejected'],target:null,color:'green'},
 {id:'hold',title:'Ditunda',subtitle:'Belum dilanjutkan sementara',stages:['On Hold'],target:'On Hold',color:'gray'},
];
const stageLabels:Record<string,string>={Unassigned:'Belum di-assign',Assigned:'Sudah di-assign','Follow-up':'Follow-up',Negotiation:'Negosiasi','Partnership Confirmed':'Kerja sama dikonfirmasi',Onboarding:'Onboarding','Ready for Listing':'Siap diajukan','Super Admin Review':'Review Super Admin',Approved:'Disetujui','Published & Live':'Live di UAT','Revision Required':'Perlu revisi','On Hold':'Ditunda',Rejected:'Ditolak',Unpublished:'Tidak tayang'};
const frozen=(e:Entry)=>['Super Admin Review','Approved','Published & Live','Unpublished','Rejected'].includes(e.stage)||['Pending Review','Approved','Published'].includes(e.publication||'');
export function MerchantKanban({entries,team,manage,canMove,busy,selected,onSelect,onOpen,onMove,onAssign}:{entries:Entry[];team:any[];manage:boolean;canMove:boolean;busy:boolean;selected:string[];onSelect:(id:string,value:boolean)=>void;onOpen:(id:string)=>void;onMove:(entry:Entry,stage:string)=>void;onAssign:(entry:Entry,owner:number|null)=>void}){
 const [dragged,setDragged]=useState<string|null>(null),[over,setOver]=useState<string|null>(null),[limits,setLimits]=useState<Record<string,number>>({}),[history,setHistory]=useState(false);const track=useRef<HTMLDivElement>(null);
 const columns=history?[...new Set(entries.map(e=>e.body.history?.status2025||'Tanpa arsip'))].map((s,i)=>({id:'history-'+i,title:s,subtitle:'Status historis 2025 · hanya baca',stages:[],target:null,color:lanes[i%lanes.length].color,history:s})):lanes;
 function move(id:string,target:string|null){const e=entries.find(x=>x.id===id);if(e&&target&&!busy)onMove(e,target);setDragged(null);setOver(null);}
 return <><div className="ph-kb-help"><div><b>Tarik kartu untuk mengatur pipeline</b><p>Pilih BD pada kartu sebelum memindahkannya. Di HP, gunakan menu “Pindahkan ke”. Klik nama merchant untuk membuka detail.</p></div><div className="ph-view-switch"><button aria-pressed={!history} className={!history?'active':''} onClick={()=>setHistory(false)}>Reaktivasi sekarang</button><button aria-pressed={history} className={history?'active':''} onClick={()=>setHistory(true)}>Arsip status 2025</button></div></div>
 <div className="ph-kanban" ref={track} role="region" aria-label="Papan Kanban merchant" tabIndex={0}>
 {columns.map(lane=>{const cards=entries.filter(e=>'history'in lane?(e.body.history?.status2025||'Tanpa arsip')===lane.history:lane.stages.includes(e.stage));const count=limits[lane.id]||20;return <div key={lane.id} className={'ph-kb-lane tone-'+lane.color+(over===lane.id?' drag-over':'')+(history?' historical':'')} onDragOver={event=>{if(!history&&lane.target&&canMove&&!busy){event.preventDefault();event.dataTransfer.dropEffect='move';setOver(lane.id);const box=track.current?.getBoundingClientRect();if(box&&track.current){if(event.clientX>box.right-70)track.current.scrollLeft+=18;if(event.clientX<box.left+70)track.current.scrollLeft-=18;}}}} onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setOver(null)}} onDrop={event=>{if(history||!lane.target)return;event.preventDefault();move(event.dataTransfer.getData('text/plain')||dragged||'',lane.target);}}>
 <header><div><h3>{lane.title}</h3><small>{lane.subtitle}</small></div><span>{cards.length}</span></header><div className="ph-kb-stack">
 {cards.slice(0,count).map(e=><article key={e.id} className={'ph-kb-card'+(dragged===e.id?' dragging':'')} draggable={!history&&canMove&&!frozen(e)&&!busy} onDragStart={event=>{event.dataTransfer.setData('text/plain',e.id);event.dataTransfer.effectAllowed='move';setDragged(e.id)}} onDragEnd={()=>{setDragged(null);setOver(null);}}>
 <div className="ph-kb-card-top"><span className={'ph-tag '+(e.stage==='Revision Required'?'needs-revision':'')}>{stageLabels[e.stage]||e.stage}</span>{manage&&<input aria-label={'Pilih '+e.body.name} type="checkbox" checked={selected.includes(e.id)} onChange={event=>onSelect(e.id,event.target.checked)}/>}</div>
 <button className="ph-kb-title" onClick={()=>onOpen(e.id)}>{e.body.name}</button><small className="ph-kb-area">{e.body.area||'Wilayah belum diisi'} · {e.body.category||'Kategori belum diisi'}</small>
 {e.body.history?.status2025&&<p className="ph-kb-archive">2025 · {e.body.history.status2025}</p>}
 {e.body.history?.promo==='BATAL'&&<p className="ph-kb-warning">Catatan arsip: BATAL</p>}
 {e.body.nextFollowup&&<p className="ph-kb-due">Follow-up {e.body.nextFollowup}</p>}{e.body.note&&<p className="ph-kb-note">{e.body.note}</p>}
 {manage?<select aria-label={'BD untuk '+e.body.name} value={e.owner_id||''} disabled={busy} onChange={event=>onAssign(e,Number(event.target.value)||null)}><option value="">Belum di-assign</option>{team.filter(t=>t.active).map(t=><option key={t.sales_user_id} value={t.sales_user_id}>{t.full_name}</option>)}</select>:<p className="ph-kb-owner">{e.owner_name||'Belum di-assign'}</p>}
 {!history&&canMove&&!frozen(e)&&<select aria-label={'Pindahkan '+e.body.name} disabled={busy} value="" onChange={event=>{if(event.target.value)onMove(e,event.target.value)}}><option value="">Pindahkan ke…</option>{lanes.filter(l=>l.target&&l.target!==e.stage).map(l=><option key={l.id} value={l.target!}>{l.title}</option>)}{manage&&e.owner_id&&<option value="Unassigned">Lepas assignment</option>}</select>}
 {frozen(e)&&<small className="ph-muted">Status ini melalui alur review & publikasi.</small>}
 </article>)}
 {!cards.length&&<p className="ph-kb-empty">{history?'Tidak ada data arsip.':lane.target?'Tarik kartu ke tahap ini.':'Pengajuan listing akan muncul di sini.'}</p>}
 {cards.length>count&&<button className="ph-kb-more" onClick={()=>setLimits(v=>({...v,[lane.id]:count+20}))}>Tampilkan {Math.min(20,cards.length-count)} kartu berikutnya</button>}
 </div></div>})}</div></>;
}
