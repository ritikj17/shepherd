"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { triggerSilentAssist } from "@/lib/api/sentinel";
import { usePathname } from "next/navigation";

const KEY = "shepherd.device.safety";
const copy = {
  en: ["Unlock","Open SMS draft","Device privacy"],
  hi: ["अनलॉक करें","एसएमएस ड्राफ़्ट खोलें","डिवाइस गोपनीयता"],
  mr: ["अनलॉक करा","एसएमएस मसुदा उघडा","डिव्हाइस गोपनीयता"],
  ta: ["திறக்கவும்","குறுஞ்செய்தி வரைவைத் திற","சாதனத் தனியுரிமை"],
};
interface Device {dark?:boolean; discreet?:boolean; salt?:string; pin?:string; duress?:string; language?: keyof typeof copy}
function read(): Device {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; }
}
function save(value:Device) {
  localStorage.setItem(KEY,JSON.stringify(value));
  window.dispatchEvent(new Event("shepherd-device"));
}
export function discreet() { return read().discreet === true; }
async function digest(pin:string,salt:string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw",encoder.encode(pin),"PBKDF2",false,["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",iterations:200000,salt:encoder.encode(salt)},key,256);
  return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,"0")).join("");
}
export function DeviceSettings() {
  const [device,setDevice]=useState<Device>({});
  const [pin,setPin]=useState(""); const [duress,setDuress]=useState("");
  const [message,setMessage]=useState("");
  useEffect(()=>{const t=setTimeout(()=>setDevice(read()),0);return ()=>clearTimeout(t);},[]);
  async function store() {
    try {
      const next={...device};
      if(pin || duress){
        if(!/^\d{6,12}$/.test(pin) || (duress && (!/^\d{6,12}$/.test(duress) || pin===duress))) throw new Error("Choose distinct codes of 6 to 12 digits.");
        next.salt=crypto.randomUUID(); next.pin=await digest(pin,next.salt);
        next.duress=duress ? await digest(duress,next.salt) : "";
      }
      save(next);setDevice(next);setPin("");setDuress("");setMessage("Device preferences saved.");
    }catch(e){setMessage(e instanceof Error?e.message:"Unable to save.");}
  }
  return <section id="device-privacy" className="scroll-mt-20 rounded-xl border bg-card p-5 sm:p-6">
    <h2 className="text-lg font-semibold">{copy[device.language || "en"][2]}</h2>
    <p className="mt-1 text-sm text-muted-foreground">Theme and safety preferences for this browser.</p>
    <div className="mt-5 grid gap-4">
      <label className="grid gap-1.5 text-sm font-medium">Safety control language
        <select className="w-full cursor-pointer" value={device.language || "en"} onChange={e=>setDevice({...device,language:e.target.value as Device["language"]})}>
          <option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option><option value="ta">தமிழ்</option>
        </select>
      </label>
      <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm"><input className="size-5 cursor-pointer accent-primary" type="checkbox" checked={!!device.discreet} onChange={e=>setDevice({...device,discreet:e.target.checked})}/> Discreet title, icon and silent haptics</label>
      <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm"><input className="size-5 cursor-pointer accent-primary" type="checkbox" checked={!!device.dark} onChange={e=>setDevice({...device,dark:e.target.checked})}/> Dark theme</label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">New device PIN
          <Input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={e=>setPin(e.target.value)}/>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">Optional duress PIN
          <Input type="password" inputMode="numeric" autoComplete="new-password" value={duress} onChange={e=>setDuress(e.target.value)}/>
        </label>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">The PIN locks this view after 30 seconds of inactivity or when you leave the tab. The duress PIN requests Silent Assist. Browser data remains unencrypted.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={store}>Save device preferences</Button>
        {device.pin && <Button variant="outline" onClick={()=>{const next={...device,pin:"",duress:"",salt:""};save(next);setDevice(next);}}>Remove device PIN</Button>}
      </div>
      <p role="status" className="text-sm text-muted-foreground">{message}</p>
    </div>
  </section>;
}

export function SafetyScreen({children}:{children:React.ReactNode}) {
  const path=usePathname();
  const [ready,setReady]=useState(false);const [locked,setLocked]=useState(false);
  const [device,setDevice]=useState<Device>({});const [pin,setPin]=useState("");
  const [message,setMessage]=useState("");const [offline,setOffline]=useState(false);
  const attempts=useRef(0);const until=useRef(0);
  const publicPage=["/","/presentation","/login","/signup","/offline","/contact-consent"].includes(path)||path.startsWith("/relay/");
  useEffect(()=>{
    const sync=()=>{const settings=read();setDevice(settings);return settings;};
    const timer=setTimeout(()=>{setLocked(!!sync().pin);setReady(true);setOffline(!navigator.onLine);},0);
    const network=()=>setOffline(!navigator.onLine);
    window.addEventListener("online",network);window.addEventListener("offline",network);
    window.addEventListener("shepherd-device",sync);window.addEventListener("storage",sync);
    const restore=(e:PageTransitionEvent)=>{if(e.persisted)location.reload();};
    window.addEventListener("pageshow",restore);
    return ()=>{clearTimeout(timer);window.removeEventListener("online",network);window.removeEventListener("offline",network);
      window.removeEventListener("shepherd-device",sync);window.removeEventListener("storage",sync);window.removeEventListener("pageshow",restore);};
  },[]);
  useEffect(()=>{
    document.documentElement.dataset.theme=device.dark?"dark":"light";
    document.documentElement.classList.toggle("dark",!!device.dark);
    if(!device.discreet)return;
    const title=document.title;
    const icons=Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')).map(el=>[el,el.href] as const);
    for(const [el] of icons)el.href="/icons/notes.svg";
    const mask=()=>{if(document.title!=="Notes")document.title="Notes";};mask();
    const observer=new MutationObserver(mask);observer.observe(document.head,{childList:true,subtree:true,characterData:true});
    return ()=>{observer.disconnect();document.title=title;for(const [el,href] of icons)el.href=href;};
  },[device.dark,device.discreet,path]);
  useEffect(()=>{
    let timeout:ReturnType<typeof setTimeout>;
    const lock=()=>{if(read().pin){setLocked(true);setPin("");setMessage("");}};
    const activity=()=>{clearTimeout(timeout);if(read().pin)timeout=setTimeout(lock,30000);};
    const hidden=()=>{if(document.hidden)lock();};
    const key=()=>activity();
    activity();document.addEventListener("visibilitychange",hidden);window.addEventListener("keydown",key,true);
    window.addEventListener("pointerdown",activity);
    return ()=>{clearTimeout(timeout);document.removeEventListener("visibilitychange",hidden);window.removeEventListener("keydown",key,true);window.removeEventListener("pointerdown",activity);};
  },[device.pin]);
  const words=copy[device.language||"en"];
  async function unlock(){
    if(Date.now()<until.current){setMessage("Wait before trying again.");return;}
    const settings=read();const hash=await digest(pin,settings.salt||"");setPin("");
    if(hash===settings.duress){try {await triggerSilentAssist({haptic_confirmed:false});}catch{setMessage("Unable to connect. SMS is available.");return;}}
    else if(hash!==settings.pin){if(++attempts.current>=5)until.current=Date.now()+30000;setMessage("Code unavailable.");return;}
    attempts.current=0;setLocked(false);setMessage("");
  }
  const showLock=!publicPage && locked && device.pin;
  function sms(){const coords=sessionStorage.getItem("shepherd.last.location")||"";
    location.href="sms:?body="+encodeURIComponent("Please check in with me."+ (coords?" My last recorded location: "+coords:""));}
  return <>{publicPage || (ready&&!showLock) ? children : ready ? <main className="mx-auto grid max-w-sm gap-4 p-8"><h1>Notes</h1>
    <form onSubmit={e=>{e.preventDefault();void unlock();}}><label>Device PIN <input type="password" value={pin} inputMode="numeric" onChange={e=>setPin(e.target.value)}/></label><button>{words[0]}</button></form>
    <button onClick={async ()=>{try{const r=await triggerSilentAssist({haptic_confirmed:false});setMessage(r.status);}catch{setMessage("Request failed. SMS is available.");}}}>Silent Assist</button>
    <button onClick={sms}>{words[1]}</button><p role="status">{message}</p></main> : null}
    {!publicPage && offline && !showLock && <button className="fixed bottom-16 right-4 z-[200] min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" onClick={sms}>{words[1]}</button>}</>;
}
