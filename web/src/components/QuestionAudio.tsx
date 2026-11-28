import {useEffect,useRef,useState} from "react";

/** Deliberately show no track title, artwork or filename on the shared screen. */
export default function QuestionAudio({src,autoPlay=false,paused=false}:{src:string;autoPlay?:boolean;paused?:boolean}) {
  const audio=useRef<HTMLAudioElement>(null);
  const [playing,setPlaying]=useState(false),[error,setError]=useState("");
  async function play() {
    if(!audio.current||paused)return;
    setError("");audio.current.currentTime=0;
    try {await audio.current.play();} catch {setError("Trykk Spill lyd for å starte. Hvis det fortsatt ikke virker, sjekk lydfilen.");}
  }
  useEffect(()=>{
    setError("");setPlaying(false);
    const element=audio.current;
    if(paused)element?.pause();
    else if(autoPlay)void play();
    return()=>element?.pause();
  },[src,autoPlay,paused]);
  return <div className="question-audio">
    <audio ref={audio} src={src} preload="auto" onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onError={()=>{setPlaying(false);setError("Lydklippet kunne ikke lastes. Be verten sjekke mediefilen.");}}/>
    <button className="btn teal" disabled={paused} onClick={()=>void play()}>{playing?"Spill fra starten":"Spill lyd / igjen"}</button>
    <button className="btn ghost" disabled={!playing} onClick={()=>{audio.current?.pause();if(audio.current)audio.current.currentTime=0;}}>Stopp lyd</button>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
