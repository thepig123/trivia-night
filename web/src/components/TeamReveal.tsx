import React, {useState} from "react";

const teams = [
  {players: ["Mathias", "Rune"], color: "#d8a94d"},
  {players: ["Jøran", "Patrick"], color: "#8dc9b1"},
  {players: ["Aleks", "Lasse"], color: "#bb9ed6"},
  {players: ["Stian", "Gunleiv"], color: "#8fbedf"},
];

export default function TeamReveal() {
  const [revealed, setRevealed] = useState(false);
  return <section className={`team-reveal${revealed ? " team-reveal--open" : ""}`} aria-label="Kveldens lag">
    <header><div><small>HVEM SKAL KJEMPE SAMMEN?</small><h2>Kveldens lag</h2></div>
      <button type="button" className={`btn ${revealed ? "ghost" : "teal"}`} aria-expanded={revealed} aria-controls="welcome-team-pairings" onClick={()=>setRevealed(value=>!value)}>{revealed ? "Skjul lagene" : "Avslør lagene"}</button>
    </header>
    {revealed ? <div id="welcome-team-pairings" className="team-reveal__grid" aria-live="polite">
      {teams.map(({players, color}, index)=><article key={players.join("-")} style={{borderColor: color, animationDelay: `${index * 160}ms`}}><span style={{color}}>LAG {index+1}</span><h3>{players[0]} <span>&amp;</span> {players[1]}</h3></article>)}
    </div> : <p>Fire lag. Én vinnerduo. Klar for å se hvem du er på lag med?</p>}
  </section>;
}
