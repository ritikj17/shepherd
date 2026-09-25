"use client";
import {useState} from "react";
import {apiRequest,errorMessage} from "@/lib/api/client";
export default function ContactConsent(){
  const [message,setMessage]=useState("");
  async function decide(granted:boolean){
    try{
      await apiRequest("/contact-consent",{method:"POST",auth:false,body:{token:location.hash.slice(1),granted}});
      setMessage(granted?"Alerts enabled. Keep this link to opt out.":"Alerts stopped.");
    }catch(e){setMessage(errorMessage(e));}
  }
  return <main className="mx-auto grid max-w-xl gap-4 p-8"><h1 className="text-3xl">Trusted contact invitation</h1>
    <p>A SHEPHERD user would like to send you check-ins and safety alerts. Choose whether to receive them. You can use this link later to stop alerts.</p>
    <button className="min-h-11 rounded border" onClick={()=>decide(true)}>Accept alerts</button><button className="min-h-11 rounded border" onClick={()=>decide(false)}>Stop alerts</button>
    <p role="status">{message}</p></main>;
}
