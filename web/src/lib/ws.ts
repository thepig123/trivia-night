import { parseTestControllers } from "./testControllers";
import { sessionKeys } from "./sessionKeys";
import { roomFromQuery } from "./joinLink";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, HostGameState, PublicGameState, ServerMessage, TestControllerSession, SavedEventSummary } from "../types";

// Follow the browser's hostname so phones on the LAN reach the host laptop.
// Set VITE_WS_URL in web/.env when the backend uses a different host or port.
const WS_URL = import.meta.env.VITE_WS_URL ?? `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.hostname}:8080`;

export interface UseGameSocket {
  events: SavedEventSummary[] | null;
  connected: boolean;
  testControllers: TestControllerSession[];
  teamLink: TestControllerSession | null;
  publicState: PublicGameState | null;
  hostState: HostGameState | null;
  lastError: string | null;
  roomCode: string | null;
  teamId: string | null;
  send: (msg: ClientMessage) => void;
}

type ClientRole = "host" | "team" | "tv";

export function useGameSocket(role: ClientRole): UseGameSocket {
  const practice=new URLSearchParams(window.location.search).get("practice")==="1";
  const keys=sessionKeys(practice);
  const hostStorage=practice?sessionStorage:localStorage;
  const [teamLink,setTeamLink]=useState<TestControllerSession | null>(null);
  const [events,setEvents] = useState<SavedEventSummary[] | null>(null);
  const [testControllers,setTestControllers]=useState<TestControllerSession[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [publicState, setPublicState] = useState<PublicGameState | null>(null);
  const [hostState, setHostState] = useState<HostGameState | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: number | undefined;
    const requestedRoom=roomFromQuery(window.location.search);
    // Tests retain tab-scoped sessions; real phones keep sessions across restarts.
    let teamStorage: Storage=practice ? sessionStorage : localStorage;
    let currentSession: ReturnType<typeof readSession> = null;
    function saveTeam(session: {roomCode:string;teamId:string;sessionToken:string}) {
      currentSession=session;
      teamStorage.setItem(keys.team,JSON.stringify(session));
      teamStorage.setItem(`${keys.team}:${session.roomCode}`,JSON.stringify(session));
    }
    try {
        const fragment=new URLSearchParams(window.location.hash.slice(1)).get("test");
        if(role === "team" && fragment) {
          const sessions=parseTestControllers(fragment);
          sessionStorage.setItem(keys.controllers,JSON.stringify(sessions));
          teamStorage=sessionStorage;
          saveTeam(sessions[0]);
          window.history.replaceState(null,"",window.location.pathname+window.location.search);
        }
        const reconnect=new URLSearchParams(window.location.hash.slice(1)).get("reconnect");
        if(role==="team" && reconnect) {
          const session=JSON.parse(reconnect) as TestControllerSession;
          if(!/^[A-Z0-9]{5}$/.test(session.roomCode)||!/^[A-Za-z0-9_-]{8}$/.test(session.teamId)||!/^[A-Za-z0-9_-]{32}$/.test(session.sessionToken)) throw new Error("Ugyldig laglenke");
          sessionStorage.removeItem(keys.controllers);
          teamStorage=practice?sessionStorage:localStorage;
          saveTeam(session);
          window.history.replaceState(null,"",window.location.pathname+window.location.search);
        }
        const stored=sessionStorage.getItem(keys.controllers);
        if(stored) {setTestControllers(parseTestControllers(stored)); if(role==="team")teamStorage=sessionStorage;}
        if(role==="team" && !currentSession) {
          const old=readSession(sessionStorage,keys.team);
          const latest=readSession(teamStorage,keys.team);
          const matching=requestedRoom?readSession(teamStorage,`${keys.team}:${requestedRoom}`):null;
          const saved=matching ?? [old,latest].find(s=>s && (!requestedRoom || s.roomCode===requestedRoom)) ?? null;
          if(saved?.teamId) {
            saveTeam({roomCode:saved.roomCode,teamId:saved.teamId,sessionToken:saved.sessionToken});
            if(teamStorage!==sessionStorage)sessionStorage.removeItem(keys.team);
          }
        }
    } catch {sessionStorage.removeItem(keys.controllers);}

    function connect() {
      const socket = new WebSocket(WS_URL);
      wsRef.current = socket;

      socket.onopen = () => {
        if (cancelled || wsRef.current !== socket) return;
        setConnected(true);
        setLastError(null);
        if (role === "tv") {
          const requested=practice?new URLSearchParams(window.location.search).get("room"):null;
          const roomCode=requested&&/^[A-Z0-9]{5}$/.test(requested)?requested:sessionStorage.getItem(keys.tv);
          const hello:ClientMessage|null=roomCode?{type:"tv:hello",roomCode}:null;
          if (hello) socket.send(JSON.stringify(hello));
        } else if (role === "host") {
          const saved = readSession(hostStorage, keys.host);
          if (saved) socket.send(JSON.stringify({ type: "host:resume_room", ...saved } satisfies ClientMessage));
        } else if (role === "team") {
          const saved = currentSession;
          if (saved?.teamId) {
            socket.send(
              JSON.stringify({
                type: "team:resume",
                roomCode: saved.roomCode,
                teamId: saved.teamId,
                sessionToken: saved.sessionToken,
              } satisfies ClientMessage),
            );
          }
        }
      };
      socket.onclose = () => {
        if (cancelled || wsRef.current !== socket) return;
        setConnected(false);
        reconnectTimer = window.setTimeout(connect, 1500);
      };
      socket.onerror = () => socket.close();
      socket.onmessage = (event) => {
        if (cancelled || wsRef.current !== socket) return;
        const msg: ServerMessage = JSON.parse(event.data);
        switch (msg.type) {
          case "host:team_link":
            if(role==="host")setTeamLink(msg.session); break;
          case "host:events":
            setEvents(msg.events); break;
          case "room:created":
            setTestControllers(msg.testControllers ?? []);
            if(msg.testControllers)sessionStorage.setItem(keys.controllers,JSON.stringify(msg.testControllers));
            else sessionStorage.removeItem(keys.controllers);
            setRoomCode(msg.roomCode);
            hostStorage.setItem(keys.host, JSON.stringify({ roomCode: msg.roomCode, sessionToken: msg.sessionToken }));
            break;
          case "team:joined":
            setRoomCode(msg.roomCode);
            setTeamId(msg.teamId);
            saveTeam({roomCode:msg.roomCode,teamId:msg.teamId,sessionToken:msg.sessionToken});
            break;
          case "state:public":
            if (role === "tv") sessionStorage.setItem(keys.tv, msg.state.roomCode);
            setPublicState(msg.state);
            setRoomCode(msg.state.roomCode);
            break;
          case "state:host":
            setHostState(msg.state);
            setRoomCode(msg.state.roomCode);
            break;
          case "error":
            if(msg.code === "session_expired") {
              if(role === "host")hostStorage.removeItem(keys.host);
              if(role === "team") {
                if(currentSession)teamStorage.removeItem(`${keys.team}:${currentSession.roomCode}`);
                const latest=readSession(teamStorage,keys.team);
                if(latest?.roomCode===currentSession?.roomCode)teamStorage.removeItem(keys.team);
                sessionStorage.removeItem(keys.team);currentSession=null;
              }
              if(role === "tv")sessionStorage.removeItem(keys.tv);
              sessionStorage.removeItem(keys.controllers);setTestControllers([]);
              setHostState(null);setPublicState(null);setRoomCode(null);setTeamId(null);
              setLastError(msg.message);
            } else setLastError(msg.message);
            break;
        }
      };
    }

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [role, practice]);

  const send = useCallback((msg: ClientMessage) => {
    if(wsRef.current?.readyState !== WebSocket.OPEN){setLastError("Ingen forbindelse til serveren. Vent på tilkobling.");return;}
    setLastError(null);
    wsRef.current.send(JSON.stringify(msg));
  }, []);

  return { events, connected, testControllers, teamLink, publicState, hostState, lastError, roomCode, teamId, send };
}

function readSession(storage: Storage, key: string): { roomCode: string; sessionToken: string; teamId?: string } | null {
  try {
    const value = storage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    storage.removeItem(key);
    return null;
  }
}
