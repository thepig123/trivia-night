import React, {useEffect,useState} from "react";
import type {QuestionClock} from "../types";

export function timerBarState(remainingMs:number,durationMs=15000) {
  const remaining=Math.max(0,Math.min(durationMs,remainingMs));
  return {ratio:remaining/durationMs,seconds:Math.round(remaining/100)/10,urgent:remaining<=5000};
}

export default function QuestionTimerBar({clock,phase,mode,paused,connected}:{clock:QuestionClock;phase:string|undefined;mode:string|undefined;paused:boolean;connected:boolean}) {
  const visible=connected&&phase==="buzzing"&&mode!=="closest"&&clock.kind==="question";
  const [remaining,setRemaining]=useState(clock.remainingMs);
  useEffect(()=>{
    setRemaining(clock.remainingMs);
    if(!visible||paused||clock.deadline===null)return;
    // Use the server's remaining duration with a local monotonic clock. The TV
    // and backend need not have identical wall clocks. Server snapshots resync it.
    const start=performance.now();let frame=0;
    const update=()=>{
      const next=Math.max(0,clock.remainingMs-(performance.now()-start));
      setRemaining(next);if(next>0)frame=requestAnimationFrame(update);
    };
    frame=requestAnimationFrame(update);
    return()=>cancelAnimationFrame(frame);
  },[clock.remainingMs,clock.deadline,visible,paused]);
  if(!visible)return null;
  const duration=mode==="sorting"?30000:15000;
  const state=timerBarState(remaining,duration);
  return <div className={`question-timer-bar${state.urgent?" question-timer-bar--urgent":""}`} role="progressbar" aria-label="Svartid igjen" aria-valuemin={0} aria-valuemax={duration/1000} aria-valuenow={state.seconds}>
    <div className="question-timer-bar__fill" style={{transform:`scaleX(${state.ratio})`}}/>
  </div>;
}
