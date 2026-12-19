import React from "react";
import {sortingChoices,sortingOrder} from "../types";
import type {PublicGameState,Team} from "../types";

type Results=NonNullable<PublicGameState["revealedQuestion"]>["results"];
export default function SortingQuestionCard({prompt,answer,results,teams=[]}:{prompt:string;answer?:string;results?:Results;teams?:Team[]}) {
  const items=sortingChoices(prompt),order=answer?sortingOrder(answer):null;
  const letters=order?.split("")??["A","B","C","D"];
  return <section className="tv-question tv-question--sorting" aria-label={answer?"Fasit · Sortering":"Aktivt spørsmål · Sortering"}>
    <div className="sorting-tv">
      <header><span>{answer?"FASIT":"ALLE LAG · 30 SEKUNDER"}</span><h2>{answer?"Riktig rekkefølge":"Sortering"}</h2></header>
      <p className="sorting-tv__instruction">{prompt.split(/\r?\n/)[0]}</p>
      {order&&<p className="sorting-tv__sequence">{order.split("").join(" → ")}</p>}
      <ol className="sorting-tv__items" aria-label={answer?"Riktig rekkefølge":"Alternativer A til D"}>
        {letters.map((letter,index)=><li key={letter}><span>{order?`${index+1} · ${letter}`:letter}</span><b>{items["ABCD".indexOf(letter)]}</b></li>)}
      </ol>
      {!!results?.length&&<table className="tv-answer-results sorting-tv__results"><thead><tr><th>Lag</th><th>Rekkefølge</th><th>Resultat</th></tr></thead><tbody>{results.map(row=><tr key={row.teamId} className={row.correct?"tv-answer-results--correct":""}><td>{teams.find(t=>t.id===row.teamId)?.name??"Lag"}</td><td>{row.answer}</td><td>{row.correct?"✓ Riktig":"–"}</td></tr>)}</tbody></table>}
    </div>
  </section>;
}
