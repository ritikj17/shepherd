"use client";
import { useState } from "react";
import { apiRequest, errorMessage } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-provider";
import { clearIncidentDraft } from "@/lib/offline/draft";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AccountData() {
  const {signOut,isDemoSession}=useAuth();
  const [confirmation,setConfirmation]=useState("");
  const [message,setMessage]=useState("");
  async function download() {
    try {
      const data=await apiRequest("/account/export");
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
      const a=document.createElement("a");a.href=url;a.download="shepherd-account.json";a.click();
      setTimeout(()=>URL.revokeObjectURL(url),5000);
    }catch(e){setMessage(errorMessage(e));}
  }
  async function remove() {
    try {
      await apiRequest("/account",{method:"DELETE",body:{confirmation}});
      clearIncidentDraft();sessionStorage.removeItem("shepherd.last.location");await signOut();location.replace("/");
    }catch(e){setMessage(errorMessage(e));}
  }
  return <section id="your-data" className="grid scroll-mt-20 gap-4 rounded-xl border bg-card p-5 sm:p-6"><h2 className="text-lg font-semibold">Your data</h2>
    <p className="text-sm leading-relaxed text-muted-foreground">Download account records, evidence hashes, referral consent and partner access history. An exported file remains on this device until you remove it.</p>
    <Button variant="outline" className="justify-self-start" onClick={download}>Export account records</Button>
    <label className="grid gap-1.5 border-t pt-4 text-sm font-medium">Type DELETE to remove this account and its stored files <Input placeholder="DELETE" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>
    <Button variant="destructive" className="justify-self-start" disabled={confirmation!=="DELETE"} onClick={remove}>Delete account data</Button>
    {isDemoSession && <button className="min-h-11 rounded border" onClick={async ()=>{
      if(!window.confirm("Replace this shared demo account with fresh sample records?"))return;
      try{await apiRequest("/account/reset-demo",{method:"POST",body:{confirmation:"DELETE"},timeoutMs:90000});setMessage("Demo records restored.");}
      catch(e){setMessage(errorMessage(e));}
    }}>Reset demo data</button>}
    {process.env.NEXT_PUBLIC_PARTNER_PORTAL_ENABLED !== "false" && <Link href="/partner" className="text-primary underline">Partner portal</Link>}<p role="status">{message}</p></section>;
}
