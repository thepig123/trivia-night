import React, { useEffect, useState } from "react";
import {isMovieGuess, questionPoints} from "../types";
import type { HostGameState, ClientMessage } from "../types";

export default function HostFocus({state, connected, send}: {state:HostGameState; connected:boolean; send:(message:ClientMessage)=>void}) {
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return ()=>window.clearInterval(timer);},[]);
  const rc=(type:ClientMessage["type"], extra:object={})=>send({type,roomCode:state.roomCode,...extra} as ClientMessage);
  const phase=state.phase === "final" ? state.finalState!.roundPhase : state.phase === "playoff" ? state.playoffState!.roundPhase : state.phase;
  const responder=state.teams.find(t=>t.id===state.currentResponderId);
  const privateRound=["private_choice","friend_group","closest","sorting"].includes(state.activeQuestion?.mode ?? "");
  const disabled=!connected || state.paused;
  const minutes=state.startedAt ? Math.floor((now-state.startedAt)/60000) : 0;
  return <section className="card host-focus" aria-label="Neste handling">
    <div className="host-focus__meta"><span>{state.practice ? "KATEGORITEST" : state.eventMode ? "SPILLKVELD" : "ØVING"}</span><span>{minutes} min siden start · {state.questionsPlayed} avsluttede spørsmål{state.questionsPlayed>0 && state.startedAt ? ` · ca. ${Math.round((now-state.startedAt!)/1000/state.questionsPlayed)} sek/spørsmål inkl. pauser` : ""}</span></div>
    <h2>{state.guttaBonus?.active ? (state.guttaBonus.question ? `Gutta-bonus · spørsmål ${state.guttaBonus.currentIndex+1} av ${state.guttaBonus.total}` : "Gutta-bonusen er ferdig!") : !connected ? "Venter på forbindelse" : state.paused ? "Spillet er satt på pause" : phase === "route_choice" ? "Velg neste rute nedenfor" : phase === "adjudicating" ? `${responder?.name ?? "Laget"} svarer` : phase === "buzzing" ? privateRound ? "Venter på lagenes svar" : "Buzzerne er åpne" : phase === "ended" ? state.practice ? "Kategoritesten er ferdig" : "Kvelden er avgjort!" : phase === "qualification" ? "Avgjør omspillet nedenfor" : phase === "reading" ? "Les spørsmålet – åpne svar når dere er klare" : phase === "resolved" ? state.phase === "playoff" ? "Kvalifisering · neste spørsmål / neste runde" : state.practice ? "Klar for neste testspørsmål" : "Klar for neste finalespørsmål" : "Klar for neste spørsmål"}</h2>
    {state.activeQuestion?.mode==="sorting"&&<p>Alle lag sorterer på mobilen. 30 sekunder fra spørsmålet vises. Automatisk fasit og poeng når tiden er ute, eller bruk «Avslør svar» tidligere. Feil og manglende svar gir 0 poeng.</p>}
    {state.activeQuestion?.mode==="closest"&&<p>Ingen tidsfrist for tallgjetting. Vent til lagene er klare, og bruk «Avslør svar» for å avslutte svarrunden.</p>}
    {isMovieGuess(state.activeQuestion?.category)&&<p>Bildetrinn {state.imageRevealStage+1}/4 · {state.phase==="playoff"?1:questionPoints(state.activeQuestion!,state.imageRevealStage)} poeng. Feil svar trekker gjeldende poengverdi og låser laget til neste avsløring.</p>}
    <div className="control-row">
      {state.paused ? <button className="btn teal" disabled={!connected} onClick={()=>rc("host:resume")}>Fortsett spillet</button> : <>
        {["lobby","map","ready"].includes(phase) && <button className="btn teal" disabled={disabled || (phase==="lobby" && state.teams.filter(t=>t.connected).length<2)} onClick={()=>rc("host:start_reading")}>{phase==="lobby" ? "Start første spørsmål" : "Les neste spørsmål"}</button>}
        {phase==="reading" && <button className="btn teal" disabled={disabled} onClick={()=>rc("host:open_buzzers")}>Åpne svar</button>}
        {phase==="adjudicating" && responder && <><button className="btn teal" disabled={disabled} onClick={()=>rc("host:mark_correct",{teamId:responder.id})}>Riktig</button><button className="btn coral" disabled={disabled} onClick={()=>rc("host:mark_wrong",{teamId:responder.id})}>Feil</button></>}
        {phase==="buzzing" && privateRound && <button className="btn teal" disabled={disabled} onClick={()=>rc("host:reveal_friend_answers")}>Avslør svar · {Object.keys(state.friendAnswers).length} levert</button>}
        {phase==="dead_question" && <button className="btn teal" disabled={disabled} onClick={()=>rc(state.canDismissQuestionCard ? "host:skip_question" : "host:reveal_question")}>{state.canDismissQuestionCard ? "Gå videre" : "Vis fasit"}</button>}
        {phase==="resolved" && state.phase==="playoff" && <button className="btn teal" disabled={disabled} onClick={()=>rc("host:advance_playoff")}>Neste / avgjør kvalifiseringen</button>}
        {phase==="resolved" && state.phase==="final" && <button className="btn teal" disabled={disabled} onClick={()=>rc("host:advance_final")}>{state.practice?(state.finalState!.currentIndex+1>=state.finalState!.questionIds.length?"Fullfør kategoritest":"Neste testspørsmål"):state.finalState?.targetCorrect?"Neste finalespørsmål":"Neste / avgjør finalen"}</button>}
      </>}
      {!state.paused && state.phase!=="ended" && <button className="btn ghost" disabled={!connected} onClick={()=>rc("host:pause")}>Pause</button>}
      {state.activeQuestion?.progressiveImage && ["reading","buzzing"].includes(phase) && <button className="btn ghost" disabled={disabled || state.imageRevealStage>=3} onClick={()=>rc("host:advance_image")}>Avslør mer av bildet · {state.imageRevealStage+1}/4</button>}
      {state.phase!=="ended" && state.canRevealQuestion && phase!=="dead_question" && <button className="btn ghost" disabled={!connected} onClick={()=>rc(state.canDismissQuestionCard ? "host:dismiss_question_card" : "host:reveal_question")}>{state.canDismissQuestionCard ? state.phase==="playoff" ? "Vis kvalifisering" : state.practice ? "Skjul fasit" : state.phase==="final" ? "Vis finale" : "Vis kart" : "Vis fasit"}</button>}
      {state.activeQuestion && !["ended","resolved","qualification","route_choice"].includes(phase) && <button className="btn ghost" disabled={disabled} onClick={()=>rc("host:skip_question")}>Hopp over spørsmål</button>}
      {!state.practice && ["map","route_choice"].includes(phase) && state.teams.length >= 2 && <button className="btn ghost" disabled={disabled} onClick={()=>{if(window.confirm("Avslutte hovedrunden og gå videre til kvalifiseringen/finalen?"))rc("host:finish_route");}}>Avslutt hovedrunden</button>}
      {state.phase === "ended" && !state.practice && <>
        {!state.guttaBonus?.active && <button className="btn violet" disabled={disabled || (state.guttaBonus ? state.guttaBonus.currentIndex >= state.guttaBonus.total : state.unusedGuttaCount === 0)} onClick={()=>rc("host:start_gutta_bonus")}>{state.guttaBonus ? state.guttaBonus.currentIndex >= state.guttaBonus.total ? "Gutta-bonus ferdig" : "Fortsett Gutta-bonus" : `Start Gutta-bonus · ${state.unusedGuttaCount} ubrukte spørsmål`}</button>}
        {state.guttaBonus?.active && state.guttaBonus.question && <button className="btn teal" disabled={disabled} onClick={()=>rc(state.guttaBonus!.revealed ? "host:next_gutta_bonus" : "host:reveal_gutta_bonus")}>{state.guttaBonus.revealed ? state.guttaBonus.currentIndex+1 >= state.guttaBonus.total ? "Fullfør Gutta-bonus" : "Neste Gutta-spørsmål" : "Vis bonusfasit på TV"}</button>}
      </>}
      {state.phase === "ended" && <><button className="btn teal" aria-pressed={!state.guttaBonus?.active && state.endScreen === "statistics"} disabled={!connected} onClick={()=>rc("host:set_end_screen",{screen:"statistics"})}>Vis statistikk på TV</button><button className="btn ghost" aria-pressed={!state.guttaBonus?.active && state.endScreen !== "statistics"} disabled={!connected} onClick={()=>rc("host:set_end_screen",{screen:"winner"})}>Vis vinner på TV</button></>}
    </div>
    {phase==="lobby" && state.teams.filter(t=>t.connected).length<2 && <p>Minst to tilkoblede lag må være klare før start.</p>}
  </section>;
}
