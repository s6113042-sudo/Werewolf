import { cloneBoard, emptyBoardState, evaluateBoard, sunConditions, recordPressureVote, type BoardState } from './newRoles';
import { getRole, roleMechanic, getNightTaskSpecifications, canRoleSelfDestruct, selfDestructEndsDay, isVillagerLikeRoleId } from '../data/roles';
import {
  getBlackMarketStates, resolveTricksterExile, type RuleOptions, canPlayerSelfDestruct, computeNightDeaths, resolveAutomaticDeathRounds, resolveTimedDeathSkillTarget,
  getDeathSkillTriggers, getActiveRoleAtPhaseStart, computeWinResult, getSkillCardKey,
  getMagicSwap, applyMagicSwapTarget, getNightDeathCauseMap, getInPlayRoleEntries, buildDeathCauseMap,
  type NightAction, type NightRecord, type RoleEntry, type FireWolfBurnRecord, type WinResult,
} from '../store/gameStore';

export type DualStage = 'sheriff' | 'night_results' | 'day_switch' | 'speech' | 'vote'
  | 'prince_review' | 'prince_speech' | 'blood_results' | 'blood_switch' | 'night_switch' | 'next_night' | 'ended';
export type CardSlot = 'upper' | 'lower';
export interface CardRef { player: number; slot: CardSlot }
export interface DualDeath extends CardRef { timing: 'night' | 'day'; cause: string; batch: number }
export interface DualContext {
  badgeEnabled?: boolean;
  ruleOptions?: Partial<RuleOptions>; bloodMoonSealedNight?: number | null; nextBloodMoonSealedNight?: number;
  lovers?: [number, number] | null; slaves?: number[];
  mode?: 'single' | 'dual'; singleWinRule?: 'edge' | 'city'; boardBefore?: BoardState;
  night: number; playerCount: number; selectedRoles: RoleEntry[];
  cards: Record<number, { upper?: string; lower?: string }>;
  members: Record<string, number[]>; upperDead: number[]; dead: number[];
  actions: NightAction[]; history: NightRecord[]; goldenBabies: number[];
  burns: FireWolfBurnRecord[]; previousDreamTarget?: number;
  sheriff: number | null; usedSkills: string[];
  bishops: { id: string; player: number; slot: string }[];
  sheriffExplosionRule: 'none' | 'single' | 'double';
  sheriffExplosionCount: number; sheriffBadgeDestroyed: boolean;
  prepared?: NightRecord['settlement'];
}
export interface DeathChoice extends CardRef {
  id: string; kind: 'hunter' | 'wolf_king' | 'white_wolf' | 'bishop' | 'badge';
  timing: 'night' | 'day'; lineageId?: string;
}
export interface NightTask { actionIndex: number; skillId: string; priority: number }
export interface DualFlow {
  nightSettlement?: { deaths: DualDeath[]; pending: DeathChoice[]; boardState?: BoardState; winner: WinResult | null; audit: string[]; batch: number; handled: string[]; queuedShots: DualFlow['queuedShots'] };
  boardState?: BoardState;
  version: 1; context: DualContext; stage: DualStage;
  activeSlots: Record<number, CardSlot>; deaths: DualDeath[];
  nightResolved: boolean; nightAnnounced: boolean; bloodMoon: boolean;
  pending: DeathChoice[]; handled: string[]; usedSkills: string[];
  queuedShots: { target: number; timing: 'night' | 'day'; cause: string }[];
  bishops: DualContext['bishops']; sheriff: number | null;
  endDayRequested: boolean; winner: WinResult | null;
  agenda: NightTask[]; audit: string[]; batch: number;
  sheriffExplosionCount: number; sheriffBadgeDestroyed: boolean;
  princeVote?: {target:number|null; voters:number[]; executioner?:number; pk?:boolean};
  princeReviewed?: boolean; princeRepeat?: boolean; voteRound?: 1 | 2;
  lastExiled?: CardRef; monkVoteCard?: CardRef | null;
}

export const cardKey = (card: CardRef) => `${card.player}:${card.slot}`;
const copy = (flow: DualFlow): DualFlow => JSON.parse(JSON.stringify(flow));
export function activeCard(flow: DualFlow, player: number): CardRef {
  return { player, slot: flow.activeSlots[player] ?? 'upper' };
}
export function cardRole(flow: DualFlow, card: CardRef): string | undefined {
  const upper = card.slot === 'lower' ? [card.player] : [];
  return getActiveRoleAtPhaseStart(card.player, flow.context.mode ?? 'dual', flow.context.members, flow.context.cards, upper, flow.context.burns);
}
export function isCardDead(flow: DualFlow, card: CardRef): boolean {
  return flow.context.dead.includes(card.player) || (card.slot === 'upper' && flow.context.upperDead.includes(card.player)) ||
    flow.deaths.some(death => cardKey(death) === cardKey(card));
}
export function livingPlayers(flow: DualFlow): number[] {
  return Array.from({ length: flow.context.playerCount }, (_, i) => i + 1).filter(player => !isCardDead(flow, activeCard(flow, player)));
}
export function voteTargets(flow: DualFlow): number[] {
  const blocked = flow.nightAnnounced && flow.nightResolved ? flow.context.actions
    .filter(action => action.roleId === 'crow' && action.surroundTarget !== undefined)
    .map(action => applyMagicSwapTarget(action.surroundTarget, getMagicSwap(flow.context.actions))!)
    .filter(player => cardKey(activeCard(flow, player)) === cardKey(phaseCard(flow, player, 'night'))) : [];
  return livingPlayers(flow).filter(player => !blocked.includes(player));
}
export function registerActiveRole(flow: DualFlow, player: number, roleId: string): DualFlow {
  const card = activeCard(flow, player);
  if (isCardDead(flow, card) || flow.context.cards[player]?.[card.slot] !== undefined) return flow;
  const role = getRole(roleId);
  if (!role || role.isExtraOption || (flow.context.mode !== 'single' && role.dualIdentity === 'single_only') ||
    (role.dualIdentity === 'upper_only' && card.slot !== 'upper') || (role.dualIdentity === 'lower_only' && card.slot !== 'lower')) return flow;
  const count = Object.values(flow.context.cards).reduce((sum, pair) => sum + Number(pair.upper === roleId) + Number(pair.lower === roleId), 0);
  const inPlay = getInPlayRoleEntries(flow.context.selectedRoles, flow.context.actions, flow.context.history);
  if (count >= (inPlay.find(entry => entry.roleId === roleId)?.count ?? 0)) return flow;
  const next = copy(flow);
  next.context.cards[player] = { ...next.context.cards[player], [card.slot]: roleId };
  next.context.members[roleId] = [...new Set([...(next.context.members[roleId] ?? []), player])];
  if (roleId === 'bishop') next.bishops.push({ ...card, id: `bishop.transfer:${player}:${card.slot}` });
  return next;
}
export function deathProjection(flow: DualFlow) {
  const dead = [...flow.context.dead];
  const upper = new Set(flow.context.upperDead);
  for (const death of flow.deaths) {
    if (flow.context.mode === 'single') dead.push(death.player);
    else if (death.slot === 'upper') upper.add(death.player);
    else dead.push(death.player);
  }
  const full = [...new Set(dead)].sort((a, b) => a - b);
  return { deadPlayers: full, upperDeadPlayers: [...upper].filter(player => !full.includes(player)).sort((a, b) => a - b) };
}
export function buildNightAgenda(actions: NightAction[]): NightTask[] {
  return actions.flatMap((action, actionIndex) => getNightTaskSpecifications(action.roleId, action, action.members.length > 0)
    .map(task => ({ ...task, actionIndex })))
    .sort((a, b) => a.priority - b.priority || a.actionIndex - b.actionIndex || a.skillId.localeCompare(b.skillId));
}
export function createDualFlow(context: DualContext): DualFlow {
  const activeSlots = Object.fromEntries(Array.from({ length: context.playerCount }, (_, i) => {
    const player = i + 1;
    return [player, context.upperDead.includes(player) ? 'lower' : 'upper'];
  })) as Record<number, CardSlot>;
  const flow: DualFlow = { version: 1, context: JSON.parse(JSON.stringify(context)), stage: context.badgeEnabled === false ? 'night_results' : 'sheriff', activeSlots,
    boardState: cloneBoard(context.boardBefore ?? emptyBoardState()),
    deaths: [], nightResolved: false, nightAnnounced: false,
    bloodMoon: context.actions.some(action => action.roleId === 'blood_moon' && action.bloodMoonActivated),
    pending: [], handled: [], queuedShots: [], usedSkills: [...context.usedSkills], bishops: context.bishops.map(bishop => ({ ...bishop, slot: bishop.slot === 'single' ? 'upper' : bishop.slot })),
    sheriff: context.sheriff, endDayRequested: false, winner: null, agenda: buildNightAgenda(context.actions),
    audit: ['進入白天：保留夜間生效牌；先進行警長競選，尚未公布或結算死亡。'], batch: 0,
    sheriffExplosionCount: context.sheriffExplosionCount, sheriffBadgeDestroyed: context.sheriffBadgeDestroyed,
  };
  for (let player = 1; player <= context.playerCount; player++) {
    const card = activeCard(flow, player);
    if (!isCardDead(flow, card) && roleMechanic(cardRole(flow, card)) === 'bishop') {
      const id = getSkillCardKey('bishop.transfer', player, context.mode ?? 'dual', context.upperDead);
      if (!flow.bishops.some(bishop => bishop.id === id)) flow.bishops.push({ ...card, id });
    }
  }
  return flow;
}

function checkVictory(flow: DualFlow, timing: 'night' | 'day'): void {
  const victoryState = timing === 'day' && !flow.nightResolved && !flow.bloodMoon ? resolveNight({...copy(flow), nightSettlement:undefined}) : flow;
  const projected = deathProjection(victoryState);
  flow.winner = computeWinResult({ gameMode: flow.context.mode ?? 'dual', singleWinRule: flow.context.singleWinRule ?? 'edge', boardState: victoryState.boardState, selectedRoles: flow.context.selectedRoles,
    nightActions: flow.context.actions, nightHistory: flow.context.history, roleMembersMap: flow.context.members,
    playerCardMap: flow.context.cards, ...projected, goldenBabyPlayers: flow.context.goldenBabies, cupidLovers: flow.context.lovers, resolutionPhase: timing, idiotFlippedPlayers: flow.usedSkills.filter(id => id.startsWith('idiot.flip:')).map(id => Number(id.split(':')[1])), idiotFlippedCountsAsGod: flow.context.ruleOptions?.idiotFlippedCountsAsGod });
  flow.audit.push(`第${flow.batch}批死亡：勝利判定${flow.winner ? ` → ${flow.winner.reason}` : ' → 無勝方'}`);
  if (flow.winner) {
    if(victoryState!==flow){flow.deaths=victoryState.deaths;flow.boardState=victoryState.boardState;delete flow.nightSettlement;}
    flow.stage = 'ended'; flow.pending = []; flow.queuedShots = [];
  }
}
function phaseCard(flow: DualFlow, player: number, timing: 'night' | 'day'): CardRef {
  return timing === 'night' ? { player, slot: flow.context.upperDead.includes(player) ? 'lower' : 'upper' } : activeCard(flow, player);
}
function nightSuppressedPlayers(flow: DualFlow): number[] {
  return flow.deaths.filter(death => death.timing === 'day' && cardKey(death) === cardKey(phaseCard(flow, death.player, 'night')))
    .map(death => death.player);
}
function eligibleNightActions(flow: DualFlow): NightAction[] {
  // Night actions remain valid even when their actor subsequently dies during the day.
  // Only the deferred death event for the same card is suppressed.
  return flow.context.actions;
}
function sealed(flow: DualFlow, role: string | undefined, timing: 'night' | 'day'): boolean {
  if (timing === 'night' && flow.context.ruleOptions?.bloodMoonMode === 'day_explode' && flow.context.bloodMoonSealedNight === flow.context.night && getRole(role)?.sideCategory === 'god') return true;
  return timing === 'night' && flow.context.actions.some(action => action.roleId === 'mummy' && action.members.length > 0 && action.mummySealedRole === role);
}
function enqueueChoices(flow: DualFlow, deaths: DualDeath[], selfDestruct: number[]): void {
  const actions = eligibleNightActions(flow);
  for (const death of deaths) {
    const role = roleMechanic(cardRole(flow, death));
    const add = (kind: DeathChoice['kind'], lineageId?: string) => {
      const id = `${cardKey(death)}:${kind}:${lineageId ?? ''}`;
      if (!flow.handled.includes(id) && !flow.pending.some(choice => choice.id === id)) flow.pending.push({ ...death, id, kind, lineageId });
    };
    if (!sealed(flow, role, death.timing)) {
      const triggers = getDeathSkillTriggers([[death.player]], death.timing, actions, flow.context.members,
        flow.context.cards, death.slot === 'lower' ? [...flow.context.upperDead, death.player] : flow.context.upperDead.filter(p => p !== death.player), flow.context.mode ?? 'dual', flow.context.burns, flow.context.previousDreamTarget, flow.context.ruleOptions?.dreamwalkerDeathSealsSkills ?? true,
        flow.context.ruleOptions?.bloodMoonMode === 'day_explode' && flow.context.bloodMoonSealedNight === flow.context.night,
        getBlackMarketStates([...flow.context.history.filter(h => h.nightNumber !== flow.context.night), {nightNumber:flow.context.night,actions,summary:[]}],flow.context.night,true));
      for (const trigger of triggers) if (!(trigger.roleId === 'wolf_king' && selfDestruct.includes(death.player))) add(trigger.roleId, trigger.giftId);
      if (role === 'white_wolf' && death.timing === 'day' && selfDestruct.includes(death.player)) add('white_wolf');
      if (role === 'sharpshooter' && death.timing === 'night') {
        const shot = actions.find(action => action.roleId === 'sharpshooter' && action.members.includes(death.player) && action.sharpshooterDeclared && action.sharpshooterTarget !== undefined);
        const id = `${cardKey(death)}:sharpshooter`;
        if (shot && !flow.handled.includes(id)) {
          flow.handled.push(id);
          const target = resolveTimedDeathSkillTarget(shot.sharpshooterTarget!, 'night', actions, flow.context.members,
            flow.context.cards, flow.context.upperDead, flow.context.previousDreamTarget, flow.context.mode ?? 'dual', flow.context.burns);
          if (target !== undefined) flow.queuedShots.push({ target, timing: 'night', cause: '神射手射擊' });
        }
      }
    }
    if (!sealed(flow, 'bishop', death.timing)) for (const bishop of flow.bishops.filter(bishop => bishop.player === death.player && bishop.slot === death.slot)) add('bishop', bishop.id);
    if (flow.sheriff === death.player) add('badge');
  }
}

function loverPairsAt(flow:DualFlow,timing:'night'|'day'):[number,number][]{
  const records=[...flow.context.history.filter(r=>r.nightNumber!==flow.context.night),{nightNumber:flow.context.night,actions:flow.context.actions,summary:[]}];
  const pairs:[number,number][]=[];
  for(const record of records)for(const action of record.actions){
    if(action.roleId!=='cupid'||action.linkTargets?.length!==2)continue;
    const pair=action.linkTargets.map(p=>applyMagicSwapTarget(p,getMagicSwap(record.actions))!) as [number,number];
    if(pair.every(p=>flow.context.mode==='single'||phaseCard(flow,p,timing).slot===(action.phaseUpperDeadPlayers?.includes(p)?'lower':'upper')))pairs.push(pair);
  }
  return pairs.length ? pairs : flow.context.mode==='single' && flow.context.lovers ? [flow.context.lovers] : [];
}

function substituteSlaves(flow:DualFlow,round:number[],seen:Set<number>):number[]{
  const deaths=new Set(round);
  const records=[...flow.context.history.filter(r=>r.nightNumber!==flow.context.night),{nightNumber:flow.context.night,actions:flow.context.actions,summary:[]}];
  for(const player of round){
    if(roleMechanic(cardRole(flow,phaseCard(flow,player,'night')))!=='slave_trader')continue;
    for(const record of records){
      const action=record.actions.find(a=>a.roleId==='slave_trader'&&a.members.includes(player)&&a.slaveTarget!==undefined&&
        (flow.context.mode==='single'||(a.actorCards?.[player]??(a.phaseUpperDeadPlayers?.includes(player)?'lower':'upper'))===phaseCard(flow,player,'night').slot));
      if(!action)continue;
      const target=applyMagicSwapTarget(action.slaveTarget,getMagicSwap(record.actions))!;
      const sameCard=flow.context.mode==='single'||phaseCard(flow,target,'night').slot===(action.phaseUpperDeadPlayers?.includes(target)?'lower':'upper');
      if(target===player||!sameCard||seen.has(target)||deaths.has(target)||isCardDead(flow,phaseCard(flow,target,'night'))||!isVillagerLikeRoleId(cardRole(flow,phaseCard(flow,target,'night'))))continue;
      deaths.delete(player);deaths.add(target);break;
    }
  }
  return [...deaths];
}

function resolveBatch(flow: DualFlow, initial: number[], timing: 'night' | 'day', cause: string, selfDestruct: number[] = []): void {
  if (flow.winner) return;
  const excluded = timing === 'night' ? nightSuppressedPlayers(flow) : [];
  const initialLiving = [...new Set(initial)].filter(player => !excluded.includes(player) && !isCardDead(flow, phaseCard(flow, player, timing))).sort((a, b) => a - b);
  if (!initialLiving.length) return;
  const upper = timing === 'night' ? flow.context.upperDead : Object.entries(flow.activeSlots).filter(([, slot]) => slot === 'lower').map(([player]) => Number(player));
  const alreadyDead = Array.from({ length: flow.context.playerCount }, (_, i) => i + 1)
    .filter(player => isCardDead(flow, phaseCard(flow, player, timing)));
  const rounds = resolveAutomaticDeathRounds(initialLiving, timing, flow.context.actions, flow.context.members,
    flow.context.cards, upper, alreadyDead, flow.context.previousDreamTarget, flow.context.lovers ?? null, flow.context.mode ?? 'dual', excluded, flow.context.burns, loverPairsAt(flow,timing),timing==='night'?(round,seen)=>substituteSlaves(flow,round,seen):undefined);
  const newDeaths: DualDeath[] = [];
  const causes = timing === 'night' && cause === '夜間技能' ? getNightDeathCauseMap(rounds, flow.context.actions, flow.context.members,
    flow.context.cards, upper, flow.context.lovers ?? null, flow.context.mode ?? 'dual', flow.context.slaves ?? [], flow.context.burns, flow.context.previousDreamTarget)
    : buildDeathCauseMap(rounds, Object.fromEntries(initialLiving.map(player => [player, cause])), flow.context.actions,
      flow.context.members, flow.context.cards, upper, flow.context.lovers ?? null, flow.context.mode ?? 'dual', flow.context.burns, timing);
  // All before-win chains are marked in complete batches before any victory check.
  for (const round of rounds) {
    flow.batch++;
    for (const player of round) {
      const card = phaseCard(flow, player, timing);
      if (isCardDead(flow, card)) continue;
      const death: DualDeath = { ...card, timing, cause: causes[player] ?? cause, batch: flow.batch };
      flow.deaths.push(death); newDeaths.push(death);
      flow.audit.push(`${timing === 'night' ? '夜間' : '日間'}死亡：${player}號${card.slot === 'upper' ? '上牌' : '下牌'}（${death.cause}）`);
    }
  }
  if (!newDeaths.length) return;
  const sun = sunConditions(flow.boardState ?? emptyBoardState(), livingPlayers(flow), p => cardRole(flow, activeCard(flow, p)), flow.context.selectedRoles.some(r => roleMechanic(r.roleId) === 'sun_knight'));
  if (sun.deaths.length) {
    // Resolve the extra before-win death in this batch, then collect original death skills.
    resolveBatch(flow, sun.deaths, timing, '耀斑反噬');
    if (!flow.winner) enqueueChoices(flow, newDeaths, selfDestruct);
    return;
  }
  checkVictory(flow, timing);
  if (!flow.winner) { enqueueChoices(flow, newDeaths, selfDestruct); flushShots(flow); }
}

function flushShots(flow: DualFlow): void {
  if (flow.winner || flow.pending.length || !flow.queuedShots.length) return;
  const shots = flow.queuedShots;
  flow.queuedShots = [];
  for (const timing of ['night', 'day'] as const) {
    const batch = shots.filter(shot => shot.timing === timing);
    if (batch.length) resolveBatch(flow, batch.map(shot => shot.target), timing, [...new Set(batch.map(shot => shot.cause))].join('、'));
  }
}

/** Settle hidden night deaths before campaigning; reveal after-win choices at announcement. */
export function prepareNightSettlement(flow: DualFlow): DualFlow {
  if (flow.bloodMoon || flow.nightSettlement || flow.nightResolved || flow.winner) return flow;
  const settled = resolveNight(flow);
  if (!settled.nightResolved) return flow;
  if (settled.winner) return settled;
  const next = copy(flow);
  next.nightSettlement = { deaths:settled.deaths, pending:settled.pending, boardState:settled.boardState,
    winner:settled.winner, audit:settled.audit, batch:settled.batch, handled:settled.handled, queuedShots:settled.queuedShots };
  next.audit.push('夜間結算完成；死訊與結算後技能留待公布。');
  return next;
}

export function resolveNight(flow: DualFlow): DualFlow {
  if (flow.nightResolved || flow.winner) return flow;
  if (livingPlayers(flow).some(player => cardRole(flow, phaseCard(flow, player, 'night')) === undefined)) return flow;
  const next = copy(flow);
  if (next.nightSettlement && !next.deaths.length) {
    const settled=next.nightSettlement;
    Object.assign(next,{deaths:settled.deaths,pending:settled.pending,boardState:settled.boardState,
      winner:settled.winner,batch:settled.batch,handled:settled.handled,queuedShots:settled.queuedShots,nightResolved:true});
    next.audit.push(...settled.audit.slice(flow.audit.length));
    delete next.nightSettlement;
    return next;
  }
  delete next.nightSettlement;
  // Build the deferred agenda in priority order; gather every role action once.
  const indices = [...new Set(next.agenda.map(task => task.actionIndex))];
  const prepared = [...indices.map(index => next.context.actions[index]), ...next.context.actions.filter((_, index) => !indices.includes(index))];
  // Declared death-trigger abilities are resolved after the first victory check.
  const primary = prepared.map(action => action.roleId === 'sharpshooter' ? { ...action, sharpshooterDeclared: false } : action);
  const boardOutput: { state?: BoardState } = {};
  const initial = computeNightDeaths(primary, next.context.members, next.context.cards, next.context.upperDead,
      next.context.previousDreamTarget, next.context.lovers ?? null, next.context.mode ?? 'dual', false, [], next.context.burns, boardOutput);
  if (boardOutput.state) next.boardState = boardOutput.state;
  next.nightResolved = true;
  next.audit.push('依夜間優先級處理交換、保護、傷害；現在執行夜間死亡結算。');
  resolveBatch(next, initial, 'night', '夜間技能');
  if (!initial.length && !next.winner && next.context.mode === 'single') checkVictory(next, 'night');
  return next;
}

export function choiceTargets(flow: DualFlow, choice: DeathChoice): number[] {
  const players = Array.from({ length: flow.context.playerCount }, (_, i) => i + 1);
  return players.filter(player => (choice.kind === 'badge' || player !== choice.player) &&
    !isCardDead(flow, phaseCard(flow, player, choice.timing)) &&
    !isCardDead(flow, activeCard(flow, player)));
}
export function choiceTargetCard(flow: DualFlow, choice: DeathChoice, target: number): CardRef {
  const effective = choice.timing === 'night' && choice.kind !== 'badge' ? applyMagicSwapTarget(target, getMagicSwap(flow.context.actions))! : target;
  return phaseCard(flow, effective, choice.timing);
}
export function answerChoice(flow: DualFlow, target: number | null): DualFlow {
  if (flow.winner || !flow.pending.length) return flow;
  const choice = flow.pending[0];
  if (target !== null && !choiceTargets(flow, choice).includes(target)) return flow;
  if (choice.kind === 'bishop' && target === null && choiceTargets(flow, choice).length > 0) return flow;
  if (choice.kind === 'bishop' && target !== null && cardRole(flow, choiceTargetCard(flow, choice, target)) === undefined) return flow;
  const next = copy(flow);
  next.pending.shift(); next.handled.push(choice.id);
  next.audit.push(`${choice.player}號${choice.kind}：${target === null ? '不發動／無有效目標' : `指定${target}號`}`);
  if (choice.kind === 'badge') { next.sheriff = target; flushShots(next); return next; }
  if (choice.kind === 'bishop') {
    next.bishops = next.bishops.filter(bishop => bishop.id !== choice.lineageId);
    const effective = target === null ? null : choice.timing === 'night' ? applyMagicSwapTarget(target, getMagicSwap(next.context.actions))! : target;
    if (effective !== null && !isCardDead(next, phaseCard(next, effective, choice.timing))) {
      next.bishops.push({ id: choice.lineageId!, ...phaseCard(next, effective, choice.timing) });
      next.audit.push(`主教查驗：${effective}號${getRole(cardRole(next, phaseCard(next, effective, choice.timing)))?.name ?? '未知身分'}，繼承技能。`);
    }
    flushShots(next); return next;
  }
  if (target === null) { flushShots(next); return next; }
  const effective = resolveTimedDeathSkillTarget(target, choice.timing, next.context.actions, next.context.members,
    next.context.cards, next.context.upperDead, next.context.previousDreamTarget, next.context.mode ?? 'dual', next.context.burns);
  if (effective !== undefined) next.queuedShots.push({ target: effective, timing: choice.timing, cause: `${choice.kind}死亡技能` });
  else next.audit.push('夜間效果阻擋此次死亡技能。');
  flushShots(next);
  return next;
}

function switchCards(flow: DualFlow, timing: 'night' | 'day') {
  if (flow.context.mode === 'single') return;
  for (const death of flow.deaths.filter(death => death.timing === timing && death.slot === 'upper')) {
    if (flow.activeSlots[death.player] === 'upper') {
      flow.activeSlots[death.player] = 'lower';
      flow.audit.push(`身分切換：${death.player}號啟用下牌。`);
    }
  }
}
export function advanceDualStage(flow: DualFlow): DualFlow {
  if (flow.winner || flow.pending.length) return flow;
  const next = copy(flow);
  switch (next.stage) {
    case 'sheriff': next.stage = 'night_results'; break;
    case 'night_results':
      if (next.bloodMoon) { next.nightAnnounced = true; next.stage = next.context.mode === 'single' ? 'speech' : 'day_switch'; next.audit.push('血月假結果：不結算死亡、不判勝、不換牌。'); }
      else if (!next.nightResolved) return resolveNight(next);
      else { next.nightAnnounced = true; next.stage = next.context.mode === 'single' ? (next.endDayRequested ? 'next_night' : 'speech') : 'day_switch'; }
      break;
    case 'day_switch': switchCards(next, 'night'); next.stage = next.endDayRequested ? (next.bloodMoon ? 'blood_results' : 'night_switch') : 'speech'; break;
    case 'prince_review': return flow;
    case 'prince_speech': next.stage = 'vote'; break;
    case 'speech': next.stage = next.endDayRequested ? (next.bloodMoon ? 'blood_results' : 'night_switch') : 'vote'; break;
    case 'vote': next.stage = next.bloodMoon ? 'blood_results' : next.context.mode === 'single' ? 'next_night' : 'night_switch'; break;
    case 'blood_results':
      if (!next.nightResolved) return resolveNight(next);
      next.stage = next.context.mode === 'single' ? 'next_night' : 'blood_switch'; break;
    case 'blood_switch': switchCards(next, 'night'); next.stage = 'night_switch'; break;
    case 'night_switch': switchCards(next, 'day'); next.stage = 'next_night'; break;
  }
  return next;
}
export function electSheriff(flow: DualFlow, player: number | null): DualFlow {
  if (flow.stage !== 'sheriff' || flow.pending.length || flow.winner || (player !== null && (flow.sheriffBadgeDestroyed || !livingPlayers(flow).includes(player)))) return flow;
  const next = copy(flow); next.sheriff = player; return next;
}
export function useDaySkill(flow: DualFlow, actor: number, kind: 'self_destruct' | 'knight', target?: number): DualFlow {
  if (flow.winner || flow.pending.length || !livingPlayers(flow).includes(actor)) return flow;
  const card = activeCard(flow, actor), role = cardRole(flow, card);
  const next = copy(flow);
  if (kind === 'self_destruct') {
    if (!['sheriff', 'speech'].includes(flow.stage) || !canPlayerSelfDestruct(actor, flow.context.mode ?? 'dual', flow.context.members, flow.context.cards, flow.context.upperDead, deathProjection(flow).deadPlayers, { gargoyleMode: flow.context.ruleOptions?.gargoyleMode, bigGrayWolfCanSelfDestruct: flow.context.ruleOptions?.bigGrayWolfCanSelfDestruct, selectedRoles: flow.context.selectedRoles, nightActions: flow.context.actions, nightHistory: flow.context.history, currentNight: flow.context.night, fireWolfUsed: flow.context.history.some(r => r.actions.some(a => a.fireWolfTarget !== undefined)) || flow.context.actions.some(a => a.fireWolfTarget !== undefined) })) return flow;
    if (role === 'old_rogue' && flow.stage !== 'speech') return flow;
    next.endDayRequested = selfDestructEndsDay(role);
    if (roleMechanic(role) === 'blood_moon' && next.context.ruleOptions?.bloodMoonMode === 'day_explode') next.context.nextBloodMoonSealedNight = next.context.night + 1;
    if (flow.stage === 'sheriff') {
      next.sheriffExplosionCount++;
      const threshold = next.context.sheriffExplosionRule === 'single' ? 1 : next.context.sheriffExplosionRule === 'double' ? 2 : Infinity;
      if (next.sheriffExplosionCount >= threshold) { next.sheriff = null; next.sheriffBadgeDestroyed = true; }
    }
    resolveBatch(next, [actor], 'day', '自爆', [actor]);
    // Even when self-destruction ends the day, pending night results must be processed first.
    if (!next.winner && next.endDayRequested) next.stage = next.nightAnnounced ? (next.bloodMoon ? 'blood_results' : 'night_switch') : 'night_results';
  } else {
    if (!['sheriff', 'speech', 'vote'].includes(flow.stage) || roleMechanic(role) !== 'knight' || target === undefined || target === actor || !livingPlayers(flow).includes(target) || cardRole(flow, activeCard(flow, target)) === undefined) return flow;
    const id = `knight.duel:${card.player}:${card.slot}`;
    if (next.usedSkills.includes(id)) return flow;
    next.usedSkills.push(id);
    const wolf = getRole(cardRole(next, activeCard(next, target)))?.team === 'wolf';
    next.endDayRequested = wolf;
    resolveBatch(next, [wolf ? target : actor], 'day', wolf ? '騎士決鬥' : '騎士決鬥失敗');
    if (!next.winner && wolf) next.stage = next.nightAnnounced ? (next.bloodMoon ? 'blood_results' : 'night_switch') : 'night_results';
  }
  return next;
}
export function votePlayer(flow: DualFlow, target: number | null, voters: number[] = [], executioner?: number): DualFlow {
  if (flow.stage !== 'vote' || flow.pending.length || flow.winner || (target !== null && !voteTargets(flow).includes(target))) return flow;
  const next = copy(flow);
  const activeExecutioner = flow.context.mode === 'single' ? executioner : undefined;
  if (!flow.princeReviewed && !flow.princeRepeat && flow.voteRound !== 2 && sequencePrinceCandidates(flow).length) {
    next.stage = 'prince_review'; next.princeVote = {target,voters,executioner: activeExecutioner}; return next;
  }
  if (activeExecutioner !== undefined) {
    if (!livingPlayers(flow).includes(activeExecutioner) || roleMechanic(cardRole(flow, activeCard(flow, activeExecutioner))) !== 'executioner' || target === null) return flow;
    voters = livingPlayers(flow);
    next.audit.push(`${activeExecutioner}號劊子手發動：全部選票改投${target}號。`);
  }
  if (target !== null) {
    target = resolveTricksterExile(target, next.context.actions);
    if (!livingPlayers(next).includes(target)) return flow;
    const card = activeCard(next, target), role = cardRole(next, card), id = `idiot.flip:${card.player}:${card.slot}`;
    if (roleMechanic(role) === 'idiot' && !next.usedSkills.includes(id)) { next.usedSkills.push(id); next.audit.push(`${target}號白痴翻牌存活，${next.context.ruleOptions?.idiotFlippedCanVote === false ? '失去投票權' : '保留投票權'}。`); }
    else {
      if (next.context.mode === 'single') next.boardState = recordPressureVote(next.boardState ?? emptyBoardState(), target, voters.filter(p => livingPlayers(flow).includes(p) && (flow.context.ruleOptions?.idiotFlippedCanVote !== false || !flow.usedSkills.includes('idiot.flip:'+p+':'+activeCard(flow,p).slot))));
      next.lastExiled = card; resolveBatch(next, [target], 'day', '投票放逐'); }
  } else next.audit.push('本日流票。');
  if (!next.winner) next.stage = next.bloodMoon ? 'blood_results' : next.context.mode === 'single' ? 'next_night' : 'night_switch';
  return next;
}

export function recordMonkVote(flow: DualFlow, target: number): DualFlow {
  if (flow.stage !== 'vote' || flow.pending.length || !voteTargets(flow).includes(target) ||
    !livingPlayers(flow).some(player => cardRole(flow, activeCard(flow, player)) === 'monk')) return flow;
  const next = copy(flow); next.monkVoteCard = activeCard(next, target); return next;
}


export function sequencePrinceCandidates(flow: DualFlow): number[] {
  return livingPlayers(flow).filter(player => roleMechanic(cardRole(flow,activeCard(flow,player))) === 'sequence_prince' && !flow.usedSkills.includes('sequence_prince.rewind:'+player+':'+activeCard(flow,player).slot));
}
export function answerSequencePrince(flow: DualFlow, actor: number | null): DualFlow {
  if (flow.stage !== 'prince_review' || !flow.princeVote || flow.winner) return flow;
  if (actor !== null && !sequencePrinceCandidates(flow).includes(actor)) return flow;
  const next = copy(flow); const vote = next.princeVote!; delete next.princeVote;
  if (actor === null) {
    next.stage='vote'; next.princeReviewed=true;
    if (vote.pk) {next.voteRound=2;return next;}
    return votePlayer(next,vote.target,vote.voters,vote.executioner);
  }
  next.usedSkills.push('sequence_prince.rewind:'+actor+':'+activeCard(next,actor).slot);
  next.stage='prince_speech'; next.princeRepeat=true; next.monkVoteCard=null;
  next.audit.push(actor+'號定序王子翻牌，取消本次投票；王子額外發言後重新投票。');
  return next;
}
export function enterDualPkRound(flow: DualFlow): DualFlow {
  if (flow.stage !== 'vote' || flow.pending.length || flow.winner) return flow;
  const next=copy(flow);
  if (!flow.princeRepeat && !flow.princeReviewed && flow.voteRound !== 2 && sequencePrinceCandidates(flow).length) {next.stage='prince_review';next.princeVote={target:null,voters:[],pk:true};return next;}
  next.voteRound=2;next.princeReviewed=true;return next;
}
