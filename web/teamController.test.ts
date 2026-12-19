import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import TeamController from "./src/components/TeamController.js";
import { GameEngine } from "../server/src/gameState.js";
import type { Question } from "../server/src/types.js";
const questions: Question[] = Array.from({length:24}, (_,i) => ({id:`P${i}`, category:"History", tier:"T5", prompt:`Question ${i}`, answer:"A", acceptedAlternatives:[], status:"unused", mode:"buzzer"}));

function routeGame() {
  const game = new GameEngine("PHONE", questions);
  const team = game.addTeam("Alpha");
  game.addTeam("Beta");
  game.activateCurrentNode();
  game.startReading(); game.openBuzzers(); game.registerBuzz(team.id); game.markCorrect(team.id);
  return {game, team};
}
function render(game: GameEngine, teamId: string, connected = true) {
  return renderToStaticMarkup(createElement(TeamController, {
    roomCode: game.roomCode, teamId, publicState: game.toPublicState(),
    connected, lastError: null, testControllers: [], send: () => {},
  }));
}

test("phones show host route selection after undo, pause, resume and disconnection without a map", () => {
  const {game, team} = routeGame();
  const paths=game.toHostState().legalNextNodeIds;
  game.finishRoutePhase();game.undo();
  assert.equal(game.phase,"route_choice");
  for(const connected of [true,false]) {
    const html=render(game,team.id,connected);
    assert.match(html,/Verten velger neste rute/);
    assert.match(html,/Spillet er satt på pause/);
    assert.doesNotMatch(html,/route-map|Velg rute|choose route|DERES TUR!|buzzer-wrap/);
  }
  game.resume();
  for(const other of game.teams) {
    const html=render(game,other.id);
    assert.match(html,/Verten velger neste rute/);
    assert.doesNotMatch(html,/route-map|Velg rute|choose route|DERES TUR!|buzzer-wrap/);
  }
  game.chooseRouteByHost(paths[0]);assert.equal(game.phase,"map");assert.ok(game.activeQuestion);
});

test("ordinary phone gameplay has a buzzer and never a route map",()=>{
  const {game,team}=routeGame();game.chooseRouteByHost(game.toHostState().legalNextNodeIds[0]);
  game.startReading();game.openBuzzers();
  const html=render(game,team.id);
  assert.match(html,/buzzer-wrap/);assert.doesNotMatch(html,/route-map|choose route/);
});

test("pausing an adjudication shows PAUSE instead of the active answering highlight", () => {
  const game = new GameEngine("PAUSE", questions);
  const team = game.addTeam("Alpha");
  game.activateCurrentNode(); game.startReading(); game.openBuzzers(); game.registerBuzz(team.id);
  game.pause();
  const html = render(game, team.id);
  assert.match(html, /PAUSE/);
  assert.doesNotMatch(html, /DERES TUR!/);
  game.resume();
  assert.match(render(game, team.id), /DERES TUR!/);
});

test("closest rounds render a numeric form with no buzzer and lock after submission",()=>{
  const pool=questions.map(q=>({...q,mode:"closest" as const,answer:"100"}));
  const game=new GameEngine("GUESS",pool);const team=game.addTeam("Alpha");game.activateCurrentNode();game.startReading();game.openBuzzers();
  const form=render(game,team.id);assert.match(form,/Deres tall/);assert.match(form,/Lås svaret/);assert.match(form,/Ingen tidsfrist/);assert.doesNotMatch(form,/buzzer-wrap/);
  game.submitFriendAnswer(team.id,"99");const submitted=render(game,team.id);assert.match(submitted,/Svar levert og låst/);assert.match(submitted,/disabled/);
});

import HostFocus from "./src/components/HostFocus.js";
import PackOverview from "./src/components/PackOverview.js";
import {newQuestion} from "./src/lib/bankModel.js";
test("host next-action panel guides reading, opening, adjudication and pause",()=>{
  const game=new GameEngine("FOCUS",questions);const team=game.addTeam("Alpha");game.addTeam("Beta");game.activateCurrentNode();
  const host=()=>renderToStaticMarkup(createElement(HostFocus,{state:game.toHostState(),connected:true,send:()=>{}}));
  assert.match(host(),/Les neste spørsmål/);game.startReading();assert.match(host(),/Åpne svar/);
  game.openBuzzers();game.registerBuzz(team.id);assert.match(host(),/Alpha svarer/);assert.match(host(),/Riktig/);
  game.pause();assert.match(host(),/Fortsett spillet/);
});
test("pack overview renders curated finals and thin-pool warnings",()=>{
  const q={...newQuestion(),id:"A",category:"General",tier:"T2" as const,prompt:"Q",answer:"A",selection:"PICK" as const,readiness:"ready" as const};
  const pack={id:"P",name:"Evening",questionIds:["A"],finalQuestionIds:["A"]};
  const html=renderToStaticMarkup(createElement(PackOverview,{bank:{version:1,revision:1,questions:[q],packs:[pack],activePackId:"P"},pack}));
  assert.match(html,/reservert til finalen/);assert.match(html,/Ingen klare spørsmål til hovedrunden/);assert.match(html,/minst fem/);
});

test("playoff phones show a separate tally, hide the route and make first finalist a spectator",()=>{
  const game=new GameEngine("PHONE",Array.from({length:20},(_,i)=>({...questions[i%questions.length],id:`PLAYPHONE${i}`})));
  const a=game.addTeam("Alpha"),b=game.addTeam("Beta"),c=game.addTeam("Gamma"),d=game.addTeam("Delta");
  a.score=10000;b.score=9000;c.score=100;game.setTargetScore(10000);
  assert.equal(game.phase,"playoff");
  game.startReading();game.openBuzzers();
  const first=render(game,a.id);assert.match(first,/FINALIST/);assert.doesNotMatch(first,/buzzer-wrap|choose route/);
  const contender=render(game,c.id);assert.match(contender,/KVALIFISERING · TOTALT/);assert.match(contender,/Fem spørsmål · to går videre/);assert.doesNotMatch(contender,/route-map|final-progress/);
  assert.equal(game.registerBuzz(c.id),true);game.markCorrect(c.id);
  assert.match(render(game,c.id),/1 riktige/);
  game.playoffState!.contenders=[b.id,c.id];game.playoffState!.suddenDeath=true;
  const eliminated=render(game,d.id);assert.match(eliminated,/UTE AV KVALIFISERINGEN/);assert.doesNotMatch(eliminated,/buzzer-wrap/);
});

test("safe teams sit out cutoff ties and duel phones show the reset scores",()=>{
  const game=new GameEngine("PHONE",questions);
  const a=game.addTeam("Alpha"),b=game.addTeam("Beta"),c=game.addTeam("Gamma"),d=game.addTeam("Delta");
  a.score=10000;game.setTargetScore(10000);
  for(const team of [b,b,b,c,d]){game.startReading();game.openBuzzers();game.registerBuzz(team.id);game.markCorrect(team.id);game.advancePlayoff();}
  assert.match(render(game,b.id),/KLAR FOR DUELLEN/);assert.doesNotMatch(render(game,b.id),/buzzer-wrap/);
  game.startReading();game.openBuzzers();game.registerBuzz(c.id);game.markCorrect(c.id);game.advancePlayoff();
  const duel=render(game,c.id);assert.match(duel,/Duell om andre finaleplass/);assert.match(duel,/av 3/);assert.match(duel,/Begge lag starter på null/);assert.match(duel,/0 riktige/);
  assert.match(render(game,d.id),/UTE AV KVALIFISERINGEN/);
});


import StartingScoreControl from "./src/components/StartingScoreControl.js";
test("negative starting scores render on phones and in the lobby editor",()=>{
  const game=new GameEngine("NEG1",questions),team=game.addTeam("Handicap");game.setStartingScore(team.id,-1000);
  assert.match(render(game,team.id),/-1000/);
  const control=renderToStaticMarkup(createElement(StartingScoreControl,{team,disabled:false,onSave:()=>{}}));
  assert.match(control,/Startpoeng for Handicap/);assert.match(control,/value="-1000"/);assert.match(control,/Sett startpoeng/);
});

import HostRouteChoice from "./src/components/HostRouteChoice.js";
test("host alone has clickable legal paths, disabled during pause and disconnection",()=>{
  const {game}=routeGame();
  const host=(connected=true)=>renderToStaticMarkup(createElement(HostRouteChoice,{state:game.toHostState(),connected,send:()=>{}}));
  assert.match(host(),/Velg neste rute/);assert.match(host(),/choose route/);
  assert.doesNotMatch(host(false),/choose route/);
  game.pause();assert.doesNotMatch(host(),/choose route/);
  game.resume();assert.match(host(),/choose route/);
});

import SortingAnswerPanel,{appendSortingItem} from "./src/components/SortingAnswerPanel.js";
test("sorting phones show tap ordering, undo/reset, a complete-order submit and no buzzer",()=>{
  const pool=questions.map(q=>({...q,mode:"sorting" as const,prompt:"Sorter minst først.\n\nA. A-item\nB. B-item\nC. C-item\nD. D-item",choices:["A-item","B-item","C-item","D-item"],answer:"B → D → A → C\nExplanation"}));
  const game=new GameEngine("ORDER",pool);const team=game.addTeam("Alpha");game.activateCurrentNode();game.startReading();game.openBuzzers();
  const html=render(game,team.id);assert.match(html,/Sorter rekkefølgen/);assert.match(html,/Angre siste/);assert.match(html,/Nullstill/);assert.match(html,/Lever rekkefølgen/);assert.match(html,/30 sekunder igjen/);assert.doesNotMatch(html,/buzzer-wrap/);
  game.submitFriendAnswer(team.id,"BDAC");assert.match(render(game,team.id),/Svar levert og låst/);
  for(const disabled of [false,true]){
    const component=renderToStaticMarkup(createElement(SortingAnswerPanel,{items:pool[0].choices,prompt:pool[0].prompt,storageKey:"test",clock:game.toPublicState().questionClock,disabled,submitted:false,onSubmit:()=>{throw Error("SSR cannot submit");}}));
    assert.match(component,/disabled="">Lever rekkefølgen/);
  }
  let order="";for(const letter of ["B","B","D","A","C","C"])order=appendSortingItem(order,letter);
  assert.equal(order,"BDAC");assert.equal(appendSortingItem("","E"),"");
});

import {teamPhotoCrop,draggedPhotoPosition} from "./src/lib/teamPhoto.js";
import TeamPhotoEditor from "./src/components/TeamPhotoEditor.js";
test("team picture crops stay inside portrait and landscape images through zoom and positioning",()=>{
  for(const [width,height] of [[4000,3000],[3000,4000],[960,360],[100,100]])for(const zoom of [1,1.5,3])for(const x of [0,50,100])for(const y of [0,50,100]){
    const crop=teamPhotoCrop(width,height,zoom,x,y);assert.ok(crop.sx>=0&&crop.sy>=0);assert.ok(crop.sx+crop.sw<=width+.0001);assert.ok(crop.sy+crop.sh<=height+.0001);assert.ok(Math.abs(crop.sw/crop.sh-8/3)<.0001);
  }
  const centre=teamPhotoCrop(4000,3000,1,50,50);assert.equal(centre.sx,0);assert.equal(centre.sy,(3000-centre.sh)/2);
  const dragged=draggedPhotoPosition(3000,4000,2,50,50,10000,-10000,320,120);assert.equal(dragged.x,0);assert.equal(dragged.y,100);
  assert.throws(()=>teamPhotoCrop(0,100,1,50,50));
  const editor=renderToStaticMarkup(createElement(TeamPhotoEditor,{onChange:()=>{},onBusyChange:()=>{}}));assert.match(editor,/Dra i bildet/);assert.match(editor,/image\/\*/);
});


import FinalArena from "./src/components/FinalArena.js";
test("final arena and phones show five markers, match point and remaining answers",()=>{
  const pool=questions.map(q=>({...q,tier:"T2" as const}));
  const game=new GameEngine("ARENA",pool);const a=game.addTeam("Alpha"),b=game.addTeam("Beta");
  a.qualifiedForFinal=true;b.qualifiedForFinal=true;game.finishRoutePhase();game.finalState!.scores[a.id]=4;
  const state=game.toPublicState();
  const arena=renderToStaticMarkup(createElement(FinalArena,{state,obscured:true}));
  assert.match(arena,/ETT RIKTIG FRA SEIER/);assert.match(arena,/4 av 5 riktige/);assert.match(arena,/final-arena--obscured/);
  const phone=renderToStaticMarkup(createElement(TeamController,{roomCode:"ARENA",teamId:a.id,publicState:state,send:()=>{},connected:true}));
  assert.match(phone,/1 riktige igjen til seier/);assert.doesNotMatch(phone,/Veien til finalen/);
});
