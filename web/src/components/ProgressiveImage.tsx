import {useEffect,useRef,useState} from "react";

/** Render actual low-resolution pixels; CSS image-rendering alone cannot pixelate a full-size photo. */
export default function ProgressiveImage({src,stage,pixelated=false,className}:{src:string;stage:number;pixelated?:boolean;className?:string}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [failed,setFailed]=useState(false);
  const [ratio,setRatio]=useState(16/9);
  const step=Math.max(0,Math.min(3,stage));
  useEffect(()=>{
    if(!pixelated)return;
    let cancelled=false;setFailed(false);
    canvas.current?.getContext("2d")?.clearRect(0,0,canvas.current.width,canvas.current.height);
    const picture=new Image();
    picture.onload=()=>{
      if(cancelled||!canvas.current)return;
      const target=canvas.current;
      const width=step===3?picture.naturalWidth:Math.min(picture.naturalWidth,[16,32,64][step]);
      target.width=width;target.height=Math.max(1,Math.round(width*picture.naturalHeight/picture.naturalWidth));
      setRatio(picture.naturalWidth/picture.naturalHeight);
      const context=target.getContext("2d");
      if(!context){setFailed(true);return;}
      context.imageSmoothingEnabled=true;context.imageSmoothingQuality="high";
      context.drawImage(picture,0,0,target.width,target.height);
    };
    picture.onerror=()=>{if(!cancelled)setFailed(true);};picture.src=src;
    return()=>{cancelled=true;};
  },[src,step,pixelated]);
  if(!pixelated)return <img className={className} src={src} alt="Visuell ledetråd" style={{filter:`blur(${[18,10,4,0][step]}px)`,transition:"filter .6s ease"}}/>;
  if(failed)return <p role="alert">Bildet kunne ikke lastes. Be verten bytte spørsmål.</p>;
  return <canvas ref={canvas} className={`${className??""} progressive-pixel-image`} style={{aspectRatio:ratio,imageRendering:step===3?"auto":"pixelated"}} role="img" aria-label={`Visuell ledetråd · bildetrinn ${step+1} av 4`}/>;
}
