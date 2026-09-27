"use client";
import { useEffect, useState } from "react";
import { apiRequest, errorMessage } from "@/lib/api/client";

export interface Referral {
  id: string;
  reference_code: string;
  status: string;
  delivery: string;
  shared_fields: Record<string, string>;
  consent: { scope: string[] };
  events: { actor_id?: string; event_type: string; note: string | null; created_at: number }[];
}

const base = "/integrations/helpline/referrals";
const fields = ["category", "timestamp", "summary", "region", "contact_preference"];

export function ReferralForm({ incidentId }: { incidentId: string }) {
  const [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  const [org, setOrg] = useState("");
  const [selected, setSelected] = useState(["category"]);
  const [values, setValues] = useState<Record<string,string>>({});
  const [records, setRecords] = useState<Referral[]>([]);
  const [consent, setConsent] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);
  const [idempotency, setIdempotency] = useState("");
  useEffect(() => {
    let active = true;
    apiRequest<typeof orgs>("/integrations/helpline/organizations").then(items => {
      if (active) { setOrgs(items); setOrg(items[0]?.id ?? ""); }
    }).catch(e => active && setError(errorMessage(e)));
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    const read = () => apiRequest<Referral[]>(base + "?incident_id=" + incidentId)
      .then(items => active && setRecords(items)).catch(e => active && setError(errorMessage(e)));
    void read();
    const timer = setInterval(read, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [incidentId,revision]);
  const sensitive = selected.some(k => ["region","summary","contact_preference"].includes(k));
  async function send() {
    setError(""); setBusy(true);
    const key = idempotency || crypto.randomUUID();
    setIdempotency(key);
    try {
      await apiRequest(base,{method:"POST",headers:{"Idempotency-Key":key},body:{
        incident_id:incidentId, organization_id:org, fields:selected, consent_confirmed:consent,
        confirmation, ...Object.fromEntries(selected.filter(k => k in values).map(k => [k,values[k]]))
      }});
      setConsent(false); setConfirmation(""); setIdempotency(""); refresh(x => x+1);
    } catch(e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }
  return <details className="rounded-xl border bg-card p-5"><summary className="cursor-pointer font-semibold">Refer to a helpline</summary>
    <form className="mt-4 grid max-w-xl gap-3" onChange={() => setIdempotency("")} onSubmit={e => { e.preventDefault(); void send(); }}>
      <p>The partner can review the selected information. Files and exact coordinates stay private. A referral does not request emergency dispatch.</p>
      <label>Organization <select value={org} onChange={e => setOrg(e.target.value)}>{orgs.map(o => <option value={o.id} key={o.id}>{o.name}</option>)}</select></label>
      <fieldset><legend>Fields to share</legend>{fields.map(k => <div key={k}><label><input type="checkbox" checked={selected.includes(k)} onChange={e => setSelected(e.target.checked ? [...selected,k] : selected.filter(f => f !== k))}/> {k.replace("_"," ")}</label>
        {selected.includes(k) && !["category","timestamp"].includes(k) && <input required aria-label={k+" to share"} maxLength={k==="summary"?1000:100} value={values[k]||""} onChange={e => setValues({...values,[k]:e.target.value})}/>}</div>)}</fieldset>
      {sensitive && <label>Type SHARE to confirm sensitive fields <input value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>}
      <label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I consent to sharing these fields with the selected organization.</label>
      <button className="min-h-11 rounded bg-primary px-3 text-primary-foreground disabled:opacity-50" disabled={busy || !org || !selected.length || !consent || (sensitive && confirmation!=="SHARE")}>Send referral</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {records.map(r => <article key={r.id} className="mt-4 border-t py-3"><strong>{r.reference_code}</strong> · {r.status} · {r.delivery}
      <ol>{r.events.map((e,i) => <li key={i}>{e.event_type.replaceAll("_"," ")} {e.note}</li>)}</ol>
      {r.status!=="revoked" && <button className="min-h-11 underline" onClick={async () => {
        try { await apiRequest(base+"/"+r.id+"/revoke",{method:"POST"}); refresh(x=>x+1); } catch(e){setError(errorMessage(e));}
      }}>Revoke sharing</button>}</article>)}</details>;
}
