import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { BankStore, playableQuestions, validateBank } from "./bank.js";
import { GameEngine } from "./gameState.js";

function sampleBank(store: BankStore) {
  const bank=store.get();
  bank.questions=[{id:"FIXTURE",category:"Generelt",tier:"T5",prompt:"Hva er 2 + 2?",answer:"4",acceptedAlternatives:[],status:"unused",format:"text",selection:"PICK",readiness:"ready",source:"test",sourceUrl:"",assetBrief:"",notes:"",originalFormat:""}];
  bank.packs[0].questionIds=["FIXTURE"];
  return bank;
}
test("fresh bank contains no private content and only ready picks enter rooms", () => {
  const dir=mkdtempSync(join(tmpdir(),"trivia-bank-"));
  try {
    const store=new BankStore(join(dir,"bank.json"));
    assert.equal(store.get().questions.length,0);
    const bank=sampleBank(store);
    bank.questions.push({...bank.questions[0],id:"DRAFT",readiness:"draft"},{...bank.questions[0],id:"MAYBE",selection:"MAYBE"},{...bank.questions[0],id:"ARCHIVE",readiness:"archived"});
    bank.packs[0].questionIds=bank.questions.map(q=>q.id);
    assert.deepEqual(playableQuestions(bank).map(q=>q.id),["FIXTURE"]);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test("bank edits survive restart and stale writes cannot overwrite another edit", () => {
  const dir=mkdtempSync(join(tmpdir(),"trivia-bank-"));const path=join(dir,"bank.json");
  try {
    const store=new BankStore(path);const stale=store.get();const update=sampleBank(store);
    update.questions[0].prompt="Redigert spørsmål";
    store.save(update);
    assert.equal(new BankStore(path).get().questions[0].prompt,"Redigert spørsmål");
    assert.throws(()=>store.save(stale),/annet vindu/);
    assert.equal(store.get().revision,2);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test("unsupported formats, missing media and invalid private choices cannot be marked ready", () => {
  const dir=mkdtempSync(join(tmpdir(),"trivia-bank-"));
  try {
    const bank=sampleBank(new BankStore(join(dir,"bank.json")));const q=bank.questions[0];q.readiness="ready";
    q.format="list";assert.throws(()=>validateBank(bank),/utkast/);
    q.format="audio";assert.throws(()=>validateBank(bank),/mediefil/);
    q.format="private_choice";q.choices=["A","B"];q.answer="C";assert.throws(()=>validateBank(bank),/fasiten/);
    q.answer="A";assert.doesNotThrow(()=>validateBank(bank));
    bank.questions.push(structuredClone(q));assert.throws(()=>validateBank(bank),/Duplikat/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test("room snapshots ignore later bank edits and route categories come from the selected pack", () => {
  const pool=[{id:"CUSTOM",category:"Gutta: ferie",tier:"T4" as const,prompt:"Hvem sa det?",answer:"Rune",acceptedAlternatives:[],status:"unused" as const,mode:"private_choice" as const,choices:["Rune","Lasse"]}];
  const game=new GameEngine("SNAPSHOT",pool);
  pool[0].answer="Lasse";pool[0].choices.push("Mathias");
  assert.equal(game.questionPool[0].answer,"Rune");assert.deepEqual(game.questionPool[0].choices,["Rune","Lasse"]);
  assert.ok(game.map.nodes.filter(n=>n.tier).every(n=>n.category==="Gutta: ferie"&&n.tier==="T4"));
  const team=game.addTeam("A"); game.activateCurrentNode();game.startReading();game.openBuzzers();
  assert.equal(game.registerBuzz(team.id),false);
  game.submitFriendAnswer(team.id,"Rune");
  assert.deepEqual(game.toPublicState().friendAnswersSubmitted,[team.id]);
  assert.equal(JSON.stringify(game.toPublicState()).includes('"answer":"Rune"'),false);
  game.revealFriendAnswers();assert.equal(team.score,400);assert.equal(game.toPublicState().revealedQuestion?.answer,"Rune");
});

test("Gutta authoring does not require a difficulty tier",()=>{
  const dir=mkdtempSync(join(tmpdir(),"trivia-gutta-bank-"));
  try {
    const bank=sampleBank(new BankStore(join(dir,"bank.json")));
    bank.questions[0].category="Gutta";(bank.questions[0] as any).tier="";
    const saved=validateBank(bank);assert.equal(saved.questions[0].tier,"T3");
    assert.equal(playableQuestions(saved).length,1);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test("final pool must be a subset of the selected evening pack",()=>{
  const dir=mkdtempSync(join(tmpdir(),"trivia-curated-"));
  try {
    const bank=sampleBank(new BankStore(join(dir,"bank.json")));
    bank.packs[0].finalQuestionIds=["MISSING"];
    assert.throws(()=>validateBank(bank),/Finalespørsmål/);
    bank.packs[0].finalQuestionIds=["FIXTURE"];
    assert.deepEqual(validateBank(bank).packs[0].finalQuestionIds,["FIXTURE"]);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("closest and progressive image formats validate ready fields and map into playable engine modes",()=>{
  const dir=mkdtempSync(join(tmpdir(),"trivia-formats-"));
  try {
    const bank=sampleBank(new BankStore(join(dir,"bank.json")));const q=bank.questions[0];q.format="closest";q.answer="abc";
    assert.throws(()=>validateBank(bank),/tallfasit/);q.answer="-12,5";
    assert.equal(playableQuestions(validateBank(bank))[0].mode,"closest");
    q.format="progressive_image";assert.throws(()=>validateBank(bank),/bilde/);
    q.media={type:"image",url:"/media/pic.jpg"};const playable=playableQuestions(validateBank(bank))[0];
    assert.equal(playable.progressiveImage,true);assert.equal(playable.mode,"buzzer");
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("playoff question selection is capped at five and cannot overlap the grand finale",()=>{
  const dir=mkdtempSync(join(tmpdir(),"trivia-playoff-bank-"));
  try{
    const bank=sampleBank(new BankStore(join(dir,"bank.json")));const pack=bank.packs[0];
    pack.playoffQuestionIds=["FIXTURE"];pack.finalQuestionIds=["FIXTURE"];
    assert.throws(()=>validateBank(bank),/overlapp/);
    pack.finalQuestionIds=[];assert.deepEqual(validateBank(bank).packs[0].playoffQuestionIds,["FIXTURE"]);
    pack.playoffQuestionIds=Array(6).fill("FIXTURE");assert.throws(()=>validateBank(bank),/maks fem/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});


import {readyProblems} from "./bank.js";
import moviePack from "./data/movie-pack.json" with {type:"json"};
test("bundled movie pack has ten complete progressive questions and safe media paths",()=>{
  const questions=moviePack.questions;
  const bank=validateBank({version:1,revision:1,questions,packs:[{id:"movies",name:"Movies",questionIds:questions.map(q=>q.id)}],activePackId:"movies"});
  assert.equal(bank.questions.length,10);assert.equal(new Set(bank.questions.map(q=>q.answer)).size,10);
  for(const q of bank.questions){assert.deepEqual(readyProblems(q),[]);assert.equal(q.progressiveImage,true);assert.equal(q.media?.effect,"pixelated");assert.equal(q.selection,"UNREVIEWED");}
  const bad=structuredClone(bank);bad.questions[0].media!.url="/question-packs/gjett-filmen/../secrets.jpg";assert.throws(()=>validateBank(bad),/Medier/);
});


import visualPack from "./data/visual-pack.json" with {type:"json"};
test("visual pack has twenty reviewable questions and valid self-contained SVG assets",()=>{
  const bank=validateBank({version:1,revision:1,questions:visualPack.questions,packs:[{id:"visual",name:"Visual",questionIds:visualPack.questions.map(q=>q.id)}],activePackId:"visual"});
  assert.equal(bank.questions.length,20);assert.equal(bank.questions.filter(q=>q.format==="image").length,14);
  assert.equal(bank.questions.filter(q=>q.format==="emoji").length,6);assert.equal(playableQuestions(bank).length,0);
  for(const q of bank.questions){
    assert.deepEqual(readyProblems(q),[]);assert.ok(q.hostNote?.length);assert.equal(q.category,"Visuell & rebus");
    if(q.media){const svg=readFileSync(new URL(`../../web/public${q.media.url}`,import.meta.url),"utf8");assert.match(svg,/<svg/);assert.doesNotMatch(svg,/<script|<foreignObject|(?:href|src)=/i);}
  }
  const bad=structuredClone(bank);bad.questions[0].media!.url="/question-packs/visuell-rebus/../../other.svg";assert.throws(()=>validateBank(bad),/Medier/);
});

import {afterGameQuestions} from "./bank.js";
import {practiceQuestions} from "./practice.js";
test("after-game questions persist but cannot enter main games, practice or reserved round pools",()=>{
  const dir=mkdtempSync(join(tmpdir(),"trivia-after-")),path=join(dir,"bank.json");
  try {
    const store=new BankStore(path), bank=sampleBank(store),main=bank.questions[0];
    bank.questions.push({...main,id:"AFTER",category:"Gutta",afterGameOnly:true},{...main,id:"REJECT",afterGameOnly:true,selection:"REJECT"},{...main,id:"DRAFT",afterGameOnly:true,readiness:"draft"},{...main,id:"OUTSIDE",afterGameOnly:true});
    bank.packs[0].questionIds=[main.id,"AFTER","REJECT","DRAFT"];
    bank.packs[0].finalQuestionIds=["AFTER"];bank.packs[0].playoffQuestionIds=["DRAFT"];
    const saved=store.save(bank),reloaded=new BankStore(path).get();
    assert.equal(reloaded.questions.find(q=>q.id==="AFTER")!.afterGameOnly,true);
    assert.deepEqual(saved.packs[0].finalQuestionIds,[]);assert.deepEqual(saved.packs[0].playoffQuestionIds,[]);
    assert.deepEqual(playableQuestions(reloaded).map(q=>q.id),[main.id]);
    assert.deepEqual(afterGameQuestions(reloaded).map(q=>q.id),["AFTER"]);
    assert.deepEqual(practiceQuestions(reloaded,2).map(q=>q.id),[main.id]);
    const game=new GameEngine("ROOM1",playableQuestions(reloaded),[],[],afterGameQuestions(reloaded));
    assert.equal(game.toHostState().unusedGuttaCount,1);assert.equal(game.toHostState().questionPoolTotal,1);
    assert.doesNotMatch(JSON.stringify(game.toPublicState()),/AFTER|DRAFT|REJECT|OUTSIDE/);
    game.phase="ended";game.startGuttaBonus();assert.equal(game.toHostState().guttaBonusQuestion!.id,"AFTER");
    const invalid=structuredClone(bank);(invalid.questions[1] as any).afterGameOnly="false";
    assert.throws(()=>validateBank(invalid),/etterspillmarkør/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

import sortingPack from "./data/sorting-pack.json" with {type:"json"};
test("sorting pack has ten playable buzzer questions, two per tier, with complete answer permutations",()=>{
  const qs=sortingPack.questions;
  const bank=validateBank({version:1,revision:1,questions:qs,packs:[{id:"sorting",name:"Sortering",questionIds:qs.map(q=>q.id)}],activePackId:"sorting"});
  assert.equal(qs.length,10);assert.equal(new Set(qs.map(q=>q.id)).size,10);
  for(const tier of ["T1","T2","T3","T4","T5"])assert.equal(qs.filter(q=>q.tier===tier).length,2);
  for(const q of bank.questions){
    assert.deepEqual(readyProblems(q),[]);assert.equal(q.mode,"buzzer");
    assert.deepEqual(q.answer.split("\n")[0].split(" → ").sort(),["A","B","C","D"]);
    for(const label of ["A","B","C","D"])assert.ok(q.prompt.includes(`\n${label}. `));
  }
  assert.equal(playableQuestions(bank).length,10);
});

test("sorting uses standard buzzer scoring and keeps its order private until revealed",()=>{
  const qs=sortingPack.questions;
  const bank=validateBank({version:1,revision:1,questions:qs,packs:[{id:"sort",name:"Sortering",questionIds:qs.map(q=>q.id)}],activePackId:"sort"});
  const game=new GameEngine("SORT",playableQuestions(bank));const a=game.addTeam("Alpha"),b=game.addTeam("Beta");a.score=2000;
  game.activateCurrentNode();game.startReading();game.openBuzzers();
  const publicQuestion=game.toPublicState().activeQuestionPublic!;
  assert.equal(publicQuestion.category,"Sortering");assert.ok(publicQuestion.prompt.includes("\nA. "));
  assert.equal((publicQuestion as any).answer,undefined);
  const points=publicQuestion.points;
  assert.equal(game.registerBuzz(a.id),true);game.markWrong(a.id);assert.equal(a.score,2000-points);assert.equal(game.registerBuzz(a.id),false);
  assert.equal(game.registerBuzz(b.id),true);game.markCorrect(b.id);assert.equal(b.score,points);
  game.revealQuestion();assert.ok(game.toPublicState().revealedQuestion?.answer.includes(" → "));
});
