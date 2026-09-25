"use client";
import { useEffect, useState } from "react";
import { DEMO_MODE } from "@/lib/api/config";
import { apiRequest, errorMessage } from "@/lib/api/client";
import type { Referral } from "@/components/partner/referral";
import { useAuth } from "@/lib/auth/auth-provider";

export default function PartnerPortal() {
  if (process.env.NEXT_PUBLIC_PARTNER_PORTAL_ENABLED === "false") {
    return <main className="p-8"><h1>Partner portal unavailable</h1></main>;
  }
  return <PartnerCases />;
}

function PartnerCases() {
  const {status: authStatus} = useAuth();
  const [demo,setDemo] = useState(false);
  const [rows,setRows] = useState<Referral[]>([]);
  const [detail,setDetail] = useState<Referral | null>(null);
  const [audit,setAudit] = useState<Referral["events"]>([]);
  const [note,setNote] = useState("");
  const [search,setSearch] = useState("");
  const [filter,setFilter] = useState("");
  const [offset,setOffset] = useState(0);
  const [error,setError] = useState("");
  const [version,refresh] = useState(0);
  const options = demo ? {auth:false,headers:{Authorization:"Bearer mock-user-partner"}} : {};
  useEffect(() => {
    if (authStatus!=="authenticated") return;
    let active=true;
    const options = demo ? {auth:false,headers:{Authorization:"Bearer mock-user-partner"}} : {};
    apiRequest<Referral[]>("/partner/cases?"+new URLSearchParams({search,status:filter,offset:String(offset),limit:"10"}),options)
      .then(items=>{if(active){setRows(items);setError("");}}).catch(e=>{if(active){setRows([]);setDetail(null);setError(errorMessage(e));}});
    return ()=>{active=false;};
  },[authStatus,demo,search,filter,offset,version]);
  async function open(id:string) {
    try {
      const path="/partner/cases/"+id;
      setDetail(await apiRequest<Referral>(path,options));
      setAudit(await apiRequest<Referral["events"]>(path+"/audit",options)); setNote("");
    } catch(e) {setDetail(null);setError(errorMessage(e));}
  }
  async function change(action:string) {
    if(!detail)return;
    try {
      await apiRequest("/partner/cases/"+detail.id+"/"+action,{...options,method:"POST",body:action==="notes"?{note}:undefined});
      await open(detail.id); refresh(x=>x+1);
    } catch(e){setError(errorMessage(e));}
  }
  return <main id="main-content" className="mx-auto max-w-4xl space-y-5 p-8"><h1 className="text-3xl">Partner cases</h1>
    <p>Partner access is audited. Each case shows the fields its owner agreed to share.</p>
    {DEMO_MODE && !demo && <button className="min-h-11 underline" onClick={()=>setDemo(true)}>Enter as demo case worker</button>}
    {error && <p role="alert">{error}</p>}
    <label>Search reference <input value={search} onChange={e=>{setOffset(0);setSearch(e.target.value);}}/></label>
    <label>Status <select value={filter} onChange={e=>{setOffset(0);setFilter(e.target.value);}}>{["","sent","acknowledged","in_review","closed","declined"].map(s=><option key={s} value={s}>{s||"All statuses"}</option>)}</select></label>
    <ul>{rows.map(r=><li key={r.id}><button className="min-h-11 underline" onClick={()=>open(r.id)}>{r.reference_code}</button> · {r.status}</li>)}</ul>
    <nav className="flex gap-6"><button disabled={offset===0} onClick={()=>setOffset(offset-10)}>Previous</button><button disabled={rows.length<10} onClick={()=>setOffset(offset+10)}>Next</button></nav>
    {detail && <article className="space-y-4 rounded-xl border p-4"><h2>{detail.reference_code} · {detail.status}</h2><p>Consent scope · {detail.consent.scope.join(", ")}</p>
      <dl>{Object.entries(detail.shared_fields).map(([k,v])=><div key={k}><dt className="font-semibold">{k}</dt><dd>{v}</dd></div>)}</dl>
      {detail.status==="sent" && <button onClick={()=>change("acknowledge")}>Acknowledge</button>}
      {["acknowledged","in_review"].includes(detail.status) && <div className="flex flex-wrap gap-4"><label>Case note <input value={note} onChange={e=>setNote(e.target.value)}/></label><button disabled={!note.trim()} onClick={()=>change("notes")}>Add note</button><button onClick={()=>change("close")}>Close case</button></div>}
      <h3>Access and status history</h3><ol>{audit.map((e,i)=><li key={i}>{new Date(e.created_at*1000).toLocaleString()} · {e.event_type} {e.actor_id && (" · " + e.actor_id)} {e.note}</li>)}</ol></article>}
  </main>;
}
