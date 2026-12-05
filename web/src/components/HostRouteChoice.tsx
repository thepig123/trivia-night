import React from "react";
import type {ClientMessage, HostGameState} from "../types";
import RouteMap from "./RouteMap";

export default function HostRouteChoice({state,connected,send}:{state:HostGameState;connected:boolean;send:(message:ClientMessage)=>void}) {
  return <section className="card host-route-choice" aria-label="Velg neste rute">
    <h2>Velg neste rute</h2>
    <p>Velg en av de lysende kategoriene. Lagene følger kartet på TV.</p>
    <RouteMap map={state.map} legalNodeIds={state.legalNextNodeIds} interactive={connected && !state.paused} onChoose={nodeId=>send({type:"host:choose_route",roomCode:state.roomCode,nodeId})}/>
  </section>;
}
