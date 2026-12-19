import React from "react";
import type {HostGameState} from "../types";
import {isGutta, questionPoints} from "../types";

export default function HostQuestion({state}:{state:HostGameState}) {
  const question=state.guttaBonus?.active ? state.guttaBonusQuestion : state.activeQuestion;
  if(!question) return <section className="host-question host-question--empty"><h2>{state.phase === "lobby" ? "Klar for quizkveld" : "Venter på neste spørsmål"}</h2><p>{state.phase === "lobby" ? "Samle lagene og start første spørsmål med kontrollene over." : "Spørsmål og fasit vises her når neste spørsmål er klart."}</p></section>;
  return <section className="host-question" aria-label="Spørsmål og fasit · kun for verten">
    <header className="host-question__meta"><span className="chip">{question.category}</span><span>{state.guttaBonus?.active ? "Bonusrunde · uten poeng" : state.phase === "playoff" || (state.phase === "final" && state.finalState?.targetCorrect) ? "1 riktig svar" : `${isGutta(question.category) ? "Fast verdi" : question.tier} · ${questionPoints(question,state.imageRevealStage)} poeng`}</span><span>Kun for verten</span></header>
    <div className="host-question__prompt"><h2>Spørsmål</h2><p>{question.prompt}</p>{question.choices?.length ? <ol>{question.choices.map((choice,index)=><li key={index}>{choice}</li>)}</ol> : null}</div>
    <div className="host-question__answer"><h2>Fasit</h2><p>{question.answer || "Ingen skriftlig fasit"}</p>{question.acceptedAlternatives?.length > 0 && <div className="host-question__alternatives"><b>Godta også</b><p>{question.acceptedAlternatives.join(" · ")}</p></div>}</div>
    {question.hostNote && <aside className="host-question__note"><h3>Vertens notat</h3><p>{question.hostNote}</p></aside>}
  </section>;
}
