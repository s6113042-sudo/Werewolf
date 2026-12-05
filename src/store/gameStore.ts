import { emptyBoardState, cloneBoard, evaluateBoard, boardContext, getIlluminated, getCircus, getWolfKnifeTargetError, fishCanAct, vampireSequence, sunConditions, roleForPlayer, replacementDeck, configurationError, boardOrderError, type BoardState, type BoardContext } from '../game/newRoles';
import { getIdentityConfirmations, canConfirmActiveCard, type IdentityConfirmationRecord } from '../game/identityConfirmation';
import type { DualFlow } from '../game/dualFlow';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  canRoleSelfDestruct, roleMechanic, isNewRole, FISH_ROLES, ROLES, participatesInWolfMeeting, shouldSkipNightConfirmation,
  getRole, getRoleTeam, isGodRoleId, isVillagerLikeRoleId, isWolfCheckRole,
  hasNightStep, getForcedCardSlot, isRoleAvailableInMode,
  getRoleSkills, getSkillValue, isSkillSelected, getSkillInputError, getSkillGroupError,
  isNightSkillAvailable, type SkillDefinition, type SkillResourceFlag,
  getDeathActionSkill, canSkillTriggerAt, getSkillDamageLabel,
  getNightTaskSpecifications,
} from '../data/roles';
import { gamePersistStorage } from './persistStorage';

export interface RoleEntry {
  roleId: string;
  count: number;
}

export interface NightAction {
  sourceRoleId?: string;
  boardContext?: BoardContext;
  sunTarget?: number; vampireTargets?: number[]; guiltMarkTarget?: number; guiltKillTargets?: number[];
  circusTargets?: number[]; fisherTarget?: number; healTarget?: number; toxicTarget?: number;
  roleId: string;
  members: number[];
  processedPlayers?: number[];
  /** Card identities at activation time; retained after the player flips cards. */
  actorCards?: Record<number, 'single' | 'upper' | 'lower'>;
  phaseUpperDeadPlayers?: number[];
  previousDreamwalkerTarget?: number | null;
  immediateTargetsResolved?: boolean;
  killTarget?: number;
  checkTarget?: number;
  checkResult?: 'wolf' | 'good';
  protectTarget?: number;
  saveTarget?: number;
  poisonTarget?: number;
  linkTargets?: number[];
  dreamwalkerTarget?: number;
  surroundTarget?: number;
  bloodMoonActivated?: boolean;
  explodeTarget?: number;
  gargoyleTarget?: number;
  anubisTargets?: number[];
  witchHunterTarget?: number;
  tenguKillTargets?: number[];
  magicianSwap?: [number, number];
  sharpshooterDeclared?: boolean;
  sharpshooterTarget?: number;
  thiefRole?: string;
  thiefUnusedRole?: string;
  /** 本晚首次轉為見面的狼牌，隨夜間歷史保存並支援回溯。 */
  wolfMeetingJoins?: string[];
  witchChoice?: 'save' | 'poison';
  bearTamerResult?: 'growl' | 'silent';
  spiritWolfMimicTarget?: number;
  spiritWolfMimicRole?: string;
  spiritWolfKillTarget?: number;
  spiritWolfCheckTarget?: number;
  spiritWolfCheckRole?: string;
  spiritWolfSaveTarget?: number;
  spiritWolfPoisonTarget?: number;
  shamanTarget?: number;
  shamanMode?: 'knife' | 'shield' | 'none';
  slaveTarget?: number;
  fireWolfTarget?: number;
  blindSwordsmanMode?: 'monk_vote' | 'kill';
  blindSwordsmanTarget?: number;
  explorerResult?: number | 'unknown';
  mummySealedRole?: string;
  monkVoteTarget?: number;
  invalidatedByFireWolf?: boolean;
  invalidatedPlayers?: number[];
}

export interface NightRecord {
  nightNumber: number;
  actions: NightAction[];
  summary: string[];
  boardAfter?: BoardState;
  settlement?: {
    tasks: { actionIndex: number; skillId: string; priority: number }[];
    primaryDeaths: number[];
    cardsSignature: string;
  };
}

export function getSkillCardKey(skillId: string, player: number, mode: GameMode, upperDead: number[]): string {
  return skillId + ':' + player + ':' + (mode === 'single' ? 'single' : upperDead.includes(player) ? 'lower' : 'upper');
}

export function withActorCards(action: NightAction, gameMode: GameMode, upperDeadPlayers: number[]): NightAction {
  return { ...action, phaseUpperDeadPlayers: [...upperDeadPlayers], actorCards: Object.fromEntries(action.members.map(player => [player,
    gameMode === 'single' ? 'single' : upperDeadPlayers.includes(player) ? 'lower' : 'upper'])) };
}

function getDreamwalkerEffects(actions: NightAction[], previousTarget?: number) {
  const swap = getMagicSwap(actions);
  return actions.filter(action => action.roleId === 'dreamwalker' && action.dreamwalkerTarget !== undefined).map(action => {
    const target = applyMagicSwapTarget(action.dreamwalkerTarget, swap)!;
    const previous = action.previousDreamwalkerTarget === undefined ? previousTarget : action.previousDreamwalkerTarget;
    return { action, target, consecutive: target === previous };
  });
}

type SkillCardIdentity = Pick<NightAction, 'roleId' | 'members' | 'actorCards'>;

export function isSameSkillCard(previous: SkillCardIdentity, current: SkillCardIdentity): boolean {
  if (previous.roleId !== current.roleId) return false;
  if (!current.actorCards) return true; // Legacy callers keep their existing role-wide behavior.
  return current.members.some(player => previous.members.includes(player) &&
    (previous.actorCards?.[player] ?? (current.actorCards?.[player] === 'single' ? 'single' : 'upper')) === current.actorCards?.[player]);
}

export function getNightStepActors(roleId: string, mode: GameMode, members: number[], earlierActions: NightAction[]): number[] {
  if (mode !== 'dual' || roleId === 'werewolf' || roleId === 'golden_baby') return members;
  const processed = new Set(earlierActions.filter(action => action.roleId === roleId).flatMap(action => action.processedPlayers ?? action.members));
  return members.filter(player => !processed.has(player)).sort((a, b) => a - b).slice(0, 1);
}

export function getPreviousSkillTargets(skill: SkillDefinition, previous: NightAction | undefined, upperDead?: number[]): number[] {
  const value = previous ? getSkillValue(skill, previous) : undefined;
  const targets = typeof value === 'number' ? [value] : Array.isArray(value) ? value.filter((value): value is number => typeof value === 'number') : [];
  return targets.filter(target => upperDead === undefined ||
    (previous?.phaseUpperDeadPlayers?.includes(target) ?? false) === upperDead.includes(target));
}

export function getConsecutiveInputTargets(skill: SkillDefinition, previous: NightAction | undefined, previousActions: NightAction[], currentActions: NightAction[], playerCount: number, upperDead?: number[]): number[] {
  if (!previous) return [];
  const value = getSkillValue(skill, previous);
  const raw = Array.isArray(value) ? value : typeof value === 'number' ? [value] : [];
  const actual = raw.map(p => applyMagicSwapTarget(p as number, getMagicSwap(previousActions))!)
    .filter(p => upperDead === undefined || (previous.phaseUpperDeadPlayers?.includes(p) ?? false) === upperDead.includes(p));
  return Array.from({ length: playerCount }, (_, i) => i + 1).filter(p => actual.includes(applyMagicSwapTarget(p, getMagicSwap(currentActions))!));
}

export function getCardSkillFlags(action: NightAction, actions: NightAction[]): Partial<Record<SkillResourceFlag, boolean>> {
  const flags: Partial<Record<SkillResourceFlag, boolean>> = {};
  for (const previous of actions.filter(previous => isSameSkillCard(previous, action))) {
    for (const skill of getRoleSkills(action.roleId)) {
      if (skill.usage.stateFlag && isSkillSelected(skill, previous)) flags[skill.usage.stateFlag] = true;
    }
  }
  return flags;
}

export function getCardSkillLocks(action: NightAction, history: NightRecord[], actions: NightAction[], upperDead: number[]) {
  const records = [...history, { nightNumber: Infinity, actions, summary: [] }];
  const targets: number[] = [];
  const roleKinds: string[] = [];
  for (const record of records) for (const previous of record.actions.filter(previous => isSameSkillCard(previous, action))) {
    if (previous.mummySealedRole) roleKinds.push(previous.mummySealedRole);
    for (const target of applyMagicSwapTargets(previous.anubisTargets, getMagicSwap(record.actions)) ?? []) {
      if ((previous.phaseUpperDeadPlayers?.includes(target) ?? false) === upperDead.includes(target)) targets.push(target);
    }
    // Magicians lock the cards they selected themselves, not destinations after
    // another magician's later exchange. A newly activated lower card is distinct.
    for (const target of previous.magicianSwap ?? []) {
      if ((previous.phaseUpperDeadPlayers?.includes(target) ?? false) === upperDead.includes(target)) targets.push(target);
    }
  }
  return { targets, roleKinds };
}

export function getNightActionError(
  action: Omit<NightAction, 'magicianSwap'> & { magicianSwap?: number[] },
  skillAvailable = true,
  sharpshooterWillDie = false,
  context?: {
    gameMode: GameMode; selectedRoles: RoleEntry[];
    deadPlayers?: number[]; playerCount?: number;
      upperDeadPlayers?: number[];
    usedFlags?: Partial<Record<SkillResourceFlag, boolean>>;
    previousActions?: NightAction[];
    actionsThisNight?: NightAction[];
    history?: NightRecord[]; night?: number;
    lockedTargets?: number[]; lockedRoleKinds?: string[];
    mimic?: { roleId: string; availableNight: number } | null;
  },
): string | null {
  if (!skillAvailable) return null;
  if (action.members.length === 0) return getRoleSkills(action.roleId).some(skill => isSkillSelected(skill, action)) ? '沒有活躍角色，不能發動技能' : null;
    const earlierActions = context?.actionsThisNight?.filter(previous => isSameSkillCard(previous, action) && previous.members.length > 0) ?? [];
  const groupError = getSkillGroupError(action.roleId, action, earlierActions);
  if (groupError) return groupError;
  for (const skill of getRoleSkills(action.roleId)) {
    if (!skill.binding || !skill.phases.includes('night')) continue;
    if (skill.when && action[skill.when.field] !== skill.when.equals) continue;
    const selected = isSkillSelected(skill, action);
    if (selected && context && !isNightSkillAvailable(skill, { night: context.night ?? 1, mimic: context.mimic, usedFlags: context.usedFlags })) return `${skill.name}目前無法發動`;
    if (skill.shared && action.roleId !== 'werewolf') {
      if (selected) return '一般狼刀請在狼人共同回合操作';
      continue;
    }
    if (skill.condition === 'death_confirmed' && !sharpshooterWillDie && action.sharpshooterTarget === undefined) continue;
    const previous = context?.previousActions?.find(previous => isSameSkillCard(previous, action));
    const previousTargets = skill.targets.repeat === 'not_consecutive' ? [] : getPreviousSkillTargets(skill, previous, context?.gameMode === 'dual' ? context.upperDeadPlayers : undefined);
    if (skill.targets.repeat === 'not_consecutive' && previous && context) {
      const oldValue = getSkillValue(skill, previous), newValue = getSkillValue(skill, action);
      const oldTargets = (Array.isArray(oldValue) ? oldValue : typeof oldValue === 'number' ? [oldValue] : []).map(p => applyMagicSwapTarget(p as number, getMagicSwap(context.previousActions ?? []))!);
      const newTargets = (Array.isArray(newValue) ? newValue : typeof newValue === 'number' ? [newValue] : []).map(p => applyMagicSwapTarget(p as number, getMagicSwap(context.actionsThisNight ?? []))!);
      if (newTargets.some(p => oldTargets.includes(p) && (context.gameMode !== 'dual' || (previous.phaseUpperDeadPlayers?.includes(p) ?? false) === (context.upperDeadPlayers?.includes(p) ?? false)))) return skill.name + '不能連續兩晚指定同一張生效牌';
    }
    const value = getSkillValue(skill, action);
    const error = getSkillInputError(skill, action.roleId === 'vampire' && Array.isArray(value) ? [...new Set(value)] : value, {
      actors: action.members, deadPlayers: context?.deadPlayers, playerCount: context?.playerCount,
      previousTargets, lockedTargets: skill.targets.repeat === 'once_per_card' ? context?.lockedTargets : undefined,
      lockedRoleKinds: context?.lockedRoleKinds,
      activated: (skill.condition === 'death_confirmed' && sharpshooterWillDie && action.sharpshooterDeclared) ||
        (skill.id === 'witch.poison' && action.witchChoice === 'poison') ||
        (skill.id === 'witch.save' && action.witchChoice === 'save') ||
        (skill.when?.field === 'blindSwordsmanMode' && action.blindSwordsmanMode === 'kill'),
      usedFlags: context?.usedFlags,
      usedCount: (skill.usage.scope === 'game' ? getRecordedSkillUseCount(action.roleId, skill, context?.history ?? [], context?.night ?? Infinity, action) : 0) +
        (skill.usage.scope !== 'continuous' ? earlierActions.filter(previous => isSkillSelected(skill, previous)).length : 0),
    });
    if (error) return error;
  }
  if (action.roleId === 'thief') {
    if (!action.thiefRole || !action.thiefUnusedRole) return '請登記盜賊選擇與未選擇的兩張角色牌';
    if (![action.thiefRole, action.thiefUnusedRole].every(id => getRole(id) && id !== 'thief' && !getRole(id)?.isExtraOption)) return '盜賊候選牌必須是有效角色牌';
    if (getRoleTeam(action.thiefUnusedRole) === 'wolf' && getRoleTeam(action.thiefRole) !== 'wolf') return '候選牌有狼人時，盜賊必須選擇狼人';
    if (context) {
      const need = action.thiefRole === action.thiefUnusedRole ? 2 : 1;
      if ([action.thiefRole, action.thiefUnusedRole].some(id =>
        (context.selectedRoles.find(role => role.roleId === id)?.count ?? 0) < need * action.members.length)) return '候選牌張數不足，請確認本局角色設定';
      if (![action.thiefRole, action.thiefUnusedRole].every(id => isRoleAvailableInMode(id, context.gameMode))) return '候選角色不適用目前模式';
      if (context.gameMode === 'dual' && getForcedCardSlot(action.thiefRole) === 'lower') return '盜賊為上卡，不能換成下卡專屬角色';
    }
  }
  return null;
}

export function hasUsedNightSkill(roleId: string, history: NightRecord[], night: number, action?: NightAction): boolean {
  const skills = getRoleSkills(roleId).filter(skill => skill.activation === 'active' && skill.binding && !skill.shared);
  return skills.length > 0 && skills.every(skill => skill.usage.scope === 'game' && skill.usage.limit !== null &&
    getRecordedSkillUseCount(roleId, skill, history, night, action) >= skill.usage.limit);
}

export function getRecordedSkillUseCount(roleId: string, skill: SkillDefinition, history: NightRecord[], night: number, currentAction?: SkillCardIdentity): number {
  return history.filter(record => record.nightNumber < night).reduce((count, record) => count + record.actions.filter(action =>
    action.roleId === roleId && action.members.length > 0 && (!currentAction || isSameSkillCard(action, currentAction)) && isSkillSelected(skill, action)).length, 0);
}

function getConsumedResourceFlags(action: NightAction, timing: 'action' | 'day_commit' = 'action'): Partial<Record<SkillResourceFlag, boolean>> {
  const flags: Partial<Record<SkillResourceFlag, boolean>> = {};
  if (action.members.length === 0) return flags;
  for (const skill of getRoleSkills(action.roleId)) {
    if (skill.usage.stateFlag && (skill.usage.consumeAt ?? 'action') === timing && isSkillSelected(skill, action)) flags[skill.usage.stateFlag] = true;
  }
  return flags;
}

/** 原始牌組保留作設定；本局計數扣除已離場的盜賊牌與未選牌。 */
export function getInPlayRoleEntries(selectedRoles: RoleEntry[], actions: NightAction[] = [], history: NightRecord[] = []): RoleEntry[] {
  const counts = new Map(selectedRoles.map(role => [role.roleId, role.count]));
  const handled = new Set<number>();
  for (const action of [...history.flatMap(record => record.actions), ...actions]) {
    if (action.roleId !== 'thief' || !action.thiefRole || !action.thiefUnusedRole) continue;
    for (const player of action.members) {
      if (handled.has(player)) continue;
      handled.add(player);
      for (const id of ['thief', action.thiefUnusedRole]) counts.set(id, Math.max(0, (counts.get(id) ?? 0) - 1));
    }
  }
  return [...counts].filter(([, count]) => count > 0).map(([roleId, count]) => ({ roleId, count }));
}

type RoleCardSlot = 'upper' | 'lower';
type PlayerRoleCard = { player: number; slot: RoleCardSlot };

export interface FireWolfBurnRecord {
  player: number;
  slot: 'single' | RoleCardSlot;
  originalRoleId: string;
  night: number;
  step: number;
}

export interface GoldenBabyConfig {
  min: number;
  max: number;
}

export type SingleWinRule = 'edge' | 'city';
export type SheriffExplosionRule = 'none' | 'single' | 'double';

export function shouldShowSheriffStepForState(
  currentNight: number,
  sheriffDiedLastNight: boolean,
  sheriffPlayer: number | null,
  rule: SheriffExplosionRule,
  explosionCount: number,
  badgeDestroyed: boolean,
): boolean {
  return currentNight === 1 || sheriffDiedLastNight || (
    rule === 'double' &&
    explosionCount === 1 &&
    sheriffPlayer === null &&
    !badgeDestroyed
  );
}

export interface WinResult {
  winner: 'wolf' | 'village';
  reason: string;
}

export interface GameLogEntry {
  id: number;
  night: number;
  phase: string;
  text: string;
}

export type DeathCauseMap = Record<number, string>;

export interface DeathRecord {
  night: number;
  timing: 'night' | 'day';
  player: number;
  cause: string;
  cardSlot?: 'single' | 'upper' | 'lower';
}

export interface GameConfigSnapshot {
  name: string;
  mode: GameMode;
  playerCount: number;
  selectedRoles: RoleEntry[];
  goldenBabyConfig: GoldenBabyConfig;
  singleWinRule: SingleWinRule;
  sheriffExplosionRule?: SheriffExplosionRule;
}

// 預設 9 人標準局
const DEFAULT_ROLES: RoleEntry[] = [
  { roleId: 'werewolf', count: 3 },
  { roleId: 'seer',     count: 1 },
  { roleId: 'witch',    count: 1 },
  { roleId: 'hunter',   count: 1 },
  { roleId: 'villager', count: 3 },
];

function roleTeam(roleId: string | undefined): 'wolf' | 'village' | undefined {
  if (getRole(roleId)?.isExtraOption) return undefined;
  const team = getRoleTeam(roleId);
  return team === 'wolf' || team === 'village' ? team : undefined;
}

function findSingleRoleForPlayer(player: number, roleMembersMap: Record<string, number[]>): string | undefined {
  return Object.entries(roleMembersMap).find(([, members]) => (members ?? []).includes(player))?.[0];
}

export function getFireWolfEffectiveRole(
  player: number,
  originalRoleId: string | undefined,
  gameMode: GameMode,
  upperDeadPlayers: number[] = [],
  burnRecords: FireWolfBurnRecord[] = [],
): string | undefined {
  if (!originalRoleId) return undefined;
  const activeSlot = gameMode === 'single'
    ? 'single'
    : upperDeadPlayers.includes(player) ? 'lower' : 'upper';
  return burnRecords.some(record => record.player === player && record.slot === activeSlot)
    ? 'villager'
    : originalRoleId;
}

const uniqueNums = (players: number[]) => [...new Set(players)];
export const GAME_PERSISTENCE_VERSION = 1;
export const MAX_GAME_LOG_ENTRIES = 500;

function membersForRoleIds(roleIds: string[], roleMembersMap: Record<string, number[]>): number[] {
  return uniqueNums(roleIds.flatMap(roleId => roleMembersMap[roleId] ?? []));
}

export function computeWinResult({
  gameMode,
  singleWinRule,
  selectedRoles: configuredRoles,
  nightActions = [],
  nightHistory = [],
  roleMembersMap,
  deadPlayers,
  upperDeadPlayers,
  playerCardMap,
  goldenBabyPlayers,
  fireWolfBurnedPlayers = [],
  resolutionPhase = 'day', boardState,
}: {
  gameMode: GameMode;
  singleWinRule: SingleWinRule;
  selectedRoles: RoleEntry[];
  nightActions?: NightAction[];
  nightHistory?: NightRecord[];
  roleMembersMap: Record<string, number[]>;
  deadPlayers: number[];
  upperDeadPlayers: number[];
  playerCardMap: Record<number, { upper?: string; lower?: string }>;
  goldenBabyPlayers: number[];
  fireWolfBurnedPlayers?: number[];
  resolutionPhase?: 'night' | 'day';
  boardState?: BoardState;
}): WinResult | null {
  const selectedRoles = getInPlayRoleEntries(configuredRoles, nightActions, nightHistory);
  const selectedRoleIds = new Set(selectedRoles.filter(r => r.count > 0).map(r => r.roleId));

  if (gameMode === 'dual') {
    const wolfCards = Object.entries(playerCardMap).flatMap(([playerStr, cards]) => {
      const player = Number(playerStr);
      return ([
        cards.upper && roleTeam(cards.upper) === 'wolf' ? { player, slot: 'upper' as const } : null,
        cards.lower && roleTeam(cards.lower) === 'wolf' ? { player, slot: 'lower' as const } : null,
      ]).filter((card): card is { player: number; slot: 'upper' | 'lower' } => Boolean(card));
    });
    const expectedWolfCardCount = selectedRoles
    .filter(role => roleTeam(role.roleId) === 'wolf')
    .reduce((sum, role) => sum + role.count, 0);

    const allWolfCardsRevealed =
    wolfCards.length > 0 &&
    (expectedWolfCardCount === 0 || wolfCards.length === expectedWolfCardCount) &&
    wolfCards.every(card =>
      card.slot === 'upper'
        ? upperDeadPlayers.includes(card.player) || deadPlayers.includes(card.player)
        : deadPlayers.includes(card.player)
    );

    const allGoldenBabiesDead = goldenBabyPlayers.length > 0 && goldenBabyPlayers.every(p => deadPlayers.includes(p));
    if (allWolfCardsRevealed && allGoldenBabiesDead) {
      return resolutionPhase === 'night'
        ? { winner: 'wolf', reason: '夜晚同時達成：所有金寶寶死亡，狼人勝利' }
        : { winner: 'village', reason: '白天同時達成：所有狼人角色牌翻出，好人勝利' };
    }
    if (allWolfCardsRevealed) {
      return { winner: 'village', reason: '所有狼人角色牌都已翻出' };
    }

    if (allGoldenBabiesDead) {
      return { winner: 'wolf', reason: '所有金寶寶都已上下牌死亡' };
    }

    return null;
  }

  const selectedRoleDefs = ROLES.filter(role => selectedRoleIds.has(role.id));
  const wolfRoleIds = selectedRoleDefs.filter(role => role.team === 'wolf').map(role => role.id);
  const expectedWolfCount = selectedRoles
    .filter(role => wolfRoleIds.includes(role.roleId))
    .reduce((sum, role) => sum + role.count, 0);
  const godRoleIds = selectedRoleDefs
    .filter(role => role.sideCategory === 'god')
    .map(role => role.id);
  const villagerRoleIds = selectedRoleDefs
    .filter(role => role.sideCategory === 'villager' && !role.isExtraOption)
    .map(role => role.id);
  const conditionalGoodPlayers = membersForRoleIds(
    selectedRoleDefs.filter(role => role.sideCategory === 'conditional' && getRoleTeam(role.id) === 'village').map(role => role.id),
    roleMembersMap,
  );

  const burnedSet = new Set(fireWolfBurnedPlayers);
  const wolfPlayers = membersForRoleIds(wolfRoleIds, roleMembersMap);
  const godPlayers = membersForRoleIds(godRoleIds, roleMembersMap).filter(p => !burnedSet.has(p));
  const villagerPlayers = uniqueNums([
    ...membersForRoleIds(villagerRoleIds, roleMembersMap),
    ...fireWolfBurnedPlayers,
  ]);
  const goodPlayers = uniqueNums([...godPlayers, ...villagerPlayers, ...conditionalGoodPlayers]);
  const allDead = (players: number[]) => players.length > 0 && players.every(p => deadPlayers.includes(p));

  const normalGoodWin = expectedWolfCount > 0 && wolfPlayers.length >= expectedWolfCount && allDead(wolfPlayers);
  let wolfWin: WinResult | null = null;
  const allKnown = selectedRoles.every(entry => entry.roleId === 'thief' || (roleMembersMap[entry.roleId]?.length ?? 0) >= entry.count);
  if (allKnown) {
    if (singleWinRule === 'city') {
      if (allDead(goodPlayers)) wolfWin = { winner: 'wolf', reason: '所有好人陣營玩家死亡' };
    } else if (!conditionalGoodPlayers.some(player => !deadPlayers.includes(player))) {
      if (allDead(godPlayers)) wolfWin = { winner: 'wolf', reason: '所有神職玩家死亡' };
      else if (allDead(villagerPlayers)) wolfWin = { winner: 'wolf', reason: '所有平民玩家死亡' };
    }
  }
  if (wolfWin) return wolfWin;
  const roleAt = (p: number) => roleForPlayer(p, playerCardMap, roleMembersMap);
  const living = uniqueNums(Object.values(roleMembersMap).flat()).filter(p => !deadPlayers.includes(p));
  const board = boardState ?? evaluateBoard(nightActions, roleAt).state;
  if (allKnown && sunConditions(board, living, roleAt, selectedRoles.some(r => roleMechanic(r.roleId) === 'sun_knight')).specialWin)
    return { winner: 'village', reason: '太陽騎士特殊勝利：所有存活非狼隊玩家皆有耀斑' };
  if (normalGoodWin) return { winner: 'village', reason: '所有狼人陣營玩家死亡' };

  return null;
}

export function projectDeathState(
  gameMode: GameMode,
  deadPlayers: number[],
  upperDeadPlayers: number[],
  deaths: number[],
): { deadPlayers: number[]; upperDeadPlayers: number[] } {
  if (gameMode !== 'dual') {
    return {
      deadPlayers: [...new Set([...deadPlayers, ...deaths])],
      upperDeadPlayers,
    };
  }

  const nextUpper = [...upperDeadPlayers];
  const nextFull = [...deadPlayers];
  for (const p of new Set(deaths)) {
    if (nextFull.includes(p)) continue;
    if (nextUpper.includes(p)) {
      nextFull.push(p);
      const idx = nextUpper.indexOf(p);
      if (idx !== -1) nextUpper.splice(idx, 1);
    } else {
      nextUpper.push(p);
    }
  }

  return {
    deadPlayers: [...new Set(nextFull)],
    upperDeadPlayers: [...new Set(nextUpper)],
  };
}

export function projectPhaseDeaths(mode: GameMode, dead: number[], upperDead: number[], nightDeaths: number[], dayDeaths: number[]) {
  const night = projectDeathState(mode, dead, upperDead, nightDeaths);
  return projectDeathState(mode, night.deadPlayers, night.upperDeadPlayers, dayDeaths);
}

export interface WolfMeetingContext {
  selectedRoles?: RoleEntry[];
  fireWolfUsed?: boolean;
  nightHistory?: NightRecord[];
  currentNight?: number;
  nightActions?: NightAction[];
}

interface WolfCard {
  key: string;
  player: number;
  roleId: string;
  dead: boolean;
  active: boolean;
}

function getWolfCards(
  mode: GameMode, members: Record<string, number[]>,
  cards: Record<number, { upper?: string; lower?: string }>,
  upperDead: number[], dead: number[],
): WolfCard[] {
  if (mode === 'single') return Object.entries(members).flatMap(([roleId, players]) =>
    getRoleTeam(roleId) === 'wolf' ? [...new Set(players)].map(player => ({
      key: roleId + ':' + player + ':single', player, roleId, dead: dead.includes(player), active: !dead.includes(player),
    })) : []);
  return Object.entries(cards).flatMap(([text, pair]) => {
    const player = Number(text);
    return (['upper', 'lower'] as const).flatMap(slot => {
      const roleId = pair[slot];
      return roleId && getRoleTeam(roleId) === 'wolf' ? [{
        key: roleId + ':' + player + ':' + slot, player, roleId,
        dead: dead.includes(player) || (slot === 'upper' && upperDead.includes(player)),
        active: !dead.includes(player) && slot === (upperDead.includes(player) ? 'lower' : 'upper'),
      }] : [];
    });
  });
}

function getJoinedWolfCards(context: WolfMeetingContext): Set<string> {
  return new Set((context.nightHistory ?? [])
    .filter(record => record.nightNumber < (context.currentNight ?? Infinity))
    .flatMap(record => record.actions.flatMap(action => action.wolfMeetingJoins ?? [])));
}

function hasWolfCardJoined(card: WolfCard, allCards: WolfCard[], context: WolfMeetingContext): boolean {
  if (participatesInWolfMeeting(card.roleId)) return true;
  if (getJoinedWolfCards(context).has(card.key)) return true;
  const transition = getRole(card.roleId)?.wolfMeetingTransition;
  if (transition === 'after_skill') {
    const actions = [...(context.nightHistory ?? []).filter(record => record.nightNumber < (context.currentNight ?? Infinity)).flatMap(record => record.actions), ...(context.nightActions ?? [])];
    return actions.some(action => action.roleId === card.roleId && action.fireWolfTarget !== undefined &&
      action.members.some(player => `${action.roleId}:${player}:${action.actorCards?.[player] ?? 'single'}` === card.key)) ||
      (card.key.endsWith(':single') && context.fireWolfUsed === true);
  }
  if (transition !== 'all_teammates_dead' || !context.selectedRoles) return false;
  const expected = getInPlayRoleEntries(context.selectedRoles, context.nightActions, context.nightHistory).filter(role => getRoleTeam(role.roleId) === 'wolf')
    .reduce((sum, role) => sum + role.count, 0);
  // Unknown wolf positions must never be treated as dead teammates.
  return expected > 0 && allCards.length >= expected &&
    allCards.every(other => other.key === card.key || other.dead || !other.active);
}

export function getNewWolfMeetingJoins(
  mode: GameMode, members: Record<string, number[]>,
  cards: Record<number, { upper?: string; lower?: string }>,
  upperDead: number[], dead: number[], context: WolfMeetingContext,
): string[] {
  const allCards = getWolfCards(mode, members, cards, upperDead, dead);
  const alreadyJoined = getJoinedWolfCards(context);
  return allCards.filter(card => card.active && !card.dead && !participatesInWolfMeeting(card.roleId) &&
    !alreadyJoined.has(card.key) && hasWolfCardJoined(card, allCards, context)).map(card => card.key);
}

export function getTenguKillAllowance({
  gameMode, selectedRoles, roleMembersMap, playerCardMap,
  upperDeadPlayers, deadPlayers, actingTenguPlayers,
  nightHistory = [], currentNight = 1, nightActions = [],
}: {
  gameMode: GameMode;
  selectedRoles: RoleEntry[];
  roleMembersMap: Record<string, number[]>;
  playerCardMap: Record<number, { upper?: string; lower?: string }>;
  upperDeadPlayers: number[];
  deadPlayers: number[];
  actingTenguPlayers: number[];
  nightHistory?: NightRecord[];
  currentNight?: number;
  nightActions?: NightAction[];
}): number {
  const context = { selectedRoles, nightHistory, currentNight, nightActions };
  const allCards = getWolfCards(gameMode, roleMembersMap, playerCardMap, upperDeadPlayers, deadPlayers);
  const previousJoins = getJoinedWolfCards(context);
  return allCards.some(card => card.roleId === 'tengu' && card.active && !card.dead &&
    actingTenguPlayers.includes(card.player) && !previousJoins.has(card.key) &&
    hasWolfCardJoined(card, allCards, context)) ? 1 : 0;
}

export function isSpiritWolfMimicTargetAllowed(
  target: number, deadPlayers: number[], deathRecords: DeathRecord[],
  roleMembersMap: Record<string, number[]>,
): boolean {
  if (!deadPlayers.includes(target)) return false;
  const roleId = findSingleRoleForPlayer(target, roleMembersMap);
  const death = [...deathRecords].reverse().find(record => record.player === target);
  const exploded = death !== undefined && /(^|[、；／])(?:警上)?自爆($|[、；／])/.test(death.cause);
  return !(getRoleTeam(roleId) === 'wolf' && exploded);
}

export type GameMode = 'single' | 'dual';

export const DEFAULT_SINGLE_CONFIG: GameConfigSnapshot = {
  name: '單身分預設',
  mode: 'single',
  playerCount: 9,
  selectedRoles: [...DEFAULT_ROLES],
  goldenBabyConfig: { min: 0, max: 0 },
  singleWinRule: 'edge',
  sheriffExplosionRule: 'none',
};

export const DEFAULT_DUAL_CONFIG: GameConfigSnapshot = {
  name: '雙身分 9 人預設',
  mode: 'dual',
  playerCount: 9,
  selectedRoles: [
    { roleId: 'villager', count: 5 },
    { roleId: 'wild_child', count: 1 },
    { roleId: 'seer', count: 1 },
    { roleId: 'witch', count: 1 },
    { roleId: 'guard', count: 1 },
    { roleId: 'hunter', count: 1 },
    { roleId: 'werewolf', count: 2 },
    { roleId: 'white_wolf', count: 1 },
    { roleId: 'dreamwalker', count: 1 },
    { roleId: 'gravedigger', count: 1 },
    { roleId: 'bear_tamer', count: 1 },
    { roleId: 'witch_hunter', count: 1 },
    { roleId: 'old_rogue', count: 1 },
  ],
  goldenBabyConfig: { min: 2, max: 2 },
  singleWinRule: 'edge',
  sheriffExplosionRule: 'none',
};

interface GameState {
  gameMode: GameMode;
  playerCount: number;
  selectedRoles: RoleEntry[];
  nightOrder: string[];
  currentNight: number;
  currentStep: number;
  nightActions: NightAction[];
  nightHistory: NightRecord[];
  saveUsed: boolean;
  poisonUsed: boolean;
  sharpshooterUsed: boolean;
  checkedPlayers: Record<number, 'wolf' | 'good'>;
  roleMembersMap: Record<string, number[]>;
  deadPlayers: number[];
  upperDeadPlayers: number[];
  playerCardMap: Record<number, { upper?: string; lower?: string }>;
  sheriffPlayer: number | null;
  sheriffExplosionCount: number;
  sheriffBadgeDestroyed: boolean;
  lostVotePlayers: number[];
  idiotFlippedPlayers: number[];
  anubisScaledPlayers: number[];
  anubisScaledCards: PlayerRoleCard[];
  cupidLovers: [number, number] | null;
  bishopHolder: number | null;
  bishopLineages: { id: string; player: number; slot: string }[];
  knightUsed: boolean;
  usedDaySkillCards: string[];
  lastDayExileInfo: { player: number; upperWasAlive: boolean } | null;
  lastDayExiledRoleId: string | null;
  slaveTraderSlaves: number[];
  fireWolfBurnedPlayers: number[];
  fireWolfBurnedCards: Array<{ player: number; slot: 'upper' | 'lower' }>;
  fireWolfBurnRecords: FireWolfBurnRecord[];
  fireWolfUsed: boolean;
  spiritWolfMimic: { target: number; roleId: string; availableNight: number } | null;
  spiritWolfSaveUsed: boolean;
  spiritWolfPoisonUsed: boolean;
  mummySealedRoles: string[];
  monkVoteTarget: number | null;
  monkVoteCard: { player: number; slot: 'upper' | 'lower' } | null;
  goldenBabyConfig: GoldenBabyConfig;
  goldenBabyPlayers: number[];
  singleWinRule: SingleWinRule;
  sheriffExplosionRule: SheriffExplosionRule;
  winResult: WinResult | null;
  gameLog: GameLogEntry[];
  deathRecords: DeathRecord[];
  nightStepSnapshots: Record<number, GameUndoSnapshot>;
  dayStepSnapshots: Record<number, GameUndoSnapshot>;
  dayCommitSnapshot: PhaseTransitionSnapshot | null;
  dayCommitRestoreVersion: number;
  dualFlow: DualFlow | null;
  dualFlowUndo: DualFlow[];
  identityConfirmationHistory: IdentityConfirmationRecord[];
  boardState: BoardState;
  configName: string;
  lastConfigs: Partial<Record<GameMode, GameConfigSnapshot>>;
  savedConfigs: Partial<Record<GameMode, GameConfigSnapshot[]>>;

  setPlayerCount: (count: number) => void;
  setGoldenBabyConfig: (config: GoldenBabyConfig) => void;
  setGoldenBabyPlayers: (players: number[]) => void;
  setSingleWinRule: (rule: SingleWinRule) => void;
  setSheriffExplosionRule: (rule: SheriffExplosionRule) => void;
  setConfigName: (name: string) => void;
  applyConfig: (config: GameConfigSnapshot) => void;
  saveCurrentConfig: () => void;
  deleteSavedConfig: (mode: GameMode, index: number) => void;
  appendLog: (phase: string, text: string) => void;
  setUpperDead: (players: number[]) => void;
  addRole: (roleId: string) => void;
  removeRole: (roleId: string) => void;
  initNightOrder: () => void;
  moveOrderUp: (index: number) => void;
  moveOrderDown: (index: number) => void;
  reorderNightOrder: (newOrder: string[]) => void;
  recordAction: (action: NightAction) => boolean;
  captureNightStepSnapshot: (step: number) => void;
  captureDayStepSnapshot: (step: number) => void;
  restoreDayStepSnapshot: (step: number) => void;
  restoreDayCommitSnapshot: () => boolean;
  nextStep: () => void;
  prevStep: () => void;
  rewindNightStep: (step: number) => void;
  setNightStep: (step: number) => void;
  setDualFlow: (flow: DualFlow | null, remember?: boolean) => void;
  undoDualFlow: () => void;
  commitDualFlow: () => boolean;
  confirmSpecialIdentity: (key: string, answers: Record<string, number[]>) => boolean;
  finishNight: () => NightRecord;
  resetNight: () => void;
  resetGameProgress: () => void;
  startNewGame: (mode: GameMode) => void;
  setRoleMembers: (roleId: string, members: number[]) => void;
  setPlayerCardRole: (player: number, slot: 'upper' | 'lower', roleId: string) => void;
  setSheriff: (player: number | null) => void;
  setSheriffExplosionState: (count: number, badgeDestroyed: boolean) => void;
  setBishopHolder: (player: number | null, lineageId?: string, upperDead?: number[]) => void;
  setKnightUsed: (used: boolean, player?: number, upperDead?: number[]) => void;
  setMonkVoteTarget: (player: number | null) => void;
  setMonkVoteCard: (card: { player: number; slot: 'upper' | 'lower' } | null) => void;
  endDay: (opts: {
    exiledPlayer?: number;
    isIdiotFlip?: boolean;
    nightChainDeaths?: number[];
    dayKills?: number[];
    deathCauses?: DeathCauseMap;
  }) => void;
  transformThief: (players: number[], roleId: string) => void;
}

interface GameUndoSnapshot {
  dualFlow: DualFlow | null;
  dualFlowUndo: DualFlow[];
  identityConfirmationHistory: IdentityConfirmationRecord[];
  boardState: BoardState;
  nightActions: NightAction[];
  nightHistory: NightRecord[];
  saveUsed: boolean;
  poisonUsed: boolean;
  sharpshooterUsed: boolean;
  checkedPlayers: Record<number, 'wolf' | 'good'>;
  roleMembersMap: Record<string, number[]>;
  deadPlayers: number[];
  upperDeadPlayers: number[];
  playerCardMap: Record<number, { upper?: string; lower?: string }>;
  sheriffPlayer: number | null;
  sheriffExplosionCount: number;
  sheriffBadgeDestroyed: boolean;
  lostVotePlayers: number[];
  idiotFlippedPlayers: number[];
  anubisScaledPlayers: number[];
  anubisScaledCards: PlayerRoleCard[];
  cupidLovers: [number, number] | null;
  bishopHolder: number | null;
  bishopLineages: { id: string; player: number; slot: string }[];
  knightUsed: boolean;
  usedDaySkillCards: string[];
  lastDayExileInfo: { player: number; upperWasAlive: boolean } | null;
  lastDayExiledRoleId: string | null;
  slaveTraderSlaves: number[];
  fireWolfBurnedPlayers: number[];
  fireWolfBurnedCards: Array<{ player: number; slot: 'upper' | 'lower' }>;
  fireWolfBurnRecords: FireWolfBurnRecord[];
  fireWolfUsed: boolean;
  spiritWolfMimic: { target: number; roleId: string; availableNight: number } | null;
  spiritWolfSaveUsed: boolean;
  spiritWolfPoisonUsed: boolean;
  mummySealedRoles: string[];
  monkVoteTarget: number | null;
  monkVoteCard: { player: number; slot: 'upper' | 'lower' } | null;
  goldenBabyPlayers: number[];
  winResult: WinResult | null;
  gameLog: GameLogEntry[];
  deathRecords: DeathRecord[];
}

interface PhaseTransitionSnapshot {
  state: GameUndoSnapshot;
  currentNight: number;
  currentStep: number;
  nightStepSnapshots: Record<number, GameUndoSnapshot>;
  dayStepSnapshots: Record<number, GameUndoSnapshot>;
}

function createGameUndoSnapshot(state: GameState): GameUndoSnapshot {
  const cloneRoleMembersMap = Object.fromEntries(
    Object.entries(state.roleMembersMap).map(([roleId, members]) => [roleId, [...members]]),
  );
  const clonePlayerCardMap = Object.fromEntries(
    Object.entries(state.playerCardMap).map(([player, cards]) => [Number(player), { ...cards }]),
  );
  return {
    dualFlow: state.dualFlow ? JSON.parse(JSON.stringify(state.dualFlow)) : null,
    dualFlowUndo: JSON.parse(JSON.stringify(state.dualFlowUndo)),
    identityConfirmationHistory: JSON.parse(JSON.stringify(state.identityConfirmationHistory)),
    boardState: cloneBoard(state.boardState),
    nightActions: state.nightActions.map(action => ({ ...action })),
    nightHistory: state.nightHistory.map(record => ({
      ...record,
      actions: record.actions.map(action => ({ ...action })),
      summary: [...record.summary],
    })),
    saveUsed: state.saveUsed,
    poisonUsed: state.poisonUsed,
    sharpshooterUsed: state.sharpshooterUsed,
    checkedPlayers: { ...state.checkedPlayers },
    roleMembersMap: cloneRoleMembersMap,
    deadPlayers: [...state.deadPlayers],
    upperDeadPlayers: [...state.upperDeadPlayers],
    playerCardMap: clonePlayerCardMap,
    sheriffPlayer: state.sheriffPlayer,
    sheriffExplosionCount: state.sheriffExplosionCount,
    sheriffBadgeDestroyed: state.sheriffBadgeDestroyed,
    lostVotePlayers: [...state.lostVotePlayers],
    idiotFlippedPlayers: [...state.idiotFlippedPlayers],
    anubisScaledPlayers: [...state.anubisScaledPlayers],
    anubisScaledCards: state.anubisScaledCards.map(card => ({ ...card })),
    cupidLovers: state.cupidLovers ? [...state.cupidLovers] as [number, number] : null,
    bishopHolder: state.bishopHolder,
    bishopLineages: state.bishopLineages.map(lineage => ({ ...lineage })),
    knightUsed: state.knightUsed,
    usedDaySkillCards: [...state.usedDaySkillCards],
    lastDayExileInfo: state.lastDayExileInfo ? { ...state.lastDayExileInfo } : null,
    lastDayExiledRoleId: state.lastDayExiledRoleId,
    slaveTraderSlaves: [...state.slaveTraderSlaves],
    fireWolfBurnedPlayers: [...state.fireWolfBurnedPlayers],
    fireWolfBurnedCards: state.fireWolfBurnedCards.map(card => ({ ...card })),
    fireWolfBurnRecords: state.fireWolfBurnRecords.map(record => ({ ...record })),
    fireWolfUsed: state.fireWolfUsed,
    spiritWolfMimic: state.spiritWolfMimic ? { ...state.spiritWolfMimic } : null,
    spiritWolfSaveUsed: state.spiritWolfSaveUsed,
    spiritWolfPoisonUsed: state.spiritWolfPoisonUsed,
    mummySealedRoles: [...state.mummySealedRoles],
    monkVoteTarget: state.monkVoteTarget,
    monkVoteCard: state.monkVoteCard ? { ...state.monkVoteCard } : null,
    goldenBabyPlayers: [...state.goldenBabyPlayers],
    winResult: state.winResult ? { ...state.winResult } : null,
    gameLog: state.gameLog.map(log => ({ ...log })),
    deathRecords: state.deathRecords.map(record => ({ ...record })),
  };
}

function restoreGameUndoSnapshot(snapshot: GameUndoSnapshot) {
  return {
    boardState: cloneBoard(snapshot.boardState ?? emptyBoardState()),
    dualFlow: snapshot.dualFlow ? JSON.parse(JSON.stringify(snapshot.dualFlow)) : null,
    dualFlowUndo: JSON.parse(JSON.stringify(snapshot.dualFlowUndo ?? [])),
    identityConfirmationHistory: JSON.parse(JSON.stringify(snapshot.identityConfirmationHistory ?? [])),
    nightActions: snapshot.nightActions.map(action => ({ ...action })),
    nightHistory: snapshot.nightHistory.map(record => ({
      ...record,
      actions: record.actions.map(action => ({ ...action })),
      summary: [...record.summary],
    })),
    saveUsed: snapshot.saveUsed,
    poisonUsed: snapshot.poisonUsed,
    sharpshooterUsed: snapshot.sharpshooterUsed,
    checkedPlayers: { ...snapshot.checkedPlayers },
    roleMembersMap: Object.fromEntries(
      Object.entries(snapshot.roleMembersMap).map(([roleId, members]) => [roleId, [...members]]),
    ),
    deadPlayers: [...snapshot.deadPlayers],
    upperDeadPlayers: [...snapshot.upperDeadPlayers],
    playerCardMap: Object.fromEntries(
      Object.entries(snapshot.playerCardMap).map(([player, cards]) => [Number(player), { ...cards }]),
    ),
    sheriffPlayer: snapshot.sheriffPlayer,
    sheriffExplosionCount: snapshot.sheriffExplosionCount,
    sheriffBadgeDestroyed: snapshot.sheriffBadgeDestroyed,
    lostVotePlayers: [...snapshot.lostVotePlayers],
    idiotFlippedPlayers: [...snapshot.idiotFlippedPlayers],
    anubisScaledPlayers: [...snapshot.anubisScaledPlayers],
    anubisScaledCards: snapshot.anubisScaledCards.map(card => ({ ...card })),
    cupidLovers: snapshot.cupidLovers ? [...snapshot.cupidLovers] as [number, number] : null,
    bishopHolder: snapshot.bishopHolder,
    bishopLineages: (snapshot.bishopLineages ?? []).map(lineage => ({ ...lineage })),
    knightUsed: snapshot.knightUsed,
    usedDaySkillCards: [...(snapshot.usedDaySkillCards ?? [])],
    lastDayExileInfo: snapshot.lastDayExileInfo ? { ...snapshot.lastDayExileInfo } : null,
    lastDayExiledRoleId: snapshot.lastDayExiledRoleId,
    slaveTraderSlaves: [...snapshot.slaveTraderSlaves],
    fireWolfBurnedPlayers: [...snapshot.fireWolfBurnedPlayers],
    fireWolfBurnedCards: snapshot.fireWolfBurnedCards.map(card => ({ ...card })),
    fireWolfBurnRecords: snapshot.fireWolfBurnRecords.map(record => ({ ...record })),
    fireWolfUsed: snapshot.fireWolfUsed,
    spiritWolfMimic: snapshot.spiritWolfMimic ? { ...snapshot.spiritWolfMimic } : null,
    spiritWolfSaveUsed: snapshot.spiritWolfSaveUsed,
    spiritWolfPoisonUsed: snapshot.spiritWolfPoisonUsed,
    mummySealedRoles: [...snapshot.mummySealedRoles],
    monkVoteTarget: snapshot.monkVoteTarget,
    monkVoteCard: snapshot.monkVoteCard ? { ...snapshot.monkVoteCard } : null,
    goldenBabyPlayers: [...snapshot.goldenBabyPlayers],
    winResult: snapshot.winResult ? { ...snapshot.winResult } : null,
    gameLog: snapshot.gameLog.map(log => ({ ...log })),
    deathRecords: snapshot.deathRecords.map(record => ({ ...record })),
  };
}

function cloneUndoSnapshots(snapshots: Record<number, GameUndoSnapshot>) {
  return Object.fromEntries(
    Object.entries(snapshots).map(([step, snapshot]) => [Number(step), {
      ...restoreGameUndoSnapshot(snapshot),
    } as GameUndoSnapshot]),
  );
}

function createPhaseTransitionSnapshot(state: GameState): PhaseTransitionSnapshot {
  return {
    state: createGameUndoSnapshot(state),
    currentNight: state.currentNight,
    currentStep: state.currentStep,
    nightStepSnapshots: cloneUndoSnapshots(state.nightStepSnapshots),
    dayStepSnapshots: cloneUndoSnapshots(state.dayStepSnapshots),
  };
}

function getActiveRoleCardSlot(player: number, upperDeadPlayers: number[]): RoleCardSlot {
  return upperDeadPlayers.includes(player) ? 'lower' : 'upper';
}

function getAnubisScaledCardsForTargets(
  targets: number[],
  gameMode: GameMode,
  upperDeadPlayers: number[],
): PlayerRoleCard[] {
  if (gameMode !== 'dual') return [];
  return targets.map(player => ({
    player,
    slot: getActiveRoleCardSlot(player, upperDeadPlayers),
  }));
}

function mergeRoleCards(cards: PlayerRoleCard[]): PlayerRoleCard[] {
  const seen = new Set<string>();
  const result: PlayerRoleCard[] = [];
  for (const card of cards) {
    const key = `${card.player}:${card.slot}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(card);
  }
  return result;
}

export function mergePersistedGameState(persistedState: unknown, currentState: GameState): GameState {
  if (!persistedState || typeof persistedState !== 'object') return currentState;
  return {
    ...currentState,
    ...(persistedState as Partial<GameState>),
  };
}

export const useGameStore = create<GameState>()(persist((set, get) => ({
  gameMode: 'single',
  playerCount: 9,
  selectedRoles: [...DEFAULT_ROLES],
  nightOrder: [],
  currentNight: 1,
  currentStep: 0,
  nightActions: [],
  nightHistory: [],
  saveUsed: false,
  poisonUsed: false,
  sharpshooterUsed: false,
  checkedPlayers: {},
  roleMembersMap: {},
  deadPlayers: [],
  upperDeadPlayers: [],
  playerCardMap: {},
  sheriffPlayer: null,
  sheriffExplosionCount: 0,
  sheriffBadgeDestroyed: false,
  lostVotePlayers: [],
  idiotFlippedPlayers: [],
  anubisScaledPlayers: [],
  anubisScaledCards: [],
  cupidLovers: null,
  bishopHolder: null,
  bishopLineages: [],
  knightUsed: false,
  usedDaySkillCards: [],
  lastDayExileInfo: null,
  lastDayExiledRoleId: null,
  slaveTraderSlaves: [],
  fireWolfBurnedPlayers: [],
  fireWolfBurnedCards: [],
  fireWolfBurnRecords: [],
  fireWolfUsed: false,
  spiritWolfMimic: null,
  spiritWolfSaveUsed: false,
  spiritWolfPoisonUsed: false,
  mummySealedRoles: [],
  monkVoteTarget: null,
  monkVoteCard: null,
  goldenBabyConfig: { min: 0, max: 0 },
  goldenBabyPlayers: [],
  singleWinRule: DEFAULT_SINGLE_CONFIG.singleWinRule,
  sheriffExplosionRule: DEFAULT_SINGLE_CONFIG.sheriffExplosionRule ?? 'none',
  winResult: null,
  gameLog: [],
  deathRecords: [],
  nightStepSnapshots: {},
  dayStepSnapshots: {},
  dayCommitSnapshot: null,
  dayCommitRestoreVersion: 0,
  dualFlow: null,
  dualFlowUndo: [],
  identityConfirmationHistory: [],
  boardState: emptyBoardState(),
  configName: DEFAULT_SINGLE_CONFIG.name,
  lastConfigs: {},
  savedConfigs: {},

  setPlayerCount: (count) => set({ playerCount: Math.max(1, Math.floor(count)) }),
  setGoldenBabyConfig: (config) => set({
    goldenBabyConfig: {
      min: Math.max(0, Math.floor(config.min)),
      max: Math.max(0, Math.floor(config.max)),
    },
  }),
  setGoldenBabyPlayers: (players) => set({ goldenBabyPlayers: [...new Set(players)] }),
  setSingleWinRule: (rule) => set({ singleWinRule: rule }),
  setSheriffExplosionRule: (rule) => set({ sheriffExplosionRule: rule }),
  setConfigName: (name) => set({ configName: name }),
  applyConfig: (config) => set({
    gameMode: config.mode,
    playerCount: config.playerCount,
    selectedRoles: config.selectedRoles.map(role => ({ ...role })),
    goldenBabyConfig: config.mode === 'dual' ? { ...config.goldenBabyConfig } : { min: 0, max: 0 },
    goldenBabyPlayers: [],
    singleWinRule: config.singleWinRule ?? 'edge',
    sheriffExplosionRule: config.sheriffExplosionRule ?? 'none',
    winResult: null,
    configName: config.name,
    nightOrder: [],
    currentStep: 0,
    nightActions: [],
    nightStepSnapshots: {},
    dayStepSnapshots: {},
    dayCommitSnapshot: null,
    dayCommitRestoreVersion: 0,
  dualFlow: null,
  dualFlowUndo: [],
  identityConfirmationHistory: [],
  boardState: emptyBoardState(),
    roleMembersMap: {},
    playerCardMap: {},
    deadPlayers: [],
    upperDeadPlayers: [],
    sheriffPlayer: null,
    sheriffExplosionCount: 0,
    sheriffBadgeDestroyed: false,
    gameLog: [],
    deathRecords: [],
    lastDayExiledRoleId: null,
    slaveTraderSlaves: [],
    fireWolfBurnedPlayers: [],
    fireWolfBurnedCards: [],
    fireWolfBurnRecords: [],
    fireWolfUsed: false,
    spiritWolfMimic: null,
    spiritWolfSaveUsed: false,
    spiritWolfPoisonUsed: false,
    mummySealedRoles: [],
    monkVoteTarget: null,
    monkVoteCard: null,
  }),
  saveCurrentConfig: () => {
    const { gameMode, playerCount, selectedRoles, goldenBabyConfig, configName, singleWinRule, sheriffExplosionRule } = get();
    const snapshot: GameConfigSnapshot = {
      name: configName.trim() || (gameMode === 'dual' ? DEFAULT_DUAL_CONFIG.name : DEFAULT_SINGLE_CONFIG.name),
      mode: gameMode,
      playerCount,
      selectedRoles: selectedRoles.map(role => ({ ...role })),
      goldenBabyConfig: gameMode === 'dual' ? { ...goldenBabyConfig } : { min: 0, max: 0 },
      singleWinRule,
      sheriffExplosionRule,
    };
    set(state => ({
      configName: snapshot.name,
      savedConfigs: {
        ...state.savedConfigs,
        [gameMode]: [...(state.savedConfigs[gameMode] ?? []), snapshot],
      },
    }));
  },
  deleteSavedConfig: (mode, index) => set(state => ({
    savedConfigs: {
      ...state.savedConfigs,
      [mode]: (state.savedConfigs[mode] ?? []).filter((_, configIndex) => configIndex !== index),
    },
  })),
  appendLog: (phase, text) => set(state => ({
    gameLog: [
      ...state.gameLog,
      { id: (state.gameLog.at(-1)?.id ?? 0) + 1, night: state.currentNight, phase, text },
    ].slice(-MAX_GAME_LOG_ENTRIES),
  })),

  setUpperDead: (players) => set({ upperDeadPlayers: players }),

  addRole: (roleId) => {
    const { selectedRoles } = get();
    const existing = selectedRoles.find(r => r.roleId === roleId);
    if (existing) {
      set({ selectedRoles: selectedRoles.map(r => r.roleId === roleId ? { ...r, count: r.count + 1 } : r) });
    } else {
      set({ selectedRoles: [...selectedRoles, { roleId, count: 1 }] });
    }
  },

  removeRole: (roleId) => {
    const { selectedRoles } = get();
    const existing = selectedRoles.find(r => r.roleId === roleId);
    if (!existing) return;
    if (existing.count <= 1) {
      set({ selectedRoles: selectedRoles.filter(r => r.roleId !== roleId) });
    } else {
      set({ selectedRoles: selectedRoles.map(r => r.roleId === roleId ? { ...r, count: r.count - 1 } : r) });
    }
  },

  initNightOrder: () => {
    let { selectedRoles } = get();
    const { goldenBabyConfig, gameMode, singleWinRule, sheriffExplosionRule } = get();
    if ((selectedRoles.find(r => r.roleId === 'nurarihyon')?.count ?? 0) > selectedRoles.filter(r => getRole(r.roleId)?.sideCategory === 'god').reduce((n, r) => n + r.count, 0)) return;
    const configuredRoles = selectedRoles;
    selectedRoles = replacementDeck(selectedRoles);
    const roleIds = new Set(selectedRoles.map(r => r.roleId));
    if (selectedRoles.some(r => r.count > 0 && (getRole(r.roleId)?.wolfMeeting === 'meets' || getRole(r.roleId)?.wolfMeetingTransition) && isRoleAvailableInMode(r.roleId, gameMode))) roleIds.add('werewolf');
    if (gameMode === 'dual' && goldenBabyConfig.max > 0) roleIds.add('golden_baby');
    const order = ROLES
      .filter(r => hasNightStep(r.id) && roleIds.has(r.id) && isRoleAvailableInMode(r.id, gameMode))
      .sort((a, b) => a.defaultOrder - b.defaultOrder)
      .flatMap(r => Array.from({ length: (gameMode === 'dual' || isNewRole(r.id)) && r.id !== 'werewolf' && r.id !== 'golden_baby'
        ? Math.max(1, selectedRoles.find(entry => entry.roleId === r.id)?.count ?? 1) : 1 }, () => r.id));
    const { playerCount, configName } = get();
    const snapshot: GameConfigSnapshot = {
      name: configName.trim() || (gameMode === 'dual' ? DEFAULT_DUAL_CONFIG.name : DEFAULT_SINGLE_CONFIG.name),
      mode: gameMode,
      playerCount,
      selectedRoles: configuredRoles.map(role => ({ ...role })),
      goldenBabyConfig: gameMode === 'dual' ? { ...goldenBabyConfig } : { min: 0, max: 0 },
      singleWinRule,
      sheriffExplosionRule,
    };
    set(state => ({
      nightOrder: order, selectedRoles,
      lastConfigs: { ...state.lastConfigs, [gameMode]: snapshot },
    }));
  },

  moveOrderUp: (index) => {
    if (index <= 0) return;
    const order = [...get().nightOrder];
    [order[index - 1], order[index]] = [order[index], order[index - 1]];
    set({ nightOrder: order });
  },

  moveOrderDown: (index) => {
    const order = [...get().nightOrder];
    if (index >= order.length - 1) return;
    [order[index], order[index + 1]] = [order[index + 1], order[index]];
    set({ nightOrder: order });
  },

  reorderNightOrder: (newOrder) => {
    if (boardOrderError(newOrder)) return;
    set({ nightOrder: newOrder });
  },

  recordAction: (action) => {
    const {
      nightActions, currentNight, currentStep, checkedPlayers, gameMode, upperDeadPlayers,
      playerCardMap, roleMembersMap, nightHistory,
    } = get();
    if (!isRoleAvailableInMode(action.roleId, gameMode)) return false;
    if (isNewRole(action.roleId) && action.members.some(p => { const actual = getActiveRoleAtPhaseStart(p, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers); return actual !== undefined && actual !== action.roleId; })) return false;
    if (gameMode === 'dual' && action.roleId !== 'werewolf' && action.roleId !== 'golden_baby' && action.members.length > 1) return false;
    if (action.roleId !== 'werewolf' && getActiveNightRoleMembers(
      action.roleId, action.members, gameMode, roleMembersMap, playerCardMap,
      upperDeadPlayers, get().deadPlayers,
    ).length !== action.members.length) return false;
    const sourceRoleId = action.roleId;
    if (getRole(sourceRoleId)?.copiedFrom) action = { ...action, sourceRoleId, roleId: roleMechanic(sourceRoleId)! };
    if (get().selectedRoles.some(entry => isNewRole(entry.roleId))) action = { ...action, boardContext: { before: cloneBoard(get().boardState), night: currentNight, dead: [...get().deadPlayers], playerCount: get().playerCount } };
    const earlier = nightActions.slice(0, currentStep);
    const roleAt = (p: number) => roleForPlayer(p, playerCardMap, roleMembersMap, upperDeadPlayers);
    const currentBoard = earlier.length ? evaluateBoard(earlier, roleAt).state : cloneBoard(get().boardState);
    const swap = (p: number) => applyMagicSwapTarget(p, getMagicSwap(earlier))!;
    if (action.sunTarget !== undefined && currentBoard.flares.includes(swap(action.sunTarget))) return false;
    if (action.guiltMarkTarget !== undefined && currentBoard.marked.includes(swap(action.guiltMarkTarget))) return false;
    if (action.fisherTarget !== undefined && !fishCanAct(sourceRoleId, currentNight)) return false;
    if (action.vampireTargets && vampireSequence(action.vampireTargets.map(swap), currentBoard, roleAt).error) return false;
    if (getRoleTeam(sourceRoleId) === 'wolf' || action.roleId === 'werewolf') {
      const illuminated = getIlluminated(earlier);
      for (const skill of getRoleSkills(action.roleId)) if (skill.activation === 'active' && ['players', 'fixed_player'].includes(skill.input.type)) {
        const value = getSkillValue(skill, action);
        const targets = Array.isArray(value) ? value : typeof value === 'number' ? [value] : [];
        if (targets.some(p => typeof p === 'number' && illuminated.includes(swap(p)))) return false;
      }
      if (action.roleId === 'werewolf' && getWolfKnifeTargetError(action.killTarget, earlier)) return false;
    }
    action = withActorCards(action, gameMode, upperDeadPlayers);
    if (action.roleId === 'dreamwalker') {
      const previousNight = [...nightHistory].reverse().find(record => record.nightNumber < currentNight);
      const previous = previousNight?.actions.find(previous => isSameSkillCard(previous, action));
      const target = previous ? getEffectiveDreamwalkerTarget([previous, ...previousNight!.actions.filter(a => a.roleId === 'magician')]) : undefined;
      const sameTargetCard = target !== undefined && (gameMode !== 'dual' ||
        (previous?.phaseUpperDeadPlayers?.includes(target) ?? false) === upperDeadPlayers.includes(target));
      action = { ...action, previousDreamwalkerTarget: sameTargetCard ? target : null };
    }
    if (currentStep === 0 && getIdentityConfirmations({ gameMode, currentNight, selectedRoles: getInPlayRoleEntries(get().selectedRoles, nightActions, nightHistory), history: get().identityConfirmationHistory }).length > 0) return false;
    // Enforce input rules here as well as in the host screen.
    if (hasUsedNightSkill(action.roleId, nightHistory, currentNight, action)) {
      if (action.roleId === 'poisoner' && action.toxicTarget !== undefined) return false;
      action = { roleId: action.roleId, members: [], processedPlayers: action.members, actorCards: action.actorCards, phaseUpperDeadPlayers: action.phaseUpperDeadPlayers };
    }
    const confirmationOnly = shouldSkipNightConfirmation(action.roleId, currentNight, gameMode);
    if (confirmationOnly) action = { roleId: action.roleId, members: action.members };
    const sealed = hasActiveMummySeal(
      nightActions, action.roleId, gameMode, roleMembersMap,
      playerCardMap, upperDeadPlayers, get().deadPlayers,
    );
    if (sealed) action = { roleId: action.roleId, members: action.members };
    const willShoot = action.roleId === 'sharpshooter' && action.sharpshooterDeclared === true &&
      computeNightDeaths([...nightActions.slice(0, currentStep), action], roleMembersMap, playerCardMap,
        upperDeadPlayers, getPreviousDreamwalkerTarget(nightHistory, currentNight), get().cupidLovers,
        gameMode, true, get().slaveTraderSlaves, get().fireWolfBurnRecords).some(player => action.members.includes(player));
    if (getNightActionError(action, !sealed && !confirmationOnly, willShoot, {
      gameMode, selectedRoles: getInPlayRoleEntries(get().selectedRoles, nightActions.slice(0, currentStep), nightHistory.filter(record => record.nightNumber < currentNight)),
      deadPlayers: get().deadPlayers, playerCount: get().playerCount, upperDeadPlayers,
      usedFlags: (gameMode === 'dual' || get().selectedRoles.some(r => getRole(r.roleId)?.copiedFrom)) ? getCardSkillFlags(action, [
        ...nightHistory.filter(record => record.nightNumber < currentNight).flatMap(record => record.actions),
        ...nightActions.slice(0, currentStep),
      ]) : get(), history: nightHistory, night: currentNight, mimic: get().spiritWolfMimic,
      previousActions: [...nightHistory].reverse().find(record => record.nightNumber < currentNight)?.actions,
      actionsThisNight: nightActions.slice(0, currentStep),
      lockedTargets: action.roleId === 'sun_knight' ? [] : gameMode === 'single' && action.roleId !== 'magician' ? get().anubisScaledPlayers : getCardSkillLocks(action,
        nightHistory.filter(record => record.nightNumber < currentNight), nightActions.slice(0, currentStep), upperDeadPlayers).targets,
      lockedRoleKinds: gameMode === 'single' ? get().mummySealedRoles : getCardSkillLocks(action,
        nightHistory.filter(record => record.nightNumber < currentNight), nightActions.slice(0, currentStep), upperDeadPlayers).roleKinds,
    })) return false;
    if (action.roleId === 'fire_wolf' && action.fireWolfTarget !== undefined && !action.immediateTargetsResolved) {
      action = { ...action, fireWolfTarget: applyMagicSwapTarget(action.fireWolfTarget, getMagicSwap(nightActions.slice(0, currentStep))), immediateTargetsResolved: true };
    }
    const meetingContext: WolfMeetingContext = {
      selectedRoles: get().selectedRoles, nightHistory, currentNight,
      fireWolfUsed: get().fireWolfUsed || (action.roleId === 'fire_wolf' && action.fireWolfTarget !== undefined),
      nightActions: [...nightActions.slice(0, currentStep), action],
    };
    if (action.roleId === 'spirit_wolf' && action.spiritWolfMimicTarget !== undefined &&
      !isSpiritWolfMimicTargetAllowed(action.spiritWolfMimicTarget, get().deadPlayers, get().deathRecords, roleMembersMap)) return false;
    if (action.roleId === 'tengu' && (action.tenguKillTargets?.length ?? 0) > getTenguKillAllowance({
      gameMode, selectedRoles: get().selectedRoles, roleMembersMap, playerCardMap, upperDeadPlayers,
      deadPlayers: get().deadPlayers, actingTenguPlayers: action.members, nightHistory, currentNight, nightActions,
    })) return false;
    if (action.roleId === 'werewolf' && action.killTarget !== undefined &&
      getWolfNightParticipants(gameMode, roleMembersMap, playerCardMap, upperDeadPlayers, get().deadPlayers, meetingContext).length === 0) return false;
    const joins = getNewWolfMeetingJoins(gameMode, roleMembersMap, playerCardMap,
      upperDeadPlayers, get().deadPlayers, meetingContext);
    if (joins.length > 0) action = { ...action, wolfMeetingJoins: joins };
    let updated = [...nightActions];
    updated[currentStep] = action;
    let invalidatedAction: NightAction | undefined;

    if (action.roleId === 'fire_wolf' && action.fireWolfTarget !== undefined) {
      const originalTargetRole = gameMode === 'dual'
        ? playerCardMap[action.fireWolfTarget]?.[upperDeadPlayers.includes(action.fireWolfTarget) ? 'lower' : 'upper']
        : findSingleRoleForPlayer(action.fireWolfTarget, roleMembersMap);
      const targetRole = getFireWolfEffectiveRole(
        action.fireWolfTarget,
        originalTargetRole,
        gameMode,
        upperDeadPlayers,
        get().fireWolfBurnRecords,
      );
      if (isGodRoleId(targetRole)) {
        updated = updated.map((existing, index) => {
          if (index === currentStep || existing.roleId !== targetRole || !existing.members.includes(action.fireWolfTarget!)) {
            return existing;
          }
          invalidatedAction = existing;
          const remainingMembers = existing.members.filter(player => player !== action.fireWolfTarget);
          return remainingMembers.length > 0
            ? {
                ...existing,
                members: remainingMembers,
                invalidatedByFireWolf: true,
                invalidatedPlayers: [...new Set([...(existing.invalidatedPlayers ?? []), action.fireWolfTarget!])],
              }
            : {
                roleId: existing.roleId,
                members: [],
                processedPlayers: existing.processedPlayers ?? existing.members,
                actorCards: existing.actorCards,
                phaseUpperDeadPlayers: existing.phaseUpperDeadPlayers,
                invalidatedByFireWolf: true,
                invalidatedPlayers: [...new Set([...(existing.invalidatedPlayers ?? []), action.fireWolfTarget!])],
              };
        });
      }
    }

    const magicSwap = getMagicSwap(updated);
    set({ nightActions: updated, ...getConsumedResourceFlags(action) });
    if (action.roleId === 'bishop') for (const player of action.members) {
      const id = getSkillCardKey('bishop.transfer', player, gameMode, upperDeadPlayers);
      if (!get().bishopLineages.some(lineage => lineage.id === id)) get().setBishopHolder(player, id, upperDeadPlayers);
    }

    if (action.roleId === 'seer' && action.checkTarget !== undefined && action.checkResult) {
      set({ checkedPlayers: { ...checkedPlayers, [action.checkTarget]: action.checkResult } });
    }

    if (action.roleId === 'cupid' && (action.linkTargets?.length ?? 0) === 2) {
      set({ cupidLovers: applyMagicSwapTargets(action.linkTargets, magicSwap) as [number, number] });
    }

    if (action.roleId === 'anubis' && (action.anubisTargets?.length ?? 0) === 2) {
      const resolvedTargets = applyMagicSwapTargets(action.anubisTargets, magicSwap)!;
      set(state => ({
        anubisScaledPlayers: [...new Set([...state.anubisScaledPlayers, ...resolvedTargets])],
        anubisScaledCards: mergeRoleCards([
          ...state.anubisScaledCards,
          ...getAnubisScaledCardsForTargets(resolvedTargets, gameMode, upperDeadPlayers),
        ]),
      }));
    }

    if (action.roleId === 'golden_baby') {
      set({ goldenBabyPlayers: [...new Set(action.members)] });
    }

    if (action.roleId === 'mummy' && action.mummySealedRole) {
      set(state => ({ mummySealedRoles: [...new Set([...state.mummySealedRoles, action.mummySealedRole!])] }));
    }

    if (action.roleId === 'slave_trader' && action.slaveTarget !== undefined) {
      const targetRole = getFireWolfEffectiveRole(
        action.slaveTarget,
        findSingleRoleForPlayer(action.slaveTarget, get().roleMembersMap),
        gameMode,
        upperDeadPlayers,
        get().fireWolfBurnRecords,
      );
      if (isVillagerLikeRoleId(targetRole)) {
        set(state => ({ slaveTraderSlaves: [...new Set([...state.slaveTraderSlaves, action.slaveTarget!])] }));
      }
    }

    if (action.roleId === 'fire_wolf' && action.fireWolfTarget !== undefined) {
      const { gameMode, upperDeadPlayers, playerCardMap, roleMembersMap, currentNight, currentStep } = get();
      if (gameMode === 'dual') {
        const slot = upperDeadPlayers.includes(action.fireWolfTarget) ? 'lower' : 'upper';
        const targetRole = getFireWolfEffectiveRole(
          action.fireWolfTarget,
          playerCardMap[action.fireWolfTarget]?.[slot],
          gameMode,
          upperDeadPlayers,
          get().fireWolfBurnRecords,
        );
        set(state => ({
          fireWolfBurnedCards: isGodRoleId(targetRole)
            ? [
                ...state.fireWolfBurnedCards.filter(card => !(card.player === action.fireWolfTarget && card.slot === slot)),
                { player: action.fireWolfTarget!, slot },
              ]
            : state.fireWolfBurnedCards,
          fireWolfBurnRecords: isGodRoleId(targetRole) && targetRole
            ? [
                ...state.fireWolfBurnRecords.filter(record => !(record.player === action.fireWolfTarget && record.slot === slot)),
                { player: action.fireWolfTarget!, slot, originalRoleId: targetRole, night: currentNight, step: currentStep },
              ]
            : state.fireWolfBurnRecords,
          bishopLineages: isGodRoleId(targetRole) ? state.bishopLineages.filter(lineage => !(lineage.player === action.fireWolfTarget && lineage.slot === slot)) : state.bishopLineages,
          bishopHolder: isGodRoleId(targetRole) && state.bishopHolder === action.fireWolfTarget
            ? null
            : state.bishopHolder,
          fireWolfUsed: true,
        }));
      } else {
        const targetRole = getFireWolfEffectiveRole(
          action.fireWolfTarget,
          findSingleRoleForPlayer(action.fireWolfTarget, roleMembersMap),
          gameMode,
          upperDeadPlayers,
          get().fireWolfBurnRecords,
        );
        if (isGodRoleId(targetRole)) {
          set(state => ({
            fireWolfBurnedPlayers: [...new Set([...state.fireWolfBurnedPlayers, action.fireWolfTarget!])],
            fireWolfBurnRecords: [
              ...state.fireWolfBurnRecords.filter(record => !(record.player === action.fireWolfTarget && record.slot === 'single')),
              { player: action.fireWolfTarget!, slot: 'single', originalRoleId: targetRole!, night: currentNight, step: currentStep },
            ],
            bishopLineages: state.bishopLineages.filter(lineage => lineage.player !== action.fireWolfTarget),
            bishopHolder: state.bishopHolder === action.fireWolfTarget ? null : state.bishopHolder,
            fireWolfUsed: true,
          }));
        } else {
          set({ fireWolfUsed: true });
        }
      }
    }

    if (invalidatedAction) {
      const actionGroups = [
        ...nightHistory.map(record => record.actions),
        updated,
      ];
      const actionTimeline = [
        ...nightHistory.flatMap(record => record.actions.map((existing, step) => ({
          existing,
          night: record.nightNumber,
          step,
        }))),
        ...updated.map((existing, step) => ({ existing, night: currentNight, step })),
      ];
      const allEffectiveActions = actionTimeline.map(entry => entry.existing);
      const rebuiltCheckedPlayers: Record<number, 'wolf' | 'good'> = {};
      for (const existing of allEffectiveActions) {
        if (existing.roleId === 'seer' && existing.checkTarget !== undefined && existing.checkResult) {
          rebuiltCheckedPlayers[existing.checkTarget] = existing.checkResult;
        }
      }

      let rebuiltCupidLovers: [number, number] | null = null;
      for (const group of actionGroups) {
        const cupidAction = group.find(existing => existing.roleId === 'cupid' && existing.linkTargets?.length === 2);
        if (cupidAction?.linkTargets) {
          rebuiltCupidLovers = applyMagicSwapTargets(
            cupidAction.linkTargets,
            getMagicSwap(group),
          ) as [number, number];
        }
      }

      const rebuiltAnubisPlayers = uniqueNums(actionGroups.flatMap(group => {
        const groupMagicSwap = getMagicSwap(group);
        return group
          .filter(existing => existing.roleId === 'anubis' && existing.anubisTargets?.length === 2)
          .flatMap(existing => applyMagicSwapTargets(existing.anubisTargets, groupMagicSwap) ?? []);
      }));
      const rebuiltMummySeals = [...new Set(allEffectiveActions
        .filter(existing => existing.roleId === 'mummy' && existing.mummySealedRole)
        .map(existing => existing.mummySealedRole!))];
      const rebuiltSlaves = uniqueNums(actionTimeline
        .filter(({ existing }) => existing.roleId === 'slave_trader' && existing.slaveTarget !== undefined)
        .filter(({ existing, night, step }) => {
          const player = existing.slaveTarget!;
          const burnRecordsAtAction = get().fireWolfBurnRecords.filter(record =>
            record.night < night || (record.night === night && record.step < step)
          );
          const targetRole = getFireWolfEffectiveRole(
            player,
            findSingleRoleForPlayer(player, roleMembersMap),
            gameMode,
            upperDeadPlayers,
            burnRecordsAtAction,
          );
          return isVillagerLikeRoleId(targetRole);
        })
        .map(({ existing }) => existing.slaveTarget!));

      set(state => ({
        saveUsed: allEffectiveActions.some(existing => existing.roleId === 'witch' && existing.saveTarget !== undefined),
        poisonUsed: allEffectiveActions.some(existing => existing.roleId === 'witch' && existing.poisonTarget !== undefined),
        checkedPlayers: rebuiltCheckedPlayers,
        cupidLovers: rebuiltCupidLovers,
        anubisScaledPlayers: rebuiltAnubisPlayers,
        anubisScaledCards: state.anubisScaledCards.filter(card => rebuiltAnubisPlayers.includes(card.player)),
        mummySealedRoles: rebuiltMummySeals,
        slaveTraderSlaves: rebuiltSlaves,
      }));
    }


    if (action.roleId === 'spirit_wolf' && action.spiritWolfMimicTarget !== undefined && get().spiritWolfMimic === null) {
      const targetRole = getActiveRoleAtPhaseStart(
        action.spiritWolfMimicTarget,
        gameMode,
        get().roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        get().fireWolfBurnRecords,
      ) ?? 'villager';
      set(state => ({
        spiritWolfMimic: {
          target: action.spiritWolfMimicTarget!,
          roleId: targetRole,
          availableNight: state.currentNight + 1,
        },
      }));
    }

    const role = ROLES.find(r => r.id === (action.sourceRoleId ?? action.roleId));
    const actorText = action.members.length > 0 ? action.members.map(p => `${p}號`).join('、') : '無活躍位置';
    const details = getRoleSkills(action.roleId).filter(skill => skill.binding && isSkillSelected(skill, action)).map(skill => { const value = getSkillValue(skill, action); return `${skill.name}：${Array.isArray(value) ? value.join('、') : value}`; }).join('；');
    get().appendLog('夜晚技能', `${role?.name ?? action.roleId}：${actorText}${details ? '；' + details : ''}`);
    return true;
  },

  captureNightStepSnapshot: (step) => {
    set(state => {
      if (state.nightStepSnapshots[step]) return {};
      return {
        nightStepSnapshots: {
          ...state.nightStepSnapshots,
          [step]: createGameUndoSnapshot(state),
        },
      };
    });
  },

  captureDayStepSnapshot: (step) => {
    set(state => {
      if (state.dayStepSnapshots[step]) return {};
      return {
        dayStepSnapshots: {
          ...state.dayStepSnapshots,
          [step]: createGameUndoSnapshot(state),
        },
      };
    });
  },

  restoreDayStepSnapshot: (step) => {
    set(state => {
      const snapshot = state.dayStepSnapshots[step];
      if (!snapshot) return {};
      const nextSnapshots = { ...state.dayStepSnapshots };
      for (const key of Object.keys(nextSnapshots)) {
        if (Number(key) >= step) delete nextSnapshots[Number(key)];
      }
      return {
        ...restoreGameUndoSnapshot(snapshot),
        dayStepSnapshots: nextSnapshots,
      };
    });
  },

  restoreDayCommitSnapshot: () => {
    const { dayCommitSnapshot: snapshot, dayCommitRestoreVersion } = get();
    if (!snapshot) return false;
    set({
      ...restoreGameUndoSnapshot(snapshot.state),
      currentNight: snapshot.currentNight,
      currentStep: snapshot.currentStep,
      nightStepSnapshots: cloneUndoSnapshots(snapshot.nightStepSnapshots),
      dayStepSnapshots: cloneUndoSnapshots(snapshot.dayStepSnapshots),
      dayCommitSnapshot: null,
      dayCommitRestoreVersion: dayCommitRestoreVersion + 1,
    });
    return true;
  },

  nextStep: () => {
    const { currentStep, nightOrder } = get();
    set({ currentStep: Math.min(currentStep + 1, nightOrder.length) });
  },

  prevStep: () => {
    const { currentStep } = get();
    set({ currentStep: Math.max(currentStep - 1, 0) });
  },

  rewindNightStep: (step) => {
    set(state => {
      const safeStep = Math.max(0, Math.min(step, state.nightOrder.length));
      const snapshot = state.nightStepSnapshots[safeStep];
      if (snapshot) {
        const nextSnapshots = { ...state.nightStepSnapshots };
        for (const key of Object.keys(nextSnapshots)) {
          if (Number(key) >= safeStep) delete nextSnapshots[Number(key)];
        }
        return {
          ...restoreGameUndoSnapshot(snapshot),
          currentStep: safeStep,
          nightStepSnapshots: nextSnapshots,
        };
      }
      const clearedRoleIds = state.nightOrder.slice(safeStep);
      const clearedRoleNames = new Set(clearedRoleIds.map(roleId => ROLES.find(role => role.id === roleId)?.name ?? roleId));
      const clearedRoleIdSet = new Set(clearedRoleIds);
      const nextRoleMembersMap = { ...state.roleMembersMap };
      for (const roleId of clearedRoleIds) {
        delete nextRoleMembersMap[roleId];
      }

      const nextCardMap: Record<number, { upper?: string; lower?: string }> = {};
      for (const [player, cards] of Object.entries(state.playerCardMap)) {
        const nextCards = { ...cards };
        if (nextCards.upper && clearedRoleIdSet.has(nextCards.upper)) nextCards.upper = undefined;
        if (nextCards.lower && clearedRoleIdSet.has(nextCards.lower)) nextCards.lower = undefined;
        if (nextCards.upper || nextCards.lower) nextCardMap[Number(player)] = nextCards;
      }

      return {
        currentStep: safeStep,
        nightActions: state.nightActions.slice(0, safeStep),
        roleMembersMap: nextRoleMembersMap,
        playerCardMap: nextCardMap,
        nightStepSnapshots: Object.fromEntries(
          Object.entries(state.nightStepSnapshots).filter(([snapshotStep]) => Number(snapshotStep) < safeStep),
        ),
        gameLog: state.gameLog.filter(log => {
          if (log.night !== state.currentNight || log.phase !== '夜晚技能') return true;
          return ![...clearedRoleNames].some(roleName => log.text.startsWith(`${roleName}：`));
        }),
      };
    });
  },

  setDualFlow: (flow, remember = true) => set(state => ({
    dualFlow: flow,
    dualFlowUndo: flow === null ? [] : remember && state.dualFlow ? [...state.dualFlowUndo, state.dualFlow].slice(-200) : state.dualFlowUndo,
  })),
  undoDualFlow: () => set(state => state.dualFlowUndo.length ? {
    dualFlow: state.dualFlowUndo[state.dualFlowUndo.length - 1], dualFlowUndo: state.dualFlowUndo.slice(0, -1),
  } : {}),

  confirmSpecialIdentity: (key, answers) => {
    const state = get();
    if (state.currentStep !== 0) return false;
    const requirement = getIdentityConfirmations({ gameMode: state.gameMode, currentNight: state.currentNight,
      selectedRoles: getInPlayRoleEntries(state.selectedRoles, state.nightActions, state.nightHistory), history: state.identityConfirmationHistory,
    }).find(requirement => requirement.key === key);
    if (!requirement) return false;
    for (const task of requirement.tasks) {
      if (!Object.prototype.hasOwnProperty.call(answers, task.id)) return false;
      const players = answers[task.id];
      if (!Array.isArray(players) || new Set(players).size !== players.length) return false;
      if (!task.roleId) { if (players.length) return false; continue; }
      const max = getInPlayRoleEntries(state.selectedRoles, state.nightActions, state.nightHistory).find(entry => entry.roleId === task.roleId)?.count ?? 0;
      if ((state.gameMode === 'single' && players.length !== max - (state.roleMembersMap[task.roleId]?.filter(p => state.deadPlayers.includes(p)).length ?? 0)) || players.length > max || players.some(player => !Number.isInteger(player) || player < 1 || player > state.playerCount ||
        !canConfirmActiveCard(task.roleId!, player, state.gameMode, state.playerCardMap, state.upperDeadPlayers, state.deadPlayers))) return false;
    }
    // Validate the complete batch before writing any identities. Never record a skill action.
    const proposed = { ...state.playerCardMap };
    for (const task of requirement.tasks) if (task.roleId) for (const player of answers[task.id]) {
      const slot = state.gameMode === 'dual' && state.upperDeadPlayers.includes(player) ? 'lower' : 'upper';
      const existing = proposed[player]?.[slot];
      if (existing && existing !== task.roleId) return false;
      proposed[player] = { ...proposed[player], [slot]: task.roleId };
    }
    const inPlay = getInPlayRoleEntries(state.selectedRoles, state.nightActions, state.nightHistory);
    for (const roleId of new Set(requirement.tasks.map(task => task.roleId).filter((id): id is string => !!id))) {
      const assigned = Object.values(proposed).reduce((count, pair) => count + Number(pair.upper === roleId) + Number(pair.lower === roleId), 0);
      if (assigned > (inPlay.find(entry => entry.roleId === roleId)?.count ?? 0)) return false;
    }
    const records = [...state.identityConfirmationHistory, { key, sourceRoleId: requirement.sourceRoleId, night: state.currentNight, answers: JSON.parse(JSON.stringify(answers)) }];
    const members = { ...state.roleMembersMap };
    for (const task of requirement.tasks) if (task.roleId) members[task.roleId] = [...new Set([...(members[task.roleId] ?? []), ...answers[task.id]])];
    if (state.gameMode === 'single') {
      const remaining = inPlay.filter(entry => entry.count > (members[entry.roleId]?.length ?? 0));
      if (remaining.length === 1 && remaining[0].roleId === 'villager') {
        const unassigned = Array.from({ length: state.playerCount }, (_, i) => i + 1).filter(p => !proposed[p]?.upper && !state.deadPlayers.includes(p));
        if (unassigned.length === remaining[0].count - (members.villager?.length ?? 0)) {
          members.villager = [...(members.villager ?? []), ...unassigned];
          for (const p of unassigned) proposed[p] = { upper: 'villager' };
        }
      }
    }
    set({ playerCardMap: proposed, roleMembersMap: members, identityConfirmationHistory: records });
    get().appendLog('特殊確認身分', `${requirement.title}：僅確認身分，未發動技能。`);
    return true;
  },

  commitDualFlow: () => {
    const flow = get().dualFlow;
    if (!flow || flow.pending.length || (!flow.winner && flow.stage !== 'next_night')) return false;
    const dayCommitSnapshot = createPhaseTransitionSnapshot(get());
    const full = new Set(flow.context.dead);
    const upper = new Set(flow.context.upperDead);
    for (const death of flow.deaths) { if (flow.context.mode === 'single') full.add(death.player); else if (death.slot === 'upper') upper.add(death.player); else full.add(death.player); }
    const records: DeathRecord[] = flow.deaths.map(death => ({ night: flow.context.night, player: death.player, timing: death.timing, cardSlot: death.slot, cause: death.cause }));
    for (const line of flow.audit) get().appendLog('雙身分結算', line);
    set(state => ({
      deadPlayers: [...full], upperDeadPlayers: [...upper].filter(player => !full.has(player)),
      boardState: flow.boardState ?? state.boardState,
      playerCardMap: flow.context.cards, roleMembersMap: flow.context.members,
      sheriffPlayer: flow.sheriff, sheriffExplosionCount: flow.sheriffExplosionCount,
      sheriffBadgeDestroyed: flow.sheriffBadgeDestroyed,
      usedDaySkillCards: flow.usedSkills, bishopLineages: flow.bishops,
      bishopHolder: flow.bishops[0]?.player ?? null,
      monkVoteCard: flow.monkVoteCard ?? null, monkVoteTarget: flow.monkVoteCard?.player ?? null,
      lastDayExileInfo: flow.lastExiled ? { player: flow.lastExiled.player, upperWasAlive: flow.lastExiled.slot === 'upper' } : null,
      lastDayExiledRoleId: flow.lastExiled ? flow.context.cards[flow.lastExiled.player]?.[flow.lastExiled.slot] ?? null : null,
      deathRecords: [...state.deathRecords, ...records], winResult: flow.winner,
      currentNight: flow.winner ? state.currentNight : state.currentNight + 1,
      currentStep: flow.winner ? state.currentStep : 0,
      nightActions: flow.winner ? state.nightActions : [],
      dayCommitSnapshot, nightStepSnapshots: {}, dayStepSnapshots: {}, dualFlow: null, dualFlowUndo: [],
    }));
    return true;
  },

  setNightStep: (step) => {
    const { nightOrder } = get();
    set({ currentStep: Math.max(0, Math.min(step, nightOrder.length)) });
  },

  finishNight: () => {
    const { nightActions: rawActions, currentNight, roleMembersMap, playerCardMap, upperDeadPlayers, deadPlayers, playerCount, nightHistory, cupidLovers, gameMode, fireWolfBurnRecords } = get();
    const existingRecord = [...nightHistory]
      .reverse()
      .find(record => record.nightNumber === currentNight);
    if (existingRecord && JSON.stringify(existingRecord.actions) === JSON.stringify(rawActions)) {
      return existingRecord;
    }
    const totalPlayers = playerCount;
    const prevDreamwalkerTarget = getPreviousDreamwalkerTarget(nightHistory, currentNight);
    const finalMagicSwap = getMagicSwap(rawActions);
    // 夜晚所有角色記錄完畢後，自動計算訓熊師結果
    const nightActions = rawActions.map(a => {
      if (a.roleId === 'bear_tamer') {
        return { ...a, bearTamerResult: computeBearTamerResult(a.members, roleMembersMap, playerCardMap, upperDeadPlayers, deadPlayers, totalPlayers, finalMagicSwap) };
      }
      return a;
    });
    const cupidAction = nightActions.find(a => a.roleId === 'cupid' && (a.linkTargets?.length ?? 0) === 2);
    const resolvedCupidLovers = cupidAction
      ? applyMagicSwapTargets(cupidAction.linkTargets, finalMagicSwap) as [number, number]
      : cupidLovers;
    const anubisActions = nightActions.filter(a => a.roleId === 'anubis' && (a.anubisTargets?.length ?? 0) === 2);
    const rawAnubisTargets = anubisActions.flatMap(action => action.anubisTargets!);
    const resolvedAnubisTargets = anubisActions.flatMap(action => applyMagicSwapTargets(action.anubisTargets, finalMagicSwap) ?? []);
    const summary = buildNightSummary(nightActions, roleMembersMap, playerCardMap, upperDeadPlayers, prevDreamwalkerTarget, resolvedCupidLovers, gameMode, fireWolfBurnRecords);
    const tasks = nightActions.flatMap((action, actionIndex) => getNightTaskSpecifications(action.roleId, action, action.members.length > 0)
      .map(task => ({ ...task, actionIndex }))).sort((a, b) => a.priority - b.priority || a.actionIndex - b.actionIndex || a.skillId.localeCompare(b.skillId));
    const indices = [...new Set(tasks.map(task => task.actionIndex))];
    const preparedActions = [...indices.map(index => nightActions[index]), ...nightActions.filter((_, index) => !indices.includes(index))]
      .map(action => action.roleId === 'sharpshooter' ? { ...action, sharpshooterDeclared: false } : action);
    const settlement = gameMode === 'dual' ? {
      tasks,
      primaryDeaths: computeNightDeaths(preparedActions, roleMembersMap, playerCardMap, upperDeadPlayers, prevDreamwalkerTarget, null, 'dual', false, [], fireWolfBurnRecords),
      cardsSignature: JSON.stringify(playerCardMap),
    } : undefined;
    const boardOutput: { state?: BoardState } = {};
    if (gameMode === 'single') computeNightDeaths(nightActions, roleMembersMap, playerCardMap, upperDeadPlayers, prevDreamwalkerTarget, resolvedCupidLovers, gameMode, false, [], fireWolfBurnRecords, boardOutput);
    const record: NightRecord = { boardAfter: boardOutput.state, nightNumber: currentNight, actions: nightActions, summary, settlement };
    set(state => ({
      nightHistory: [
        ...state.nightHistory.filter(entry => entry.nightNumber !== currentNight),
        record,
      ],
      nightActions,
      cupidLovers: resolvedCupidLovers,
      anubisScaledPlayers: anubisActions.length > 0
        ? [...new Set([
            ...state.anubisScaledPlayers.filter(p => !rawAnubisTargets.includes(p)),
            ...resolvedAnubisTargets,
          ])]
        : state.anubisScaledPlayers,
      anubisScaledCards: anubisActions.length > 0
        ? mergeRoleCards([
            ...state.anubisScaledCards.filter(card => !(rawAnubisTargets.includes(card.player) && card.slot === getActiveRoleCardSlot(card.player, upperDeadPlayers))),
            ...getAnubisScaledCardsForTargets(resolvedAnubisTargets, gameMode, upperDeadPlayers),
          ])
        : state.anubisScaledCards,
    }));
    for (const line of summary) {
      if (line.trim() !== '') get().appendLog('夜晚結算', line);
    }
    return record;
  },

  resetNight: () => {
    const {
      nightActions, deadPlayers, upperDeadPlayers, gameMode, roleMembersMap, playerCardMap,
      nightHistory, cupidLovers, slaveTraderSlaves, singleWinRule, selectedRoles,
      goldenBabyPlayers, fireWolfBurnedPlayers, fireWolfBurnRecords, currentNight,
    } = get();
    const prevDreamwalkerTarget = getPreviousDreamwalkerTarget(nightHistory, currentNight);
    const newDeaths = computeNightDeaths(nightActions, roleMembersMap, playerCardMap, upperDeadPlayers, prevDreamwalkerTarget, cupidLovers, gameMode, true, slaveTraderSlaves, fireWolfBurnRecords);

    if (gameMode === 'dual') {
      // 雙身分：第一次死亡 → upperDeadPlayers（上牌死，仍可點）
      //         第二次死亡 → deadPlayers（兩牌皆死，不可點）
      const nextUpper = [...upperDeadPlayers];
      const nextFull  = [...deadPlayers];
      for (const p of newDeaths) {
        if (nextFull.includes(p)) continue; // 已全死，不再處理
        if (nextUpper.includes(p)) {
          // 上牌已死 → 下牌也死 → 移入 deadPlayers
          nextFull.push(p);
          const idx = nextUpper.indexOf(p);
          if (idx !== -1) nextUpper.splice(idx, 1);
        } else {
          // 第一次死亡 → 上牌死
          nextUpper.push(p);
        }
      }
      const nextDead = [...new Set(nextFull)];
      const nextUpperDead = [...new Set(nextUpper)];
      const winResult = computeWinResult({
        gameMode,
        singleWinRule,
        selectedRoles,
        nightActions, nightHistory,
        roleMembersMap,
        deadPlayers: nextDead,
        upperDeadPlayers: nextUpperDead,
        playerCardMap,
        goldenBabyPlayers,
        fireWolfBurnedPlayers,
        resolutionPhase: 'night',
      });
      set(state => ({
        currentNight: state.currentNight + 1,
        currentStep: 0,
        nightActions: [],
        nightStepSnapshots: {},
        dayStepSnapshots: {},
        dayCommitSnapshot: null,
        deadPlayers: nextDead,
        upperDeadPlayers: nextUpperDead,
        winResult,
      }));
    } else {
      const allDead = [...new Set([...deadPlayers, ...newDeaths])];
      const winResult = computeWinResult({
        gameMode,
        singleWinRule,
        selectedRoles,
        nightActions, nightHistory,
        roleMembersMap,
        deadPlayers: allDead,
        upperDeadPlayers,
        playerCardMap,
        goldenBabyPlayers,
        fireWolfBurnedPlayers,
        resolutionPhase: 'night',
      });
      set(state => ({
        currentNight: state.currentNight + 1,
        currentStep: 0,
        nightActions: [],
        nightStepSnapshots: {},
        dayStepSnapshots: {},
        dayCommitSnapshot: null,
        deadPlayers: allDead,
        winResult,
      }));
    }
  },

  resetGameProgress: () => set({
    currentNight: 1,
    currentStep: 0,
    nightActions: [],
    nightHistory: [],
    nightStepSnapshots: {},
    dayStepSnapshots: {},
    dayCommitSnapshot: null,
    dayCommitRestoreVersion: 0,
  dualFlow: null,
  dualFlowUndo: [],
  identityConfirmationHistory: [],
  boardState: emptyBoardState(),
    saveUsed: false,
    poisonUsed: false,
    sharpshooterUsed: false,
    checkedPlayers: {},
    roleMembersMap: {},
    playerCardMap: {},
    deadPlayers: [],
    upperDeadPlayers: [],
    sheriffPlayer: null,
    sheriffExplosionCount: 0,
    sheriffBadgeDestroyed: false,
    lostVotePlayers: [],
    idiotFlippedPlayers: [],
    anubisScaledPlayers: [],
    anubisScaledCards: [],
    cupidLovers: null,
    bishopHolder: null,
  bishopLineages: [],
    knightUsed: false,
  usedDaySkillCards: [],
    lastDayExileInfo: null,
    lastDayExiledRoleId: null,
    slaveTraderSlaves: [],
    fireWolfBurnedPlayers: [],
    fireWolfBurnedCards: [],
    fireWolfBurnRecords: [],
    fireWolfUsed: false,
    spiritWolfMimic: null,
    spiritWolfSaveUsed: false,
    spiritWolfPoisonUsed: false,
    mummySealedRoles: [],
    monkVoteTarget: null,
    monkVoteCard: null,
    goldenBabyPlayers: [],
    winResult: null,
    gameLog: [],
    deathRecords: [],
  }),

  startNewGame: (mode) => {
    const baseConfig = mode === 'dual' ? DEFAULT_DUAL_CONFIG : DEFAULT_SINGLE_CONFIG;
    set({
      gameMode: mode,
      playerCount: baseConfig.playerCount,
      selectedRoles: baseConfig.selectedRoles.map(role => ({ ...role })),
      sheriffExplosionRule: baseConfig.sheriffExplosionRule ?? 'none',
      nightOrder: [],
      currentNight: 1,
      currentStep: 0,
      nightActions: [],
      nightHistory: [],
      nightStepSnapshots: {},
      dayStepSnapshots: {},
      dayCommitSnapshot: null,
      dayCommitRestoreVersion: 0,
  dualFlow: null,
  dualFlowUndo: [],
  identityConfirmationHistory: [],
  boardState: emptyBoardState(),
      saveUsed: false,
      poisonUsed: false,
      sharpshooterUsed: false,
      checkedPlayers: {},
      roleMembersMap: {},
      playerCardMap: {},
      deadPlayers: [],
      upperDeadPlayers: [],
      sheriffPlayer: null,
      sheriffExplosionCount: 0,
      sheriffBadgeDestroyed: false,
      lostVotePlayers: [],
      idiotFlippedPlayers: [],
      anubisScaledPlayers: [],
      anubisScaledCards: [],
      cupidLovers: null,
      bishopHolder: null,
  bishopLineages: [],
      knightUsed: false,
  usedDaySkillCards: [],
      lastDayExileInfo: null,
      lastDayExiledRoleId: null,
      slaveTraderSlaves: [],
      fireWolfBurnedPlayers: [],
      fireWolfBurnedCards: [],
      fireWolfBurnRecords: [],
      fireWolfUsed: false,
      spiritWolfMimic: null,
      spiritWolfSaveUsed: false,
      spiritWolfPoisonUsed: false,
      mummySealedRoles: [],
      monkVoteTarget: null,
      monkVoteCard: null,
      goldenBabyConfig: { ...baseConfig.goldenBabyConfig },
      goldenBabyPlayers: [],
      singleWinRule: baseConfig.singleWinRule,
      winResult: null,
      gameLog: [],
      deathRecords: [],
      configName: baseConfig.name,
    });
  },

  setSheriff: (player) => set({ sheriffPlayer: player }),
  setSheriffExplosionState: (count, badgeDestroyed) => set({
    sheriffExplosionCount: Math.max(0, Math.min(2, count)),
    sheriffBadgeDestroyed: badgeDestroyed,
  }),
  setBishopHolder: (player, lineageId, upperDead) => set(state => {
    if (player === null) return { bishopHolder: null, bishopLineages: [] };
    const id = lineageId ?? getSkillCardKey('bishop.transfer', player, state.gameMode, upperDead ?? state.upperDeadPlayers);
    const slot = state.gameMode === 'single' ? 'single' : (upperDead ?? state.upperDeadPlayers).includes(player) ? 'lower' : 'upper';
    const others = state.bishopLineages.filter(lineage => lineage.id !== id);
    return { bishopHolder: player, bishopLineages: [...others, { id, player, slot }] };
  }),
  setKnightUsed: (used, player, upperDead) => set(state => ({
    knightUsed: used,
    usedDaySkillCards: used && player !== undefined
      ? [...new Set([...state.usedDaySkillCards, getSkillCardKey('knight.duel', player, state.gameMode, upperDead ?? state.upperDeadPlayers)])]
      : used ? state.usedDaySkillCards : state.usedDaySkillCards.filter(key => !key.startsWith('knight.duel:')),
  })),
  setMonkVoteTarget: (player) => set({ monkVoteTarget: player }),
  setMonkVoteCard: (card) => set({ monkVoteCard: card }),

  endDay: ({ exiledPlayer, isIdiotFlip = false, nightChainDeaths, dayKills = [], deathCauses = {} }) => {
    const dayCommitSnapshot = createPhaseTransitionSnapshot(get());
    const {
      nightActions, deadPlayers, upperDeadPlayers, gameMode,
      lostVotePlayers, idiotFlippedPlayers, roleMembersMap, playerCardMap,
      nightHistory, cupidLovers, sharpshooterUsed, slaveTraderSlaves,
      singleWinRule, selectedRoles, goldenBabyPlayers, fireWolfBurnedPlayers, fireWolfBurnRecords,
      currentNight,
    } = get();
    const prevDreamwalkerTarget = getPreviousDreamwalkerTarget(nightHistory, currentNight);
    const computedNightDeaths = computeNightDeaths(nightActions, roleMembersMap, playerCardMap, upperDeadPlayers, prevDreamwalkerTarget, cupidLovers, gameMode, true, slaveTraderSlaves, fireWolfBurnRecords);
    const nightDeaths = [...new Set(nightChainDeaths ?? computedNightDeaths)];

    const directDayDeaths = [
      ...(exiledPlayer !== undefined && !isIdiotFlip ? [exiledPlayer] : []),
      ...dayKills,
    ];
    const dayPhaseState = projectDeathState(gameMode, deadPlayers, upperDeadPlayers, nightDeaths);
    const dayPhaseUpperDeadPlayers = dayPhaseState.upperDeadPlayers;
    const resolvedDayDeaths = resolveAutomaticDeathRounds(
      directDayDeaths,
      'day',
      nightActions,
      roleMembersMap,
      playerCardMap,
      dayPhaseUpperDeadPlayers,
      dayPhaseState.deadPlayers,
      prevDreamwalkerTarget,
      cupidLovers,
      gameMode,
      gameMode === 'single' ? nightDeaths : [],
      fireWolfBurnRecords,
    ).flat();
    const allNewDeaths = [
      ...nightDeaths,
      ...resolvedDayDeaths,
    ];
    const uniqueNewDeaths = [...new Set(allNewDeaths)];
    const exileText = exiledPlayer === undefined
      ? '本日流票'
      : isIdiotFlip
      ? `${exiledPlayer}號翻牌，未出局`
      : `${exiledPlayer}號被放逐`;
    get().appendLog(
      '白天結算',
      `${exileText}；新增死亡：${uniqueNewDeaths.length > 0
        ? uniqueNewDeaths.map(player => `${player}號（${deathCauses[player] ?? '技能造成死亡'}）`).join('、')
        : '無'}`,
    );
    const newDeathRecords: DeathRecord[] = (['night', 'day'] as const).flatMap(timing =>
      [...new Set(timing === 'night' ? nightDeaths : resolvedDayDeaths)].map(player => ({
        night: currentNight, timing, player,
        cardSlot: gameMode === 'single' ? 'single' : (timing === 'night' ? upperDeadPlayers : dayPhaseUpperDeadPlayers).includes(player) ? 'lower' : 'upper',
        cause: deathCauses[player] ?? '技能造成死亡',
      })));
    newDeathRecords.forEach(record => {
      get().appendLog(
        record.timing === 'night' ? '夜晚死亡' : '白天死亡',
        `${record.player}號死亡（死因：${record.cause}）`,
      );
    });

    // Idiot flip: no longer loses voting rights; track separately
    if (exiledPlayer !== undefined && isIdiotFlip) {
      const key = getSkillCardKey('idiot.flip', exiledPlayer, gameMode, dayPhaseUpperDeadPlayers);
      set(state => ({ usedDaySkillCards: [...new Set([...state.usedDaySkillCards, key])] }));
    }
    const newLostVote = lostVotePlayers;
    const newIdiotFlipped = (exiledPlayer !== undefined && isIdiotFlip)
      ? [...new Set([...idiotFlippedPlayers, exiledPlayer])]
      : idiotFlippedPlayers;

    // Sharpshooter: once declared, ability is permanently consumed
    const declaredThisNight = nightActions.some(action => getConsumedResourceFlags(action, 'day_commit').sharpshooterUsed);
    const newSharpshooterUsed = sharpshooterUsed || declaredThisNight;

    // 記錄今天放逐資訊供守墓人使用
    const exileInfo = (exiledPlayer !== undefined && !isIdiotFlip)
      ? {
          player: exiledPlayer,
          upperWasAlive:
            !upperDeadPlayers.includes(exiledPlayer) &&
            !nightDeaths.includes(exiledPlayer) &&
            !deadPlayers.includes(exiledPlayer),
        }
      : null;
    const lastDayExiledRoleId = exiledPlayer !== undefined && !isIdiotFlip
      ? getActiveRoleAtPhaseStart(
          exiledPlayer,
          gameMode,
          roleMembersMap,
          playerCardMap,
          dayPhaseUpperDeadPlayers,
          fireWolfBurnRecords,
        ) ?? null
      : null;

    if (gameMode === 'dual') {
      const nextUpper = [...upperDeadPlayers];
      const nextFull  = [...deadPlayers];
      // Each phase targets its starting card. Night and day may hit different cards.
      for (const p of [...new Set(nightDeaths), ...new Set(resolvedDayDeaths)]) {
        if (nextFull.includes(p)) continue;
        if (nextUpper.includes(p)) {
          nextFull.push(p);
          const idx = nextUpper.indexOf(p);
          if (idx !== -1) nextUpper.splice(idx, 1);
        } else {
          nextUpper.push(p);
        }
      }
      const nextDead = [...new Set(nextFull)];
      const nextUpperDead = [...new Set(nextUpper)];
      const winResult = computeWinResult({
        gameMode,
        singleWinRule,
        selectedRoles,
        nightActions, nightHistory,
        roleMembersMap,
        deadPlayers: nextDead,
        upperDeadPlayers: nextUpperDead,
        playerCardMap,
        goldenBabyPlayers,
        fireWolfBurnedPlayers,
        resolutionPhase: 'day',
      });
      set(state => ({
        currentNight: state.currentNight + 1,
        currentStep: 0,
        nightActions: [],
        nightStepSnapshots: {},
        dayStepSnapshots: {},
        dayCommitSnapshot,
        sharpshooterUsed: newSharpshooterUsed,
        deadPlayers: nextDead,
        upperDeadPlayers: nextUpperDead,
        lostVotePlayers: newLostVote,
        idiotFlippedPlayers: newIdiotFlipped,
        lastDayExileInfo: exileInfo,
        lastDayExiledRoleId,
        winResult,
        deathRecords: [...state.deathRecords, ...newDeathRecords],
      }));
    } else {
      const allDead = [...new Set([...deadPlayers, ...allNewDeaths])];
      const winResult = computeWinResult({
        gameMode,
        singleWinRule,
        selectedRoles,
        nightActions, nightHistory,
        roleMembersMap,
        deadPlayers: allDead,
        upperDeadPlayers,
        playerCardMap,
        goldenBabyPlayers,
        fireWolfBurnedPlayers,
        resolutionPhase: 'day',
      });
      set(state => ({
        currentNight: state.currentNight + 1,
        currentStep: 0,
        nightActions: [],
        nightStepSnapshots: {},
        dayStepSnapshots: {},
        dayCommitSnapshot,
        sharpshooterUsed: newSharpshooterUsed,
        deadPlayers: allDead,
        lostVotePlayers: newLostVote,
        idiotFlippedPlayers: newIdiotFlipped,
        lastDayExileInfo: exileInfo,
        lastDayExiledRoleId,
        winResult,
        deathRecords: [...state.deathRecords, ...newDeathRecords],
      }));
    }
  },

  setRoleMembers: (roleId, members) => {
    if (!isRoleAvailableInMode(roleId, get().gameMode)) return;
    const { upperDeadPlayers, deadPlayers, playerCardMap } = get();
    const uniqueMembers = [...new Set(members)];
    const memberCounts = members.reduce<Record<number, number>>((counts, player) => {
      counts[player] = (counts[player] ?? 0) + 1;
      return counts;
    }, {});

    const newCardMap: Record<number, { upper?: string; lower?: string }> = {};
    for (const [pStr, cards] of Object.entries(playerCardMap)) {
      const p = Number(pStr);
      const isFullyDead = deadPlayers.includes(p);
      const isUpperDead = upperDeadPlayers.includes(p);

      if (isFullyDead) {
        newCardMap[p] = { upper: cards.upper, lower: cards.lower };
      } else if (isUpperDead) {
        newCardMap[p] = {
          upper: cards.upper,
          lower: cards.lower === roleId ? undefined : cards.lower,
        };
      } else {
        newCardMap[p] = {
          upper: cards.upper === roleId ? undefined : cards.upper,
          lower: cards.lower === roleId ? undefined : cards.lower,
        };
      }
    }

    for (const p of uniqueMembers) {
      if (deadPlayers.includes(p)) continue;
      const original = playerCardMap[p] ?? {};
      const slots = new Set<'upper' | 'lower'>();

      if (original.upper === roleId) slots.add('upper');
      if (original.lower === roleId) slots.add('lower');
      if ((memberCounts[p] ?? 0) > 1 && upperDeadPlayers.includes(p)) slots.add('lower');

      if (slots.size === 0) {
        if (getForcedCardSlot(roleId)) slots.add(getForcedCardSlot(roleId)!);
        else if (upperDeadPlayers.includes(p)) slots.add('lower');
        else slots.add('upper');
      }

      const prev = newCardMap[p] ?? {};
      newCardMap[p] = { ...prev };
      for (const slot of slots) {
        newCardMap[p] = { ...newCardMap[p], [slot]: roleId };
      }
    }

    set(state => ({
      roleMembersMap: { ...state.roleMembersMap, [roleId]: uniqueMembers },
      playerCardMap: newCardMap,
    }));
  },

  setPlayerCardRole: (player, slot, roleId) =>
    set(state => {
      if (!isRoleAvailableInMode(roleId, state.gameMode)) return {};
      const forcedSlot = getForcedCardSlot(roleId);
      if (state.gameMode === 'dual' && forcedSlot && slot !== forcedSlot) return {};
      const prevCards = state.playerCardMap[player] ?? {};
      const previousRole = prevCards[slot];
      const nextCards = { ...prevCards, [slot]: roleId };
      const nextRoleMembersMap = { ...state.roleMembersMap };

      if (previousRole && previousRole !== roleId && nextCards.upper !== previousRole && nextCards.lower !== previousRole) {
        nextRoleMembersMap[previousRole] = (nextRoleMembersMap[previousRole] ?? []).filter(p => p !== player);
      }

      nextRoleMembersMap[roleId] = [...new Set([...(nextRoleMembersMap[roleId] ?? []), player])];

      return {
        playerCardMap: {
          ...state.playerCardMap,
          [player]: nextCards,
        },
        roleMembersMap: nextRoleMembersMap,
      };
    }),

  /*
  setRoleMembersLegacy: (roleId, members) => {
    const { upperDeadPlayers, deadPlayers, playerCardMap } = get();

    // 強制下牌腳色（第二張）：変形怪、神射手
    const FORCED_LOWER = new Set(['shapeshifter', 'sharpshooter']);
    // 強制上牌腳色（第一張）：盜賊
    const FORCED_UPPER = new Set(['thief']);

    // 先清除舊有此 roleId 的 playerCardMap 記錄
    // 死亡玩家（上牌死 or 全死）的記錄是歷史，不可被後續步驟清除或覆寫
    const newCardMap: Record<number, { upper?: string; lower?: string }> = {};
    for (const [pStr, cards] of Object.entries(playerCardMap)) {
      const p = Number(pStr);
      const isFullyDead = deadPlayers.includes(p);
      const isUpperDead = upperDeadPlayers.includes(p);
      if (isFullyDead) {
        // 全死：保留所有記錄，不做任何清除
        newCardMap[p] = { upper: cards.upper, lower: cards.lower };
      } else if (isUpperDead) {
        // 上牌已死：保留 upper 歷史，只清除 lower
        newCardMap[p] = {
          upper: cards.upper,
          lower: cards.lower === roleId ? undefined : cards.lower,
        };
      } else {
        // 存活玩家：正常清除（兩個 slot 都清）
        newCardMap[p] = {
          upper: cards.upper === roleId ? undefined : cards.upper,
          lower: cards.lower === roleId ? undefined : cards.lower,
        };
      }
    }

    // 依規則決定指派到哪個 slot（全死玩家不可再指派）
    for (const p of members) {
      if (deadPlayers.includes(p)) continue;
      const prev = newCardMap[p] ?? {};
      let slot: 'upper' | 'lower';

      if (FORCED_LOWER.has(roleId)) {
        // 強制下牌
        slot = 'lower';
      } else if (FORCED_UPPER.has(roleId)) {
        // 強制上牌
        slot = 'upper';
      } else if (upperDeadPlayers.includes(p)) {
        // 上牌已死 → 這是其下牌身分
        slot = 'lower';
      } else {
        slot = 'upper';
      }

      newCardMap[p] = { ...prev, [slot]: roleId };
    }

    set(state => ({
      roleMembersMap: { ...state.roleMembersMap, [roleId]: members },
      playerCardMap: newCardMap,
    }));
  },

  */

  transformThief: (players, roleId) => {
    set(state => {
      const playerCardMap = { ...state.playerCardMap };
      const roleMembersMap = { ...state.roleMembersMap };
      const thiefMembers = new Set(roleMembersMap['thief'] ?? []);
      const targetMembers = new Set(roleMembersMap[roleId] ?? []);

      for (const player of players) {
        const cards = playerCardMap[player] ?? {};
        playerCardMap[player] = { ...cards, upper: roleId };
        thiefMembers.delete(player);
        targetMembers.add(player);
      }

      roleMembersMap['thief'] = [...thiefMembers];
      roleMembersMap[roleId] = [...targetMembers];
      return { playerCardMap, roleMembersMap };
    });
  },
}), {
  name: 'werewolf-host-game-state',
  version: GAME_PERSISTENCE_VERSION,
  storage: createJSONStorage(() => gamePersistStorage),
  migrate: persistedState => persistedState as GameState,
  merge: (persistedState, currentState) => mergePersistedGameState(persistedState, currentState),
}));

function fmt(n: number) { return `${n}號`; }

export type MagicSwap = [number, number] | [number, number][];

export function getMagicSwap(actions: NightAction[]): MagicSwap | undefined {
  const swaps = actions.filter(action => action.roleId === 'magician' && action.magicianSwap?.length === 2)
    .map(action => action.magicianSwap!);
  return swaps.length > 1 ? swaps : swaps[0];
}

export function applyMagicSwapTarget(target: number | undefined, magicSwap?: MagicSwap): number | undefined {
  if (!magicSwap || target === undefined) return target;
  const swaps = typeof magicSwap[0] === 'number' ? [magicSwap as [number, number]] : magicSwap as [number, number][];
  return swaps.reduce((value, [first, second]) => value === first ? second : value === second ? first : value, target);
}

export function applyMagicSwapTargets(targets: number[] | undefined, magicSwap?: MagicSwap): number[] | undefined {
  return targets?.map(t => applyMagicSwapTarget(t, magicSwap)!);
}

export function getGravediggerLowerInfo(
  lastDayExileInfo: { player: number; upperWasAlive: boolean } | null,
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  deadPlayers: number[] = [],
): { player: number; isWolf: boolean } | null {
  if (!lastDayExileInfo?.upperWasAlive) return null;
  const player = lastDayExileInfo.player;
  if (deadPlayers.includes(player)) return null;
  const lowerRoleId = playerCardMap[player]?.lower;
  if (!lowerRoleId) return { player, isWolf: false };
  return {
    player,
    isWolf: isWolfCheckRole(lowerRoleId),
  };
}

export function getEffectiveDreamwalkerTarget(actions: NightAction[]): number | undefined {
  const target = actions.find(a => a.roleId === 'dreamwalker')?.dreamwalkerTarget;
  return applyMagicSwapTarget(target, getMagicSwap(actions));
}

export function getPreviousDreamwalkerTarget(
  history: NightRecord[],
  currentNight: number,
): number | undefined {
  const previousNight = [...history]
    .reverse()
    .find(record => record.nightNumber < currentNight);
  return getEffectiveDreamwalkerTarget(previousNight?.actions ?? []);
}

export function getActiveNightRoleMembers(
  roleId: string,
  selectedMembers: number[],
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  deadPlayers: number[] = [],
): number[] {
  if (!isRoleAvailableInMode(roleId, gameMode)) return [];
  const knownMembers = roleMembersMap[roleId] ?? [];

  return selectedMembers.filter(player => {
    if (deadPlayers.includes(player)) return false;
    if (gameMode === 'single') return true;

    const cards = playerCardMap[player] ?? {};
    const upperIsDead = upperDeadPlayers.includes(player);
    const currentActiveRole = upperIsDead ? cards.lower : cards.upper;
    if (currentActiveRole === roleId) return true;

    // 已記錄的角色位置若目前不是活躍牌，不可發動技能。
    if (knownMembers.includes(player)) return false;

    // 新選擇的位置尚未寫入牌面，依 setRoleMembers 的分牌規則預判。
    if (getForcedCardSlot(roleId) === 'lower') return upperIsDead;
    if (getForcedCardSlot(roleId) === 'upper') return !upperIsDead;
    if (upperIsDead) return true;
    return cards.upper === undefined || cards.upper === roleId;
  });
}

export function canAssignNightRolePosition(
  roleId: string,
  player: number,
  gameMode: GameMode,
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  deadPlayers: number[] = [],
): boolean {
  if (!isRoleAvailableInMode(roleId, gameMode)) return false;
  if (deadPlayers.includes(player)) return false;
  const cards = playerCardMap[player] ?? {};
  if (gameMode === 'single') {
    return cards.upper === undefined || cards.upper === roleId;
  }

  const upperIsDead = upperDeadPlayers.includes(player);
  if (getForcedCardSlot(roleId) === 'lower') {
    return cards.lower === undefined || cards.lower === roleId;
  }
  if (getForcedCardSlot(roleId) === 'upper') {
    return !upperIsDead && (cards.upper === undefined || cards.upper === roleId);
  }
  if (upperIsDead) {
    return cards.lower === undefined || cards.lower === roleId;
  }
  return cards.upper === undefined || cards.upper === roleId;
}

export function getWolfNightParticipants(
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  deadPlayers: number[] = [],
  context: WolfMeetingContext = {},
): number[] {
  const cards = getWolfCards(gameMode, roleMembersMap, playerCardMap, upperDeadPlayers, deadPlayers);
  return [...new Set(cards.filter(card => card.active && !card.dead && hasWolfCardJoined(card, cards, context))
    .map(card => card.player))];
}

export function canPlayerSelfDestruct(player: number, mode: GameMode, members: Record<string, number[]>, cards: Record<number, { upper?: string; lower?: string }>, upperDead: number[], dead: number[], context: WolfMeetingContext = {}): boolean {
  const roleId = getActiveRoleAtPhaseStart(player, mode, members, cards, upperDead);
  if (getRoleTeam(roleId) === 'wolf') return FISH_ROLES.includes(roleId ?? '') || getWolfNightParticipants(mode, members, cards, upperDead, dead, context).includes(player);
  return canRoleSelfDestruct(roleId);
}

export type NightDeathAbilityStatus = 'can_trigger' | 'poisoned' | 'sealed';

export type DeathTiming = 'night' | 'day';

export interface DeathSkillTrigger {
  player: number;
  roleId: 'hunter' | 'wolf_king';
}

function hasActiveMummySeal(
  actions: NightAction[],
  sealedRoleId: string | undefined,
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  deadPlayers: number[] = [],
): boolean {
  if (!sealedRoleId) return false;
  return actions.some(action =>
    action.roleId === 'mummy' &&
    action.mummySealedRole === sealedRoleId &&
    getActiveNightRoleMembers(
      'mummy',
      action.members,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      deadPlayers,
    ).length > 0
  );
}

export function getActiveRoleAtPhaseStart(
  player: number,
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): string | undefined {
  let originalRoleId: string | undefined;
  if (gameMode === 'dual') {
    const cards = playerCardMap[player];
    originalRoleId = upperDeadPlayers.includes(player) ? cards?.lower : cards?.upper;
  } else {
    originalRoleId = playerCardMap[player]?.upper ?? Object.entries(roleMembersMap)
      .find(([, members]) => (members ?? []).includes(player))?.[0];
  }
  return getFireWolfEffectiveRole(player, originalRoleId, gameMode, upperDeadPlayers, fireWolfBurnRecords);
}

function isNightSkillImmune(
  player: number,
  actions: NightAction[],
  roleMembersMap: Record<string, number[]>,
  playerCardMap: Record<number, { upper?: string; lower?: string }>,
  upperDeadPlayers: number[],
  prevDreamwalkerTarget: number | undefined,
  gameMode: GameMode,
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): boolean {
  const roleAt = (p: number) => roleForPlayer(p, playerCardMap, roleMembersMap, upperDeadPlayers);
  if (roleMechanic(roleAt(player)) === 'vampire' && evaluateBoard(actions, roleAt).state.vampireThirsty[player] === false) return true;
  if (getDreamwalkerEffects(actions, prevDreamwalkerTarget).some(dream => dream.target === player && !dream.consecutive)) return true;
  return roleMechanic(getActiveRoleAtPhaseStart(
    player,
    gameMode,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    fireWolfBurnRecords,
  )) === 'frankenstein';
}

export function resolveTimedDeathSkillTarget(
  selectedTarget: number,
  timing: DeathTiming,
  actions: NightAction[],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  prevDreamwalkerTarget?: number,
  gameMode: GameMode = 'single',
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): number | undefined {
  const effectiveTarget = timing === 'night'
    ? applyMagicSwapTarget(selectedTarget, getMagicSwap(actions))
    : selectedTarget;
  if (effectiveTarget === undefined) return undefined;
  if (
    timing === 'night' &&
    isNightSkillImmune(
      effectiveTarget,
      actions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      prevDreamwalkerTarget,
      gameMode,
      fireWolfBurnRecords,
    )
  ) {
    return undefined;
  }
  return effectiveTarget;
}

export function resolveAutomaticDeathRounds(
  initialDeaths: number[],
  timing: DeathTiming,
  actions: NightAction[],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  deadPlayers: number[] = [],
  prevDreamwalkerTarget?: number,
  cupidLovers?: [number, number] | null,
  gameMode: GameMode = 'single',
  existingChainDeaths: number[] = [],
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): number[][] {
  const seen = new Set([...deadPlayers, ...existingChainDeaths]);
  const firstRound = [...new Set(initialDeaths)].filter(player => !seen.has(player));
  if (firstRound.length === 0) return [];

  const rounds: number[][] = [];
  let currentRound = firstRound;
  const dreams = getDreamwalkerEffects(actions, prevDreamwalkerTarget);
  const roleAt = (p: number) => roleForPlayer(p, playerCardMap, roleMembersMap, upperDeadPlayers);
  const vampires = evaluateBoard(actions, roleAt).state.vampireThirsty;

  while (currentRound.length > 0) {
    rounds.push(currentRound);
    currentRound.forEach(player => seen.add(player));
    const nextRound = new Set<number>();

    for (const player of currentRound) {
      const activeRole = getActiveRoleAtPhaseStart(
        player,
        gameMode,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        fireWolfBurnRecords,
      );
      if (
        canSkillTriggerAt('dreamwalker', 'dreamwalker.chain', timing) && roleMechanic(activeRole) === 'dreamwalker' &&
        dreams.some(dream => dream.action.members.includes(player))
      ) {
        dreams.filter(dream => dream.action.members.includes(player) && !seen.has(dream.target) && !(timing === 'night' && roleMechanic(roleAt(dream.target)) === 'vampire' && vampires[dream.target] === false))
          .forEach(dream => nextRound.add(dream.target));
      }

      if (cupidLovers && gameMode !== 'dual') {
        const [firstLover, secondLover] = cupidLovers;
        const linkedPlayer = player === firstLover
          ? secondLover
          : player === secondLover
          ? firstLover
          : undefined;
        if (
          linkedPlayer !== undefined &&
          !seen.has(linkedPlayer) &&
          (
            timing === 'day' ||
            !isNightSkillImmune(
              linkedPlayer,
              actions,
              roleMembersMap,
              playerCardMap,
              upperDeadPlayers,
              prevDreamwalkerTarget,
              gameMode,
              fireWolfBurnRecords,
            )
          )
        ) {
          nextRound.add(linkedPlayer);
        }
      }
    }

    currentRound = [...nextRound].filter(player => !seen.has(player));
  }

  return rounds;
}

function appendDeathCause(causes: DeathCauseMap, player: number | undefined, cause: string) {
  if (player === undefined) return;
  const previous = causes[player];
  if (!previous) causes[player] = cause;
  else if (!previous.split('、').includes(cause)) causes[player] = `${previous}、${cause}`;
}

export function buildDeathCauseMap(
  rounds: number[][],
  firstRoundCauses: DeathCauseMap,
  actions: NightAction[] = [],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  cupidLovers?: [number, number] | null,
  gameMode: GameMode = 'single',
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
  timing: DeathTiming = 'night',
): DeathCauseMap {
  const causes: DeathCauseMap = { ...firstRoundCauses };
  const dreams = getDreamwalkerEffects(actions);

  rounds.forEach((round, roundIndex) => {
    if (roundIndex === 0) {
      round.forEach(player => {
        if (!causes[player]) causes[player] = '技能造成死亡';
      });
      return;
    }
    const previousRound = rounds[roundIndex - 1] ?? [];
    for (const player of round) {
      const dreamwalkerDied = canSkillTriggerAt('dreamwalker', 'dreamwalker.chain', timing) && dreams.some(dream => dream.target === player && previousRound.some(previousPlayer => dream.action.members.includes(previousPlayer) &&
        getActiveRoleAtPhaseStart(
          previousPlayer,
          gameMode,
          roleMembersMap,
          playerCardMap,
          upperDeadPlayers,
          fireWolfBurnRecords,
        ) === 'dreamwalker'
      ));
      if (dreamwalkerDied) appendDeathCause(causes, player, '攝夢人連帶死亡');

      if (cupidLovers && gameMode !== 'dual') {
        const [first, second] = cupidLovers;
        const linkedDeath = (player === first && previousRound.includes(second)) ||
          (player === second && previousRound.includes(first));
        if (linkedDeath) appendDeathCause(causes, player, '戀人殉情');
      }
      if (!causes[player]) causes[player] = '死亡連鎖';
    }
  });
  return causes;
}

export function getNightDeathCauseMap(
  rounds: number[][],
  actions: NightAction[],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  cupidLovers?: [number, number] | null,
  gameMode: GameMode = 'single',
  slaveTraderSlaves: number[] = [],
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
  prevDreamwalkerTarget?: number,
): DeathCauseMap {
  const firstRound = rounds[0] ?? [];
  const causes: DeathCauseMap = {};
  const magicSwap = getMagicSwap(actions);
  const addTarget = (target: number | undefined, cause: string) => {
    const effectiveTarget = applyMagicSwapTarget(target, magicSwap);
    if (effectiveTarget !== undefined && firstRound.includes(effectiveTarget)) {
      appendDeathCause(causes, effectiveTarget, cause);
    }
  };

  const roleAt = (p: number) => roleForPlayer(p, playerCardMap, roleMembersMap, upperDeadPlayers);
  const board = evaluateBoard(actions, roleAt);
  for (const [index, action] of actions.entries()) {
    if (action.vampireTargets) {
      const before = evaluateBoard(actions.slice(0,index), roleAt).state;
      vampireSequence(action.vampireTargets.map(p => applyMagicSwapTarget(p, magicSwap)!), before, roleAt).deaths.forEach(p => { if(firstRound.includes(p)) appendDeathCause(causes,p,'吸血鬼致死吸血'); });
    }
    if (action.guiltKillTargets) action.guiltKillTargets.forEach(p => { const t = applyMagicSwapTarget(p,magicSwap)!; if((board.state.pressure[t] ?? 0) >= 2 && firstRound.includes(t)) appendDeathCause(causes,t,'愧疚壓力處決'); });
    if (action.circusTargets?.length) {
      const troupe = action.circusTargets.map(p => applyMagicSwapTarget(p,magicSwap)!);
      if(troupe.filter(p => getRoleTeam(roleAt(p)) === 'wolf').length > troupe.length / 2) action.members.forEach(p => { if(firstRound.includes(p)) appendDeathCause(causes,p,'馬戲團反噬'); });
    }
    for (const skill of getRoleSkills(action.roleId)) {
      if (['vampireTargets','guiltKillTargets'].includes(skill.binding ?? '')) continue;
      if (!skill.binding || skill.damageType === 'none' || !skill.phases.includes('night') || !isSkillSelected(skill, action)) continue;
      const value = getSkillValue(skill, action);
      const targets = Array.isArray(value) ? value : [value];
      targets.forEach(target => { if (typeof target === 'number') addTarget(target, getSkillDamageLabel(action.roleId, skill)); });
    }
    if (action.roleId === 'blind_swordsman') {
      action.members.forEach(player => {
        if (firstRound.includes(player)) appendDeathCause(causes, player, '盲人武士自殺');
      });
    }
    if (action.roleId === 'witch_hunter' && action.witchHunterTarget !== undefined) {
      const effectiveTarget = applyMagicSwapTarget(action.witchHunterTarget, magicSwap);
      if (effectiveTarget !== undefined && firstRound.includes(effectiveTarget)) {
        appendDeathCause(causes, effectiveTarget, '獵魔人狩獵');
      }
      action.members.forEach(player => {
        if (firstRound.includes(player)) appendDeathCause(causes, player, '獵魔人反噬');
      });
    }
  }

  const effectiveWolfKill = applyMagicSwapTarget(
    actions.find(action => action.roleId === 'werewolf' || action.roleId === 'wolf_king')?.killTarget,
    magicSwap,
  );
  const effectiveGuardTarget = applyMagicSwapTarget(
    actions.find(action => action.roleId === 'guard')?.protectTarget,
    magicSwap,
  );
  const effectiveWitchSave = applyMagicSwapTarget(
    actions.find(action => action.roleId === 'witch')?.saveTarget,
    magicSwap,
  );
  if (
    effectiveWolfKill !== undefined &&
    effectiveWolfKill === effectiveGuardTarget &&
    effectiveWolfKill === effectiveWitchSave &&
    firstRound.includes(effectiveWolfKill)
  ) {
    appendDeathCause(causes, effectiveWolfKill, '守衛與解藥同時使用');
  }

  for (const dream of getDreamwalkerEffects(actions, prevDreamwalkerTarget)) {
    if (dream.consecutive && firstRound.includes(dream.target)) appendDeathCause(causes, dream.target, '連續攝夢');
  }

  const slaveTrader = roleMembersMap['slave_trader']?.find(player =>
    getActiveRoleAtPhaseStart(
      player,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    ) === 'slave_trader'
  );
  if (slaveTrader !== undefined && !firstRound.includes(slaveTrader) && slaveTraderSlaves.length > 0) {
    const deathsBeforeSubstitution = computeNightDeaths(
      actions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      prevDreamwalkerTarget,
      cupidLovers,
      gameMode,
      false,
      [],
      fireWolfBurnRecords,
    );
    if (deathsBeforeSubstitution.includes(slaveTrader)) {
      const substitute = slaveTraderSlaves.find(player =>
        player !== slaveTrader && !deathsBeforeSubstitution.includes(player)
      );
      if (substitute !== undefined && firstRound.includes(substitute)) causes[substitute] = '奴隸替死';
    }
  }

  return buildDeathCauseMap(
    rounds,
    causes,
    actions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    cupidLovers,
    gameMode,
    fireWolfBurnRecords,
  );
}

export function getDeathSkillTriggers(
  rounds: number[][],
  timing: DeathTiming,
  actions: NightAction[],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  gameMode: GameMode = 'single',
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): DeathSkillTrigger[] {
  const magicSwap = getMagicSwap(actions);
  const poisonTargets = timing === 'night'
    ? new Set(actions
        .flatMap(action => [action.roleId === 'poisoner' ? action.toxicTarget : action.roleId === 'witch' ? action.poisonTarget : undefined, action.spiritWolfPoisonTarget])
        .map(target => applyMagicSwapTarget(target, magicSwap))
        .filter((target): target is number => target !== undefined))
    : new Set<number>();
  const triggers: DeathSkillTrigger[] = [];

  for (const player of new Set(rounds.flat())) {
    const roleId = getActiveRoleAtPhaseStart(
      player,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    );
    const sealedByMummy = timing === 'night' && hasActiveMummySeal(
      actions,
      roleMechanic(roleId),
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
    );
    const mechanic = roleMechanic(roleId);
    if ((mechanic === 'hunter' || mechanic === 'wolf_king') && getDeathActionSkill(roleId)?.phases.includes(timing) && !poisonTargets.has(player) && !sealedByMummy) {
      triggers.push({ player, roleId: mechanic as 'hunter' | 'wolf_king' });
    }
  }
  return triggers;
}

export function getNightDeathAbilityStatus(
  player: number,
  actions: NightAction[],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  prevDreamwalkerTarget?: number,
  cupidLovers?: [number, number] | null,
  gameMode?: GameMode,
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): NightDeathAbilityStatus {
  const deaths = computeNightDeaths(
    actions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    prevDreamwalkerTarget,
    cupidLovers,
    gameMode,
    true,
    [],
    fireWolfBurnRecords,
  );
  const magicSwap = getMagicSwap(actions);
  const effectivePoisonTargets = new Set(actions
    .flatMap(action => [action.roleId === 'witch' ? action.poisonTarget : undefined, action.spiritWolfPoisonTarget])
    .map(target => applyMagicSwapTarget(target, magicSwap))
    .filter((target): target is number => target !== undefined));
  const isPoisonDeath = deaths.includes(player) && effectivePoisonTargets.has(player);
  const activeRole = getActiveRoleAtPhaseStart(
    player,
    gameMode ?? 'single',
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    fireWolfBurnRecords,
  );
  const sealedByMummy = hasActiveMummySeal(
    actions,
    activeRole,
    gameMode ?? 'single',
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
  );
  if (sealedByMummy) return 'sealed';
  return isPoisonDeath ? 'poisoned' : 'can_trigger';
}

export function computeNightDeaths(
  actions: NightAction[],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  prevDreamwalkerTarget?: number,
  cupidLovers?: [number, number] | null,
  gameMode?: 'single' | 'dual',
  includeAutomaticEffects = true,
  slaveTraderSlaves: number[] = [],
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
  boardOutput?: { state?: BoardState },
): number[] {
  let wolfKill: number | undefined;
  const guardTargets: number[] = [];
  const shamanShieldTargets: number[] = [];
  const witchSaveTargets: number[] = [];
  const witchPoisonTargets: number[] = [];
  const spiritWolfSaveTargets: number[] = [];
  const spiritWolfPoisonTargets: number[] = [];

  for (const a of actions) {
    if ((a.roleId === 'werewolf' || a.roleId === 'wolf_king') && a.killTarget !== undefined) wolfKill = a.killTarget;
    if (a.roleId === 'guard' && a.protectTarget !== undefined) guardTargets.push(a.protectTarget);
    if (a.roleId === 'poisoner' && a.toxicTarget !== undefined) witchPoisonTargets.push(a.toxicTarget);
    if (a.roleId === 'witch') {
      if (a.saveTarget !== undefined) witchSaveTargets.push(a.saveTarget);
      if (a.poisonTarget !== undefined) witchPoisonTargets.push(a.poisonTarget);
    }
    if (a.roleId === 'shaman' && a.shamanMode === 'shield' && a.shamanTarget !== undefined) shamanShieldTargets.push(a.shamanTarget);
    if (a.roleId === 'spirit_wolf' && a.spiritWolfSaveTarget !== undefined) spiritWolfSaveTargets.push(a.spiritWolfSaveTarget);
    if (a.roleId === 'spirit_wolf' && a.spiritWolfPoisonTarget !== undefined) spiritWolfPoisonTargets.push(a.spiritWolfPoisonTarget);
  }

  // 魔術師互換：重新導向所有夜晚技能目標（技能並非真的交換身分，而是物理位置互換）
  const magicSwap = getMagicSwap(actions);
  wolfKill      = applyMagicSwapTarget(wolfKill, magicSwap);
  const effectiveGuardTargets = guardTargets.map(target => applyMagicSwapTarget(target, magicSwap)!);
  const effectiveShamanShields = shamanShieldTargets.map(target => applyMagicSwapTarget(target, magicSwap)!);
  const dreams = getDreamwalkerEffects(actions, prevDreamwalkerTarget);
  const saveTargets = new Set([
    ...witchSaveTargets.map(target => applyMagicSwapTarget(target, magicSwap)),
    ...spiritWolfSaveTargets.map(target => applyMagicSwapTarget(target, magicSwap)),
  ].filter((target): target is number => target !== undefined));
  const poisonTargets = [
    ...witchPoisonTargets.map(target => applyMagicSwapTarget(target, magicSwap)),
    ...spiritWolfPoisonTargets.map(target => applyMagicSwapTarget(target, magicSwap)),
  ].filter((target): target is number => target !== undefined);

  // 科學怪人：免疫夜間所有傷害
  // 攝夢人連續守護同一人 → 保護失效且目標死亡


  // 攝夢人保護（非連續）或科學怪人本體 → 免疫一切
  const roleAtStart = (p: number) => roleForPlayer(p, playerCardMap, roleMembersMap, upperDeadPlayers);
  const vampireState = evaluateBoard(actions, roleAtStart).state;
  const isPassiveShielded = (p: number) => {
    if (roleMechanic(roleAtStart(p)) === 'vampire' && vampireState.vampireThirsty[p] === false) return true;
    if (dreams.some(dream => dream.target === p && !dream.consecutive)) return true;
    if (roleMechanic(getActiveRoleAtPhaseStart(
      p,
      gameMode ?? 'single',
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    )) === 'frankenstein') return true;
    return false;
  };
  const isShielded = (p: number) => {
    if (effectiveGuardTargets.includes(p) || effectiveShamanShields.includes(p)) return true;
    return isPassiveShielded(p);
  };

  const isSkillShielded = isPassiveShielded;

  const wolfTeamIds = new Set(ROLES.filter(r => r.team === 'wolf').map(r => r.id));
  // wild_child 有夜間識別步驟但不是神職，排除在石像鬼偷中判定之外
  const villageNightIds = new Set(ROLES.filter(r => isGodRoleId(r.id)).map(r => r.id));

  const getPlayerRoleIds = (player: number): string[] => {
    const ids: string[] = [];
    for (const [rid, members] of Object.entries(roleMembersMap)) {
      if ((members ?? []).includes(player)) ids.push(rid);
    }
    return ids;
  };

  // 從 playerCardMap 取得玩家當前活躍的角色（上牌存活→上牌，上牌死→下牌）
  const getActiveCardRoleId = (p: number): string | undefined => {
    return getActiveRoleAtPhaseStart(
      p,
      gameMode ?? 'single',
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    );
  };
  const isActiveDreamwalker = (p: number) => {
    const cards = playerCardMap[p];
    const activeRole = getActiveCardRoleId(p);
    if (cards) return activeRole === 'dreamwalker';
    if (activeRole !== undefined) return activeRole === 'dreamwalker';
    return getActiveRoleAtPhaseStart(
      p,
      gameMode ?? 'single',
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    ) === 'dreamwalker';
  };

  // 優先以 active card 判斷；playerCardMap 有記錄時不 fallback roleMembersMap
  const isWolfTeam = (p: number) => {
    const cards = playerCardMap[p];
    if (cards) {
      const activeRole = getActiveCardRoleId(p);
      return activeRole !== undefined && wolfTeamIds.has(activeRole);
    }
    const activeRole = getActiveCardRoleId(p);
    return activeRole !== undefined && wolfTeamIds.has(activeRole);
  };
  const isVillageNightRole = (p: number) => {
    const cards = playerCardMap[p];
    if (cards) {
      const activeRole = getActiveCardRoleId(p);
      return activeRole !== undefined && villageNightIds.has(activeRole);
    }
    const activeRole = getActiveCardRoleId(p);
    return activeRole !== undefined && villageNightIds.has(activeRole);
  };

  const deaths = new Set<number>();
  const knifeCounts = new Map<number, number>();
  const activeShieldCounts = new Map<number, number>();
  const addKnife = (target: number | undefined) => {
    if (target === undefined) return;
    knifeCounts.set(target, (knifeCounts.get(target) ?? 0) + 1);
  };
  const addActiveShield = (target: number | undefined) => {
    if (target === undefined) return;
    activeShieldCounts.set(target, (activeShieldCounts.get(target) ?? 0) + 1);
  };
  const context = boardContext(actions);
  const roleAt = (p: number) => roleForPlayer(p, playerCardMap, roleMembersMap, upperDeadPlayers);
  const board = evaluateBoard(actions, roleAt);
  const fishing = actions.some(a => FISH_ROLES.includes(a.roleId) || a.roleId === 'plague_doctor') || context && Object.keys(roleMembersMap).some(id => FISH_ROLES.includes(id));
  const health = { ...board.state.health };
  const addHalfKnife = (p: number) => knifeCounts.set(p, (knifeCounts.get(p) ?? 0) + 0.5);
  for (const action of actions) if (action.members.length && action.fisherTarget !== undefined && fishCanAct(action.roleId, context?.night ?? 1)) addHalfKnife(applyMagicSwapTarget(action.fisherTarget, magicSwap)!);
  for (const p of board.directDeaths) if (!isPassiveShielded(p)) deaths.add(p);
  for (const action of actions) if (action.members.length && action.checkTarget !== undefined) {
    const target = applyMagicSwapTarget(action.checkTarget, magicSwap)!;
    if (roleMechanic(roleAt(target)) === 'vampire' && board.state.vampireThirsty[target] !== false && !isPassiveShielded(target)) deaths.add(target);
  }
  addKnife(wolfKill);
  effectiveGuardTargets.forEach(addActiveShield);
  effectiveShamanShields.forEach(addActiveShield);

  // 狼刀：守衛或解藥擋住則存活；守衛＋解藥同時作用 → 解藥視為毒藥，目標死亡
  if (wolfKill !== undefined) {
  }

  // 女巫毒藥（獵魔人免疫毒藥）
  const isActiveWitchHunter = (p: number) => {
    const cards = playerCardMap[p];
    const activeRole = getActiveCardRoleId(p);
    if (cards) return roleMechanic(activeRole) === 'witch_hunter';
    if (activeRole !== undefined) return activeRole === 'witch_hunter';
    return getActiveRoleAtPhaseStart(
      p,
      gameMode ?? 'single',
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    ) === 'witch_hunter';
  };
  for (const poisonTarget of poisonTargets) {
    if (!isPassiveShielded(poisonTarget) && !isActiveWitchHunter(poisonTarget)) deaths.add(poisonTarget);
  }

  for (const a of actions) {
    // 石像鬼：偷中神職則神職死亡
    if (a.roleId === 'gargoyle' && a.gargoyleTarget !== undefined) {
      const t = applyMagicSwapTarget(a.gargoyleTarget, magicSwap)!;
      if (isVillageNightRole(t) && !isSkillShielded(t)) deaths.add(t);
    }

    // 獵魔人：目標是狼人 → 目標死；目標不是狼人 → 獵魔人自己死
    if (a.roleId === 'witch_hunter' && a.witchHunterTarget !== undefined) {
      const t = applyMagicSwapTarget(a.witchHunterTarget, magicSwap)!;
      if (isWolfTeam(t)) {
        if (!isSkillShielded(t)) deaths.add(t);
      } else {
        for (const wh of a.members) { if (!isSkillShielded(wh)) deaths.add(wh); }
      }
    }

    // 阿努比斯：天秤一端狼一端好人 → 好人死（野孩子視為狼，依 active card 判斷）
    if (a.roleId === 'anubis' && (a.anubisTargets?.length ?? 0) === 2) {
      const isWolfTeamForAnubis = (p: number) => {
        const cards = playerCardMap[p];
        const activeRole = getActiveCardRoleId(p);
        if (cards) return isWolfCheckRole(activeRole);
        if (activeRole !== undefined) return isWolfCheckRole(activeRole);
        return getPlayerRoleIds(p).some(isWolfCheckRole);
      };
      const [t1, t2] = applyMagicSwapTargets(a.anubisTargets, magicSwap)!;
      const w1 = isWolfTeamForAnubis(t1), w2 = isWolfTeamForAnubis(t2);
      if (w1 && !w2 && !isSkillShielded(t2)) deaths.add(t2);
      else if (!w1 && w2 && !isSkillShielded(t1)) deaths.add(t1);
    }

    // 天狗刀視為狼刀。
    if (a.roleId === 'tengu' && a.tenguKillTargets) {
      const targets = (applyMagicSwapTargets(a.tenguKillTargets, magicSwap) ?? []).slice(0, 1);
      targets.forEach(target => addKnife(target));
    }

    if (a.roleId === 'shaman' && a.shamanMode === 'knife' && a.shamanTarget !== undefined) {
      const t = applyMagicSwapTarget(a.shamanTarget, magicSwap)!;
      addKnife(t);
    }

    if (a.roleId === 'spirit_wolf' && a.spiritWolfKillTarget !== undefined) {
      const t = applyMagicSwapTarget(a.spiritWolfKillTarget, magicSwap)!;
      addKnife(t);
    }


    if (a.roleId === 'blind_swordsman') {
      const monkPlayers = gameMode === 'dual' ? Object.keys(playerCardMap).map(Number)
        : Object.entries(roleMembersMap).filter(([id]) => roleMechanic(id) === 'monk').flatMap(([,players]) => players);
      const monkActive = monkPlayers.some(player => !context?.dead.includes(player) && roleMechanic(roleAt(player)) === 'monk');
      if (a.blindSwordsmanMode === 'kill') {
        if (monkActive) {
          a.members.forEach(player => deaths.add(player));
        } else if (a.blindSwordsmanTarget !== undefined) {
          const t = applyMagicSwapTarget(a.blindSwordsmanTarget, magicSwap)!;
          if (!isPassiveShielded(t)) deaths.add(t);
        }
      } else if (
        a.blindSwordsmanMode === 'monk_vote' &&
        monkActive &&
        a.blindSwordsmanTarget !== undefined
      ) {
        const t = applyMagicSwapTarget(a.blindSwordsmanTarget, magicSwap)!;
        if (!isPassiveShielded(t)) deaths.add(t);
      }
    }

    // 白狼王自爆：白狼王本人＋目標皆死
  }

  // 攝夢人連續守護同一人 → 連續保護對象死亡（保護失效）
  for (const [target, knifeCount] of knifeCounts.entries()) {
    if (isPassiveShielded(target)) continue;
    const shieldCount = activeShieldCounts.get(target) ?? 0;
    let remainingKnives = Math.max(0, knifeCount - shieldCount);
    const saved = saveTargets.has(target);
    if (saved && remainingKnives > 0) remainingKnives -= 1;
    if (fishing) health[target] = (health[target] ?? 1) - remainingKnives;
    else if (remainingKnives > 0) deaths.add(target);
    if (saved && remainingKnives === 0 && knifeCount > 0 && knifeCount <= shieldCount) deaths.add(target);
  }

  if (fishing) {
    for (const action of actions) if (action.members.length && action.healTarget !== undefined) {
      const target = applyMagicSwapTarget(action.healTarget, magicSwap)!;
      health[target] = Math.min(1, (health[target] ?? 1) + 0.5);
    }
    for (const [player, hp] of Object.entries(health)) if (hp <= 0) deaths.add(Number(player));
  }
  dreams.filter(dream => dream.consecutive && !(roleMechanic(roleAtStart(dream.target)) === 'vampire' && vampireState.vampireThirsty[dream.target] === false)).forEach(dream => deaths.add(dream.target));

  // 神射手：宣告發動且本晚確定死亡時，擊殺目標
  for (const a of actions) {
    if (a.roleId === 'sharpshooter' && a.sharpshooterDeclared && a.sharpshooterTarget !== undefined) {
      const swappedSharpshooterTarget = applyMagicSwapTarget(a.sharpshooterTarget, magicSwap)!;
      if (a.members.some(m => deaths.has(m)) && !isSkillShielded(swappedSharpshooterTarget)) {
        deaths.add(swappedSharpshooterTarget);
      }
    }
  }

  if (includeAutomaticEffects) {
    // 死亡連帶效果需反覆結算：戀人死亡可能帶死攝夢人，攝夢人再帶走本晚實際守護目標。
    let deathEffectsChanged = true;
    while (deathEffectsChanged) {
      const previousSize = deaths.size;

      // 攝夢人本身死亡 → 本晚實際保護對象一起死亡；此效果不受攝夢保護阻擋。
      for (const dream of dreams) {
        if (dream.action.members.some(player => deaths.has(player) && isActiveDreamwalker(player)) && !(roleMechanic(roleAtStart(dream.target)) === 'vampire' && vampireState.vampireThirsty[dream.target] === false)) deaths.add(dream.target);
      }

      // 丘比特戀人：單身分模式下一方死亡→另一方同死
      if (cupidLovers && gameMode !== 'dual') {
        const [la, lb] = cupidLovers;
        if (deaths.has(la) && !isShielded(lb)) deaths.add(lb);
        if (deaths.has(lb) && !isShielded(la)) deaths.add(la);
      }

      deathEffectsChanged = deaths.size !== previousSize;
    }
  }

  board.state.health = health;
  if (boardOutput) boardOutput.state = board.state;
  const contextLiving = context ? Array.from({ length: context.playerCount }, (_, i) => i + 1).filter(p => !context.dead.includes(p) && !deaths.has(p)) : [];
  const sun = sunConditions(board.state, contextLiving, roleAt, Object.keys(roleMembersMap).some(id => roleMechanic(id) === 'sun_knight'));
  // Sun self-death is itself a night death, and participates in before-win chains.
  for (const p of sun.deaths) deaths.add(p);
  if (includeAutomaticEffects && sun.deaths.length) {
    const rounds = resolveAutomaticDeathRounds([...deaths], 'night', actions, roleMembersMap, playerCardMap, upperDeadPlayers, context?.dead ?? [], prevDreamwalkerTarget, cupidLovers, gameMode ?? 'single', [], fireWolfBurnRecords);
    rounds.flat().forEach(p => deaths.add(p));
  }
  const resolvedDeaths = [...deaths];
  const slaveTrader = Object.entries(roleMembersMap).filter(([id]) => roleMechanic(id) === 'slave_trader').flatMap(([,players]) => players).find(p =>
    resolvedDeaths.includes(p) &&
    roleMechanic(getActiveRoleAtPhaseStart(
      p,
      gameMode ?? 'single',
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    )) === 'slave_trader'
  );
  if (slaveTrader !== undefined) {
    const substitute = slaveTraderSlaves.find(p => p !== slaveTrader && !resolvedDeaths.includes(p));
    if (substitute !== undefined) {
      return [...new Set(resolvedDeaths.map(p => p === slaveTrader ? substitute : p))];
    }
  }

  return resolvedDeaths;
}

export function computeBearTamerResult(
  bearTamerMembers: number[],
  roleMembersMap: Record<string, number[]>,
  playerCardMap: Record<number, { upper?: string; lower?: string }>,
  upperDeadPlayers: number[],
  deadPlayers: number[],
  totalPlayers: number,
  magicSwap?: MagicSwap,
): 'growl' | 'silent' {
  if (!bearTamerMembers.length || totalPlayers < 2) return 'silent';
  const isAlive = (p: number) => !deadPlayers.includes(p);
  const checkIsWolf = (p: number): boolean => {
    const cards = playerCardMap[p];
    if (cards) {
      const activeRole = upperDeadPlayers.includes(p) ? cards.lower : cards.upper;
      return isWolfCheckRole(activeRole);
    }
    for (const [rid, ms] of Object.entries(roleMembersMap)) {
      if ((ms ?? []).includes(p) && isWolfCheckRole(rid)) return true;
    }
    return false;
  };
  const findNeighbors = (tamer: number): [number | null, number | null] => {
    const idx = tamer - 1;
    let left: number | null = null;
    let right: number | null = null;
    for (let i = 1; i < totalPlayers; i++) {
      const c = ((idx - i) % totalPlayers + totalPlayers) % totalPlayers + 1;
      if (isAlive(c) && c !== tamer) { left = c; break; }
    }
    for (let i = 1; i < totalPlayers; i++) {
      const c = (idx + i) % totalPlayers + 1;
      if (isAlive(c) && c !== tamer) { right = c; break; }
    }
    return [left, right];
  };
  for (const tamer of bearTamerMembers) {
    const effectiveTamer = applyMagicSwapTarget(tamer, magicSwap)!;
    const [left, right] = findNeighbors(effectiveTamer);
    const effectiveLeft = left === null ? null : applyMagicSwapTarget(left, magicSwap)!;
    const effectiveRight = right === null ? null : applyMagicSwapTarget(right, magicSwap)!;
    if ((effectiveLeft !== null && checkIsWolf(effectiveLeft)) || (effectiveRight !== null && checkIsWolf(effectiveRight))) return 'growl';
  }
  return 'silent';
}

export function buildNightSummary(
  actions: NightAction[],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  prevDreamwalkerTarget?: number,
  cupidLovers?: [number, number] | null,
  gameMode?: 'single' | 'dual',
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): string[] {
  const lines: string[] = [];
  let wolfKill: number | undefined;
  let guardProtect: number | undefined;
  let dreamwalkerProtect: number | undefined;
  let witchSave: number | undefined;
  let witchPoison: number | undefined;

  for (const a of actions) {
    if ((a.roleId === 'werewolf' || a.roleId === 'wolf_king') && a.killTarget !== undefined) wolfKill = a.killTarget;
    if (a.roleId === 'guard') guardProtect = a.protectTarget;
    if (a.roleId === 'dreamwalker') dreamwalkerProtect = a.dreamwalkerTarget;
    if (a.roleId === 'witch') { witchSave = a.saveTarget; witchPoison = a.poisonTarget; }
  }
  const magicSwap = getMagicSwap(actions);
  wolfKill = applyMagicSwapTarget(wolfKill, magicSwap);
  guardProtect = applyMagicSwapTarget(guardProtect, magicSwap);
  dreamwalkerProtect = applyMagicSwapTarget(dreamwalkerProtect, magicSwap);
  witchSave = applyMagicSwapTarget(witchSave, magicSwap);
  witchPoison = applyMagicSwapTarget(witchPoison, magicSwap);

  for (const a of actions) {
    const role = ROLES.find(r => r.id === a.roleId);
    if (!role) continue;
    const who = a.members.length ? `（${a.members.join('、')}號）` : '';
    if (a.invalidatedByFireWolf) {
      const invalidated = a.invalidatedPlayers?.length
        ? `（${a.invalidatedPlayers.join('、')}號）`
        : '';
      lines.push(`🔥 ${role.name}${invalidated} → 被火狼燒成民，本晚技能失效`);
      if (a.members.length === 0) continue;
    }
    switch (a.roleId) {
      case 'werewolf':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.killTarget ? `攻擊 ${fmt(a.killTarget)}` : '未達成攻擊'}`);
        break;
      case 'guard':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.protectTarget ? `守護 ${fmt(a.protectTarget)}` : '未守護'}`);
        break;
      case 'dreamwalker':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.dreamwalkerTarget ? `保護 ${fmt(a.dreamwalkerTarget)}` : '未保護'}`);
        break;
      case 'seer':
        if (a.checkTarget) {
          const res = a.checkResult === 'wolf' ? '狼人陣營 🐺' : '好人陣營 ✅';
          lines.push(`${role.emoji} ${role.name}${who} → 查驗 ${fmt(a.checkTarget)}：${res}`);
        }
        break;
      case 'witch':
        if (a.saveTarget) lines.push(`${role.emoji} ${role.name}${who} → 解藥救 ${fmt(a.saveTarget)}`);
        if (a.poisonTarget) lines.push(`${role.emoji} ${role.name}${who} → 毒藥毒 ${fmt(a.poisonTarget)}`);
        if (!a.saveTarget && !a.poisonTarget) lines.push(`${role.emoji} ${role.name}${who} → 未使用藥水`);
        break;
      case 'cupid':
        if (a.linkTargets?.length === 2)
          lines.push(`${role.emoji} ${role.name}${who} → 連結 ${fmt(a.linkTargets[0])} 和 ${fmt(a.linkTargets[1])} 為戀人`);
        break;
      case 'crow':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.surroundTarget ? `環繞 ${fmt(a.surroundTarget)}（次日不可被投票）` : '未環繞'}`);
        break;
      case 'blood_moon':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.bloodMoonActivated ? '發動技能（清晨公布平安夜，延後夜晚資訊與死亡結算）' : '未發動'}`);
        break;
      case 'white_wolf':
        lines.push(`${role.emoji} ${role.name}${who} → 夜晚不能自爆`);
        break;
      case 'tengu':
        if (a.tenguKillTargets?.length)
          lines.push(`${role.emoji} ${role.name}${who} → 擊殺 ${a.tenguKillTargets.map(fmt).join('、')}`);
        else
          lines.push(`${role.emoji} ${role.name}${who} → 未擊殺`);
        break;
      case 'gargoyle':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.gargoyleTarget ? `偷襲 ${fmt(a.gargoyleTarget)}` : '未偷襲'}`);
        break;
      case 'anubis':
        if (a.anubisTargets?.length === 2)
          lines.push(`${role.emoji} ${role.name}${who} → 天秤：${fmt(a.anubisTargets[0])} vs ${fmt(a.anubisTargets[1])}`);
        else
          lines.push(`${role.emoji} ${role.name}${who} → 未放天秤`);
        break;
      case 'witch_hunter':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.witchHunterTarget ? `狩獵 ${fmt(a.witchHunterTarget)}` : '未狩獵'}`);
        break;
      case 'magician':
        if (a.magicianSwap)
          lines.push(`${role.emoji} ${role.name}${who} → 互換 ${fmt(a.magicianSwap[0])} ↔ ${fmt(a.magicianSwap[1])}`);
        else
          lines.push(`${role.emoji} ${role.name}${who} → 未互換`);
        break;
      case 'thief':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.thiefRole ? `選擇：${getRole(a.thiefRole)?.name ?? a.thiefRole}；未選擇：${getRole(a.thiefUnusedRole)?.name ?? a.thiefUnusedRole ?? '未登記'}` : '未選牌'}`);
        break;
      case 'sharpshooter':
        if (a.sharpshooterDeclared && a.sharpshooterTarget !== undefined)
          lines.push(`${role.emoji} ${role.name}${who} → 宣告發動技能，觸發並擊殺 ${fmt(a.sharpshooterTarget)}`);
        else
          lines.push(`${role.emoji} ${role.name}${who} → ${a.sharpshooterDeclared ? '宣告發動技能（未觸發）' : '未宣告'}`);
        break;
      case 'bear_tamer':
        lines.push(`${role.emoji} ${role.name}${who} → 熊${a.bearTamerResult === 'growl' ? '叫了 🐻' : '沒有叫'}`);
        break;
      case 'spirit_wolf': {
        const actionsTaken: string[] = [];
        if (a.spiritWolfMimicTarget !== undefined) actionsTaken.push(`模仿 ${fmt(a.spiritWolfMimicTarget)}`);
        if (a.spiritWolfKillTarget !== undefined) actionsTaken.push(`擊殺 ${fmt(a.spiritWolfKillTarget)}`);
        if (a.spiritWolfCheckTarget !== undefined) {
          const checkedRole = ROLES.find(item => item.id === a.spiritWolfCheckRole)?.name ?? '未知角色';
          actionsTaken.push(`查驗 ${fmt(a.spiritWolfCheckTarget)}：${checkedRole}`);
        }
        if (a.spiritWolfSaveTarget !== undefined) actionsTaken.push(`解藥救 ${fmt(a.spiritWolfSaveTarget)}`);
        if (a.spiritWolfPoisonTarget !== undefined) actionsTaken.push(`毒藥毒 ${fmt(a.spiritWolfPoisonTarget)}`);
        lines.push(`${role.emoji} ${role.name}${who} → ${actionsTaken.join('；') || '未發動技能'}`);
        break;
      }
      case 'shaman':
        lines.push(`${role.emoji} ${role.name}${who} → ${
          a.shamanTarget === undefined || a.shamanMode === 'none'
            ? '未發動'
            : `${a.shamanMode === 'knife' ? '薩滿刀' : '薩滿盾'}指定 ${fmt(a.shamanTarget)}`
        }`);
        break;
      case 'slave_trader':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.slaveTarget !== undefined ? `奴役 ${fmt(a.slaveTarget)}` : '未奴役'}`);
        break;
      case 'fire_wolf': {
        const actionsTaken: string[] = [];
        if (a.fireWolfTarget !== undefined) actionsTaken.push(`燒成平民 ${a.immediateTargetsResolved ? `${a.fireWolfTarget}號` : fmt(a.fireWolfTarget)}`);
        lines.push(`${role.emoji} ${role.name}${who} → ${actionsTaken.join('；') || '未發動技能'}`);
        break;
      }
      case 'blind_swordsman':
        if (a.blindSwordsmanMode === 'monk_vote') {
          lines.push(`${role.emoji} ${role.name}${who} → ${
            a.blindSwordsmanTarget !== undefined
              ? `依僧侶票嘗試擊殺 ${fmt(a.blindSwordsmanTarget)}`
              : '依僧侶票發動（無有效目標）'
          }`);
        } else {
          lines.push(`${role.emoji} ${role.name}${who} → ${a.blindSwordsmanTarget !== undefined ? `自行擊殺 ${fmt(a.blindSwordsmanTarget)}` : '未發動技能'}`);
        }
        break;
      case 'explorer':
        lines.push(`${role.emoji} ${role.name}${who} → 最近的狼：${typeof a.explorerResult === 'number' ? fmt(a.explorerResult) : '未知'}`);
        break;
      case 'mummy':
        lines.push(`${role.emoji} ${role.name}${who} → ${
          a.mummySealedRole
            ? `封印 ${ROLES.find(item => item.id === a.mummySealedRole)?.name ?? a.mummySealedRole}`
            : '未封印'
        }`);
        break;
      case 'gravedigger':
        lines.push(`${role.emoji} ${role.name}${who} → 查看前日放逐牌的下牌陣營`);
        break;
      default:
        lines.push(`${role.emoji} ${role.name}${who} → 無行動`);
    }
  }

  const guards = actions.filter(action => action.roleId === 'guard').map(action => applyMagicSwapTarget(action.protectTarget, magicSwap));
  const saves = actions.filter(action => action.roleId === 'witch').map(action => applyMagicSwapTarget(action.saveTarget, magicSwap));
  const guardBySave = wolfKill !== undefined && guards.includes(wolfKill) && saves.includes(wolfKill);
  const killBlocked = wolfKill !== undefined && !guardBySave && (guards.includes(wolfKill) || saves.includes(wolfKill));
  const poisonedByGuardSave = guardBySave;

  lines.push('');
  for (const dream of getDreamwalkerEffects(actions, prevDreamwalkerTarget)) {
    lines.push(dream.consecutive
      ? `💤 ${fmt(dream.target)} 被連續兩晚攝夢，保護失效並死亡`
      : `💤 ${fmt(dream.target)} 受攝夢人保護，免疫本晚所有傷害`);
  }
  if (killBlocked) lines.push(`（${fmt(wolfKill!)} 受到保護，免於死亡）`);
  if (poisonedByGuardSave) lines.push(`（${fmt(wolfKill!)} 守衛＋解藥同時作用，解藥視為毒藥，仍死亡）`);

  // 完整死亡列表（使用 computeNightDeaths 確保石像鬼、天狗等全部算入）
  const allDeaths = computeNightDeaths(
    actions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    prevDreamwalkerTarget,
    cupidLovers,
    gameMode,
    true,
    [],
    fireWolfBurnRecords,
  );
  const bloodMoonOn = actions.some(a => a.roleId === 'blood_moon' && a.bloodMoonActivated);
  const summaryDeaths = bloodMoonOn ? [] : allDeaths;
  const summaryDeathCauses = getNightDeathCauseMap(
    summaryDeaths.length > 0 ? [summaryDeaths] : [],
    actions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    cupidLovers,
    gameMode ?? 'single',
    [],
    fireWolfBurnRecords,
    prevDreamwalkerTarget,
  );

  lines.push(summaryDeaths.length === 0
    ? '✨ 本晚平安，無人死亡'
    : `💀 本晚死亡：${summaryDeaths.map(player => `${fmt(player)}（死因：${summaryDeathCauses[player]}）`).join('、')}`);
  return lines;
}
