import React, {useEffect,useState} from "react";
import type {Team} from "../types";

export default function StartingScoreControl({team,disabled,onSave}:{team:Team;disabled:boolean;onSave:(score:number)=>void}) {
  const [value,setValue]=useState(String(team.startingScore??team.score));
  useEffect(()=>setValue(String(team.startingScore??team.score)),[team.startingScore,team.score]);
  const score=Number(value);
  const valid=value.trim()!==""&&Number.isSafeInteger(score)&&Math.abs(score)<=100000;
  return <form className="starting-score" onSubmit={e=>{e.preventDefault();if(!disabled&&valid)onSave(score);}}>
    <label>Startpoeng · {team.name}<input aria-label={`Startpoeng for ${team.name}`} type="number" step="1" min="-100000" max="100000" value={value} disabled={disabled} onChange={e=>setValue(e.target.value)} placeholder="F.eks. -1000"/></label>
    <button className="btn ghost" disabled={disabled||!valid||score===team.score}>Sett startpoeng</button>
    <small>Minus gir et handikap og blir lagets nedre poenggrense i hovedrunden.</small>
  </form>;
}
