import test from "node:test";
import assert from "node:assert/strict";
import { practiceQuestions } from "./practice.js";
import { validateBank, type QuestionBank } from "./bank.js";
import { GameEngine } from "./gameState.js";
import { validateMessage } from "./protocol.js";

const bank=validateBank({version:1,revision:1,activePackId:"P",packs:[{id:"P",name:"Test",questionIds:["A1","A2","A3","B1","BLOCKED","REJECT"]}],questions:[
  ...["A1","A2","A3","B1","OUT","BLOCKED","REJECT"].map(id=>({id,category:id.startsWith("A")?"A":"B",tier:"T5",prompt:"Spørsmål?",answer:"Svar",acceptedAlternatives:[],status:"unused",format:"text",selection:id==="REJECT"?"REJECT":"PICK",readiness:id==="BLOCKED"?"draft":"ready",source:"test",sourceUrl:"",assetBrief:"",notes:"",originalFormat:""}))
]} as QuestionBank);

test("category samples cover every playable category, respect short categories and do not mutate the bank",()=>{
  const before=JSON.stringify(bank);
  for(const count of [1,2] as const){
    const samples=practiceQuestions(bank,count);
    assert.equal(samples.filter(q=>q.category==="A").length,count);
    assert.equal(samples.filter(q=>q.category==="B").length,1);
    assert.equal(new Set(samples.map(q=>q.id)).size,samples.length);
    assert.ok(samples.every(q=>!["OUT","BLOCKED","REJECT"].includes(q.id)));
    samples[0].status="used";
  }
  assert.equal(JSON.stringify(bank),before);
});

test("practice uses real buzzer, scoring, skip, pause and undo in an isolated queue that ends even on a tie",()=>{
  const source=practiceQuestions(bank,2), before=JSON.stringify(source);
  const main=new GameEngine("MAIN1",source); const mainBefore=JSON.stringify(main.exportState());
  const practice=new GameEngine("TEST1",source);
  const teams=Array.from({length:4},(_,i)=>practice.addTeam(`Test ${i}`));
  practice.startPractice(2);
  assert.equal(practice.eventMode,false);assert.equal(practice.isTestRoom,true);
  assert.equal(practice.finalState!.questionIds.length,3);
  practice.startReading();practice.openBuzzers();assert.equal(practice.registerBuzz(teams[0].id),true);
  practice.markCorrect(teams[0].id);assert.equal(practice.finalState!.scores[teams[0].id],200);
  assert.equal(practice.toHostState().canReplaceQuestion,false);
  practice.advanceFinal();practice.undo();assert.equal(practice.paused,true);
  practice.advanceFinal();assert.equal(practice.finalState!.currentIndex,0);
  practice.resume();practice.advanceFinal();assert.equal(practice.finalState!.currentIndex,1);
  practice.skipQuestion();practice.advanceFinal();practice.skipQuestion();
  for(const id of practice.finalState!.finalists)practice.finalState!.scores[id]=0;
  practice.advanceFinal();assert.equal(practice.phase,"ended");
  assert.equal(practice.finalState!.suddenDeath,false);assert.equal(practice.finalState!.questionIds.length,3);
  assert.equal(JSON.stringify(source),before);assert.equal(JSON.stringify(main.exportState()),mainBefore);
});


test("practice protocol accepts only one or two questions per category",()=>{
  assert.equal(validateMessage({type:"host:create_room",adminKey:"key",practiceCount:2}).type,"host:create_room");
  for(const practiceCount of [0,3,1.5,"2",true])assert.throws(()=>validateMessage({type:"host:create_room",adminKey:"key",practiceCount}));
});


test("bundled audio files import as ready questions and practice never exposes their answers",()=>{
  const q={...bank.questions[0],format:"audio" as const,media:{type:"audio" as const,url:"/question-packs/audio-clues/mus-001.mp3"}};
  const imported=validateBank({...bank,questions:bank.questions.map(old=>old.id===q.id?q:old)});
  assert.equal(imported.questions[0].media!.url,q.media.url);
  const game=new GameEngine("TEST1",[q]);
  for(let i=0;i<4;i++)game.addTeam(`Test ${i}`);
  game.startPractice(1);game.startReading();
  const visible=game.toPublicState().activeQuestionPublic!;
  assert.equal(visible.media!.type,"audio");assert.equal("answer" in visible,false);
});

function bonusGame() {
  const question=(id:string,category:string,status:"used"|"unused"="unused")=>({id,category,status,tier:"T3" as const,prompt:`Prompt ${id}`,answer:`Secret ${id}`,hostNote:`Note ${id}`,acceptedAlternatives:[`Alternative ${id}`]});
  const game=new GameEngine("BONUS",[question("unused-one","Gutta"),question("unused-two"," gutta "),question("played","Gutta","used"),question("other","Music")]);
  game.addTeam("Alpha");game.addTeam("Beta");
  game.phase="ended";
  return game;
}

test("post-game Gutta bonus uses every unused Gutta question without changing scores, results or statistics",()=>{
  const game=bonusGame();
  const before={teams:structuredClone(game.teams),final:structuredClone(game.finalState),statistics:game.toHostState().statistics,pool:structuredClone(game.questionPool)};
  game.startGuttaBonus();
  assert.equal(game.toHostState().guttaBonus!.total,2);
  const seen:string[]=[];
  for(let index=0;index<2;index++) {
    const host=game.toHostState(),publicState=game.toPublicState();
    assert.equal(host.guttaBonus!.currentIndex,index);assert.ok(host.guttaBonusQuestion!.answer);
    assert.equal(publicState.guttaBonus!.revealed,false);
    assert.doesNotMatch(JSON.stringify(publicState),/Secret|Note |Alternative/);
    seen.push(host.guttaBonusQuestion!.id);
    game.nextGuttaBonus();assert.equal(game.toHostState().guttaBonus!.currentIndex,index);
    game.revealGuttaBonus();assert.equal(game.toPublicState().guttaBonus!.question!.answer,`Secret ${seen[index]}`);
    game.nextGuttaBonus();
  }
  assert.deepEqual(new Set(seen),new Set(["unused-one","unused-two"]));
  assert.equal(game.toPublicState().guttaBonus!.question,null);
  assert.equal(game.toPublicState().guttaBonus!.currentIndex,2);
  assert.throws(()=>game.startGuttaBonus());
  assert.deepEqual({teams:game.teams,final:game.finalState,statistics:game.toHostState().statistics,pool:game.questionPool},before);
  game.setEndScreen("statistics");assert.equal(game.toPublicState().guttaBonus!.active,false);
  assert.equal(game.toPublicState().endScreen,"statistics");
});

test("bonus can be closed, resumed and recovered at the same question without leaking an answer",()=>{
  const game=bonusGame();game.startGuttaBonus();game.revealGuttaBonus();game.nextGuttaBonus();
  game.setEndScreen("winner");
  assert.equal(game.toPublicState().guttaBonus!.question,null);
  game.revealGuttaBonus();game.nextGuttaBonus();
  game.startGuttaBonus();
  assert.equal(game.toPublicState().guttaBonus!.currentIndex,1);
  const recovered=GameEngine.restore(game.exportState());
  assert.deepEqual(recovered.toPublicState().guttaBonus,game.toPublicState().guttaBonus);
  assert.doesNotMatch(JSON.stringify(recovered.toPublicState()),/Secret|Note |Alternative/);
  recovered.pause();recovered.revealGuttaBonus();assert.equal(recovered.toPublicState().guttaBonus!.revealed,false);
});

test("bonus requires an ended main game, has an honest empty state and validates host-only actions",()=>{
  const game=bonusGame();game.phase="map";assert.throws(()=>game.startGuttaBonus());
  game.phase="ended";game.practice={perCategory:1,categories:[]};assert.throws(()=>game.startGuttaBonus());
  game.practice=undefined;
  for(const q of game.questionPool)q.status="used";
  assert.equal(game.toHostState().unusedGuttaCount,0);assert.throws(()=>game.startGuttaBonus());
  for(const type of ["host:start_gutta_bonus","host:reveal_gutta_bonus","host:next_gutta_bonus"]) {
    assert.equal(validateMessage({type,roomCode:"BONUS"}).type,type);
    assert.throws(()=>validateMessage({type,roomCode:"BONUS",answer:"injected"}));
  }
});
