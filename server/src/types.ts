// TRIVIA NIGHT — shared domain + protocol types.
// This file is the source of truth for the WebSocket contract.
// Mirror copies live in web/src/types.ts (React) and are re-implemented
// in GDScript for the Godot client — keep all three in sync if you change this.

export type Tier = "T1" | "T2" | "T3" | "T4" | "T5";

export const TIER_POINTS: Record<Tier, number> = {
  T1: 1000,
  T2: 800,
  T3: 600,
  T4: 400,
  T5: 200,
};

export function isFinalQuestion(question: {tier: Tier}): boolean {
  return question.tier === "T1" || question.tier === "T2";
}

export function isGutta(category: string | null | undefined): boolean {
  return category?.trim().toLocaleLowerCase("nb-NO") === "gutta";
}
export function isMovieGuess(category: string | null | undefined): boolean {
  return category?.trim().toLocaleLowerCase("nb-NO") === "gjett filmen";
}
export function questionPoints(question: {category?: string | null; tier?: Tier | null}, imageRevealStage = 0): number {
  if(isMovieGuess(question.category))return [1000,800,600,400][Math.max(0,Math.min(3,Math.floor(imageRevealStage)))]!;
  return isGutta(question.category) ? 500 : question.tier ? TIER_POINTS[question.tier] : 0;
}

export type QuestionStatus = "unused" | "used" | "retired" | "needs_revision";

export interface Question {
  afterGameOnly?: boolean;
  id: string;
  category: string;
  subcategory?: string;
  tier: Tier;
  prompt: string;
  answer: string;
  acceptedAlternatives: string[];
  hostNote?: string;
  media?: { type: "image" | "audio" | "video"; url: string; effect?: "none" | "pixelated" | "blurred" | "silhouette" | "partial" };
  revealMedia?: { type: "image" | "audio"; url: string };
  status: QuestionStatus;
  lastUsedSession?: string;
  mode?: "buzzer" | "friend_group" | "private_choice" | "closest" | "sorting";
  choices?: string[];
  progressiveImage?: boolean;
}

export type NodeStatus = "locked" | "available" | "selected" | "rejected" | "completed";

export interface MapNode {
  id: string;
  step: number; // 0 = START
  slot: number; // 0..2 within the step, START has slot 0 only
  tier: Tier | null; // null for START
  category: string | null; // visible before selection so route choice is strategic
  status: NodeStatus;
  questionId: string | null; // assigned only when activated
  nextNodeIds: string[];
}

export interface RouteMap {
  stepsWithoutGuttaOffer?: number; // persisted offer history; counts reachable choices, not picks
  steps: number; // highest row currently generated; grows during play
  nodes: MapNode[]; // flattened, includes START at step 0
  selectedPath: string[]; // node ids, START first
  currentStep: number; // index of the last *selected* step (0 = at START)
}

export interface Team {
  id: string;
  name: string;
  color: string; // hex, assigned from the palette on join
  score: number;
  startingScore?: number; // negative starting scores define the main-round floor
  connected: boolean;
  qualifiedForFinal: boolean;
  finalScore?: number;
  players: string[];
  photoDataUrl?: string;
}

export type GamePhase =
  | "lobby" // waiting for teams to join
  | "map" // node activated, waiting for host to start reading
  | "reading" // host reading the question aloud, buzzers closed
  | "buzzing" // buzzers open, waiting for / collecting buzzes
  | "dead_question" // no eligible teams remain; host can reveal or skip
  | "adjudicating" // host is judging a spoken answer
  | "route_choice" // controlling team is choosing the next node
  | "qualification" // tied cutoff requires host adjudication
  | "playoff" // five-question elimination followed by a three-question duel
  | "final" // final round in progress
  | "ended";

export interface BuzzEntry {
  teamId: string;
  serverTimestamp: number;
}

export interface FinalState {
  targetCorrect?: number; // Absent in practice and legacy points finales.
  finalists: string[]; // team ids, in qualification order
  questionIds: string[];
  currentIndex: number;
  scores: Record<string, number>;
  roundPhase: "ready" | "reading" | "buzzing" | "adjudicating" | "resolved";
  winnerIds: string[];
  suddenDeath: boolean;
  resultNote: string | null;
}

export interface PlayoffState {
  stage?: "elimination" | "elimination_tiebreak" | "duel" | "duel_tiebreak";
  safeTeamIds?: string[];
  eliminatedTeamIds?: string[];
  eliminationResult?: { questionIds:string[]; scores:Record<string,number>; headStarts:Record<string,number> };

  headStarts?: Record<string, number>;
  mainScores?: Record<string, number>;
  firstQualifierId: string;
  contenders: string[];
  questionIds: string[];
  currentIndex: number;
  scores: Record<string, number>;
  roundPhase: FinalState["roundPhase"];
  suddenDeath: boolean;
}

export interface QuestionClock {
  kind: "question" | "answer" | null;
  remainingMs: number;
  deadline: number | null;
  questionRemainingMs: number;
  warningId: string | null;
}

export interface TestControllerSession {
  roomCode: string;
  teamId: string;
  sessionToken: string;
  teamName: string;
}

export interface LobbySettings { title:string; joinUrl:string; musicUrl:string }
export interface QuestionRecord {
  questionId:string; category:string; round:"main"|"playoff"|"final";
  eligibleTeamIds:string[]; resolved:boolean; skipped:boolean; voided:boolean;
  attempts:{teamId:string; correct:boolean|null; buzzMs?:number; rebound?:boolean}[];
}
export interface CategoryStats { category:string; questions:number; attempts:number; correct:number; wrong:number; accuracy:number|null }
export interface TeamStats {
  teamId:string; buzzCount:number; firstBuzzes:number; averageBuzzMs:number|null; fastestBuzzMs:number|null; slowestBuzzMs:number|null;
  correct:number; wrong:number; accuracy:number|null; questionsSeen:number; mainCorrect:number; playoffCorrect:number; finalCorrect:number;
  categories:CategoryStats[]; hardestCategory:CategoryStats|null; easiestCategory:CategoryStats|null;
}
export interface GameStats {
  trackedQuestions:number; completedQuestions:number; skippedQuestions:number; teams:TeamStats[]; categories:CategoryStats[];
  fastestBuzz:{teamId:string;milliseconds:number}|null; mostCorrectTeamIds:string[];
  hardestCategory:CategoryStats|null; easiestCategory:CategoryStats|null;
}

export interface GuttaBonusView {
  active: boolean;
  currentIndex: number;
  total: number;
  revealed: boolean;
  question: {id:string; category:string; tier:Tier; prompt:string; choices?:string[]; media?:Question["media"]; answer?:string} | null;
}

export interface GameFeedback { id:string; kind:"correct"|"wrong"|"qualified"|"final"|"winner"; teamIds:string[]; points?:number; label:string; createdAt:number }

export interface EventLogEntry {
  id: string;
  ts: number;
  message: string;
}

/** The full authoritative state. Only the host client receives this verbatim. */
export interface HostGameState {
  roomCode: string;
  isTestRoom: boolean;
  practice?: { perCategory: 1 | 2; categories: {name:string; count:number}[] };
  eventMode: boolean;
  feedback: GameFeedback | null;
  lobby: LobbySettings;
  endScreen: "winner" | "statistics";
  guttaBonus: GuttaBonusView | null;
  gameId: string;
  phase: GamePhase;
  paused: boolean;
  questionClock: QuestionClock;
  targetScore: number;
  teams: Team[];
  map: RouteMap;
  activeNodeId: string | null;
  activeQuestion: Question | null; // full question incl. answer
  buzzOrder: BuzzEntry[];
  lockedOutTeamIds: string[];
  currentResponderId: string | null;
  controllingTeamId: string | null;
  finalState: FinalState | null;
  playoffState: PlayoffState | null;
  qualificationPurpose: "first" | "second" | "elimination";
  statistics: GameStats;
  unusedGuttaCount: number;
  guttaBonusQuestion: Question | null;
  eventLog: EventLogEntry[];
  questionPoolRemaining: number;
  questionPoolTotal: number;
  friendAnswers: Record<string, string>;
  startedAt: number | null;
  questionsPlayed: number;
  imageRevealStage: number;
  canRevealQuestion: boolean;
  canDismissQuestionCard: boolean;
  canUndo: boolean;
  undoLabel: string | null;
  canManageTeams: boolean;
  canReplaceQuestion: boolean;
  legalNextNodeIds: string[];
  finalCandidateIds: string[];
}

/** Sanitized state broadcast to the TV client and team controllers — no answers. */
export interface PublicGameState {
  roomCode: string;
  isTestRoom: boolean;
  practice?: { perCategory: 1 | 2; categories: {name:string; count:number}[] };
  eventMode: boolean;
  feedback: GameFeedback | null;
  lobby: LobbySettings;
  endScreen: "winner" | "statistics";
  guttaBonus: GuttaBonusView | null;
  phase: GamePhase;
  paused: boolean;
  questionClock: QuestionClock;
  targetScore: number;
  teams: Team[];
  map: RouteMap;
  activeNodeId: string | null;
  activeQuestionPublic: {
    id: string;
    category: string;
    tier: Tier;
    points: number;
    prompt: string;
    mode?: "buzzer" | "friend_group" | "private_choice" | "closest" | "sorting";
    choices?: string[];
    progressiveImage?: boolean;
    media?: Question["media"];
  } | null;
  buzzOrder: { teamId: string }[]; // no timestamps needed publicly
  lockedOutTeamIds: string[];
  currentResponderId: string | null;
  controllingTeamId: string | null;
  finalState: FinalState | null;
  playoffState: PlayoffState | null;
  qualificationPurpose: "first" | "second" | "elimination";
  legalNextNodeIds: string[];
  finalCandidateIds: string[];
  friendAnswersSubmitted: string[];
  imageRevealStage: number;
  statistics: GameStats | null;
  questionCardDismissed: boolean;
  revealedQuestion: { prompt: string; answer: string; media?: Question["media"]; results?: {teamId:string; answer:string; correct:boolean; distance?:number}[] } | null;
}

// ---------- Client -> Server messages ----------

export type ClientMessage =
  | { type: "host:create_room"; adminKey: string; testMode?: boolean; eventMode?: boolean; practiceCount?: 1 | 2 }
  | { type: "host:list_events"; adminKey: string }
  | { type: "host:recover_event"; adminKey: string; roomCode: string }
  | { type: "host:choose_route"; roomCode: string; nodeId: string }
  | { type: "host:add_team"; roomCode: string; name?: string; players?: string[] }
  | { type: "host:team_link"; roomCode: string; teamId: string }
  | { type: "host:regenerate_map"; roomCode: string }
  | { type: "host:remove_team"; roomCode: string; teamId: string }
  | { type: "host:update_team"; roomCode: string; teamId: string; name: string; players: string[] }
  | { type: "host:set_target"; roomCode: string; targetScore: number }
  | { type: "host:resume_room"; roomCode: string; sessionToken: string }
  | { type: "team:join"; roomCode: string; teamName: string; players: string[]; photoDataUrl?: string }
  | { type: "team:resume"; roomCode: string; teamId: string; sessionToken: string }
  | { type: "team:buzz"; roomCode: string; teamId: string }
  | { type: "team:submit_friend_answer"; roomCode: string; teamId: string; answer: string }
  | { type: "tv:hello"; roomCode: string }
  | { type: "host:start_reading"; roomCode: string }
  | { type: "host:open_buzzers"; roomCode: string }
  | { type: "host:mark_correct"; roomCode: string; teamId: string }
  | { type: "host:mark_wrong"; roomCode: string; teamId: string }
  | { type: "host:skip_question"; roomCode: string }
  | { type: "host:pause"; roomCode: string }
  | { type: "host:resume"; roomCode: string }
  | { type: "host:set_starting_score"; roomCode: string; teamId: string; score: number }
  | { type: "host:adjust_score"; roomCode: string; teamId: string; delta: number }
  | { type: "host:undo"; roomCode: string }
  | { type: "host:replace_question"; roomCode: string }
  | { type: "host:finish_route"; roomCode: string }
  | { type: "host:select_duelists"; roomCode: string; teamIds: string[] }
  | { type: "host:select_finalists"; roomCode: string; teamIds: string[] }
  | { type: "host:start_gutta_bonus"; roomCode: string }
  | { type: "host:reveal_gutta_bonus"; roomCode: string }
  | { type: "host:next_gutta_bonus"; roomCode: string }
  | { type: "host:set_end_screen"; roomCode: string; screen: "winner" | "statistics" }
  | { type: "host:configure_lobby"; roomCode:string; title:string; joinUrl:string; musicUrl:string }
  | { type: "host:advance_playoff"; roomCode: string }
  | { type: "host:select_first_qualifier"; roomCode: string; teamId: string }
  | { type: "host:advance_final"; roomCode: string }
  | { type: "host:reveal_friend_answers"; roomCode: string }
  | { type: "host:advance_image"; roomCode: string }
  | { type: "host:reveal_question"; roomCode: string }
  | { type: "host:dismiss_question_card"; roomCode: string };

// ---------- Server -> Client messages ----------

export interface SavedEventSummary { roomCode: string; phase: GamePhase; teams: string[]; startedAt: number | null }

export type ServerMessage =
  | { type: "host:events"; events: SavedEventSummary[] }
  | { type: "host:team_link"; session: TestControllerSession }
  | { type: "room:created"; roomCode: string; sessionToken: string; testControllers?: TestControllerSession[] }
  | { type: "state:public"; state: PublicGameState }
  | { type: "state:host"; state: HostGameState }
  | { type: "team:joined"; teamId: string; roomCode: string; sessionToken: string }
  | { type: "error"; message: string; code?: "session_expired" };


export function numericAnswer(value: string): number | null {
  const text=value.trim();
  if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(text)) return null;
  const number=Number(text.replace(",", "."));
  return Number.isFinite(number) && Math.abs(number)<=1e15 ? number : null;
}

/** Canonical sorting answer, accepting letter sequences with arrows in the host answer. */
export function sortingOrder(value: string): string | null {
  const order=value.split(/\r?\n/,1)[0].trim().toUpperCase().replace(/[\s→–—,>-]/g, "");
  return /^[A-D]{4}$/.test(order) && new Set(order).size===4 ? order : null;
}
export function sortingChoices(prompt: string): string[] {
  const lines=prompt.split(/\r?\n/),items: string[]=[];
  for(const letter of ["A","B","C","D"]) {
    const matches=lines.filter(line=>line.startsWith(`${letter}. `));
    if(matches.length!==1 || !matches[0].slice(3).trim())return [];
    items.push(matches[0].slice(3).trim());
  }
  return new Set(items).size===4 ? items : [];
}

/** Upgrade only unambiguous older four-item text sorting questions. */
export function legacySorting(prompt:string,answer:string,id:string) {
  if(!/^Sorter\b/i.test(prompt.trim()) || !prompt.includes(":"))return null;
  const colon=prompt.indexOf(":"),instruction=prompt.slice(0,colon).trim();
  const clean=(s:string)=>s.trim().replace(/[.。]+$/,"").toLocaleLowerCase("nb-NO");
  const items=prompt.slice(colon+1).trim().replace(/[.。]+$/,"").split(/,\s*/).map(s=>s.trim());
  const ordered=answer.split(/\r?\n/,1)[0].split(/\s*→\s*/).map(s=>s.trim());
  if(items.length!==4 || ordered.length!==4 || new Set(items.map(clean)).size!==4)return null;
  const indexes=ordered.map(value=>{
    const key=clean(value),matches=items.map((item,index)=>({item:clean(item),index})).filter(({item})=>item===key||item.startsWith(key+" ")||key.startsWith(item+" "));
    return matches.length===1?matches[0].index:-1;
  });
  if(indexes.includes(-1)||new Set(indexes).size!==4)return null;
  const permutations=[[2,0,3,1],[1,3,0,2],[3,1,2,0],[1,0,3,2],[2,3,1,0],[3,0,2,1]];
  const seed=Array.from(id).reduce((sum,c)=>sum+c.charCodeAt(0),0);
  const display=permutations[seed%permutations.length];
  // Never show the items in the answer order.
  if(display.every((index,i)=>index===indexes[i]))display.reverse();
  return {format:"sorting" as const,mode:"sorting" as const,
    prompt:instruction+".\n\n"+display.map((index,i)=>`${"ABCD"[i]}. ${items[index]}`).join("\n"),
    choices:display.map(index=>items[index]),answer:indexes.map(index=>"ABCD"[display.indexOf(index)]).join(" → ")+"\n"+answer,
    hostNote:"Alle lag leverer privat rekkefølge på mobilen. 30 sekunder fra spørsmålet vises. Hele rekkefølgen må være riktig. Feil eller manglende svar gir 0 poeng."};
}
