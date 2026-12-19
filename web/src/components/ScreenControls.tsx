import React, {useEffect, useRef, useState} from "react";

/** Optional browser conveniences; game state never depends on these APIs. */
export default function ScreenControls({fullscreen=false}:{fullscreen?:boolean}) {
  const [wakeSupported,setWakeSupported]=useState(false);
  const [fullscreenSupported,setFullscreenSupported]=useState(false);
  const [awake,setAwake]=useState(false);
  const [busy,setBusy]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const [message,setMessage]=useState("");
  const desired=useRef(false),mounted=useRef(false),pending=useRef(false);
  const lock=useRef<WakeLockSentinel|null>(null);

  async function acquire() {
    if(!mounted.current || !desired.current || pending.current || lock.current || document.visibilityState!=="visible")return;
    pending.current=true;setBusy(true);
    try {
      const next=await navigator.wakeLock.request("screen");
      if(!mounted.current || !desired.current || document.visibilityState!=="visible") {void next.release().catch(()=>{});return;}
      lock.current=next;setAwake(true);setMessage("");
      next.addEventListener("release",()=>{
        if(lock.current===next) {lock.current=null;if(mounted.current)setAwake(false);}
      });
    } catch {
      if(mounted.current) {setAwake(false);setMessage("Kunne ikke holde skjermen våken. Sjekk strømsparing eller slå av autolås på enheten.");}
    } finally {pending.current=false;if(mounted.current)setBusy(false);}
  }

  useEffect(()=>{
    mounted.current=true;
    setWakeSupported("wakeLock" in navigator);
    setFullscreenSupported(!!document.fullscreenEnabled);
    const visibility=()=>{if(document.visibilityState==="visible")void acquire();};
    const changed=()=>setExpanded(!!document.fullscreenElement);
    document.addEventListener("visibilitychange",visibility);
    document.addEventListener("fullscreenchange",changed);
    changed();
    return()=>{
      mounted.current=false;desired.current=false;
      document.removeEventListener("visibilitychange",visibility);
      document.removeEventListener("fullscreenchange",changed);
      const previous=lock.current;lock.current=null;
      if(previous)void previous.release().catch(()=>{});
    };
  },[]);

  async function toggleAwake() {
    setMessage("");
    if(lock.current) {
      desired.current=false;
      const previous=lock.current;lock.current=null;setAwake(false);
      await previous.release().catch(()=>{});
    } else {desired.current=true;await acquire();}
  }
  async function toggleFullscreen() {
    setMessage("");
    try {
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {setMessage("Fullskjerm kunne ikke åpnes. Bruk nettleserens fullskjermvalg.");}
  }
  return <div className="screen-controls">
    {fullscreen && fullscreenSupported && <button type="button" className="btn ghost" aria-pressed={expanded} onClick={()=>void toggleFullscreen()}>{expanded?"Avslutt fullskjerm":"Fullskjerm"}</button>}
    {wakeSupported && <button type="button" className="btn ghost" disabled={busy} aria-pressed={awake} onClick={()=>void toggleAwake()}>{busy?"Aktiverer…":awake?"Skjermen holdes våken":"Hold skjermen våken"}</button>}
    {message && <small role="status">{message}</small>}
  </div>;
}
