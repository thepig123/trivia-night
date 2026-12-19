import test from "node:test";
import assert from "node:assert/strict";
import { validateMessage } from "./protocol.js";

test("protocol rejects malformed JSON shapes, nonnumeric scores and injected fields",()=>{
  for(const value of [null,[],"buzz",{}, {type:"__proto__"},{type:"host:adjust_score",roomCode:"ABCDE",teamId:"A",delta:"100"},{type:"host:adjust_score",roomCode:"ABCDE",teamId:"A",delta:Infinity},{type:"host:create_room",state:{score:9999}},{type:"team:join",roomCode:"ABCDE",teamName:"A",players:[]},{type:"host:select_duelists",roomCode:"ABCDE",teamIds:["A","A"]},{type:"host:select_duelists",roomCode:"ABCDE",teamIds:["A","B","C"]},{type:"host:select_finalists",roomCode:"ABCDE",teamIds:["A","A"]}]) assert.throws(()=>validateMessage(value));
  assert.deepEqual(validateMessage({type:"host:adjust_score",roomCode:"ABCDE",teamId:"A",delta:-100}),{type:"host:adjust_score",roomCode:"ABCDE",teamId:"A",delta:-100});
  assert.equal(validateMessage({type:"team:join",roomCode:"ABCDE",teamName:"Lag",players:["P1","P2"]}).type,"team:join");
});

import { localTestingAllowed } from "./localTesting.js";
test("test rooms are available only to loopback clients outside production",()=>{
  for(const address of ["127.0.0.1","::1","::ffff:127.0.0.1"])assert.equal(localTestingAllowed(address,"development"),true);
  assert.equal(localTestingAllowed("192.168.1.20","development"),false);
  assert.equal(localTestingAllowed("127.0.0.1","production"),false);
  assert.equal(localTestingAllowed(undefined,"development"),false);
  assert.equal(validateMessage({type:"host:create_room",adminKey:"test",testMode:true}).type,"host:create_room");
  assert.throws(()=>validateMessage({type:"host:create_room",adminKey:"test",testMode:"true"}));
});


test("starting-score messages accept signed whole points and reject invalid values",()=>{
  assert.deepEqual(validateMessage({type:"host:set_starting_score",roomCode:"ABCDE",teamId:"TEAM",score:-1000}),{type:"host:set_starting_score",roomCode:"ABCDE",teamId:"TEAM",score:-1000});
  for(const score of ["-1000",NaN,Infinity,0.5,-100001,100001,null])assert.throws(()=>validateMessage({type:"host:set_starting_score",roomCode:"ABCDE",teamId:"TEAM",score}));
});

test("end-screen messages only accept the two supported TV pages",()=>{
  for(const screen of ["winner","statistics"]) assert.equal(validateMessage({type:"host:set_end_screen",roomCode:"ABCDE",screen}).type,"host:set_end_screen");
  for(const screen of ["question","",null,true]) assert.throws(()=>validateMessage({type:"host:set_end_screen",roomCode:"ABCDE",screen}));
});

test("route choices are host-only and legacy team route messages are rejected",()=>{
  assert.throws(()=>validateMessage({type:"team:choose_route",roomCode:"ABCDE",teamId:"TEAM",nodeId:"NODE"}));
  assert.equal(validateMessage({type:"host:choose_route",roomCode:"ABCDE",nodeId:"NODE"}).type,"host:choose_route");
});

test("team and player names accept 24 characters but reject 25",()=>{
  const join={type:"team:join",roomCode:"ABCDE",teamName:"A".repeat(24),players:["B".repeat(24),"C".repeat(24)]};
  assert.doesNotThrow(()=>validateMessage(join));assert.throws(()=>validateMessage({...join,teamName:"A".repeat(25)}));assert.throws(()=>validateMessage({...join,players:["B".repeat(25),"C"]}));
});
