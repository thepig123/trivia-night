import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {joinLink, roomFromQuery} from "./src/lib/joinLink.js";
import WelcomeLobby from "./src/components/WelcomeLobby.js";
import PauseOverlay from "./src/components/PauseOverlay.js";
import StatisticsPanel, {statisticsCsv} from "./src/components/StatisticsPanel.js";
import PlayoffSummary from "./src/components/PlayoffSummary.js";
import {GameEngine} from "../server/src/gameState.js";

test("joining links use the configured Vercel origin, prefill room codes and reject unsafe or phone-local URLs",()=>{
  const value=joinLink("https://quiz.vercel.app","http://localhost:5173","ABCDE")!;const url=new URL(value);
  assert.equal(url.origin,"https://quiz.vercel.app");assert.equal(url.pathname,"/join");assert.equal(roomFromQuery(url.search),"ABCDE");
  assert.equal(joinLink("","http://localhost:5173","ABCDE"),null);
  assert.equal(joinLink("javascript:alert(1)","https://quiz.example","ABCDE"),null);
  assert.equal(joinLink("https://user:secret@example.com","https://quiz.example","ABCDE"),null);
  assert.equal(new URL(joinLink("","http://192.168.1.2:5173","ABCDE")!).pathname,"/join");
  assert.equal(roomFromQuery("?room=abcde"),"ABCDE");assert.equal(roomFromQuery("?room=too-long"),"");
});

test("welcome lobby renders the requested title, joining instructions and live team roster",()=>{
  const game=new GameEngine("ABCDE");const a=game.addTeam("Guttabois");a.players=["Rune","Lasse"];
  game.configureLobby("quiz med gutta","https://quiz.vercel.app","");
  const html=renderToStaticMarkup(<WelcomeLobby state={game.toPublicState()} origin="http://localhost:5173"/>);
  assert.match(html,/<h1>quiz med gutta<\/h1>/);assert.match(html,/Skann og bli med/);assert.match(html,/quiz.vercel.app\/join\?room=ABCDE/);assert.match(html,/Rune &amp; Lasse/);assert.doesNotMatch(html,/lobby-musikk|<audio/);
  assert.equal(renderToStaticMarkup(<PauseOverlay paused={false}/>),"");
  const pause=renderToStaticMarkup(<PauseOverlay paused/>);assert.match(pause,/role="dialog"/);assert.match(pause,/>PAUSE</);assert.match(pause,/Verten fortsetter/);
});

test("statistics render honest empty values and export summary rows without question answers",()=>{
  const game=new GameEngine("ABCDE");game.addTeam("=SUM(1;2)");
  const statistics=game.toHostState().statistics;
  const html=renderToStaticMarkup(<StatisticsPanel statistics={statistics} teams={game.teams}/>);
  assert.match(html,/Snitt/);assert.match(html,/Raskest/);assert.match(html,/Tregest/);assert.doesNotMatch(html,/NaN|Infinity|0,00 s/);
  const csv=statisticsCsv(statistics,game.teams);assert.ok(csv.startsWith("\uFEFF"));assert.match(csv,/'=SUM/);assert.match(csv,/Snitt buzz ms/);assert.doesNotMatch(csv,/acceptedAlternatives|questionPool|prompt/);
});

test("playoff summary shows head starts separately from actual correct answers",()=>{
  const game=new GameEngine("ABCDE");const a=game.addTeam("First"),b=game.addTeam("Leading"),c=game.addTeam("Trailing");game.addTeam("Fourth").score=4000;a.score=10000;b.score=9000;c.score=4000;game.setTargetScore(10000);game.playoffState!.scores[b.id]=2;
  const html=renderToStaticMarkup(<PlayoffSummary state={game.toPublicState()}/>);
  assert.match(html,/4 poeng/);assert.match(html,/2 riktige \+ 2 i forsprang/);assert.match(html,/maks \+2/);
});


import QuestionTimerBar,{timerBarState} from "./src/components/QuestionTimerBar.js";
test("TV countdown contracts around its centre and warns only in the last five seconds",()=>{
  assert.deepEqual(timerBarState(15000),{ratio:1,seconds:15,urgent:false});
  assert.deepEqual(timerBarState(7500),{ratio:.5,seconds:7.5,urgent:false});
  assert.deepEqual(timerBarState(5000),{ratio:1/3,seconds:5,urgent:true});
  assert.equal(timerBarState(-100).ratio,0);assert.equal(timerBarState(20000).ratio,1);
  const clock={kind:"question" as const,remainingMs:7500,deadline:100000,questionRemainingMs:7500,warningId:null};
  const render=(extra:object={})=>renderToStaticMarkup(React.createElement(QuestionTimerBar,{clock,phase:"buzzing",mode:"buzzer",paused:false,connected:true,...extra}));
  assert.match(render(),/scaleX\(0.5\)/);assert.match(render(),/aria-valuenow="7.5"/);
  for(const phase of ["reading","adjudicating","resolved","route_choice","ended"])assert.equal(render({phase}),"");
  assert.equal(render({mode:"closest"}),"");assert.equal(render({connected:false}),"");
  assert.equal(render({clock:{...clock,kind:"answer"}}),"");
  assert.match(render({paused:true,clock:{...clock,deadline:null}}),/scaleX\(0.5\)/);
});

import HostQuestion from "./src/components/HostQuestion.js";
import StatisticsScreen from "./src/components/StatisticsScreen.js";
test("end-screen selection broadcasts and survives recovery without exposing live statistics",()=>{
  const game=new GameEngine("ABCDE");game.addTeam("Team One");
  assert.throws(()=>game.setEndScreen("statistics"));
  assert.equal(game.toPublicState().statistics,null);
  game.phase="ended";
  game.setEndScreen("statistics");
  assert.equal(game.toHostState().endScreen,"statistics");assert.equal(game.toPublicState().endScreen,"statistics");
  const recovered=GameEngine.restore(game.exportState());assert.equal(recovered.toPublicState().endScreen,"statistics");
  const html=renderToStaticMarkup(<StatisticsScreen statistics={game.toPublicState().statistics!} teams={game.teams}/>);
  assert.match(html,/Kvelden i tall/);assert.match(html,/Team One/);assert.match(html,/Snitt buzz/);assert.doesNotMatch(html,/NaN|Infinity|0,00 s/);
  game.setEndScreen("winner");assert.equal(game.toPublicState().endScreen,"winner");
});
test("host question remains readable with alternatives, choices and private notes",()=>{
  const game=new GameEngine("ABCDE");
  game.activeQuestion={id:"Q",category:"Gutta",tier:"T1",prompt:"Host prompt",answer:"Host answer",acceptedAlternatives:["Also accepted"],hostNote:"Private note",choices:["A","B"],status:"used"};
  const html=renderToStaticMarkup(<HostQuestion state={game.toHostState()}/>);
  for(const text of ["Host prompt","Host answer","Also accepted","Private note","500 poeng"])assert.ok(html.includes(text));
  assert.doesNotMatch(html,/<details/);
  assert.doesNotMatch(JSON.stringify(game.toPublicState()),/Host answer|Also accepted|Private note/);
});

test("sorting TV timer uses the full thirty seconds",()=>{
  assert.deepEqual(timerBarState(30000,30000),{ratio:1,seconds:30,urgent:false});
  assert.equal(timerBarState(15000,30000).ratio,.5);
  const html=renderToStaticMarkup(React.createElement(QuestionTimerBar,{clock:{kind:"question",remainingMs:30000,questionRemainingMs:30000,deadline:Date.now()+30000,warningId:null},phase:"buzzing",mode:"sorting",paused:false,connected:true}));
  assert.match(html,/aria-valuemax="30"/);assert.match(html,/aria-valuenow="30"/);
});

import SortingQuestionCard from "./src/components/SortingQuestionCard.js";
import sortingPack from "../server/src/data/sorting-pack.json" with {type:"json"};
test("sorting TV cards separate four options from the compact answer and team results",()=>{
  for(const q of sortingPack.questions){
    const question=renderToStaticMarkup(React.createElement(SortingQuestionCard,{prompt:q.prompt}));
    assert.match(question,/Alternativer A til D/);assert.doesNotMatch(question,/Riktig rekkefølge/);
    const answer=renderToStaticMarkup(React.createElement(SortingQuestionCard,{prompt:q.prompt,answer:q.answer,results:[{teamId:"A",answer:"A → B → C → D",correct:true},{teamId:"B",answer:"Ikke svart",correct:false}]}));
    assert.match(answer,/Riktig rekkefølge/);assert.match(answer,/Rekkefølge/);assert.match(answer,/Ikke svart/);
    assert.ok(!answer.includes(q.answer.split("\n")[1]),"The long explanation belongs on the host, not the TV card");
  }
});
