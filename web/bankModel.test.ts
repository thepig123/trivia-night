import test from "node:test";
import assert from "node:assert/strict";
import { readyProblems, newQuestion, exportCsv, importQuestions, mergeQuestions, parseCsv, setPackMembership } from "./src/lib/bankModel.js";

test("spreadsheet CSV round-trip keeps multiline notes, Unicode, choices and media", () => {
  const q={...newQuestion(),id:"GUT-001",prompt:'Hvem sa "hei, gutta"?\n🧊',answer:"Rune",acceptedAlternatives:["R"],choices:["Rune","Lasse"],notes:"Linje 1\nLinje 2; og komma,",media:{type:"image" as const,url:"/media/photo.jpg"}};
  const imported=importQuestions(exportCsv([q]),false);
  assert.deepEqual(imported,[q]);
  assert.deepEqual(mergeQuestions([q],imported).unchanged,[q.id]);
});
test("reviewed spreadsheet columns retain selection, ID and host notes", () => {
  const csv='SELECT;ID;CATEGORY;TIER;FORMAT;QUESTION / PROMPT;ANSWER;HOST NOTES\nPICK;GAM-001;Gaming;T5;Åpen buzzer;Spørsmål?;Svar;Privat notat';
  const q=importQuestions(csv,false)[0];
  assert.equal(q.id,"GAM-001");assert.equal(q.selection,"PICK");assert.equal(q.readiness,"ready");assert.equal(q.hostNote,"Privat notat");
});
test("imports preview upserts without deleting existing records and reject duplicate IDs", () => {
  const first={...newQuestion(),id:"A"};const second={...newQuestion(),id:"B"};
  const plan=mergeQuestions([first],[{...first,prompt:"Endret"},second]);
  assert.deepEqual(plan.changed,["A"]);assert.deepEqual(plan.added,["B"]);assert.equal(plan.questions.length,2);
  assert.throws(()=>mergeQuestions([], [first,first]),/Duplikat/);
  assert.throws(()=>importQuestions('[ {"prompt":"Mangler ID"} ]',true),/stabil ID/);
  assert.throws(()=>parseCsv('id,prompt\nA,"ikke avsluttet'),/avsluttet/);
});

import {packSummary} from "./src/lib/bankModel.js";
test("pack overview counts only playable pack members and separates reserved finals",()=>{
  const ready={...newQuestion(),category:"General",tier:"T2" as const,prompt:"Q",answer:"A",selection:"PICK" as const,readiness:"ready" as const};
  const questions=[{...ready,id:"A"},{...ready,id:"F"},{...ready,id:"D",readiness:"needs_assets" as const},{...ready,id:"OUT"}];
  const pack={id:"P",name:"Evening",questionIds:["A","F","D"],finalQuestionIds:["F"]};
  const summary=packSummary({version:1,revision:1,questions,packs:[pack],activePackId:"P"},pack);
  assert.deepEqual(summary.route.map(q=>q.id),["A"]);assert.deepEqual(summary.final.map(q=>q.id),["F"]);
  assert.equal(summary.blocked.length,1);assert.equal(summary.missingAssets.length,1);
});

test("pack overview keeps playoff and grand-final reservations out of main coverage",()=>{
  const q={...newQuestion(),category:"General",tier:"T2" as const,prompt:"Q",answer:"A",selection:"PICK" as const,readiness:"ready" as const};
  const pack={id:"P",name:"Evening",questionIds:["M","Q","F"],playoffQuestionIds:["Q"],finalQuestionIds:["F"]};
  const summary=packSummary({version:1,revision:1,questions:[{...q,id:"M"},{...q,id:"Q"},{...q,id:"F"}],packs:[pack],activePackId:"P"},pack);
  assert.deepEqual(summary.route.map(q=>q.id),["M"]);assert.deepEqual(summary.playoff.map(q=>q.id),["Q"]);assert.deepEqual(summary.final.map(q=>q.id),["F"]);
});


test("content editing adds questions without duplicates and removes reservations with pack membership",()=>{
  const pack={id:"P",name:"Evening",questionIds:["A","F","Q"],finalQuestionIds:["F"],playoffQuestionIds:["Q"]};
  const included=setPackMembership(pack,["A","NEW","NEW"],true);
  assert.deepEqual(included.questionIds,["A","F","Q","NEW"]);
  assert.deepEqual(included.finalQuestionIds,["F"]);assert.deepEqual(included.playoffQuestionIds,["Q"]);
  const removed=setPackMembership(included,["F","Q"],false);
  assert.deepEqual(removed.questionIds,["A","NEW"]);assert.deepEqual(removed.finalQuestionIds,[]);assert.deepEqual(removed.playoffQuestionIds,[]);
  assert.deepEqual(pack.questionIds,["A","F","Q"]);
});

test("after-game flags survive CSV and JSON round-trips without turning false into true",()=>{
  const questions=[{...newQuestion(),id:"AFTER",afterGameOnly:true,choices:[]},{...newQuestion(),id:"MAIN",afterGameOnly:false,choices:[]}];
  assert.deepEqual(importQuestions(exportCsv(questions),false),questions);
  assert.deepEqual(importQuestions(JSON.stringify(questions),true),questions);
  const legacy=importQuestions('id,prompt\nOLD,Question',false)[0];assert.equal(legacy.afterGameOnly,false);
  assert.throws(()=>importQuestions('id,prompt,afterGameOnly\nBAD,Question,sometimes',false),/true eller false/);
});

test("after-game questions have a separate count and never inflate route, playoff or final coverage",()=>{
  const ready={...newQuestion(),category:"General",tier:"T2" as const,prompt:"Q",answer:"A",selection:"PICK" as const,readiness:"ready" as const};
  const pack={id:"P",name:"Evening",questionIds:["M","BONUS"],finalQuestionIds:["BONUS"],playoffQuestionIds:["BONUS"]};
  const bank={version:1 as const,revision:1,activePackId:"P",packs:[pack],questions:[{...ready,id:"M"},{...ready,id:"BONUS",afterGameOnly:true}]};
  const summary=packSummary(bank,pack);
  assert.deepEqual(summary.afterGame.map(q=>q.id),["BONUS"]);
  assert.deepEqual(summary.playable.map(q=>q.id),["M"]);assert.deepEqual(summary.route.map(q=>q.id),["M"]);
  assert.equal(summary.playoff.length,0);assert.equal(summary.final.length,0);assert.equal(summary.eligibleFinal.length,1);assert.equal(summary.blocked.length,0);
});

import sortingPack from "./../server/src/data/sorting-pack.json" with {type:"json"};
test("sorting import stays playable through JSON and CSV and still uses a buzzer",()=>{
 const questions=importQuestions(JSON.stringify(sortingPack),true);
 assert.equal(questions.length,10);
 for(const q of importQuestions(exportCsv(questions),false)){assert.deepEqual(readyProblems(q),[]);assert.equal(q.mode,"buzzer");assert.equal(q.format,"sorting");}
});
