import React from "react";
import type {GameStats, Team} from "../types";
import {buzzTime, StatisticsHighlights} from "./StatisticsPanel";

export default function StatisticsScreen({statistics,teams}:{statistics:GameStats;teams:Team[]}) {
  return <section className="tv-statistics" aria-label="Kveldens statistikk">
    <header><h1>Kvelden i tall</h1><p>{statistics.completedQuestions} avsluttede spørsmål · {statistics.skippedQuestions} hoppet over</p></header>
    <StatisticsHighlights statistics={statistics} teams={teams}/>
    <div className="tv-statistics__table"><table><thead><tr><th>Lag</th><th>Riktige</th><th>Feil</th><th>Treff</th><th>Snitt buzz</th><th>Raskest</th><th>Tregest</th></tr></thead><tbody>{statistics.teams.map(row=><tr key={row.teamId}><th scope="row">{teams.find(team=>team.id===row.teamId)?.name??row.teamId}</th><td>{row.correct}</td><td>{row.wrong}</td><td>{row.accuracy===null?"–":`${Math.round(row.accuracy*100)} %`}</td><td>{buzzTime(row.averageBuzzMs)}</td><td>{buzzTime(row.fastestBuzzMs)}</td><td>{buzzTime(row.slowestBuzzMs)}</td></tr>)}</tbody></table></div>
    <footer><span>Høyest treff: <b>{statistics.easiestCategory?.category??"For få vurderte svar"}</b></span><span>Lavest treff: <b>{statistics.hardestCategory?.category??"For få vurderte svar"}</b></span><small>Buzztid fra svar åpnes · kategorier rangeres fra tre vurderte svar</small></footer>
  </section>;
}
