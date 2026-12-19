import assert from "node:assert/strict";
import test from "node:test";
import { GameEngine as BaseGameEngine } from "./gameState.js";
import questions from "./data/questions.json" with { type: "json" };
import type { Question } from "./types.js";
// Ordinary-round fixtures must not randomly draw a private-answer example.
class GameEngine extends BaseGameEngine {
  constructor(code: string) { super(code, questions.filter(q => q.mode !== "friend_group") as Question[]); }
}
import { generateRouteMap, routeOptions, refreshRouteOptions } from "./map.js";
import { TIER_POINTS } from "./types.js";

function activeGame() {
  const game = new GameEngine("TEST1");
  const team = game.addTeam("Alpha");
  game.activateCurrentNode();
  assert.equal(game.phase, "map");
  assert.ok(game.activeNodeId);
  return { game, team };
}

test("pause blocks phase changes and buzzes until resumed", () => {
  const { game, team } = activeGame();
  game.pause();
  game.startReading();
  assert.equal(game.phase, "map");
  assert.equal(game.registerBuzz(team.id), false);

  game.resume();
  game.startReading();
  game.openBuzzers();
  assert.equal(game.registerBuzz(team.id), true);
  assert.equal(game.phase, "adjudicating");
});

test("teams self-register with two players and rooms cap at five teams", () => {
  const game = new GameEngine("LOBBY");
  const photo = "data:image/jpeg;base64,c2lsbHk=";
  const team = game.registerTeam("Night Owls", ["Alice", "Bob"], photo);
  assert.equal(team?.name, "Night Owls");
  assert.deepEqual(team?.players, ["Alice", "Bob"]);
  assert.equal(team?.photoDataUrl, photo);
  for (let index = 2; index <= 5; index++) assert.ok(game.registerTeam(`Team ${index}`, [`P${index}A`, `P${index}B`]));
  assert.equal(game.registerTeam("Too many", ["Nine", "Ten"]), null);
});

test("public state exposes the prompt but never the answer", () => {
  const game = new GameEngine("PROMPT");
  game.activateCurrentNode();
  const publicQuestion = game.toPublicState().activeQuestionPublic;
  assert.equal(publicQuestion?.prompt, game.activeQuestion?.prompt);
  assert.equal("answer" in (publicQuestion as object), false);
  game.startReading(); game.openBuzzers();
  assert.equal(game.toPublicState().activeQuestionPublic?.prompt, game.activeQuestion?.prompt);
});

test("route is fully previewable with category and tier metadata", () => {
  const game = new GameEngine("MAP01");
  assert.equal(game.map.nodes.length, 2 + (game.map.steps - 1) * 3);
  for (const node of game.map.nodes.filter((candidate) => candidate.id !== "START")) {
    assert.ok(node.category);
    assert.ok(node.tier);
  }

  game.activateCurrentNode();
  const activeNode = game.map.nodes.find((node) => node.id === game.activeNodeId);
  assert.equal(game.activeQuestion?.category, activeNode?.category);
});

test("map extends indefinitely and each row has a shuffled tier spread", () => {
  const game = new GameEngine("MAP02");
  for (let round = 0; round < 12; round++) {
    const legal = game.map.nodes.filter((node) => node.status === "available");
    const row = game.map.nodes.filter((node) => node.step === legal[0].step);
    if (row[0].step > 1) assert.equal(new Set(row.map((node) => node.tier)).size, 3);
    game.map = chooseTestRoute(game, legal[0].id);
  }
  assert.ok(game.map.steps >= 17);
});

test("the opening encounter is one random starting node, not a route choice", () => {
  const game = new GameEngine("OPENING");
  const opening = game.map.nodes.filter((node) => node.step === 1);
  assert.equal(opening.length, 1);
  assert.equal(opening[0].slot, 1);
  assert.deepEqual(game.map.nodes.find((node) => node.id === "START")?.nextNodeIds, [opening[0].id]);
  const firstChoices = game.map.nodes.filter((node) => node.step === 2);
  assert.equal(firstChoices.length, 3);
  assert.deepEqual(new Set(opening[0].nextNodeIds), new Set(firstChoices.map((node) => node.id)));
});

test("a route never forces more than one single-choice encounter", () => {
  const game = new GameEngine("BRANCH");
  const team = game.addTeam("Pathfinders");
  let forcedRun = 0;
  for (let round = 0; round < 20; round++) {
    const legal = game.map.nodes.filter((node) => node.status === "available");
    forcedRun = legal.length === 1 ? forcedRun + 1 : 0;
    assert.ok(forcedRun <= 1);
    game.phase = "route_choice"; game.controllingTeamId = team.id;
    game.chooseRouteByHost(legal[0].id);
  }
});

function chooseTestRoute(game: GameEngine, nodeId: string) {
  // Exercise public route selection with a temporary controller.
  const team = game.teams[0] ?? game.addTeam("Route team");
  game.phase = "route_choice";
  game.controllingTeamId = team.id;
  game.chooseRouteByHost(nodeId);
  return game.map;
}

test("lowering the target qualifies only the leader and starts equal-score playoff", () => {
  const game = new GameEngine("TARGET");
  const a = game.addTeam("A"); const b = game.addTeam("B"); const c = game.addTeam("C");
  a.score = 8000; b.score = 7500; c.score = 7000;
  game.setTargetScore(7500);
  assert.equal(a.qualifiedForFinal, true);
  assert.equal(b.qualifiedForFinal, false);
  assert.equal(c.qualifiedForFinal, false);
  assert.equal(game.phase, "playoff");
  assert.deepEqual(Object.values(game.playoffState!.scores),[0,0]);
});

test("friend-group rounds score every correct team and give trailing winner route control", () => {
  const game = new GameEngine("FRIEND");
  const a = game.addTeam("A"); const b = game.addTeam("B"); const c = game.addTeam("C");
  a.score = 500; b.score = 100; c.score = 0;
  game.activateCurrentNode();
  game.activeQuestion!.mode = "friend_group";
  game.activeQuestion!.answer = "Martin";
  game.activeQuestion!.choices = ["Martin", "Mathias"];
  game.startReading(); game.openBuzzers();
  game.submitFriendAnswer(a.id, "Martin"); game.submitFriendAnswer(b.id, "Martin"); game.submitFriendAnswer(c.id, "Mathias");
  game.revealFriendAnswers();
  assert.ok(a.score > 500); assert.ok(b.score > 100); assert.equal(c.score, 0);
  assert.equal(game.controllingTeamId, b.id);
  assert.equal(game.phase, "route_choice");
});

test("skipping waits for the host to select the next route", () => {
  const { game } = activeGame();
  const previousStep = game.map.currentStep;
  game.skipQuestion();

  assert.equal(game.map.currentStep, previousStep);
  assert.equal(game.phase, "route_choice");
  assert.equal(game.activeQuestion,null);
  game.chooseRouteByHost(game.toHostState().legalNextNodeIds[0]);
  assert.equal(game.map.currentStep,previousStep+1);
  assert.equal(game.phase,"map");
  assert.ok(game.activeNodeId);
  assert.equal(game.controllingTeamId, null);
});

test("second qualifier remains in the Final instead of returning to route choice", () => {
  const game = new GameEngine("TEST2");
  const first = game.addTeam("First");
  const second = game.addTeam("Second");
  first.qualifiedForFinal = true;

  game.activateCurrentNode();
  const node = game.map.nodes.find((candidate) => candidate.id === game.activeNodeId);
  assert.ok(node?.tier);
  second.score = game.targetScore - TIER_POINTS[node.tier];

  game.startReading();
  game.openBuzzers();
  game.registerBuzz(second.id);
  game.markCorrect(second.id);

  assert.equal(second.qualifiedForFinal, true);
  assert.equal(game.phase, "final");
  assert.deepEqual(game.finalState?.finalists, [first.id, second.id]);
  assert.ok(game.activeQuestion);
  assert.ok(game.toPublicState().revealedQuestion);
});



test("exhausted tier falls back to available questions with truthful points", () => {
  const game = new GameEngine("EMPTYTIER");
  game.addTeam("A");
  const opening = game.map.nodes.find(node => node.step === 1)!;
  for (const q of game.questionPool) if (q.tier === opening.tier) q.status = "used";
  game.activateCurrentNode();
  assert.ok(game.activeQuestion);
  const node = game.map.nodes.find(node => node.id === game.activeNodeId)!;
  assert.equal(node.tier, game.activeQuestion.tier);
  assert.equal(node.category, game.activeQuestion.category);
  game.startReading(); game.openBuzzers();
  assert.equal(game.registerBuzz(game.teams[0].id), true);
});

test("an exhausted tied main game requests a host tiebreak before the Final", () => {
  const game = new GameEngine("EMPTY");
  game.addTeam("A"); game.addTeam("B");
  for (const q of game.questionPool) q.status = "used";
  game.activateCurrentNode();
  assert.equal(game.phase, "qualification");
  assert.equal(game.qualificationPurpose,"first");
  game.selectFirstQualifier(game.teams[0].id);
  assert.equal(game.phase,"final");
  assert.equal(game.activeQuestion, null);
  game.advanceFinal();
  assert.equal(game.phase, "final");
  assert.match(game.finalState!.resultNote!,/muntlige/);
});

test("friend answer includes the host even when the host is not playing", () => {
  const game = new GameEngine("HOST");
  const team = game.registerTeam("Boys", ["Mathias", "Lasse"])!;
  const opening = game.map.nodes.find(node => node.step === 1)!;
  game.questionPool = [{ id: "friend", category: "Gutta", tier: opening.tier!, prompt: "Hvem er vert?", answer: "Martin", acceptedAlternatives: [], choices: ["Rune"], status: "unused", mode: "friend_group" }];
  game.activateCurrentNode();
  assert.deepEqual(game.activeQuestion!.choices, ["Rune", "Mathias", "Lasse", "Martin"]);
  game.startReading(); game.openBuzzers();
  game.submitFriendAnswer(team.id, "Martin");
  game.revealFriendAnswers();
  assert.equal(team.score, 500);
});

test("host can select a route even when teams disconnect but cannot select illegal routes", () => {
  const {game,team}=activeGame();game.startReading();game.openBuzzers();game.registerBuzz(team.id);game.markCorrect(team.id);
  game.setConnected(team.id,false);
  game.chooseRouteByHost("illegal");assert.equal(game.phase,"route_choice");
  const node=game.toHostState().legalNextNodeIds[0];game.pause();game.chooseRouteByHost(node);assert.equal(game.phase,"route_choice");
  game.resume();game.chooseRouteByHost(node);assert.equal(game.phase,"map");assert.equal(game.controllingTeamId,null);assert.ok(game.activeQuestion);
});

test("wrong answers and manual deductions stop at zero while lockouts still apply", () => {
  const {game,team}=activeGame();const other=game.addTeam("B");const points=TIER_POINTS[game.activeQuestion!.tier];
  team.score=Math.floor(points/2);
  game.startReading();game.openBuzzers();game.registerBuzz(team.id);game.markWrong(team.id);
  assert.equal(team.score,0);assert.equal(game.phase,"buzzing");
  game.markWrong(team.id);assert.equal(team.score,0);assert.equal(game.registerBuzz(team.id),false);
  game.registerBuzz(other.id);game.markWrong(other.id);assert.equal(game.phase,"dead_question");
  game.openBuzzers();assert.equal(game.phase,"dead_question");
  game.skipQuestion();assert.equal(game.phase,"route_choice");
  game.adjustScore(team.id,-100);assert.equal(team.score,0);
  game.adjustScore(team.id,NaN);assert.equal(team.score,0);
});

test("target changes are rejected during an active question", () => {
  const {game}=activeGame();game.startReading();const before=game.targetScore;
  game.setTargetScore(2000);assert.equal(game.targetScore,before);
  game.pause();game.setTargetScore(2000);assert.equal(game.targetScore,before);
});

function finalGame(count=12,legacy=true) {
  const pool: Question[]=Array.from({length:count},(_,i)=>({id:`F${i}`,category:"Test",tier:"T2",prompt:`Spørsmål ${i}`,answer:"Ja",acceptedAlternatives:[],status:"unused",mode:"buzzer"}));
  const game=new BaseGameEngine("FINAL",pool);const a=game.addTeam("A"),b=game.addTeam("B"),c=game.addTeam("C");
  a.score=400;b.score=200;c.score=0;
  a.qualifiedForFinal=true;b.qualifiedForFinal=true; // isolate grand-finale rules from qualification
  game.finishRoutePhase();assert.equal(game.phase,"final");if(legacy)delete game.finalState!.targetCorrect;return {game,a,b,c};
}

test("legacy five-question final awards separate scores, excludes spectators and declares a winner",()=>{
  const {game,a,b,c}=finalGame();const count=game.finalState!.questionIds.length;
  assert.equal(count,5);assert.equal(game.toPublicState().activeQuestionPublic?.prompt,game.activeQuestion?.prompt);
  game.advanceFinal();assert.equal(game.finalState!.currentIndex,0);
  for(let i=0;i<count;i++) {
    game.startReading();game.openBuzzers();assert.equal(game.registerBuzz(c.id),false);
    assert.equal(game.registerBuzz(a.id),true);
    if(i===1){game.markWrong(a.id);assert.equal(game.finalState!.roundPhase,"buzzing");game.registerBuzz(b.id);game.markCorrect(b.id);}
    else game.markCorrect(a.id);
    assert.equal(game.finalState!.roundPhase,"resolved");
    assert.ok(game.toPublicState().revealedQuestion);
    game.advanceFinal();
  }
  assert.equal(game.phase,"ended");assert.deepEqual(game.finalState!.winnerIds,[a.id]);
  assert.equal(game.finalState!.scores[a.id],2400);assert.equal(game.finalState!.scores[b.id],800);
  assert.equal(a.score,400);assert.equal(b.score,200);
});

test("legacy tied final draws sudden-death questions and a correct answer settles it",()=>{
  const {game,a}=finalGame();const count=game.finalState!.questionIds.length;
  for(let i=0;i<count;i++){game.skipQuestion();game.advanceFinal();}
  assert.equal(game.phase,"final");assert.equal(game.finalState!.suddenDeath,true);
  assert.equal(game.finalState!.questionIds.length,count+1);
  game.startReading();game.openBuzzers();game.registerBuzz(a.id);game.markCorrect(a.id);
  assert.equal(game.phase,"ended");assert.deepEqual(game.finalState!.winnerIds,[a.id]);
});

test("exhausted playoff ties require a host tiebreak and preserve the first qualifier",()=>{
  const game=new GameEngine("TIE");const a=game.addTeam("A"),b=game.addTeam("B"),c=game.addTeam("C");
  a.qualifiedForFinal=true;a.score=10000;b.score=400;c.score=0;
  game.finishRoutePhase();assert.equal(game.phase,"playoff");
  for(const q of game.questionPool)q.status="used";
  while(game.phase==="playoff"){game.skipQuestion();game.advancePlayoff();}
  assert.equal(game.phase,"qualification");assert.equal(game.qualificationPurpose,"second");
  game.selectFinalists([b.id,c.id]);assert.equal(game.phase,"qualification");
  game.selectFinalists([a.id,c.id]);assert.equal(game.phase,"final");assert.deepEqual(game.finalState?.finalists,[a.id,c.id]);
});

test("route exhaustion preserves a reserved final set and an empty tied final ends explicitly shared",()=>{
  const {game,a,b}=finalGame();assert.ok(game.reservedFinalQuestionIds.length>0);
  const empty=new BaseGameEngine("EMPTYFINAL",[]);empty.addTeam("A");empty.addTeam("B");
  empty.finishRoutePhase();empty.selectFirstQualifier(empty.teams[0].id);delete empty.finalState!.targetCorrect;empty.advanceFinal();assert.equal(empty.phase,"ended");assert.equal(empty.finalState!.winnerIds.length,2);assert.match(empty.finalState!.resultNote!,/delt seier/);
});

test("private multiple choice also works for finalists and never accepts spectator answers",()=>{
  const {game,a,b,c}=finalGame();
  game.activeQuestion!.mode="private_choice";game.activeQuestion!.choices=["Ja","Nei"];
  game.startReading();game.openBuzzers();game.submitFriendAnswer(a.id,"Ja");game.submitFriendAnswer(b.id,"Nei");game.submitFriendAnswer(c.id,"Ja");
  assert.deepEqual(game.toPublicState().friendAnswersSubmitted,[a.id,b.id]);
  game.revealFriendAnswers();assert.equal(game.finalState!.scores[a.id],800);assert.equal(game.finalState!.scores[b.id],0);assert.equal(game.finalState!.roundPhase,"resolved");
  assert.equal(game.toPublicState().revealedQuestion?.answer,"Ja");
});

test("restored games keep scores, question usage and Final state but pause and clear presence",()=>{
  const {game,a}=finalGame();game.startReading();game.openBuzzers();game.registerBuzz(a.id);game.markCorrect(a.id);
  const restored=BaseGameEngine.restore(game.exportState());
  assert.equal(restored.paused,true);assert.ok(restored.teams.every(t=>!t.connected));
  assert.deepEqual(restored.finalState,game.finalState);assert.deepEqual(restored.reservedFinalQuestionIds,game.reservedFinalQuestionIds);
  restored.advanceFinal();assert.equal(restored.finalState!.currentIndex,0);
  restored.resume();restored.advanceFinal();assert.equal(restored.finalState!.currentIndex,1);
});

test("undo restores adjudication and scores, pauses the game and preserves live presence",()=>{
  const {game,team}=activeGame();const id=game.activeQuestion!.id;game.startReading();game.openBuzzers();game.registerBuzz(team.id);game.markCorrect(team.id);
  assert.ok(game.toHostState().canUndo);assert.equal(game.activeQuestion,null);
  game.setConnected(team.id,false);game.undo();
  const restored=game.teams.find(t=>t.id===team.id)!;
  assert.equal(restored.score,0);assert.equal(restored.connected,false);assert.equal(game.paused,true);assert.equal(game.phase,"adjudicating");assert.equal(game.activeQuestion!.id,id);
  game.resume();game.markWrong(team.id);assert.equal(restored.score,0);game.undo();assert.equal(game.teams[0].score,0);
});

test("replacement clears answers and buzzes without reusing the old question; undo restores it",()=>{
  const {game,team}=activeGame();game.startReading();game.openBuzzers();game.registerBuzz(team.id);const old=game.activeQuestion!.id;
  assert.equal(game.replaceQuestion(),true);assert.notEqual(game.activeQuestion!.id,old);assert.equal(game.phase,"map");assert.deepEqual(game.buzzOrder,[]);assert.equal(game.questionPool.find(q=>q.id===old)!.status,"used");
  game.undo();assert.equal(game.activeQuestion!.id,old);assert.equal(game.phase,"adjudicating");assert.equal(game.currentResponderId(),team.id);
});

test("answer warning fires once after seven seconds without penalty or releasing the responder",()=>{
  const {game,team}=activeGame();game.addTeam("B");game.startReading();game.openBuzzers();
  assert.equal(game.clock.remainingMs,15000);game.registerBuzz(team.id);
  assert.equal(game.clock.remainingMs,7000);const due=game.clock.deadline!;
  assert.equal(game.tick(due-1),false);assert.equal(game.tick(due),true);
  assert.equal(team.score,0);assert.equal(game.phase,"adjudicating");assert.equal(game.currentResponderId(),team.id);assert.ok(game.clock.warningId);
  const id=game.clock.warningId;assert.equal(game.tick(due+60000),false);assert.equal(game.clock.warningId,id);
  game.markWrong(team.id);assert.equal(team.score,0);assert.equal(game.phase,"buzzing");
});

test("pause/recovery preserve the warning clock and a host can accept an answer after its warning deadline",()=>{
  const {game,team}=activeGame();game.startReading();game.openBuzzers();game.registerBuzz(team.id);
  game.pause();const remaining=game.clock.remainingMs;assert.equal(game.clock.deadline,null);assert.equal(game.tick(Date.now()+60000),false);
  const restored=BaseGameEngine.restore(game.exportState());assert.equal(restored.clock.remainingMs,remaining);assert.equal(restored.paused,true);restored.resume();assert.equal(restored.clock.kind,"answer");
  game.resume();game.clock.deadline=Date.now()-1;game.markCorrect(team.id);assert.ok(team.score>0);assert.equal(game.phase,"route_choice");
});

test("question deadline ends normal buzzing and auto-reveals private choices",()=>{
  const {game}=activeGame();game.startReading();game.openBuzzers();game.tick(game.clock.deadline!);assert.equal(game.phase,"dead_question");assert.equal(game.clock.kind,null);
  const privateGame=activeGame();privateGame.game.activeQuestion!.mode="private_choice";privateGame.game.activeQuestion!.choices=["Ja","Nei"];privateGame.game.activeQuestion!.answer="Ja";
  privateGame.game.startReading();privateGame.game.openBuzzers();privateGame.game.submitFriendAnswer(privateGame.team.id,"Ja");privateGame.game.tick(privateGame.game.clock.deadline!);
  assert.ok(privateGame.team.score>0);assert.equal(privateGame.game.revealedQuestion?.answer,"Ja");
});

test("an early end with tied main leaders requires choosing only one first qualifier",()=>{
  const game=new GameEngine("CUTOFF");const a=game.addTeam("A"),b=game.addTeam("B"),c=game.addTeam("C");a.score=600;b.score=600;c.score=400;
  game.finishRoutePhase();assert.equal(game.phase,"qualification");assert.equal(game.qualificationPurpose,"first");
  game.selectFirstQualifier(c.id);assert.equal(game.phase,"qualification");
  game.selectFinalists([a.id,b.id]);assert.equal(game.phase,"qualification");
  game.selectFirstQualifier(a.id);assert.equal(game.phase,"playoff");assert.equal(a.qualifiedForFinal,true);assert.equal(b.qualifiedForFinal,false);
});

test("lobby teams can be edited/removed, but the roster is locked once reading begins",()=>{
  const game=new GameEngine("ROSTER");const a=game.registerTeam("A",["P1","P2"])!,b=game.registerTeam("B",["P3","P4"])!;
  game.updateTeam(a.id,"Nytt navn",["Spiller 1","Spiller 2"]);assert.equal(a.name,"Nytt navn");
  game.removeTeam(b.id);assert.equal(game.teams.length,1);
  game.activateCurrentNode();game.startReading();game.removeTeam(a.id);game.updateTeam(a.id,"Feil",["X","Y"]);
  assert.equal(game.teams.length,1);assert.equal(a.name,"Nytt navn");assert.equal(game.registerTeam("C",["P5","P6"]),null);
});

test("Final deductions and old saved negative scores are floored at zero",()=>{
  const {game,a,b}=finalGame();game.startReading();game.openBuzzers();game.registerBuzz(a.id);game.markWrong(a.id);
  assert.equal(game.finalState!.scores[a.id],0);assert.equal(game.finalState!.roundPhase,"buzzing");
  game.adjustScore(b.id,-1000);assert.equal(game.finalState!.scores[b.id],0);
  const snapshot=game.exportState() as any;snapshot.teams[0].score=-1000;snapshot.finalState.scores[a.id]=-500;
  const restored=BaseGameEngine.restore(snapshot);assert.equal(restored.teams[0].score,0);assert.equal(restored.finalState!.scores[a.id],0);
});

test("Gutta stays 500 points and only T1/T2 questions may enter the Final",()=>{
  for(const tier of ["T1","T5"] as const){
    const pool:Question[]=Array.from({length:9},(_,i)=>({id:`G${i}`,category:"Gutta",tier,prompt:"Hvem?",answer:"A",acceptedAlternatives:[],status:"unused",mode:"buzzer"}));
    const game=new BaseGameEngine("GUTTA",pool);const a=game.addTeam("A"),b=game.addTeam("B");game.activateCurrentNode();assert.equal(game.toPublicState().activeQuestionPublic!.points,500);
    a.score=800;game.startReading();game.openBuzzers();game.registerBuzz(a.id);game.markWrong(a.id);assert.equal(a.score,300);
    game.registerBuzz(b.id);game.markCorrect(b.id);assert.equal(b.score,500);
    game.finishRoutePhase();
    if(tier==="T1"){game.startReading();game.openBuzzers();game.registerBuzz(a.id);game.markCorrect(a.id);assert.equal(game.finalState!.scores[a.id],1);}
    else assert.equal(game.finalState!.questionIds.length,0);
  }
});


test("revealed cards can be dismissed, shown again, and reset for the next reading", () => {
  const {game, team} = activeGame();
  game.dismissQuestionCard(); // cannot hide an unanswered question
  assert.equal(game.toPublicState().questionCardDismissed, false);
  game.startReading(); game.openBuzzers(); game.registerBuzz(team.id); game.markWrong(team.id);
  game.revealQuestion();
  assert.equal(game.toHostState().canDismissQuestionCard, true);
  game.dismissQuestionCard();
  assert.equal(game.toPublicState().revealedQuestion, null);
  assert.equal(game.toPublicState().questionCardDismissed, true);
  assert.equal(game.toHostState().canDismissQuestionCard, false);
  game.revealQuestion();
  assert.ok(game.toPublicState().revealedQuestion);
  assert.equal(game.toPublicState().questionCardDismissed, false);
  game.dismissQuestionCard(); game.skipQuestion(); game.chooseRouteByHost(game.toHostState().legalNextNodeIds[0]); game.startReading();
  assert.equal(game.toPublicState().questionCardDismissed, false);
});

test("route previews consume nothing and unchosen questions remain eligible for future draws", () => {
  const pool: Question[] = Array.from({length:12}, (_,i) => ({id:`D${i}`, category:i%2 ? "History" : "Music", tier:"T5", prompt:`Q${i}`, answer:"A", acceptedAlternatives:[], status:"unused", mode:"buzzer"}));
  const game = new BaseGameEngine("DRAWS", pool);
  game.reservedFinalQuestionIds = [];
  game.reservedPlayoffQuestionIds = [];
  game.map = generateRouteMap(game.questionPool);
  assert.ok(game.map.nodes.every(n => n.questionId === null));
  assert.equal(game.questionPool.filter(q => q.status === "unused").length, 12);
  game.activateCurrentNode();
  const seen = new Set([game.activeQuestion!.id]);
  for (let i=0; i<8; i++) {
    const team = game.teams[0] ?? game.addTeam("Draw team");
    game.phase = "route_choice"; game.controllingTeamId = team.id;
    const legal = game.map.nodes.filter(n => n.status === "available");
    const chosen = legal[i % legal.length];
    const expectedCategory = chosen.category;
    game.chooseRouteByHost(chosen.id);
    assert.equal(game.activeQuestion!.category, expectedCategory);
    assert.equal(game.activeQuestion!.tier, "T5");
    assert.ok(!seen.has(game.activeQuestion!.id));
    seen.add(game.activeQuestion!.id);
    assert.equal(game.questionPool.filter(q => q.status === "used").length, seen.size);
    assert.ok(game.map.nodes.filter(n => n.id !== game.activeNodeId && n.step > game.map.currentStep).every(n => n.questionId === null));
  }
});

test("depleted previews refresh without reserving or using any questions", () => {
  const game = new GameEngine("LABEL");
  const future = game.map.nodes.find(n => n.step === 2)!;
  future.category = "Depleted";
  const before = JSON.stringify(game.questionPool);
  const refreshed = refreshRouteOptions(game.map, game.questionPool);
  const label = refreshed.nodes.find(n => n.id === future.id)!;
  assert.notEqual(label.category, "Depleted");
  assert.ok(game.questionPool.some(q => q.status === "unused" && q.category === label.category && (q.category === "Gutta" || q.tier === label.tier)));
  assert.equal(JSON.stringify(game.questionPool), before);
});

test("Gutta previews get 1.5x category weight even outside their stored tier", () => {
  const pool: Question[] = [
    {id:"G", category:"Gutta", tier:"T5", prompt:"Who?", answer:"A", acceptedAlternatives:[], status:"unused"},
    ...Array.from({length:20}, (_,i) => ({id:`H${i}`, category:"History", tier:"T1" as const, prompt:"When?", answer:"A", acceptedAlternatives:[], status:"unused" as const})),
  ];
  const originalRandom = Math.random;
  let gutta = 0;
  try {
    for (let i=0; i<1000; i++) {
      Math.random = () => (i+.5)/1000;
      if (routeOptions("T1", pool).category === "Gutta") gutta++;
    }
  } finally { Math.random = originalRandom; }
  assert.equal(gutta, 600); // 1.5 / (1.5 + 1), independent of bank size
});


test("a correct route answer automatically reveals fasit and the host can toggle back to the map", () => {
  const {game, team} = activeGame();
  const question = game.activeQuestion!;
  game.startReading(); game.openBuzzers(); game.registerBuzz(team.id); game.markCorrect(team.id);
  assert.equal(game.phase, "route_choice");
  assert.equal(game.toPublicState().revealedQuestion?.answer, question.answer);
  assert.equal(game.toPublicState().revealedQuestion?.prompt, question.prompt);
  assert.equal(game.toHostState().canDismissQuestionCard, true);
  game.dismissQuestionCard();
  assert.equal(game.toPublicState().revealedQuestion, null);
  game.revealQuestion();
  assert.equal(game.toPublicState().revealedQuestion?.answer, question.answer);
});

test("end round, undo and resume restore route ownership, scores, pool and a working host choice", () => {
  const {game, team} = activeGame();
  game.addTeam("Beta");
  game.startReading(); game.openBuzzers(); game.registerBuzz(team.id); game.markCorrect(team.id);
  const before = game.toPublicState();
  const pool = JSON.stringify(game.questionPool);
  assert.equal(before.currentResponderId, null);
  assert.deepEqual(before.buzzOrder, []);
  const points = team.score;
  game.finishRoutePhase();
  assert.equal(game.phase, "final");
  game.undo();
  assert.equal(game.phase, "route_choice");
  assert.equal(game.paused, true);
  assert.equal(game.finalState, null);
  assert.equal(game.controllingTeamId, team.id);
  assert.equal(game.teams[0].score, points);
  assert.equal(game.teams[0].qualifiedForFinal, false);
  assert.equal(JSON.stringify(game.questionPool), pool);
  assert.deepEqual(game.toPublicState().legalNextNodeIds, before.legalNextNodeIds);
  const target = before.legalNextNodeIds[0];
  game.chooseRouteByHost(target);
  assert.equal(game.phase, "route_choice"); // paused actions remain blocked
  game.resume();
  game.chooseRouteByHost("illegal");
  assert.equal(game.phase, "route_choice"); // illegal host choices remain blocked
  game.chooseRouteByHost(target);
  assert.equal(game.phase, "map");
  assert.equal(game.activeNodeId, target);
  assert.ok(game.activeQuestion);
  assert.equal(game.toPublicState().currentResponderId, null);
});

test("curated final questions stay out of route draws and supply the finale",()=>{
  const pool:Question[]=Array.from({length:12},(_,i)=>({id:`CUR${i}`,category:"General",tier:"T2",prompt:`Q${i}`,answer:"A",acceptedAlternatives:[],status:"unused",mode:"buzzer"}));
  const reserved=pool.slice(0,5).map(q=>q.id);
  const game=new BaseGameEngine("CURAT",pool,reserved);
  game.reservedPlayoffQuestionIds=[]; // this fixture isolates grand-finale reservation
  game.addTeam("A");game.addTeam("B");
  game.activateCurrentNode();
  assert.ok(!reserved.includes(game.activeQuestion!.id));
  for(let i=0;i<3;i++){game.skipQuestion();game.chooseRouteByHost(game.toHostState().legalNextNodeIds[0]);assert.ok(!reserved.includes(game.activeQuestion!.id));}
  game.teams[0].score=100;game.finishRoutePhase();
  assert.deepEqual(new Set(game.finalState!.questionIds),new Set(reserved));
});

function closestGame() {
  const pool:Question[]=Array.from({length:12},(_,i)=>({id:`CLOSE${i}`,category:"Tall",tier:"T3",prompt:`Gjett tallet ${i}`,answer:"100",acceptedAlternatives:[],status:"unused",mode:"closest"}));
  const game=new BaseGameEngine("CLOSE",pool);const a=game.addTeam("A"),b=game.addTeam("B"),c=game.addTeam("C");
  game.activateCurrentNode();game.startReading();game.openBuzzers();return {game,a,b,c};
}
test("closest guesses stay private, lock on submission, and tied nearest teams share full points",()=>{
  const {game,a,b,c}=closestGame();
  assert.equal(game.clock.kind,null);assert.equal(game.clock.deadline,null);assert.equal(game.registerBuzz(a.id),false);
  game.submitFriendAnswer(a.id,"not a number");assert.equal(game.friendAnswers[a.id],undefined);
  game.submitFriendAnswer(a.id,"90");game.submitFriendAnswer(a.id,"100");assert.equal(game.friendAnswers[a.id],"90");
  game.submitFriendAnswer(b.id,"110");game.submitFriendAnswer(c.id,"70");
  const pub=game.toPublicState();assert.equal(pub.revealedQuestion,null);assert.equal((pub as any).friendAnswers,undefined);assert.equal((pub.activeQuestionPublic as any).answer,undefined);
  game.setConnected(a.id,false); // submitted guesses survive a temporary disconnect
  game.revealFriendAnswers();
  assert.equal(a.score,600);assert.equal(b.score,600);assert.equal(c.score,0);assert.equal(game.phase,"route_choice");
  assert.equal(game.toPublicState().revealedQuestion?.results?.filter(row=>row.correct).length,2);
  game.dismissQuestionCard();game.revealQuestion();assert.equal(game.toPublicState().revealedQuestion?.results?.length,3);
});
test("closest answers remain open past the old deadline, through pause and recovery, until the host reveals",()=>{
  const {game,a,b,c}=closestGame();game.activeQuestion!.answer="0,2";
  game.submitFriendAnswer(a.id,"0,1");
  assert.equal(game.tick(Date.now()+600000),false);
  assert.equal(game.phase,"buzzing");assert.equal(game.toPublicState().revealedQuestion,null);
  game.pause();game.submitFriendAnswer(b.id,"0.3");assert.equal(game.friendAnswers[b.id],undefined);
  const restored=BaseGameEngine.restore(game.exportState());
  restored.resume();restored.setConnected(b.id,true);restored.setConnected(c.id,true);
  assert.equal(restored.clock.kind,null);assert.equal(restored.clock.deadline,null);
  assert.equal(restored.tick(Date.now()+600000),false);
  restored.submitFriendAnswer(b.id,"0.3");assert.equal(restored.friendAnswers[b.id],"0.3");
  restored.revealFriendAnswers();
  assert.equal(restored.teams.find(t=>t.id===a.id)!.score,600);assert.equal(restored.teams.find(t=>t.id===b.id)!.score,600);
  assert.equal(restored.teams.find(t=>t.id===c.id)!.score,0);
  restored.submitFriendAnswer(c.id,"0.2");assert.notEqual(restored.friendAnswers[c.id],"0.2");
  restored.undo();restored.resume();assert.equal(restored.phase,"buzzing");assert.equal(restored.clock.deadline,null);
  restored.submitFriendAnswer(c.id,"0.2");assert.equal(restored.friendAnswers[c.id],"0.2");
});
test("closest legacy saved deadlines are discarded on recovery and live ticks",()=>{
  const {game,a}=closestGame();
  const saved=game.exportState() as any;
  saved.clock={kind:"question",remainingMs:1,deadline:null,questionRemainingMs:1,warningId:null};
  const restored=BaseGameEngine.restore(saved);restored.resume();restored.setConnected(a.id,true);
  assert.equal(restored.clock.kind,null);assert.equal(restored.clock.deadline,null);
  restored.submitFriendAnswer(a.id,"99");assert.equal(restored.friendAnswers[a.id],"99");
  game.clock={...game.clock,kind:"question",deadline:Date.now()-1,remainingMs:0};
  assert.equal(game.tick(),false);assert.equal(game.phase,"buzzing");
  game.submitFriendAnswer(a.id,"98");assert.equal(game.friendAnswers[a.id],"98");
});
test("closest rounds score finalists, reject spectators and retain result rows",()=>{
  const {game,a,b,c}=closestGame();game.skipQuestion();for(const q of game.questionPool)q.tier="T2";game.teams[0].score=1;game.finishRoutePhase();
  game.teams[0].qualifiedForFinal=true;game.teams[1].qualifiedForFinal=true;game.playoffState=null;game.phase="map";game.finishRoutePhase();game.startReading();game.openBuzzers();
  game.submitFriendAnswer(c.id,"100");assert.equal(game.friendAnswers[c.id],undefined);
  game.submitFriendAnswer(a.id,"99");game.submitFriendAnswer(b.id,"80");game.revealFriendAnswers();
  assert.equal(game.finalState!.scores[a.id],1);assert.equal(game.finalState!.scores[b.id],0);
  assert.equal(game.finalState!.roundPhase,"resolved");assert.equal(game.toPublicState().revealedQuestion?.results?.length,2);
});
test("progressive images advance only during reading/buzzing, pause safely and support undo",()=>{
  const pool:Question[]=Array.from({length:6},(_,i)=>({id:`IMG${i}`,category:"Bilde",tier:"T3",prompt:"Hvem?",answer:"A",acceptedAlternatives:[],status:"unused",mode:"buzzer",progressiveImage:true,media:{type:"image",url:"/media/test.jpg"}}));
  const game=new BaseGameEngine("IMAGE",pool);const team=game.addTeam("A");game.activateCurrentNode();
  game.advanceImage();assert.equal(game.imageRevealStage,0);game.startReading();game.advanceImage();assert.equal(game.toPublicState().imageRevealStage,1);
  game.undo();assert.equal(game.imageRevealStage,0);assert.equal(game.paused,true);game.advanceImage();assert.equal(game.imageRevealStage,0);
  game.resume();game.openBuzzers();for(let i=0;i<5;i++)game.advanceImage();assert.equal(game.imageRevealStage,3);
  game.registerBuzz(team.id);game.markCorrect(team.id);assert.equal(game.toPublicState().revealedQuestion?.media?.url,"/media/test.jpg");
});

test("feedback reports actual point deductions, correct answers and qualifications without repeating after undo",()=>{
  const {game,team}=activeGame();
  game.startReading();game.openBuzzers();game.registerBuzz(team.id);game.markWrong(team.id);
  assert.equal(game.toPublicState().feedback?.kind,"wrong");assert.equal(game.feedback?.points,0);
  game.undo();assert.equal(game.feedback,null);game.resume();
  game.markCorrect(team.id);const scored=game.toPublicState().feedback;assert.equal(scored?.kind,"correct");assert.ok(scored!.points!>0);
  const id=scored!.id;game.markCorrect(team.id);assert.equal(game.toPublicState().feedback!.id,id);
  const qualifier=activeGame();qualifier.team.score=20000;qualifier.game.startReading();qualifier.game.openBuzzers();qualifier.game.registerBuzz(qualifier.team.id);qualifier.game.markCorrect(qualifier.team.id);
  assert.equal(qualifier.game.feedback?.kind,"qualified");
});


function movieGame() {
  const pool:Question[]=Array.from({length:20},(_,i)=>({id:`PIX${i}`,category:"Gjett filmen",tier:"T1",prompt:"Hvilken film?",answer:"A",acceptedAlternatives:[],status:"unused",mode:"buzzer",progressiveImage:true,media:{type:"image",url:"/question-packs/gjett-filmen/frame-01.jpg",effect:"pixelated"}}));
  const game=new BaseGameEngine("PIXEL",pool);const a=game.addTeam("Alpha"),b=game.addTeam("Beta");game.activateCurrentNode();return {game,a,b,pool};
}
test("movie image rewards decrease with each reveal and the awarded score matches the public reward",()=>{
  for(let stage=0;stage<4;stage++){
    const {game,a}=movieGame();game.startReading();for(let i=0;i<stage;i++)game.advanceImage();
    const reward=[1000,800,600,400][stage];assert.equal(game.toPublicState().activeQuestionPublic!.points,reward);
    game.openBuzzers();game.registerBuzz(a.id);game.markCorrect(a.id);
    assert.equal(a.score,reward);assert.equal(game.feedback?.points,reward);assert.equal(game.toPublicState().revealedQuestion?.media?.url,"/question-packs/gjett-filmen/frame-01.jpg");
  }
});
test("wrong movie guesses deduct the current reveal value at every stage",()=>{
  for(let stage=0;stage<4;stage++){
    const {game,a}=movieGame();a.score=3000;game.startReading();
    for(let i=0;i<stage;i++)game.advanceImage();
    const points=[1000,800,600,400][stage];
    game.openBuzzers();game.registerBuzz(a.id);game.markWrong(a.id);
    assert.equal(a.score,3000-points);assert.equal(game.feedback?.points,-points);
    assert.equal(game.registerBuzz(a.id),false);
  }
});
test("wrong movie guesses deduct points; all teams can retry only after the next reveal",()=>{
  const {game,a,b}=movieGame();a.score=2000;b.score=1000;game.startReading();game.openBuzzers();
  game.registerBuzz(a.id);game.markWrong(a.id);assert.equal(game.registerBuzz(a.id),false);
  assert.equal(game.toPublicState().activeQuestionPublic!.points,1000);assert.equal(a.score,1000);
  game.registerBuzz(b.id);game.markWrong(b.id);assert.equal(b.score,0);assert.equal(game.phase,"buzzing");assert.ok(game.activeQuestion);assert.equal(game.toHostState().statistics.completedQuestions,0);
  assert.equal(game.registerBuzz(a.id),false);game.advanceImage();assert.deepEqual(game.lockedOutTeamIds,[]);
  assert.equal(game.toPublicState().activeQuestionPublic!.points,800);assert.equal(game.registerBuzz(a.id),true);game.markCorrect(a.id);assert.equal(a.score,1800);
  assert.equal(game.toHostState().statistics.completedQuestions,1);
});
test("movie reveal supports pause, undo and recovery without dropping lockouts or stage",()=>{
  const {game,a}=movieGame();game.startReading();game.openBuzzers();game.registerBuzz(a.id);game.markWrong(a.id);game.advanceImage();
  game.undo();assert.equal(game.imageRevealStage,0);assert.ok(game.lockedOutTeamIds.includes(a.id));game.advanceImage();assert.equal(game.imageRevealStage,0);
  game.resume();game.advanceImage();assert.equal(game.imageRevealStage,1);assert.deepEqual(game.lockedOutTeamIds,[]);
  const restored=BaseGameEngine.restore(game.exportState());assert.equal(restored.imageRevealStage,1);assert.equal(restored.toPublicState().activeQuestionPublic!.points,800);
});
test("movie stage timeout waits for a reveal; final stage timeout resolves normally",()=>{
  const {game,a}=movieGame();game.startReading();game.openBuzzers();game.tick(game.toPublicState().questionClock.deadline!+1);
  assert.equal(game.phase,"buzzing");assert.equal(game.registerBuzz(a.id),false);assert.ok(game.activeQuestion);assert.equal(game.toHostState().statistics.completedQuestions,0);
  game.advanceImage();assert.equal(game.registerBuzz(a.id),true);game.markWrong(a.id);
  // Advance while no one is currently answering; at the last stage normal expiry applies.
  game.advanceImage();game.advanceImage();game.tick(game.toPublicState().questionClock.deadline!+1);
  assert.equal(game.phase,"dead_question");assert.equal(game.toHostState().statistics.completedQuestions,1);
});
test("movie category is available at every route difficulty without changing Gutta points",()=>{
  const {pool}=movieGame();for(const tier of ["T1","T2","T3","T4","T5"] as const)assert.equal(routeOptions(tier,pool).category,"Gjett filmen");
});


function hardFinalFixture() {
  const pool:Question[]=Array.from({length:40},(_,i)=>({id:`HARD${i}`,category:"General",tier:i<8?"T1":i<16?"T2":"T5",prompt:`Q${i}`,answer:"A",acceptedAlternatives:[],status:"unused",mode:"buzzer"}));
  const game=new BaseGameEngine("HARD1",pool);
  const a=game.addTeam("A"),b=game.addTeam("B");
  return {game,a,b};
}

test("automatic finale reserves seven T1/T2 questions and protects them from route, playoff and duel draws",()=>{
  const {game}=hardFinalFixture();
  assert.equal(game.reservedFinalQuestionIds.length,7);
  assert.ok(game.reservedFinalQuestionIds.every(id=>["T1","T2"].includes(game.questionPool.find(q=>q.id===id)!.tier)));
  assert.ok([...game.reservedPlayoffQuestionIds,...game.reservedDuelQuestionIds].every(id=>!game.reservedFinalQuestionIds.includes(id)));
  game.activateCurrentNode();
  for(let i=0;i<8;i++){assert.ok(!game.reservedFinalQuestionIds.includes(game.activeQuestion!.id));game.skipQuestion();game.chooseRouteByHost(game.toHostState().legalNextNodeIds[0]);}
  assert.ok(game.reservedFinalQuestionIds.every(id=>game.questionPool.find(q=>q.id===id)!.status==="unused"));
});

test("finale replacements and sudden death never fall back to easy questions, even if only easy questions remain",()=>{
  const {game,a,b}=hardFinalFixture();
  // Exhaust all hard questions outside the protected finale set; leave easy ones unused.
  for(const q of game.questionPool)if(["T1","T2"].includes(q.tier)&&!game.reservedFinalQuestionIds.includes(q.id))q.status="used";
  a.qualifiedForFinal=true;b.qualifiedForFinal=true;game.finishRoutePhase();delete game.finalState!.targetCorrect;
  assert.equal(game.finalState!.questionIds.length,5);
  assert.equal(game.replaceQuestion(),true);assert.ok(["T1","T2"].includes(game.activeQuestion!.tier));
  for(let i=0;i<5;i++){game.skipQuestion();game.advanceFinal();}
  assert.equal(game.finalState!.suddenDeath,true);assert.ok(["T1","T2"].includes(game.activeQuestion!.tier));
  game.skipQuestion();game.advanceFinal();
  assert.equal(game.phase,"ended");assert.equal(game.finalState!.winnerIds.length,2);
  assert.ok(game.questionPool.some(q=>q.tier==="T5"&&q.status==="unused"));
  assert.ok(game.finalState!.questionIds.every(id=>["T1","T2"].includes(game.questionPool.find(q=>q.id===id)!.tier)));
  assert.match(game.finalState!.resultNote!,/T1\/T2/);
});

test("manual hard finale choices keep priority while obsolete easy reservations are ignored",()=>{
  const source=hardFinalFixture().game.questionPool;
  const hard=source.slice(8,13).map(q=>q.id),easy=source[20].id;
  const game=new BaseGameEngine("PREF1",source,[...hard,easy]);
  assert.ok(!game.reservedFinalQuestionIds.includes(easy));
  const a=game.addTeam("A"),b=game.addTeam("B");a.qualifiedForFinal=true;b.qualifiedForFinal=true;
  game.finishRoutePhase();assert.deepEqual(new Set(game.finalState!.questionIds),new Set(hard));
});


test("negative lobby starting scores survive correct answers, penalties, pause, undo and recovery",()=>{
  const game=new BaseGameEngine("START",Array.from({length:18},(_,i)=>({id:`START${i}`,category:"Test",tier:"T5",prompt:"Q",answer:"A",acceptedAlternatives:[],status:"unused",mode:"buzzer"} as Question)));
  const a=game.addTeam("Handicap"),b=game.addTeam("Normal");
  assert.equal(game.setStartingScore(a.id,-1000),true);
  assert.equal(a.score,-1000);assert.equal(a.startingScore,-1000);
  game.adjustScore(a.id,-100);assert.equal(a.score,-1100);assert.equal(a.startingScore,-1100);
  game.undo();game.resume();assert.equal(game.teams[0].score,-1000);
  game.activateCurrentNode();game.startReading();game.openBuzzers();game.registerBuzz(a.id);game.markWrong(a.id);
  assert.equal(game.teams[0].score,-1000); // no reset to zero and no drop below the handicap floor
  game.undo();game.resume();game.markCorrect(a.id);
  assert.equal(game.teams[0].score,-800);assert.equal(game.teams[1].score,0);
  const restored=BaseGameEngine.restore(game.exportState());
  assert.equal(restored.teams[0].score,-800);assert.equal(restored.teams[0].startingScore,-1000);
  restored.resume();restored.adjustScore(a.id,-100);assert.equal(restored.teams[0].score,-900);
  restored.undo();assert.equal(restored.teams[0].score,-800);assert.equal(restored.paused,true);
  assert.equal(restored.setStartingScore(a.id,-5000),false);assert.equal(restored.teams[0].startingScore,-1000);
  assert.equal(b.score,0);
});

test("starting scores validate integers, allow bonuses, and lock once play begins",()=>{
  const game=new BaseGameEngine("START",[]),a=game.addTeam("A");
  for(const score of [NaN,Infinity,-Infinity,0.5,100001,-100001])assert.equal(game.setStartingScore(a.id,score),false);
  assert.equal(game.setStartingScore("missing",-1000),false);
  assert.equal(game.setStartingScore(a.id,500),true);assert.equal(a.score,500);
  game.adjustScore(a.id,-1000);assert.equal(a.score,-500);
  assert.equal(game.toPublicState().teams[0].score,-500);
  game.phase="reading";assert.equal(game.setStartingScore(a.id,-2000),false);
});

test("private questions with no correct answers wait for the host route choice",()=>{
  const {game,team}=activeGame();
  game.activeQuestion!.mode="private_choice";game.activeQuestion!.choices=["A","B"];game.activeQuestion!.answer="A";
  game.startReading();game.openBuzzers();game.submitFriendAnswer(team.id,"B");game.revealFriendAnswers();
  assert.equal(game.phase,"route_choice");assert.equal(game.activeQuestion,null);
  const nodeId=game.toHostState().legalNextNodeIds[0];assert.ok(nodeId);
  game.chooseRouteByHost(nodeId);assert.equal(game.phase,"map");assert.equal(game.activeNodeId,nodeId);
});

import {chooseRoute as chooseMapRoute, legalNextNodeIds as mapLegalNextNodeIds} from "./map.js";
function guttaOfferPool(): Question[] {
  return [{id:"UNPICKED-GUTTA",category:"Gutta",tier:"T3",prompt:"Gutta?",answer:"A",acceptedAlternatives:[],status:"unused"},
    ...(["T1","T2","T3","T4","T5"] as const).flatMap(tier=>Array.from({length:12},(_,i)=>({id:`${tier}-${i}`,category:"General",tier,prompt:"Q",answer:"A",acceptedAlternatives:[],status:"unused" as const})))];
}
test("Gutta is reachable at least once per five route steps even when never picked",()=>{
  const original=Math.random;Math.random=()=>0.999;
  try {
    const pool=guttaOfferPool(),before=JSON.stringify(pool);
    let map=generateRouteMap(pool),misses=0,offers=0;
    for(let step=1;step<=30;step++) {
      const legal=new Set(mapLegalNextNodeIds(map));
      const choices=map.nodes.filter(node=>legal.has(node.id));
      assert.ok(choices.length);
      const gutta=choices.find(node=>node.category==="Gutta");
      misses=gutta?0:misses+1;if(gutta)offers++;
      assert.ok(misses<5,`Gutta absent for ${misses} steps at step ${step}`);
      assert.ok(map.nodes.every(node=>node.questionId===null));
      const chosen=choices.find(node=>node.category!=="Gutta")??choices[0];
      map=chooseMapRoute(map,chosen.id,pool);
      // Repeated refreshes during one question do not advance offer history.
      const count=map.stepsWithoutGuttaOffer;
      map=refreshRouteOptions(refreshRouteOptions(map,pool),pool);
      assert.equal(map.stepsWithoutGuttaOffer,count);
    }
    assert.ok(offers>=6);assert.equal(JSON.stringify(pool),before);
  } finally {Math.random=original;}
});
test("Gutta guarantee uses accessible paths and works for committed single-choice steps",()=>{
  const original=Math.random;Math.random=()=>0.999;
  try {
    const pool=guttaOfferPool();let map=generateRouteMap(pool);
    map=chooseMapRoute(map,mapLegalNextNodeIds(map)[0],pool);
    map=chooseMapRoute(map,mapLegalNextNodeIds(map)[0],pool);
    assert.equal(mapLegalNextNodeIds(map).length,1);
    const legal=mapLegalNextNodeIds(map)[0];
    map={...map,stepsWithoutGuttaOffer:4,nodes:map.nodes.map(node=>({...node,category:node.id===legal?"General":node.tier?"Gutta":null}))};
    const before=JSON.stringify(map);const refreshed=refreshRouteOptions(map,pool);
    assert.equal(refreshed.nodes.find(node=>node.id===legal)!.category,"Gutta");
    assert.equal(JSON.stringify(map),before);
  } finally {Math.random=original;}
});
test("no Gutta guarantee uses exhausted or after-game-only questions",()=>{
  const pool=guttaOfferPool();pool[0].status="used";
  pool.push({...pool[0],id:"BONUS-GUTTA",status:"unused",afterGameOnly:true});
  const map={...generateRouteMap(pool),stepsWithoutGuttaOffer:20};
  const refreshed=refreshRouteOptions(map,pool);
  const legal=new Set(mapLegalNextNodeIds(refreshed));
  assert.ok(refreshed.nodes.filter(node=>legal.has(node.id)).every(node=>node.category!=="Gutta"));
});
test("Gutta offer history survives undo and recovery and is inferred for older saves",()=>{
  const original=Math.random;Math.random=()=>0.999;
  try {
    const pool=guttaOfferPool();let map=generateRouteMap(pool);
    for(let i=0;i<4;i++)map=chooseMapRoute(map,mapLegalNextNodeIds(map)[0],pool);
    const legacy=structuredClone(map);delete legacy.stepsWithoutGuttaOffer;
    legacy.nodes=legacy.nodes.map(node=>({...node,category:node.tier?"General":null}));
    const restored=refreshRouteOptions(legacy,pool);
    const legal=new Set(mapLegalNextNodeIds(restored));
    assert.ok(restored.nodes.some(node=>legal.has(node.id)&&node.category==="Gutta"));
    const game=new BaseGameEngine("GAP1",pool);game.map=map;
    game.reservedFinalQuestionIds=[];game.reservedPlayoffQuestionIds=[];game.reservedDuelQuestionIds=[];
    game.phase="route_choice";
    const before=structuredClone(game.map);game.chooseRouteByHost(mapLegalNextNodeIds(game.map)[0]);game.undo();
    assert.deepEqual(game.map,before);
    const recovered=BaseGameEngine.restore(game.exportState());assert.deepEqual(recovered.map,before);
  } finally {Math.random=original;}
});

test("rejecting a Gutta path leaves its question unused and drawable on a later offer",()=>{
  const original=Math.random;Math.random=()=>0.999;
  try {
    const pool=guttaOfferPool(),game=new BaseGameEngine("REUSE",pool);
    game.reservedFinalQuestionIds=[];game.reservedPlayoffQuestionIds=[];game.reservedDuelQuestionIds=[];
    game.map=generateRouteMap(game.questionPool);game.activateCurrentNode();
    let rejected=false,drawn=false;
    for(let i=0;i<12 && !drawn;i++) {
      game.skipQuestion();
      const legal=new Set(game.toHostState().legalNextNodeIds);
      const choices=game.map.nodes.filter(node=>legal.has(node.id));
      const gutta=choices.find(node=>node.category==="Gutta");
      const other=choices.find(node=>node.category!=="Gutta");
      if(gutta && !rejected && other) {
        assert.equal(gutta.questionId,null);game.chooseRouteByHost(other.id);rejected=true;
        assert.equal(game.questionPool.find(q=>q.id==="UNPICKED-GUTTA")!.status,"unused");
      } else if(gutta && rejected) {
        game.chooseRouteByHost(gutta.id);drawn=true;
        assert.equal(game.activeQuestion!.id,"UNPICKED-GUTTA");
        assert.equal(game.questionPool.find(q=>q.id==="UNPICKED-GUTTA")!.status,"used");
      } else {game.chooseRouteByHost((other??choices[0]).id);}
    }
    assert.equal(rejected,true);assert.equal(drawn,true);
  } finally {Math.random=original;}
});


test("race finale continues beyond five questions, wrong answers retain markers, fifth correct wins and undo restores",()=>{
  const {game,a,b,c}=finalGame(20,false);
  assert.equal(game.finalState!.targetCorrect,5);
  assert.equal(game.toPublicState().activeQuestionPublic!.points,1);
  for(let i=0;i<6;i++) {
    game.startReading();game.openBuzzers();
    assert.equal(game.registerBuzz(c.id),false);
    game.registerBuzz(a.id);
    if(i===2){game.markWrong(a.id);assert.equal(game.finalState!.scores[a.id],2);game.registerBuzz(b.id);game.markCorrect(b.id);}
    else game.markCorrect(a.id);
    if(i<5){assert.equal(game.phase,"final");game.advanceFinal();}
  }
  assert.equal(game.phase,"ended");assert.deepEqual(game.finalState!.winnerIds,[a.id]);
  assert.equal(game.finalState!.scores[a.id],5);assert.equal(game.finalState!.scores[b.id],1);
  assert.equal(a.score,400);
  game.undo();assert.equal(game.phase,"final");assert.equal(game.finalState!.scores[a.id],4);
  const restored=BaseGameEngine.restore(game.exportState());assert.equal(restored.finalState!.targetCorrect,5);assert.equal(restored.finalState!.scores[a.id],4);
});

test("race private answers reaching five together enter tiebreak; all answers settle before winner",()=>{
  const {game,a,b,c}=finalGame(20,false);
  game.finalState!.scores[a.id]=4;game.finalState!.scores[b.id]=4;
  for(let round=0;round<2;round++) {
    game.activeQuestion!.mode="private_choice";game.activeQuestion!.choices=["Ja","Nei"];
    game.startReading();game.openBuzzers();
    game.submitFriendAnswer(c.id,"Ja");assert.equal(game.friendAnswers[c.id],undefined);
    game.submitFriendAnswer(a.id,"Ja");game.submitFriendAnswer(b.id,round===0?"Ja":"Nei");game.revealFriendAnswers();
    if(round===0){assert.equal(game.phase,"final");assert.equal(game.finalState!.suddenDeath,true);assert.deepEqual(Object.values(game.finalState!.scores),[5,5]);game.advanceFinal();}
  }
  assert.equal(game.phase,"ended");assert.deepEqual(game.finalState!.winnerIds,[a.id]);assert.equal(game.finalState!.scores[a.id],6);
});

test("exhausted race waits for oral questions, validates manual markers and declares winner at five",()=>{
  const {game,a,c}=finalGame(5,false);
  game.adjustScore(c.id,1);game.adjustScore(a.id,100);assert.equal(game.finalState!.scores[a.id],0);
  game.startReading();game.openBuzzers();game.adjustScore(a.id,1);assert.equal(game.finalState!.scores[a.id],0);
  for(let i=0;i<5;i++){game.skipQuestion();game.advanceFinal();}
  assert.equal(game.phase,"final");assert.match(game.finalState!.resultNote!,/muntlige/);
  game.adjustScore(a.id,1);game.adjustScore(a.id,-1);assert.equal(game.finalState!.scores[a.id],0);
  for(let i=0;i<5;i++)game.adjustScore(a.id,1);
  assert.equal(game.phase,"ended");assert.deepEqual(game.finalState!.winnerIds,[a.id]);
});

test("new and regenerated maps permit a left turn and preserve completed route and scores",()=>{
  const game=new GameEngine("REROL");
  const a=game.addTeam("A"),b=game.addTeam("B");
  game.activateCurrentNode();game.startReading();game.openBuzzers();game.registerBuzz(a.id);game.markCorrect(a.id);
  const path=[...game.map.selectedPath],score=a.score, used=game.consumedQuestionIds();
  game.pause();
  assert.ok(game.regenerateMap());
  assert.deepEqual(game.map.selectedPath,path);assert.equal(a.score,score);
  assert.deepEqual(game.consumedQuestionIds(),used);
  assert.ok(game.map.nodes.some(n=>n.step===game.map.currentStep+1&&n.slot===0&&n.status==="available"));
  for(const n of game.map.nodes.filter(n=>n.slot===1&&n.step>game.map.currentStep&&n.step<game.map.steps&&(n.step+1)%4!==3))
    assert.ok(game.map.nodes.some(target=>target.slot===0&&n.nextNodeIds.includes(target.id)));
  assert.equal(b.score,0);
});

test("paused route roster changes preserve other teams and forbid deleting a finalist or dropping below two",()=>{
  const game=new GameEngine("ROSTR"),a=game.addTeam("A"),b=game.addTeam("B"),c=game.addTeam("C");
  game.activateCurrentNode();game.startReading();game.openBuzzers();game.registerBuzz(a.id);game.markCorrect(a.id);
  const score=a.score,path=[...game.map.selectedPath];assert.equal(game.removeTeam(c.id),false);
  game.pause();assert.equal(game.removeTeam(c.id),true);assert.equal(game.removeTeam(b.id),false);
  const d=game.registerTeam("D",["D1","D2"],undefined,true)!;assert.ok(d);assert.equal(d.connected,false);
  a.qualifiedForFinal=true;assert.equal(game.removeTeam(a.id),false);
  assert.equal(a.score,score);assert.deepEqual(game.map.selectedPath,path);assert.equal(game.toHostState().canUndo,false);
  assert.equal(game.registerTeam("uninvited",["P1","P2"]),null);
  const restored=BaseGameEngine.restore(game.exportState());assert.equal(restored.teams.length,3);assert.equal(restored.teams[0].score,score);
});

test("consumed IDs include skipped, replaced and undone clues and exclude old used questions from newer rooms",()=>{
  const old=new GameEngine("OLDER");old.activateCurrentNode();const first=old.activeQuestion!.id;
  assert.ok(old.replaceQuestion());const second=old.activeQuestion!.id;old.undo();
  assert.ok(old.consumedQuestionIds().includes(first));assert.ok(old.consumedQuestionIds().includes(second));
  const fresh=new GameEngine("FRESH");fresh.excludePreviouslyUsed(new Set(old.consumedQuestionIds()));
  assert.ok(!fresh.questionPool.some(q=>q.id===first||q.id===second));
  assert.ok(!BaseGameEngine.restore(fresh.exportState()).questionPool.some(q=>q.id===first||q.id===second));
});
