import StartingScoreControl from "../components/StartingScoreControl";
import StatisticsPanel from "../components/StatisticsPanel";
import LobbySettings from "../components/LobbySettings";
import PlayoffSummary from "../components/PlayoffSummary";
import HostFocus from "../components/HostFocus";
import HostQuestion from "../components/HostQuestion";
import HostRouteChoice from "../components/HostRouteChoice";
import ScreenControls from "../components/ScreenControls";
import { useEffect, useState, useRef } from "react";
import { localTestingHost, testControllerUrl } from "../lib/testControllers";
import { useGameSocket } from "../lib/ws";
import { TierLegend } from "../components/RouteMap";

export default function Host() {
  const practiceView=new URLSearchParams(window.location.search).get("practice")==="1";
  const [practiceCount,setPracticeCount]=useState<1|2>(2);
  const { connected, hostState, roomCode, send, lastError, testControllers, events, teamLink } = useGameSocket("host");
  const pendingController=useRef<Window|null>(null);
  useEffect(()=>{
    if(testControllers.length && pendingController.current){pendingController.current.location.replace(testControllerUrl(testControllers,window.location.origin,practiceView));pendingController.current=null;}
  },[testControllers]);
  useEffect(()=>{if(lastError && pendingController.current){pendingController.current.close();pendingController.current=null;}},[lastError]);
  const [created, setCreated] = useState(false);
  const [editorKey,setEditorKey]=useState(()=>sessionStorage.getItem("trivia-bank-key")??"");

  useEffect(() => {
    setCreated(!!roomCode);
  }, [roomCode]);

  if (!created || !hostState) {
    return (
      <div className="screen" style={{ justifyContent: "center" }}>
        <h1 className="brand" style={{ fontSize: "2.2rem" }}>
          Vertspanel
        </h1>
        <p className="brand-sub">{connected ? "Tilkoblet serveren" : "Kobler til…"}</p>
        {lastError && <div className="error-banner">{lastError}</div>}
        <div className="panel">
          <a className="btn ghost" href="/questions">Åpne spørsmålsbanken</a>
          {!practiceView&&<a className="btn teal" href="/host?practice=1" target="trivia-practice-host">Test 1–2 spørsmål per kategori ↗</a>}
          {practiceView&&<><h2>Separat kategoritest</h2><p>Spillbare spørsmål fra den aktive pakken kopieres til et eget rom. Poeng, statistikk, brukte spørsmål og det lagrede hovedspillet påvirkes ikke.</p><label className="field">Spørsmål per kategori<select value={practiceCount} onChange={e=>setPracticeCount(Number(e.target.value) as 1|2)}><option value={1}>1 · rask gjennomgang</option><option value={2}>2 · flere formater</option></select></label></>}

          <label className="field">Redaktørnøkkel<input type="password" value={editorKey} onChange={e=>setEditorKey(e.target.value)} autoComplete="off" placeholder="Fra serverterminalen"/></label>
          {practiceView?<button className="btn teal" disabled={!connected||!editorKey} onClick={()=>{
            pendingController.current=window.open("about:blank","trivia-practice-controller");
            sessionStorage.setItem("trivia-bank-key",editorKey);
            send({type:"host:create_room",adminKey:editorKey,practiceCount});
          }}>Start kategoritest · 4 testlag</button>:<>
          <button className="btn violet" disabled={!connected || !editorKey} onClick={() => {sessionStorage.setItem("trivia-bank-key",editorKey);send({ type: "host:create_room", adminKey:editorKey });}}>
            Opprett nytt øvingsrom
          </button>
          <button className="btn teal" disabled={!connected || !editorKey} onClick={()=>{sessionStorage.setItem("trivia-bank-key",editorKey);send({type:"host:create_room",adminKey:editorKey,eventMode:true});}}>Start spillkveld · automatisk lagring</button>
          <p>Øving starter på nytt ved serverstart. Spillkvelder lagres og kan gjenopprettes.</p>
         <button className="btn ghost" disabled={!connected || !editorKey} onClick={()=>send({type:"host:list_events",adminKey:editorKey})}>Finn lagrede spillkvelder</button>
         {events?.length===0 && <p>Ingen lagrede spillkvelder funnet.</p>}
          {(events??[]).map(event=><div className="card" key={event.roomCode}><b>{event.roomCode} · {event.phase}</b><p>{event.teams.join(" · ") || "Ingen lag ennå"}</p><button className="btn teal" disabled={!connected} onClick={()=>send({type:"host:recover_event",adminKey:editorKey,roomCode:event.roomCode})}>Gjenopprett i pause</button></div>)}
         {localTestingHost(window.location.hostname) && <button className="btn ghost" disabled={!connected||!editorKey} onClick={()=>{
            pendingController.current=window.open("about:blank","trivia-test-controller");
            sessionStorage.setItem("trivia-bank-key",editorKey);
            send({type:"host:create_room",adminKey:editorKey,testMode:true});
          }}>Opprett testrom · 4 lag + kontroller</button>}
          </>}
        </div>
      </div>
    );
  }

  return <AdminPanel state={hostState} roomCode={roomCode!} send={send} connected={connected} lastError={lastError} testControllers={testControllers} teamLink={teamLink}/>;
}

function AdminPanel({ state, roomCode, send, connected, lastError, testControllers, teamLink }: any) {
  const [dismissedLink,setDismissedLink]=useState<any>(null);
  const link=teamLink?.roomCode===roomCode&&teamLink!==dismissedLink
    ? `${window.location.origin}/join?room=${roomCode}#reconnect=${encodeURIComponent(JSON.stringify(teamLink))}` : null;
  const rc = (type: string, extra: object = {}) => send({ type, roomCode, ...extra });

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        {state.isTestRoom && <div className="card"><b>{state.practice?"Kategoritest · 4 testlag":"Lokalt testrom · 4 lag"}</b><p>Én kontroller kan bytte mellom alle testlagene.</p>{testControllers.length>0&&<a href={testControllerUrl(testControllers,window.location.origin,!!state.practice)} target={state.practice?"trivia-practice-controller":"trivia-test-controller"}>Åpne testkontroller ↗</a>}</div>}
        {state.practice&&<div className="card"><b>Eget testrom · ingen endringer i hovedspillet</b><p>{state.practice.categories.map((c:any)=>`${c.name} (${c.count})`).join(" · ")}</p><a href={`/tv?practice=1&room=${roomCode}`} target="trivia-practice-tv" rel="noreferrer">Åpne test-TV ↗</a><p><a href="/host" target="_blank" rel="noreferrer">Til hovedspillet ↗</a></p></div>}
        {!state.practice&&<a href="/host?practice=1" target="trivia-practice-host">Test kategoriene i eget rom ↗</a>}
        {state.eventMode && <div className="bank-notice">Spillkveld · automatisk lagring aktiv</div>}
        <a href="/questions" target="_blank" rel="noreferrer">Spørsmålsbank ↗</a>
        <ScreenControls/>
        <div>
          <div style={{ fontSize: "0.7rem", opacity: 0.6, textAlign: "center" }}>ROMKODE</div>
          <div className="room-code">{roomCode}</div>
        </div>

        <div className="card team-overview">
          <div className="team-overview__heading"><h3>Lag</h3><span>{state.teams.length}/5</span></div>
          {state.teams.length === 0 && <div className="empty-teams">Venter på lag. Én spiller fra hvert lag blir med via <b>/join</b>.</div>}
          {state.teams.map((t: any) => (
            <div className="team-row" key={t.id} style={{flexWrap:"wrap"}}>
              <span className="team-overview__identity"><span className="team-dot" style={{ background: t.color }} /><span><b>{t.name}</b><small>{t.players?.filter(Boolean).join(" & ")}</small></span>{!t.connected && " ⚠️"}{t.qualifiedForFinal && " 🏆"}</span>
              <span className="team-overview__score">
                <b>{((state.phase==="playoff" ? (state.playoffState?.scores[t.id]??0)+(state.playoffState?.headStarts?.[t.id]??0) : state.finalState?.scores[t.id]) ?? t.score).toLocaleString()}</b>
                <button className="btn ghost" style={{ width: "auto", padding: "2px 8px" }} disabled={(!!state.playoffState&&!state.finalState) || state.phase==="ended" || (!!state.finalState?.targetCorrect && (!state.finalState.finalists.includes(t.id) || !["ready","resolved"].includes(state.finalState.roundPhase)))} onClick={() => rc("host:adjust_score", { teamId: t.id, delta: state.finalState?.targetCorrect ? -1 : -100 })}>
                  -
                </button>
                <button className="btn ghost" style={{ width: "auto", padding: "2px 8px" }} disabled={(!!state.playoffState&&!state.finalState) || state.phase==="ended" || (!!state.finalState?.targetCorrect && (!state.finalState.finalists.includes(t.id) || !["ready","resolved"].includes(state.finalState.roundPhase)))} onClick={() => rc("host:adjust_score", { teamId: t.id, delta: state.finalState?.targetCorrect ? 1 : 100 })}>
                  +
                </button>
              </span>
              {state.phase === "lobby" && <StartingScoreControl team={t} disabled={!connected} onSave={score=>rc("host:set_starting_score",{teamId:t.id,score})}/>}
              {!state.practice && <button className="btn ghost" disabled={!connected} onClick={()=>{setDismissedLink(null);rc("host:team_link",{teamId:t.id});}}>Laglenke · koble til igjen</button>}
              {state.canManageTeams && <TeamLobbyControls team={t} disabled={!connected} canRemove={state.phase==="lobby" || (state.teams.length>2&&!t.qualifiedForFinal)} send={send} roomCode={roomCode}/>}
            </div>
          ))}
          {state.canManageTeams && state.teams.length<5 && <AddTeamForm connected={connected} onAdd={(name,players)=>rc("host:add_team",{name,players})}/>}
          {!state.practice && state.phase!=="lobby" && !state.canManageTeams && !state.finalState && !state.playoffState && <small>Sett på pause ved neste rutevalg for å legge til eller fjerne lag.</small>}
          {link && <div className="card"><b>Laglenke: {teamLink.teamName}</b><p>Send kun til dette laget. Lenken beholder poeng og lag-ID.</p><input aria-label="Privat laglenke" readOnly value={link} onFocus={e=>e.target.select()}/><button className="btn teal" onClick={()=>navigator.clipboard?.writeText(link).catch(()=>{})}>Kopier lenke</button><button className="btn ghost" onClick={()=>setDismissedLink(teamLink)}>Lukk</button></div>}
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 10, fontSize: "1rem" }}>Fremdrift</h3>
          <div style={{ fontSize: "0.85rem", opacity: 0.75 }}>
            {state.practice?"Kategoritest":"Etappe"}: {state.practice?`${state.practice.categories.length} kategorier`:state.map.currentStep}
            <br />
            {state.practice?"Kun testpoeng":`Poengmål: ${state.targetScore.toLocaleString()}`}
            <br />
            Spørsmål igjen: {state.questionPoolRemaining} / {state.questionPoolTotal}
          </div>
        </div>

        <TierLegend />
        {!state.practice && ["lobby","route_choice"].includes(state.phase) && <button className="btn ghost" disabled={!connected} onClick={()=>rc("host:regenerate_map")}>Generer resten av kartet på nytt</button>}

        {!state.practice&&<div className="target-control">
          <span>Poengmål for finale</span><strong>{state.targetScore.toLocaleString()}</strong>
          <div><button disabled={!connected || state.targetScore<=1000 || !["lobby","map","route_choice"].includes(state.phase)} onClick={() => rc("host:set_target", { targetScore: state.targetScore - 500 })}>−500</button><button disabled={!connected || state.targetScore>=20000 || !["lobby","map","route_choice"].includes(state.phase)} onClick={() => rc("host:set_target", { targetScore: state.targetScore + 500 })}>+500</button></div>
        </div>}

        <div className="card" style={{ flex: 1 }}>
          <h3 style={{ marginBottom: 10, fontSize: "1rem" }}>Hendelseslogg</h3>
          <ul className="log-list">
            {[...state.eventLog].reverse().map((e: any) => (
              <li key={e.id}>{e.message}</li>
            ))}
          </ul>
        </div>

        {state.canUndo && <button className="btn ghost" disabled={!connected} onClick={()=>rc("host:undo")}>Angre: {state.undoLabel}</button>}
        {state.canReplaceQuestion && <button className="btn ghost" disabled={!connected} onClick={()=>rc("host:replace_question")}>Bytt aktivt spørsmål</button>}
        <button className="btn ghost" onClick={() => rc(state.paused ? "host:resume" : "host:pause")}>
          {state.paused ? "Fortsett spillet" : "Sett på pause"}
        </button>
      </aside>

      <main className="admin-main">
        {!connected && <div role="status" className="error-banner">Mistet forbindelsen. Venter på serveren…</div>}
        {lastError && <div role="alert" className="error-banner">{lastError}</div>}
        <HostFocus state={state} connected={connected} send={send}/>
        {state.phase === "route_choice" && <HostRouteChoice state={state} connected={connected} send={send}/>}
        {((state.phase !== "ended" && state.phase !== "route_choice") || (state.guttaBonus?.active && state.guttaBonusQuestion)) && <HostQuestion state={state}/>}
        {state.phase === "lobby" && <LobbySettings state={state} connected={connected} send={send}/>}
        {state.phase === "ended" && !state.guttaBonus?.active && <StatisticsPanel statistics={state.statistics} teams={state.teams}/> }

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ textTransform: "uppercase", letterSpacing: "0.04em" }}>
            {state.practice?"Teststatus":"Fase"}: <span style={{ color: "var(--teal)" }}>{state.practice?(state.phase==="ended"?"Ferdig":"Spørsmålsrunde"):state.phase}</span>
          </h2>
          {state.paused && <span className="chip" style={{ background: "var(--coral)" }}>PAUSE</span>}
        </div>

        {state.guttaBonus?.active ? <section className="card"><h2>Gutta-bonus · {Math.min(state.guttaBonus.currentIndex+1,state.guttaBonus.total)} / {state.guttaBonus.total}</h2><p>{state.guttaBonusQuestion ? "Rop ut svarene. Ingen buzzere, tidtaking eller poeng – bare for moro skyld." : "Alle de ubrukte Gutta-spørsmålene er gjennomgått. Bruk knappene over for å vise vinneren eller statistikken igjen."}</p></section> : state.practice ? <PracticePanel state={state} roomCode={roomCode} send={send}/> : state.phase === "qualification" ? <QualificationPanel state={state} roomCode={roomCode} send={send}/> : state.finalState ? (
          <FinalPanel state={state} roomCode={roomCode} send={send} />
        ) : state.phase === "playoff" ? <section className="card"><PlayoffSummary state={state}/><p>Alle spørsmål teller ett riktig svar. Feil gir null.</p></section> : (
          <>
            {state.phase === "adjudicating" && (
              <div className="card">
                <h3 style={{ marginBottom: 10, fontSize: "1rem" }}>Buzzerrekkefølge</h3>
                {state.buzzOrder.map((b: any, i: number) => {
                  const team = state.teams.find((t: any) => t.id === b.teamId);
                  const isCurrent = b.teamId === state.currentResponderId;
                  const isLocked = state.lockedOutTeamIds.includes(b.teamId);
                  return (
                    <div key={b.teamId} className="team-row">
                      <span>
                        <span className="team-dot" style={{ background: team?.color }} />
                        {i + 1}. {team?.name} {isLocked && "(utelåst)"}
                      </span>
                      {isCurrent && <strong>Svarer nå</strong>}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function AddTeamForm({connected,onAdd}:{connected:boolean;onAdd:(name:string,players:string[])=>void}) {
  const [open,setOpen]=useState(false),[name,setName]=useState(""),[one,setOne]=useState(""),[two,setTwo]=useState("");
  if(!open)return <button className="btn teal" disabled={!connected} onClick={()=>setOpen(true)}>Legg til lag</button>;
  return <form onSubmit={e=>{e.preventDefault();if(name.trim()&&one.trim()&&two.trim()){onAdd(name.trim(),[one.trim(),two.trim()]);setName("");setOne("");setTwo("");setOpen(false);}}}><label className="field">Lagnavn<input required maxLength={24} value={name} onChange={e=>setName(e.target.value)}/></label><label className="field">Spiller 1<input required maxLength={24} value={one} onChange={e=>setOne(e.target.value)}/></label><label className="field">Spiller 2<input required maxLength={24} value={two} onChange={e=>setTwo(e.target.value)}/></label><button className="btn teal" disabled={!connected}>Opprett lag og laglenke</button><button className="btn ghost" type="button" onClick={()=>setOpen(false)}>Avbryt</button></form>;
}

function TeamLobbyControls({team,disabled,canRemove,send,roomCode}:any) {
  const [editing,setEditing]=useState(false);
  const [name,setName]=useState(team.name);
  const [players,setPlayers]=useState<string[]>(team.players);
  return <div style={{flexBasis:"100%",display:"flex",gap:6,flexWrap:"wrap"}}>{editing?<><label>Lagnavn<input maxLength={24} value={name} onChange={e=>setName(e.target.value)}/></label>{[0,1].map(index=><label key={index}>Spiller {index+1}<input maxLength={24} value={players[index]??""} onChange={e=>setPlayers(values=>[0,1].map(i=>i===index?e.target.value:values[i]))}/></label>)}<button disabled={disabled||!name.trim()||players.length!==2||players.some(p=>!p.trim())} onClick={()=>{send({type:"host:update_team",roomCode,teamId:team.id,name:name.trim(),players:players.map(p=>p.trim())});setEditing(false);}}>Lagre</button><button onClick={()=>setEditing(false)}>Avbryt</button></>:<><button disabled={disabled} onClick={()=>{setName(team.name);setPlayers(team.players);setEditing(true);}}>Rediger lag</button><button disabled={disabled||!canRemove} onClick={()=>{if(window.confirm(`Fjerne ${team.name} og lagets poeng? Dette kan ikke angres.`))send({type:"host:remove_team",roomCode,teamId:team.id});}}>Fjern lag</button></>}</div>;
}

function QualificationPanel({state,roomCode,send}: any) {
  const [selected,setSelected]=useState<string[]>(state.teams.filter((t:any)=>t.qualifiedForFinal).map((t:any)=>t.id));
  if(state.qualificationPurpose === "first") return <section className="card"><h2>Omspill om første finaleplass</h2><p>Lagene står likt i hovedrunden. Gjennomfør et muntlig omspill, og velg vinneren. De øvrige lagene starter deretter kvalifiseringen med null riktige og et eventuelt forsprang fra hovedrunden.</p>{state.teams.filter((t:any)=>state.finalCandidateIds.includes(t.id)).map((t:any)=><button className="btn teal" key={t.id} disabled={state.paused} onClick={()=>send({type:"host:select_first_qualifier",roomCode,teamId:t.id})}>Velg {t.name} som første finalist</button>)}</section>;
  if(state.qualificationPurpose === "elimination") return <EliminationSelection state={state} send={send} roomCode={roomCode}/>;
  return <section className="card">{state.playoffState&&<PlayoffSummary state={state}/>}<h2>Avgjør finaleplassen</h2><p>Det er likt i kvalifiseringen og ingen flere spørsmål tilgjengelig. Gjennomfør et muntlig omspill mellom de delte lederne, og velg finalistene. Allerede kvalifiserte lag beholder plassen.</p>{state.teams.filter((t:any)=>state.finalCandidateIds.includes(t.id)).map((t:any)=><label key={t.id} style={{display:"block",padding:12}}><input type="checkbox" checked={selected.includes(t.id)} disabled={t.qualifiedForFinal || state.paused} onChange={e=>setSelected(ids=>e.target.checked?[...ids,t.id]:ids.filter(id=>id!==t.id))}/> {t.name} · {state.playoffState ? (state.playoffState.scores[t.id]??0)+(state.playoffState.headStarts?.[t.id]??0) : t.score} poeng</label>)}<button className="btn teal" disabled={state.paused || selected.length!==2} onClick={()=>send({type:"host:select_finalists",roomCode,teamIds:selected})}>Start finalen med valgte lag</button></section>;
}

function FinalPanel({ state, roomCode, send }: any) {
  const final=state.finalState;
  const teamName=(id:string)=>state.teams.find((t:any)=>t.id===id)?.name??"Ukjent lag";
  if(state.phase==="ended") return <section className="card"><h2>🏆 {final.winnerIds.length>1?"Delt seier":"Vinner"}: {final.winnerIds.map(teamName).join(" og ")}</h2>{final.finalists.map((id:string)=><p key={id}>{teamName(id)}: <b>{final.scores[id]} {final.targetCorrect ? "riktige" : "finale-poeng"}</b></p>)}{final.resultNote&&<p>{final.resultNote}</p>}</section>;
  if(final.targetCorrect) return <section className="card"><h2>🏆 {final.suddenDeath?"Omspill":"Finale · først til fem riktige"}</h2><p>Spørsmål {final.currentIndex+1} · T1/T2. Riktig svar fyller én markør. Feil svar gir ingen minus, men laget låses ute fra spørsmålet. I private svarrunder kan begge få riktig. Når begge når fem samtidig, fortsetter finalen til ett lag leder.</p><div className="control-row">{final.finalists.map((id:string)=><strong key={id}>{teamName(id)}: {final.scores[id]} riktige · {Math.max(0,final.targetCorrect-final.scores[id])} igjen</strong>)}</div>{final.resultNote&&<p role="status">{final.resultNote}</p>}<p>Lagpanelets +/− justerer ett riktig svar mellom spørsmålene.</p></section>;
  return <section className="card"><h2>🏆 {final.suddenDeath?"Omspill":"Finale"}</h2><p>{final.finalists.map(teamName).join(" mot ")} · Spørsmål {final.currentIndex+1} av {final.questionIds.length}</p><p>Fem spørsmål fra T1/T2 trekkes automatisk; omspill bruker også bare T1/T2. Separate finale-poeng. Riktig buzzer-svar gir spørsmålets verdi; feil trekker samme verdi. Privat flervalg gir poeng til alle riktige; nærmest gir poeng til alle like nærmeste. Ingen minus i disse formatene. Ved uavgjort trekkes nye omspillsspørsmål så lenge banken har flere.</p>
    <div className="control-row">{final.finalists.map((id:string)=><strong key={id}>{teamName(id)}: {final.scores[id]}</strong>)}</div>

  </section>;
}

function EliminationSelection({state,send,roomCode}:any) {
  const safe:string[]=state.playoffState?.safeTeamIds??[];
  const [selected,setSelected]=useState<string[]>(safe);
  return <section className="card"><PlayoffSummary state={state}/><h2>Avgjør duellplassene</h2><p>Ingen nye spørsmål tilgjengelig. Gjennomfør et muntlig omspill mellom lagene som står likt. Lag som allerede er videre beholder plassen.</p>{state.teams.filter((t:any)=>state.finalCandidateIds.includes(t.id)).map((t:any)=><label key={t.id} style={{display:"block",padding:12}}><input type="checkbox" checked={selected.includes(t.id)} disabled={state.paused||safe.includes(t.id)} onChange={e=>setSelected(ids=>e.target.checked?[...ids,t.id]:ids.filter(id=>id!==t.id))}/>{t.name}{safe.includes(t.id)?" · allerede videre":""}</label>)}<button className="btn teal" disabled={state.paused||selected.length!==2} onClick={()=>send({type:"host:select_duelists",roomCode,teamIds:selected})}>Start tre spørsmål · duell</button></section>;
}

function PracticePanel({state,roomCode,send}:any) {
  const round=state.finalState;
  return <section className="card"><h2>{state.phase==="ended"?"Kategoritesten er ferdig":"Kategoritest"}</h2><p>{state.phase==="ended"?round.questionIds.length:round.currentIndex+1} av {round.questionIds.length} spørsmål · Bare testpoeng og teststatistikk.</p>
    {state.phase==="ended"&&<a className="btn teal" href="/host?practice=1" onClick={()=>sessionStorage.removeItem("trivia-practice-host-session")}>Ny kategoritest</a>}
  </section>;
}
