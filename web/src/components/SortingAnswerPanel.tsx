import React, {useEffect,useState} from "react";
import type {QuestionClock} from "../types";
import {sortingOrder} from "../types";

export function appendSortingItem(order:string,letter:string):string {
  return /^[A-D]$/.test(letter) && /^[A-D]{0,3}$/.test(order) && !order.includes(letter) ? order+letter : order;
}
function readDraft(key:string):string {
  try {const value=sessionStorage.getItem(key)??"";return /^[A-D]{0,4}$/.test(value)&&new Set(value).size===value.length?value:"";} catch{return "";}
}
export default function SortingAnswerPanel({items,prompt,storageKey,clock,disabled,submitted,onSubmit}:{items:string[];prompt:string;storageKey:string;clock:QuestionClock;disabled:boolean;submitted:boolean;onSubmit:(answer:string)=>void}) {
  const [order,setOrder]=useState(()=>readDraft(storageKey));
  const [pending,setPending]=useState(false);
  const [remaining,setRemaining]=useState(clock.remainingMs);
  useEffect(()=>{try{sessionStorage.setItem(storageKey,order);}catch{/* Storage is optional. */}},[storageKey,order]);
  useEffect(()=>{if(submitted||disabled)setPending(false);},[submitted,disabled]);
  useEffect(()=>{
    setRemaining(clock.remainingMs);
    if(disabled||clock.deadline===null)return;
    const start=performance.now();const timer=window.setInterval(()=>setRemaining(Math.max(0,clock.remainingMs-(performance.now()-start))),100);
    return()=>window.clearInterval(timer);
  },[clock.remainingMs,clock.deadline,disabled]);
  const locked=disabled||submitted||pending||remaining<=0;
  return <form className="sorting-answer-panel" onSubmit={e=>{e.preventDefault();if(locked||!sortingOrder(order)||items.length!==4)return;setPending(true);try{onSubmit(order);}catch{setPending(false);}}}>
    <h3>Sorter rekkefølgen</h3><p>{prompt.split(/\r?\n/)[0]}</p>
    <p className="sorting-answer-panel__timer" role="timer">{Math.ceil(remaining/1000)} sekunder igjen</p>
    <p>Trykk på det som skal først, deretter neste. Hele rekkefølgen må være riktig. Feil eller manglende svar gir 0 poeng.</p>
    <div className="sorting-answer-panel__items">{items.map((item,index)=>{
      const letter="ABCD"[index],rank=order.indexOf(letter);
      return <button type="button" className="btn ghost" key={letter} disabled={locked||rank>=0} onClick={()=>setOrder(previous=>appendSortingItem(previous,letter))} aria-label={`${letter}. ${item}${rank>=0?` · valgt som nummer ${rank+1}`:""}`}><b>{rank>=0?`${rank+1}.`:letter}</b> {item}</button>;
    })}</div>
    <ol aria-label="Deres rekkefølge" className="sorting-answer-panel__order">{order.split("").map(letter=><li key={letter}><b>{letter}</b> {items["ABCD".indexOf(letter)]}</li>)}</ol>
    {!submitted&&<div className="sorting-answer-panel__actions"><button type="button" className="btn ghost" disabled={locked||!order} onClick={()=>setOrder(previous=>previous.slice(0,-1))}>Angre siste</button><button type="button" className="btn ghost" disabled={locked||!order} onClick={()=>setOrder("")}>Nullstill</button></div>}
    <button className="btn teal" disabled={locked||!sortingOrder(order)||items.length!==4}>{submitted?"Svar levert og låst":pending?"Sender…":"Lever rekkefølgen"}</button>
    {submitted&&<p role="status">Svaret er låst. Venter på avsløringen…</p>}
  </form>;
}
