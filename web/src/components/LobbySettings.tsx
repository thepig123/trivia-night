import React, {useEffect, useState} from "react";
import type {ClientMessage, HostGameState} from "../types";
export default function LobbySettings({state,send,connected}:{state:HostGameState;send:(message:ClientMessage)=>void;connected:boolean}) {
  const [title,setTitle]=useState(state.lobby.title),[joinUrl,setJoinUrl]=useState(state.lobby.joinUrl);
  useEffect(()=>{setTitle(state.lobby.title);setJoinUrl(state.lobby.joinUrl);},[state.lobby.title,state.lobby.joinUrl]);
  return <section className="card"><h2>Velkomstskjerm og QR</h2><form className="lobby-settings" onSubmit={e=>{e.preventDefault();send({type:"host:configure_lobby",roomCode:state.roomCode,title,joinUrl:joinUrl.trim(),musicUrl:""});}}>
    <label className="field">Overskrift<input value={title} maxLength={80} required disabled={state.phase!=="lobby"} onChange={e=>setTitle(e.target.value)}/></label>
    <label className="field">Deltakeradresse · Vercel eller lokalnett<input type="url" value={joinUrl} placeholder="https://ditt-navn.vercel.app" disabled={state.phase!=="lobby"} onChange={e=>setJoinUrl(e.target.value)}/></label><small>QR fyller inn romkoden. La feltet stå tomt for samme nettside som TV-en; localhost kan ikke brukes fra telefonene.</small>
    <button className="btn teal" disabled={!connected||state.phase!=="lobby"}>Lagre velkomstskjerm</button>
  </form></section>;
}
