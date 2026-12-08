"use client";
import { useEffect, useState } from "react";
import { affiliateAgreementDefaults, type AffiliateAgreement } from "../../lib/affiliate-agreement";

export function AffiliateAgreementEditor({ account, onSaved }: { account: any; onSaved: () => Promise<unknown> }) {
  const [draft,setDraft]=useState<Partial<AffiliateAgreement>>({});
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[ready,setReady]=useState(false);
  useEffect(()=>{
    let current=true;
    setReady(false);
    setDraft({
      ...affiliateAgreementDefaults,
      date:new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Makassar"}),
      type:account.commission_type || "percent",value:account.commission_value ?? undefined,
    });
    setNotice("");
    fetch("/api/admin/affiliate-agreement?id="+encodeURIComponent(account.id),{cache:"no-store"})
      .then(async response=>{if(response.ok){const saved=await response.json();if(current)setDraft({...affiliateAgreementDefaults,...Object.fromEntries(Object.entries(saved).filter(([,value])=>value!=="")),affiliateAddress:"",affiliatePhone:""});}else if(response.status!==404)throw Error("Draf belum dapat dimuat.");if(current)setReady(true);})
      .catch(()=>{if(current)setNotice("Draf lama belum dapat dimuat. Coba buka kembali.");});
    return()=>{current=false;};
  },[account.id]);
  function field(key: keyof AffiliateAgreement,value:string|number){setDraft(previous=>({...previous,[key]:value}));}
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setNotice("");
    try {
      const response=await fetch("/api/admin/affiliate-agreement",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...draft,affiliateAddress:"",affiliatePhone:"",affiliateId:account.id}),
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.error);
      setDraft(previous=>({...previous,number:result.number}));
      setNotice("Perjanjian "+result.number+" tersimpan. Komisi dan referensi akun diperbarui.");
      await onSaved();
    }catch(error){setNotice(error instanceof Error?error.message:"Perjanjian gagal disimpan.");}
    finally{setBusy(false);}
  }
  const text=(key:keyof AffiliateAgreement,label:string,required=true)=><label>{label}{required?" *":""}<input required={required} value={String(draft[key]||"")} maxLength={key.toLowerCase().includes("address")?400:200} onChange={e=>field(key,e.target.value)}/></label>;
  return <details className="aff-create-account" key={account.id}>
    <summary>Buat / edit perjanjian {account.name}</summary>
    <p>Nama, email dan kode referral mengikuti akun. Menyimpan perjanjian menetapkan tarif komisi untuk pesanan berikutnya. Dokumen dicetak untuk ditandatangani para pihak.</p>
    <form className="aff-account" onSubmit={submit}>
      <div className="aff-filters">
        <label>Nomor perjanjian<input readOnly value={draft.number||"Otomatis saat disimpan"}/></label>
        <label>Tanggal *<input type="date" required value={draft.date||""} onChange={e=>field("date",e.target.value)}/></label>
        {text("company","Badan usaha pengelola EasyTicket")}
        {text("companyAddress","Alamat kantor Bali")}
        {!draft.companyAddress&&<p role="status">Lengkapi alamat kantor Bali sebelum membuat dokumen.</p>}
        {text("companyRepresentative","Penandatangan EasyTicket")}
        {text("companyPosition","Jabatan penandatangan")}
        <p>Alamat, WhatsApp, rekening dan tanda tangan affiliate disediakan kosong pada dokumen untuk diisi sendiri.</p>
        <label>Jenis komisi *<select value={draft.type||"percent"} onChange={e=>setDraft(previous=>({...previous,type:e.target.value as "percent"|"fixed",value:0}))}><option value="percent">Persentase (%)</option><option value="fixed">Nominal per pesanan (Rp)</option></select></label>
        <label>Nilai komisi *<input type="number" required min={draft.type==="percent"?0.01:1} max={draft.type==="percent"?100:100000000} step={draft.type==="percent"?0.01:1} value={draft.value===undefined?"":draft.type==="percent"?draft.value/100:draft.value} onChange={e=>field("value",draft.type==="percent"?Math.round(Number(e.target.value)*100):Number(e.target.value))}/></label>
        <label>Ketentuan pencairan *<textarea required maxLength={700} value={draft.payoutTerms||""} placeholder="Isi jadwal, minimum pencairan dan biaya yang disepakati." onChange={e=>field("payoutTerms",e.target.value)}/></label>
        <label>Masa berlaku dan penghentian *<textarea required maxLength={400} value={draft.duration||""} placeholder="Isi masa berlaku dan cara mengakhiri kerja sama." onChange={e=>field("duration",e.target.value)}/></label>
        <label>Catatan tambahan<textarea maxLength={700} value={draft.notes||""} onChange={e=>field("notes",e.target.value)}/></label>
      </div>
      <button disabled={busy||!ready}>{busy?"Menyimpan…":"Simpan & generate perjanjian"}</button>
      <p role="status">{notice}</p>
      {draft.number&&<a className="platform-button" target="_blank" rel="noreferrer" href={"/api/admin/affiliate-agreement?id="+encodeURIComponent(account.id)+"&format=print"}>Buka perjanjian / Simpan PDF</a>}
    </form>
  </details>;
}
