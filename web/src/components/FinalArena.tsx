import React from "react";
import type {PublicGameState} from "../types";

export function FinalMarkers({score,target=5}:{score:number;target?:number}) {
  return <div className="final-markers" role="img" aria-label={`${score} av ${target} riktige`}>{Array.from({length:target},(_,i)=><span key={i} className={i<score?"is-filled":""}>{i<score?"✓":""}</span>)}</div>;
}
export default function FinalArena({state,obscured}:{state:PublicGameState;obscured:boolean}) {
  const final=state.finalState!;
  const target=final.targetCorrect??5;
  return <section className={`final-arena ${obscured?"final-arena--obscured":""}`} aria-label="Finale – først til fem riktige">
    <div className="final-arena__heading"><h1>{final.suddenDeath?"OMSPILL":"FINALE"}</h1><p>{final.suddenDeath?"Neste ledelse avgjør":"Først til fem riktige"}</p></div>
    {final.finalists.map((id,index)=>{const team=state.teams.find(t=>t.id===id)!;const score=final.scores[id]??0;const remaining=Math.max(0,target-score);return <article key={id} className={`final-arena__team final-arena__team--${index} ${remaining===1?"final-arena__team--matchpoint":""}`} style={{borderColor:team.color}}>
      {team.photoDataUrl?<img src={team.photoDataUrl} alt=""/>:<div className="final-arena__photo" style={{background:team.color}}>🏆</div>}
      <h2>{team.name}</h2><FinalMarkers score={score} target={target}/><strong>{score} riktige</strong><p>{remaining===1?"ETT RIKTIG FRA SEIER":remaining>0?`${remaining} riktige igjen`:"OMSPILL · TA LEDELSEN"}</p>
    </article>})}<div className="final-arena__vs">VS</div>
  </section>;
}
