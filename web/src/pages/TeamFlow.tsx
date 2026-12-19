import { useEffect, useState } from "react";
import { useGameSocket } from "../lib/ws";
import {roomFromQuery} from "../lib/joinLink";
import TeamPhotoEditor from "../components/TeamPhotoEditor";
import TeamController from "../components/TeamController";

export default function TeamFlow() {
  const { connected, publicState, lastError, roomCode, teamId, send, testControllers } = useGameSocket("team");
  const [roomInput, setRoomInput] = useState(()=>roomFromQuery(window.location.search));
  const [teamName, setTeamName] = useState("");
  const [playerOne, setPlayerOne] = useState("");
  const [playerTwo, setPlayerTwo] = useState("");
  const [teamPhoto, setTeamPhoto] = useState<string | undefined>();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    setJoined(!!teamId);
  }, [teamId]);

  if (!joined) {
    return (
      <div className="screen" style={{ justifyContent: "center" }}>
        <h1 className="brand" style={{ fontSize: "2.2rem" }}>
          Bli med i spillet
        </h1>
        <p className="brand-sub">{connected ? "Tilkoblet serveren" : "Kobler til…"}</p>
        <div className="panel">
          {lastError && <div className="error-banner">{lastError}</div>}
          <div className="field">
            <label>Romkode</label>
            <input
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
              placeholder="ABCDE"
              maxLength={6}
              autoCapitalize="characters"
            />
          </div>
          <div className="field"><label>Lagets navn <small>{teamName.length}/24 tegn</small></label><input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Quizkameratene" maxLength={24} /></div>
          <div className="player-fields">
            <div className="field"><label>Spiller 1 <small>{playerOne.length}/24</small></label><input value={playerOne} onChange={(e) => setPlayerOne(e.target.value)} placeholder="Navn" maxLength={24} /></div>
            <div className="field"><label>Spiller 2 <small>{playerTwo.length}/24</small></label><input value={playerTwo} onChange={(e) => setPlayerTwo(e.target.value)} placeholder="Navn" maxLength={24} /></div>
          </div>
          <TeamPhotoEditor onChange={setTeamPhoto} onBusyChange={setPhotoBusy}/>
          <button className="btn teal" disabled={!connected || photoBusy || !roomInput.trim() || !teamName.trim() || !playerOne.trim() || !playerTwo.trim()} onClick={() => send({ type: "team:join", roomCode: roomInput.trim(), teamName: teamName.trim(), players: [playerOne.trim(), playerTwo.trim()], photoDataUrl: teamPhoto })}>
            Opprett lag og bli med
          </button>
        </div>
      </div>
    );
  }

  return <TeamController roomCode={roomCode!} teamId={teamId!} publicState={publicState} send={send} connected={connected} lastError={lastError} testControllers={testControllers} />;
}
