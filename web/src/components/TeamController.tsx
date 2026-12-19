import {FinalMarkers} from "./FinalArena";
import React from "react";
import {isMovieGuess} from "../types";
import {buzzTime} from "./StatisticsPanel";
import PauseOverlay from "./PauseOverlay";
import PlayoffSummary from "./PlayoffSummary";
import SortingAnswerPanel from "./SortingAnswerPanel";
import NumericAnswerPanel from "./NumericAnswerPanel";
import ScreenControls from "./ScreenControls";
import { sessionKeys } from "../lib/sessionKeys";

export default function TeamController({ roomCode, teamId, publicState, send, connected, lastError, testControllers }: any) {
  const me = publicState?.teams.find((t: any) => t.id === teamId);
  const inPlayoff = publicState?.phase === "playoff" || (publicState?.phase === "qualification" && !!publicState?.playoffState);
  const isContender = publicState?.playoffState?.contenders.includes(teamId);
  const inFinal = !!publicState?.finalState;
  const isFinalist = publicState?.finalState?.finalists.includes(teamId);
  const phase = publicState?.phase === "final" ? publicState.finalState.roundPhase : publicState?.phase === "playoff" ? publicState.playoffState.roundPhase : publicState?.phase;
  const iBuzzed = publicState?.buzzOrder?.some((b: any) => b.teamId === teamId);
  const iAmLocked = publicState?.lockedOutTeamIds?.includes(teamId);
  const iAmFirst = phase === "adjudicating" && publicState?.currentResponderId === teamId;
  const canBuzz = connected && !publicState?.paused && phase === "buzzing" && (!inFinal || isFinalist) && (!inPlayoff || isContender) && (inFinal || !me?.qualifiedForFinal) && !["closest","sorting"].includes(publicState?.activeQuestionPublic?.mode) && !iBuzzed && !iAmLocked;
  const isFriendRound = ["friend_group", "private_choice"].includes(publicState?.activeQuestionPublic?.mode);
  const friendSubmitted = publicState?.friendAnswersSubmitted?.includes(teamId);
  const qualified = me?.qualifiedForFinal && !inFinal;

  function switchRoom() {
    const keys=sessionKeys(new URLSearchParams(window.location.search).get("practice")==="1");
    for(const storage of [sessionStorage,localStorage]){
      storage.removeItem(keys.team);storage.removeItem(`${keys.team}:${roomCode}`);storage.removeItem(keys.controllers);
    }
    window.location.assign("/join");
  }
  if(publicState && !me) return <div className="screen"><h2>Laget er fjernet</h2><p>Be verten om en laglenke hvis spillet har startet.</p><button className="btn teal" onClick={switchRoom}>Til påmelding</button></div>;

  let buzzerClass = "buzzer";
  let buzzerLabel = "BUZZ";
  if (!connected || publicState?.paused) {
    buzzerClass += " locked";
    buzzerLabel = publicState?.paused ? "PAUSE" : "KOBLER TIL…";
  } else if (iAmFirst) {
    buzzerClass += " first";
    buzzerLabel = "DERES TUR!";
  } else if (iAmLocked || (iBuzzed && !iAmFirst) || phase !== "buzzing") {
    buzzerClass += " locked";
    if (iAmLocked) buzzerLabel = "UTELÅST";
    else if (iBuzzed) buzzerLabel = "SVART";
    else buzzerLabel = "VENT";
  }

  return (
    <div className="screen">
      <PauseOverlay paused={!!publicState?.paused}/>
      {!connected && <div role="status" className="error-banner">Mistet forbindelsen. Kobler til igjen…</div>}
      {publicState?.paused && <div role="status" className="error-banner">Spillet er satt på pause. Venter på at verten fortsetter spillet.</div>}
      {lastError && <div role="alert" className="error-banner">{lastError}</div>}
      {publicState?.practice&&<div className="bank-notice">TESTMODUS · eget rom · ingen poeng i hovedspillet</div>}
      {publicState?.isTestRoom && testControllers?.length>0 && <label className="field">Styr testlag<select value={teamId} onChange={e=>{const session=testControllers.find((s:any)=>s.teamId===e.target.value);if(session)send({type:"team:resume",roomCode:session.roomCode,teamId:session.teamId,sessionToken:session.sessionToken});}}>{testControllers.map((s:any)=><option key={s.teamId} value={s.teamId}>{s.teamName}</option>)}</select></label>}
      <div style={{ width: "100%", maxWidth: 480, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="team-controller-identity">
          <div style={{ fontSize: "0.75rem", opacity: 0.6 }}>ROM {roomCode}</div>
          <h2 style={{ color: me?.color }}>{me?.name}</h2>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "0.7rem", opacity: 0.6 }}>{inPlayoff && !me?.qualifiedForFinal ? "KVALIFISERING · TOTALT" : isFinalist && publicState.finalState.targetCorrect ? "RIKTIGE I FINALEN" : "POENG"}</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: "1.8rem", color: "var(--yellow)" }}>
            {(inPlayoff && !me?.qualifiedForFinal ? ((publicState.playoffState.scores[teamId]??0)+(publicState.playoffState.headStarts?.[teamId]??0)) : isFinalist ? publicState.finalState.scores[teamId] : me?.score) ?? 0}
          </div>
        </div>
      </div>

      {isFinalist && publicState.finalState.targetCorrect && <div className="phone-final-progress"><FinalMarkers score={publicState.finalState.scores[teamId]??0} target={publicState.finalState.targetCorrect}/><strong>{publicState.finalState.suddenDeath ? "Omspill – neste ledelse avgjør" : `${Math.max(0,publicState.finalState.targetCorrect-(publicState.finalState.scores[teamId]??0))} riktige igjen til seier`}</strong></div>}
      <ScreenControls/>
      {!publicState?.practice&&!publicState?.isTestRoom && <button className="btn ghost" onClick={()=>{if(window.confirm("Bytte rom? Be verten om laglenke hvis du vil tilbake."))switchRoom();}}>Bytt rom</button>}
      {inPlayoff && <PlayoffSummary state={publicState}/>}
      {publicState?.practice&&publicState.phase==="ended"?<div className="qualified-card"><strong>KATEGORITESTEN ER FERDIG</strong><span>Hovedspillet er uendret.</span></div>:publicState?.phase === "ended" ? <div className="qualified-card"><strong>{publicState.finalState.winnerIds.includes(teamId) ? "🏆 GRATULERER!" : "SPILLET ER FERDIG"}</strong><span>{publicState.finalState.winnerIds.map((id:string)=>publicState.teams.find((t:any)=>t.id===id)?.name).join(" og ")} vant.</span></div> : inFinal && !isFinalist ? <div className="qualified-card"><strong>FINALE</strong><span>Følg finalen på TV.</span></div> : inPlayoff && !isContender && !qualified ? <div className="qualified-card"><strong>{publicState.playoffState?.safeTeamIds?.includes(teamId)?"KLAR FOR DUELLEN":"UTE AV KVALIFISERINGEN"}</strong><span>Følg kampen om andreplassen på TV.</span></div> : qualified ? <div className="qualified-card"><strong>FINALIST</strong><span>Finaleplassen er sikret. Følg kampen mellom de andre lagene.</span></div> : publicState?.activeQuestionPublic?.mode === "sorting" && phase === "buzzing" ? (
        <SortingAnswerPanel key={`${teamId}:${publicState.activeQuestionPublic.id}`} items={publicState.activeQuestionPublic.choices??[]} prompt={publicState.activeQuestionPublic.prompt} storageKey={`trivia-sort:${roomCode}:${teamId}:${publicState.activeQuestionPublic.id}`} clock={publicState.questionClock} disabled={!connected||publicState.paused} submitted={!!friendSubmitted} onSubmit={answer=>send({type:"team:submit_friend_answer",roomCode,teamId,answer})}/>
      ) : publicState?.activeQuestionPublic?.mode === "closest" && phase === "buzzing" ? (
        <NumericAnswerPanel key={publicState.activeQuestionPublic.id} disabled={!connected || publicState.paused} submitted={!!friendSubmitted} onSubmit={answer=>send({type:"team:submit_friend_answer",roomCode,teamId,answer})}/>
      ) : isFriendRound && phase === "buzzing" ? (
        <div className="friend-answer-panel">
          <h3>Velg svar</h3>
          {publicState.activeQuestionPublic.choices?.map((choice: string) => <button className="btn ghost" key={choice} disabled={friendSubmitted || !connected || publicState.paused} onClick={() => send({ type: "team:submit_friend_answer", roomCode, teamId, answer: choice })}>{choice}</button>)}
          {friendSubmitted && <p>Svaret er låst. Venter på avsløringen…</p>}
        </div>
      ) : (
        <>
          {phase === "route_choice" ? <div className="qualified-card"><strong>NESTE RUTE VELGES</strong><span>Verten velger neste rute. Følg med på TV.</span></div> : <div className="buzzer-wrap">
            <button
              className={buzzerClass}
              disabled={!canBuzz}
              onClick={() => send({ type: "team:buzz", roomCode, teamId })}
            >
              {buzzerLabel}
            </button>
          </div>}
        </>
      )}

      {isMovieGuess(publicState?.activeQuestionPublic?.category)&&<p>Bildetrinn {publicState.imageRevealStage+1}/4 · {publicState.activeQuestionPublic.points} poeng{iAmLocked?" · Ny sjanse ved neste avsløring":""}</p>}
      <div style={{ opacity: 0.55, fontSize: "0.8rem", marginTop: 16, textTransform: "uppercase", letterSpacing: "0.06em" }}>
        {publicState?.paused ? "Spillet er satt på pause" : phaseLabel(phase)}
      </div>
      {publicState?.phase === "ended" && publicState.statistics?.teams.find((row:any)=>row.teamId===teamId) && <div className="card"><h3>Lagets kveld</h3>{publicState.statistics.teams.filter((row:any)=>row.teamId===teamId).map((row:any)=><p key={row.teamId}>{row.correct} riktige · {row.wrong} feil<br/>Snitt buzz: {buzzTime(row.averageBuzzMs)}<br/>Raskest: {buzzTime(row.fastestBuzzMs)} · tregest: {buzzTime(row.slowestBuzzMs)}</p>)}</div>}
      {me && !qualified && !inPlayoff && !inFinal && <div className="final-progress"><div><span>Veien til finalen</span><b>{Math.max(0, publicState.targetScore - me.score).toLocaleString()} poeng igjen</b></div><progress value={Math.max(0,me.score)} max={publicState.targetScore} /></div>}
    </div>
  );
}

function phaseLabel(phase: string | undefined) {
  switch (phase) {
    case "ready":
      return "Finalespørsmålet er klart";
    case "resolved":
      return "Venter på neste finalespørsmål";
    case "qualification":
      return "Verten avgjør finaleplassen";
    case "lobby":
      return "Venter på at verten skal starte";
    case "map":
      return "Gjør dere klare — neste spørsmål kommer";
    case "reading":
      return "Verten leser spørsmålet";
    case "buzzing":
      return "Buzzerne er åpne!";
    case "dead_question":
      return "Spørsmålet er avsluttet. Venter på verten.";
    case "adjudicating":
      return "Verten vurderer svaret";
    case "route_choice":
      return "Neste rute velges";
    case "final":
      return "Finale!";
    case "ended":
      return "Spillet er ferdig";
    default:
      return "";
  }
}
