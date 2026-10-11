"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { clearIncidentDraft } from "@/lib/offline/draft";
import { triggerSilentAssist } from "@/lib/api/sentinel";
import { usePathname } from "next/navigation";

const KEY = "shepherd.device.safety";
const neutralSite = "https://www.wikipedia.org/";
const copy = {
  en: ["Quick exit","Unlock","Open SMS draft","Device privacy"],
  hi: ["तुरंत बाहर निकलें","अनलॉक करें","एसएमएस ड्राफ़्ट खोलें","डिवाइस गोपनीयता"],
  mr: ["लगेच बाहेर पडा","अनलॉक करा","एसएमएस मसुदा उघडा","डिव्हाइस गोपनीयता"],
  ta: ["உடனே வெளியேறு","திறக்கவும்","குறுஞ்செய்தி வரைவைத் திற","சாதனத் தனியுரிமை"],
};
interface Device {dark?:boolean; discreet?:boolean; clearDraft?:boolean; destination?:string; salt?:string; pin?:string; duress?:string; language?: keyof typeof copy}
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
function destination(value?:string) {
  if (!value) return neutralSite;
  const url = new URL(value);
  if(url.protocol!=="https:" || url.username || url.password) throw new Error("Choose an HTTPS destination.");
  return url.href;
}
function exitNow() {
  const device=read();
  if(device.clearDraft)clearIncidentDraft();
  sessionStorage.removeItem("shepherd.last.location");
  document.documentElement.style.visibility="hidden";
  let target=neutralSite;
  try {target=destination(device.destination);} catch {}
  window.location.replace(target);
}
function subscribeToDeviceSettings(listener: () => void) {
  window.addEventListener("shepherd-device", listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener("shepherd-device", listener);
    window.removeEventListener("storage", listener);
  };
}

export function MobileQuickExit() {
  const label = useSyncExternalStore(
    subscribeToDeviceSettings,
    () => copy[read().language || "en"][0],
    () => copy.en[0],
  );
  return <button type="button" onClick={exitNow} data-mobile-quick-exit
    title={label} aria-label={label} className="min-h-11 px-2 font-medium text-primary">{label}</button>;
}

export function DeviceSettings() {
  const [device,setDevice]=useState<Device>({});
  const [pin,setPin]=useState(""); const [duress,setDuress]=useState("");
  const [message,setMessage]=useState("");
  useEffect(()=>{const t=setTimeout(()=>setDevice(read()),0);return ()=>clearTimeout(t);},[]);
  async function store() {
    try {
      const next={...device,destination:destination(device.destination)};
      if(pin || duress){
        if(!/^\d{6,12}$/.test(pin) || (duress && (!/^\d{6,12}$/.test(duress) || pin===duress))) throw new Error("Choose distinct codes of 6 to 12 digits.");
        next.salt=crypto.randomUUID(); next.pin=await digest(pin,next.salt);
        next.duress=duress ? await digest(duress,next.salt) : "";
      }
      save(next);setDevice(next);setPin("");setDuress("");setMessage("Device preferences saved.");
    }catch(e){setMessage(e instanceof Error?e.message:"Unable to save.");}
  }
  return <section className="grid max-w-xl gap-3 rounded-xl border p-5"><h2 className="text-lg font-semibold">{copy[device.language||"en"][3]}</h2>
    <label>Safety control language <select value={device.language||"en"} onChange={e=>setDevice({...device,language:e.target.value as Device["language"]})}>
      <option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option><option value="ta">தமிழ்</option></select></label>
    <label><input type="checkbox" checked={!!device.discreet} onChange={e=>setDevice({...device,discreet:e.target.checked})}/> Discreet title, icon and silent haptics</label>
    <label><input type="checkbox" checked={!!device.dark} onChange={e=>setDevice({...device,dark:e.target.checked})}/> Dark theme</label>
    <label>Quick exit destination <input type="url" value={device.destination??neutralSite} onChange={e=>setDevice({...device,destination:e.target.value})}/></label>
    <label><input type="checkbox" checked={!!device.clearDraft} onChange={e=>setDevice({...device,clearDraft:e.target.checked})}/> Clear the local incident draft on exit</label>
    <label>New device PIN <input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={e=>setPin(e.target.value)}/></label>
    <label>Optional duress PIN <input type="password" inputMode="numeric" autoComplete="new-password" value={duress} onChange={e=>setDuress(e.target.value)}/></label>
    <p>The PIN hides this tab after 30 seconds of inactivity or when you leave it. The duress PIN requests Silent Assist. The device lock does not encrypt browser storage. Quick exit leaves earlier browser history intact.</p>
    <button className="min-h-11 rounded border" onClick={store}>Save device preferences</button>
    {device.pin && <button onClick={()=>{const next={...device,pin:"",duress:"",salt:""};save(next);setDevice(next);}}>Remove device PIN</button>}
    <p role="status">{message}</p></section>;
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
    let esc:number[]=[];let timeout:ReturnType<typeof setTimeout>;
    const lock=()=>{if(read().pin){setLocked(true);setPin("");setMessage("");}};
    const activity=()=>{clearTimeout(timeout);if(read().pin)timeout=setTimeout(lock,30000);};
    const hidden=()=>{if(document.hidden)lock();};
    const key=(e:KeyboardEvent)=>{activity();if(e.key==="Escape"&&!e.repeat){
      const now=performance.now();esc=[...esc.filter(t=>now-t<1500),now];if(esc.length>=3)exitNow();}};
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
    <form onSubmit={e=>{e.preventDefault();void unlock();}}><label>Device PIN <input type="password" value={pin} inputMode="numeric" onChange={e=>setPin(e.target.value)}/></label><button>{words[1]}</button></form>
    <button onClick={async ()=>{try{const r=await triggerSilentAssist({haptic_confirmed:false});setMessage(r.status);}catch{setMessage("Request failed. SMS is available.");}}}>Silent Assist</button>
    <button onClick={sms}>{words[2]}</button><p role="status">{message}</p></main> : null}
    {!publicPage && <div className="fixed right-3 bottom-16 z-[200] flex gap-2">{offline && <button className="rounded bg-white p-3 text-black" onClick={sms}>{words[2]}</button>}
      <button className="fixed-quick-exit min-h-11 rounded bg-zinc-900 px-4 text-sm text-white" onClick={exitNow}>{words[0]}</button></div>}</>;
}
