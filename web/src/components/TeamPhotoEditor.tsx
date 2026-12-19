import React,{useEffect,useRef,useState} from "react";
import {TEAM_PHOTO_WIDTH,TEAM_PHOTO_HEIGHT,teamPhotoCrop,draggedPhotoPosition} from "../lib/teamPhoto";
export default function TeamPhotoEditor({onChange,onBusyChange}:{onChange:(value:string|undefined)=>void;onBusyChange:(busy:boolean)=>void}) {
  const [bitmap,setBitmap]=useState<ImageBitmap|null>(null),[zoom,setZoom]=useState(1),[position,setPosition]=useState({x:50,y:50}),[error,setError]=useState("");
  const canvas=useRef<HTMLCanvasElement>(null),input=useRef<HTMLInputElement>(null),version=useRef(0);
  const drag=useRef<{id:number;x:number;y:number;position:{x:number;y:number};width:number;height:number}|null>(null);
  useEffect(()=>()=>{version.current++;},[]);
  useEffect(()=>()=>bitmap?.close(),[bitmap]);
  useEffect(()=>{
    if(!bitmap||!canvas.current)return;
    try {
      const context=canvas.current.getContext("2d");if(!context)throw Error("Kunne ikke åpne bilderedigeringen.");
      const {sx,sy,sw,sh}=teamPhotoCrop(bitmap.width,bitmap.height,zoom,position.x,position.y);
      context.drawImage(bitmap,sx,sy,sw,sh,0,0,TEAM_PHOTO_WIDTH,TEAM_PHOTO_HEIGHT);
      let data=canvas.current.toDataURL("image/jpeg",.68);
      if(data.length>450000)data=canvas.current.toDataURL("image/jpeg",.45);
      if(data.length>450000)throw Error("Bildet er for stort. Velg et annet bilde.");
      onChange(data);setError("");
    }catch(e){onChange(undefined);setError((e as Error).message);}finally{onBusyChange(false);}
  },[bitmap,zoom,position,onChange,onBusyChange]);
  async function load(file:File) {
    const attempt=++version.current;onBusyChange(true);onChange(undefined);setBitmap(null);setError("");
    try {
      if(file.size>20*1024*1024)throw Error("Velg et bilde mindre enn 20 MB.");
      const next=await createImageBitmap(file);
      if(attempt!==version.current){next.close();return;}
      setZoom(1);setPosition({x:50,y:50});setBitmap(next);
    }catch(e){if(attempt===version.current){setError("Kunne ikke bruke bildet. Prøv JPG, PNG eller WebP. "+(e as Error).message);onBusyChange(false);}}
  }
  return <div className="field team-photo-field"><label htmlFor="team-photo-file">Lagbilde (valgfritt og helst litt teit)</label><small>Dra i bildet for å flytte utsnittet. Juster zoom og plassering før dere blir med.</small>
    <input ref={input} id="team-photo-file" type="file" accept="image/*" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void load(file);}}/>
    {error&&<p role="alert">{error}</p>}
    {bitmap&&<><canvas className="team-photo-crop" ref={canvas} width={TEAM_PHOTO_WIDTH} height={TEAM_PHOTO_HEIGHT} role="img" aria-label="Forhåndsvisning av lagbildet. Dra for å flytte utsnittet."
      onPointerDown={e=>{const rect=e.currentTarget.getBoundingClientRect();drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,position,width:rect.width,height:rect.height};e.currentTarget.setPointerCapture(e.pointerId);}}
      onPointerMove={e=>{const start=drag.current;if(!start||start.id!==e.pointerId)return;setPosition(draggedPhotoPosition(bitmap.width,bitmap.height,zoom,start.position.x,start.position.y,e.clientX-start.x,e.clientY-start.y,start.width,start.height));}}
      onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}/>
      <label>Zoom<input type="range" min="1" max="3" step="0.05" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label>
      <label>Horisontal plassering<input type="range" min="0" max="100" value={position.x} onChange={e=>setPosition(p=>({...p,x:Number(e.target.value)}))}/></label>
      <label>Vertikal plassering<input type="range" min="0" max="100" value={position.y} onChange={e=>setPosition(p=>({...p,y:Number(e.target.value)}))}/></label>
      <div className="team-photo-actions"><button type="button" className="btn ghost" onClick={()=>{setZoom(1);setPosition({x:50,y:50});}}>Sentrer bildet</button><button type="button" className="btn ghost" onClick={()=>{version.current++;setBitmap(null);onChange(undefined);onBusyChange(false);if(input.current)input.current.value="";}}>Fjern bildet</button></div>
    </>}
  </div>;
}
