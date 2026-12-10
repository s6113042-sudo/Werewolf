import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ROLES } from '../data/roles';
import { gamePersistStorage } from './persistStorage';

export interface RoleEntry {
  roleId: string;
  count: number;
}

export interface NightAction {
  roleId: string;
  members: number[];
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
  gargoyleCheckTarget?: number;
  gargoyleCheckRole?: string;
  // 機械狼（mech_wolf）
  mechWolfLearnTarget?: number;
  mechWolfLearnRole?: string;
  mechWolfActiveRole?: string;      // 本晚已生效的學習身分（學習當晚之後才會記錄）
  mechWolfCheckTarget?: number;
  mechWolfCheckResult?: 'wolf' | 'good';
  mechWolfCheckRole?: string;
  mechWolfProtectTarget?: number;
  mechWolfReflectPoison?: boolean;  // 記錄當晚使用的「機械守衛」毒藥規則：true=反彈、false=擋毒
  mechWolfPoisonTarget?: number;
  mechWolfKillTarget?: number;      // 穿盾刀（無視守衛）
  mediumCheckTarget?: number;
  mediumCheckRole?: string;
  anubisTargets?: number[];
  witchHunterTarget?: number;
  tenguKillTargets?: number[];
  magicianSwap?: [number, number];
  tricksterSwap?: [number, number];   // 詭術師交換（只影響當天白天放逐）
  sharpshooterDeclared?: boolean;
  sharpshooterTarget?: number;
  thiefRole?: string;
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
  fireWolfKillTarget?: number;
  bigGrayWolfKillTarget?: number;   // 大灰狼追刀（整局一次，女巫看不到）
  nightmareTarget?: number;          // 夢魘恐懼目標（神職技能封印／狼刀空刀）
  wolfYoungerKillTarget?: number;    // 狼弟覺醒刀（整局一次，穿守衛盾、解藥可救）
  wolfYoungerAwakeningNight?: boolean; // 狼弟覺醒夜標記：只有覺醒夜（狼兄已出局後的下一晚）記錄的行動才算；狼兄在世時每晚的身分確認不算
  blindSwordsmanMode?: 'monk_vote' | 'kill';
  blindSwordsmanTarget?: number;
  explorerResult?: number | 'unknown';
  mummySealedRole?: string;
  // 狼美人（wolf_beauty）：本晚魅惑目標。自己（完全）出局時，該玩家殉情。
  wolfBeautyTarget?: number;
  // 惡靈騎士（evil_knight）：本晚反傷。
  // NightScreen 在標記時已完成必要的定位解析，evilKnightReflectTarget 存「觸發者的實際位置」，
  // 後續結算【不可】再套一次 magicSwap，否則死因會歸錯人。
  evilKnightReflected?: boolean;
  evilKnightReflectTarget?: number;
  monkVoteTarget?: number;
  // 舞者（dancer）：本晚進入舞池的 3 名玩家（舞者實作時寫入；假面的舞池陣營翻轉由 computeNightDeaths 讀這個欄位）
  dancerTargets?: number[];
  // 假面（mask）：詢問「是否在舞池」的玩家與答案、本晚給面具的玩家
  maskCheckTarget?: number;
  maskCheckInPool?: boolean;
  maskTarget?: number;
  // 黑市商人（black_market）：整局一次把禮物交給一名幸運兒
  blackMarketGift?: BlackMarketGift;
  blackMarketTarget?: number;
  blackMarketTradeFailed?: boolean;   // 交易當下判定：選中的玩家當下生效牌是狼人 → 商人出局（不套用魔術師交換）
  luckyCheckTarget?: number;          // 幸運兒（查驗）使用查驗（不套用魔術師交換）
  luckyCheckResult?: 'wolf' | 'good';
  luckyPoisonTarget?: number;         // 幸運兒（毒藥）使用毒藥（整局一瓶；不套用魔術師交換）
  luckyPoisonUser?: number;           // 使用毒藥的幸運兒（機械守衛反彈時的目標）
  // 占卜師（fortune_teller）：整局一次神算鎖定圈
  fortuneTellerTarget?: number;
  fortuneTellerLockedPlayers?: number[];
  invalidatedByFireWolf?: boolean;
  invalidatedPlayers?: number[];
}

export type BlackMarketGift = 'check' | 'poison' | 'gun';

export interface NightRecord {
  nightNumber: number;
  actions: NightAction[];
  summary: string[];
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
export type GargoyleRuleMode = 'official' | 'ambush';
export type BloodMoonRuleMode = 'day_explode' | 'night_delay';
export type MechWolfGuardPoisonMode = 'block' | 'reflect';

export interface RuleOptions {
  idiotFlippedCanVote: boolean;          // 白痴翻牌後保留投票權；預設 false（翻牌後不能投票）
  idiotFlippedCountsAsGod: boolean;      // 追刀：屠邊時翻牌白痴仍算存活神職；預設 false
  gargoyleMode: GargoyleRuleMode;        // 預設 'official'（Phase 2 實作行為）
  bloodMoonMode: BloodMoonRuleMode;      // 預設 'day_explode'（Phase 2 實作行為）
  witchHunterFromNight2: boolean;        // 獵魔人第二晚起才能狩獵；預設 false（第一晚就能狩獵＝現行）
  bigGrayWolfCanSelfDestruct: boolean;   // 大灰狼可否自爆；預設 true
  dreamwalkerDeathSealsSkills: boolean;  // 因攝夢死亡的神職/狼王不能發動死亡技能；預設 true
  magicianSwapOncePerPlayer: boolean;    // 每個號碼整局只能被魔術師換一次；預設 true
  mechWolfGuardPoisonMode: MechWolfGuardPoisonMode; // 機械狼學守衛：女巫毒藥擋下（預設 block）或反彈給女巫（reflect）
  evilKnightReflectUnlimited: boolean;      // 惡靈騎士反傷不限次數；預設 false＝整局一次
  evilKnightNightGunLethal: boolean;        // 夜間獵人槍／幸運兒獵槍預設可打死惡靈騎士；false＝打不死
  wolfBeautyLastWolfMartyrEdgeWin: boolean; // 最後一狼因殉情達成屠邊時是否判狼勝；預設 true
}

export const DEFAULT_RULE_OPTIONS: RuleOptions = {
  idiotFlippedCanVote: false,
  idiotFlippedCountsAsGod: false,
  gargoyleMode: 'official',
  bloodMoonMode: 'day_explode',
  witchHunterFromNight2: false,
  bigGrayWolfCanSelfDestruct: true,
  dreamwalkerDeathSealsSkills: true,
  magicianSwapOncePerPlayer: true,
  mechWolfGuardPoisonMode: 'block',
  evilKnightReflectUnlimited: false,
  evilKnightNightGunLethal: true,
  wolfBeautyLastWolfMartyrEdgeWin: true,
};

export function normalizeRuleOptions(value: unknown): RuleOptions {
  if (!value || typeof value !== 'object') {
    return { ...DEFAULT_RULE_OPTIONS };
  }
  const raw = value as Record<string, unknown>;
  return {
    idiotFlippedCanVote: typeof raw.idiotFlippedCanVote === 'boolean'
      ? raw.idiotFlippedCanVote
      : DEFAULT_RULE_OPTIONS.idiotFlippedCanVote,
    idiotFlippedCountsAsGod: typeof raw.idiotFlippedCountsAsGod === 'boolean'
      ? raw.idiotFlippedCountsAsGod
      : DEFAULT_RULE_OPTIONS.idiotFlippedCountsAsGod,
    gargoyleMode: raw.gargoyleMode === 'official' || raw.gargoyleMode === 'ambush'
      ? raw.gargoyleMode
      : DEFAULT_RULE_OPTIONS.gargoyleMode,
    bloodMoonMode: raw.bloodMoonMode === 'day_explode' || raw.bloodMoonMode === 'night_delay'
      ? raw.bloodMoonMode
      : DEFAULT_RULE_OPTIONS.bloodMoonMode,
    witchHunterFromNight2: typeof raw.witchHunterFromNight2 === 'boolean'
      ? raw.witchHunterFromNight2
      : DEFAULT_RULE_OPTIONS.witchHunterFromNight2,
    bigGrayWolfCanSelfDestruct: typeof raw.bigGrayWolfCanSelfDestruct === 'boolean'
      ? raw.bigGrayWolfCanSelfDestruct
      : DEFAULT_RULE_OPTIONS.bigGrayWolfCanSelfDestruct,
    dreamwalkerDeathSealsSkills: typeof raw.dreamwalkerDeathSealsSkills === 'boolean'
      ? raw.dreamwalkerDeathSealsSkills
      : DEFAULT_RULE_OPTIONS.dreamwalkerDeathSealsSkills,
    magicianSwapOncePerPlayer: typeof raw.magicianSwapOncePerPlayer === 'boolean'
      ? raw.magicianSwapOncePerPlayer
      : DEFAULT_RULE_OPTIONS.magicianSwapOncePerPlayer,
    mechWolfGuardPoisonMode: raw.mechWolfGuardPoisonMode === 'block' || raw.mechWolfGuardPoisonMode === 'reflect'
      ? raw.mechWolfGuardPoisonMode
      : DEFAULT_RULE_OPTIONS.mechWolfGuardPoisonMode,
    evilKnightReflectUnlimited: typeof raw.evilKnightReflectUnlimited === 'boolean'
      ? raw.evilKnightReflectUnlimited
      : DEFAULT_RULE_OPTIONS.evilKnightReflectUnlimited,
    evilKnightNightGunLethal: typeof raw.evilKnightNightGunLethal === 'boolean'
      ? raw.evilKnightNightGunLethal
      : DEFAULT_RULE_OPTIONS.evilKnightNightGunLethal,
    wolfBeautyLastWolfMartyrEdgeWin: typeof raw.wolfBeautyLastWolfMartyrEdgeWin === 'boolean'
      ? raw.wolfBeautyLastWolfMartyrEdgeWin
      : DEFAULT_RULE_OPTIONS.wolfBeautyLastWolfMartyrEdgeWin,
  };
}

export function shouldShowSheriffStepForState(
  currentNight: number,
  sheriffDiedLastNight: boolean,
  sheriffPlayer: number | null,
  rule: SheriffExplosionRule,
  explosionCount: number,
  badgeDestroyed: boolean,
  badgeEnabled: boolean = true,
): boolean {
  if (!badgeEnabled) return false;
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
}

export interface GameConfigSnapshot {
  name: string;
  mode: GameMode;
  playerCount: number;
  selectedRoles: RoleEntry[];
  goldenBabyConfig: GoldenBabyConfig;
  singleWinRule: SingleWinRule;
  sheriffExplosionRule?: SheriffExplosionRule;
  /** 本場是否有警徽。未設定時依人數判斷（10 人以上有警徽）。 */
  badgeEnabled?: boolean;
  ruleOptions?: RuleOptions;
}

// 預設 9 人標準局
const DEFAULT_ROLES: RoleEntry[] = [
  { roleId: 'werewolf', count: 3 },
  { roleId: 'seer',     count: 1 },
  { roleId: 'witch',    count: 1 },
  { roleId: 'hunter',   count: 1 },
  { roleId: 'villager', count: 3 },
];

const VILLAGER_LIKE_IDS = new Set(['villager', 'wild_child']);
const EXTRA_OPTION_IDS = new Set(['golden_baby']);

function roleTeam(roleId: string | undefined): 'wolf' | 'village' | undefined {
  if (!roleId || EXTRA_OPTION_IDS.has(roleId)) return undefined;
  const team = ROLES.find(r => r.id === roleId)?.team;
  return team === 'wolf' || team === 'village' ? team : undefined;
}

function isGodRoleId(roleId: string | undefined): boolean {
  if (!roleId || EXTRA_OPTION_IDS.has(roleId)) return false;
  return ROLES.find(r => r.id === roleId)?.category === 'god';
}

function isVillagerLikeRoleId(roleId: string | undefined): boolean {
  return roleId !== undefined && VILLAGER_LIKE_IDS.has(roleId);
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
export const GAME_STATE_STORAGE_KEY = 'werewolf-host-game-state';
export const GAME_PERSISTENCE_VERSION = 1;
export const MAX_GAME_LOG_ENTRIES = 500;

function membersForRoleIds(roleIds: string[], roleMembersMap: Record<string, number[]>): number[] {
  return uniqueNums(roleIds.flatMap(roleId => roleMembersMap[roleId] ?? []));
}

export function computeWinResult({
  gameMode,
  singleWinRule,
  selectedRoles,
  roleMembersMap,
  deadPlayers,
  upperDeadPlayers,
  playerCardMap,
  goldenBabyPlayers,
  fireWolfBurnedPlayers = [],
  resolutionPhase = 'day',
  idiotFlippedPlayers = [],
  idiotFlippedCountsAsGod = false,
  ignoreMartyrEdgeWin = false,
  martyrEdgeWin = false,
}: {
  gameMode: GameMode;
  singleWinRule: SingleWinRule;
  selectedRoles: RoleEntry[];
  roleMembersMap: Record<string, number[]>;
  deadPlayers: number[];
  upperDeadPlayers: number[];
  playerCardMap: Record<number, { upper?: string; lower?: string }>;
  goldenBabyPlayers: number[];
  fireWolfBurnedPlayers?: number[];
  resolutionPhase?: 'night' | 'day';
  idiotFlippedPlayers?: number[];
  idiotFlippedCountsAsGod?: boolean;
  /** 「最後一狼殉情」可選規則關閉時：殉情造成的屠邊改判好人獲勝 */
  ignoreMartyrEdgeWin?: boolean;
  /** 「最後一狼殉情」可選規則開啟且殉情真的造成屠邊時：改判狼人獲勝 */
  martyrEdgeWin?: boolean;
}): WinResult | null {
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

    const remainingWolfCards = wolfCards.filter(card =>
      card.slot === 'upper'
        ? !upperDeadPlayers.includes(card.player) && !deadPlayers.includes(card.player)
        : !deadPlayers.includes(card.player)
    );
    const remainingKillingWolfCards = remainingWolfCards.filter(card => {
      const roleId = card.slot === 'upper' ? playerCardMap[card.player]?.upper : playerCardMap[card.player]?.lower;
      return !isNeverKillWolfRole(roleId);
    });
    if (remainingWolfCards.length > 0 && remainingKillingWolfCards.length === 0) {
      return { winner: 'village', reason: '場上只剩隱狼（沒有能刀的狼人角色牌），狼人陣營失敗' };
    }

    return null;
  }

  const selectedRoleDefs = ROLES.filter(role => selectedRoleIds.has(role.id));
  const wolfRoleIds = selectedRoleDefs.filter(role => role.category === 'wolf').map(role => role.id);
  const expectedWolfCount = selectedRoles
    .filter(role => wolfRoleIds.includes(role.roleId))
    .reduce((sum, role) => sum + role.count, 0);
  const godRoleIds = selectedRoleDefs
    .filter(role => role.category === 'god' && !EXTRA_OPTION_IDS.has(role.id))
    .map(role => role.id);
  const villagerRoleIds = selectedRoleDefs
    .filter(role => role.category === 'villager' && !EXTRA_OPTION_IDS.has(role.id))
    .map(role => role.id);

  const burnedSet = new Set(fireWolfBurnedPlayers);
  const wolfPlayers = membersForRoleIds(wolfRoleIds, roleMembersMap);
  const godPlayers = membersForRoleIds(godRoleIds, roleMembersMap).filter(p => !burnedSet.has(p));
  const villagerPlayers = uniqueNums([
    ...membersForRoleIds(villagerRoleIds, roleMembersMap),
    ...fireWolfBurnedPlayers,
  ]);
  const goodPlayers = uniqueNums([...godPlayers, ...villagerPlayers]);
  const allDead = (players: number[]) => players.length > 0 && players.every(p => deadPlayers.includes(p));
  const flippedIdiotSet = new Set(idiotFlippedPlayers);
  const edgeGodPlayers = idiotFlippedCountsAsGod
    ? godPlayers
    : godPlayers.filter(p => !flippedIdiotSet.has(p));

  const wolfTeamOut = wolfPlayers.length > 0 && wolfPlayers.every(p => deadPlayers.includes(p));
  // 最後一狼因殉情達成屠邊（選項預設開啟）：狼勝。這必須在「所有狼死 → 好人勝」之前判，
  // 否則選項開啟時也會先被狼全死攔截，永遠判不出狼勝。
  if (
    singleWinRule !== 'city' &&
    martyrEdgeWin &&
    wolfTeamOut &&
    ((godPlayers.length > 0 && edgeGodPlayers.every(p => deadPlayers.includes(p))) ||
      allDead(villagerPlayers))
  ) {
    return { winner: 'wolf', reason: '狼美人殉情造成屠邊，狼人獲勝' };
  }

  if (expectedWolfCount > 0 && wolfPlayers.length >= expectedWolfCount && allDead(wolfPlayers)) {
    return { winner: 'village', reason: '所有狼人陣營玩家死亡' };
  }

  if (singleWinRule === 'city') {
    if (allDead(goodPlayers)) return { winner: 'wolf', reason: '所有好人陣營玩家死亡' };
  } else {
    // 注意：必須用 edgeGodPlayers（預設不算存活神職的「翻牌白痴」已排除），不可用 godPlayers
    const martyrEdge = (players: number[]) =>
      ignoreMartyrEdgeWin &&
      wolfTeamOut &&
      players.length > 0 &&
      players.every(p => deadPlayers.includes(p));
    if (martyrEdge(edgeGodPlayers)) {
      return { winner: 'village', reason: '狼美人殉情造成屠邊，本場規則不因此判定狼人獲勝' };
    }
    if (martyrEdge(villagerPlayers)) {
      return { winner: 'village', reason: '狼美人殉情造成屠邊，本場規則不因此判定狼人獲勝' };
    }
    if (godPlayers.length > 0 && edgeGodPlayers.every(p => deadPlayers.includes(p))) {
      return { winner: 'wolf', reason: '所有神職玩家死亡' };
    }
    if (allDead(villagerPlayers)) return { winner: 'wolf', reason: '所有平民玩家死亡' };
  }

  // 隱狼全程沒有刀：屠邊／屠城尚未達成，且場上存活的狼人只剩「不能刀」的角色 → 好人勝
  const livingWolfPlayers = wolfPlayers.filter(player => !deadPlayers.includes(player));
  const livingKillingWolves = livingWolfPlayers.filter(player => {
    for (const [roleId, members] of Object.entries(roleMembersMap)) {
      if ((members ?? []).includes(player) && wolfRoleIds.includes(roleId)) {
        return !isNeverKillWolfRole(roleId);
      }
    }
    return false;
  });
  if (livingWolfPlayers.length > 0 && livingKillingWolves.length === 0) {
    return { winner: 'village', reason: '場上只剩隱狼（沒有能刀的狼人），狼人陣營失敗' };
  }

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
  for (const p of deaths) {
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

export function getTenguKillAllowance({
  gameMode,
  selectedRoles,
  roleMembersMap,
  playerCardMap,
  upperDeadPlayers,
  deadPlayers,
  actingTenguPlayers,
  deathRecords = [],
  currentNight = 0,
}: {
  gameMode: GameMode;
  selectedRoles: RoleEntry[];
  roleMembersMap: Record<string, number[]>;
  playerCardMap: Record<number, { upper?: string; lower?: string }>;
  upperDeadPlayers: number[];
  deadPlayers: number[];
  actingTenguPlayers: number[];
  deathRecords?: DeathRecord[];
  currentNight?: number;
}): number {
  const wolfRoleIds = new Set(ROLES.filter(role => role.team === 'wolf').map(role => role.id));
  const configuredWolfCards = selectedRoles
    .filter(entry => wolfRoleIds.has(entry.roleId))
    .reduce((sum, entry) => sum + entry.count, 0);
  const excludedTenguCards = Math.min(
    actingTenguPlayers.length,
    selectedRoles.find(entry => entry.roleId === 'tengu')?.count ?? 0,
  );
  const requiredDeadWolfCards = Math.max(0, configuredWolfCards - excludedTenguCards);

  // 某玩家某張牌的死亡夜晚編號（以 deathRecords 推算）。
  // 雙身分下同一玩家最多兩筆死亡紀錄：第一筆是上牌死亡，第二筆是下牌死亡；
  // 單身分每位玩家最多一筆。找不到對應紀錄時回傳 undefined（無法判定，
  // 保守起見不給多殺名額）。
  const getCardDeathNight = (player: number, slot: 'upper' | 'lower' | 'single'): number | undefined => {
    const nights = deathRecords
      .filter(record => record.player === player)
      .map(record => record.night)
      .sort((a, b) => a - b);
    if (slot === 'upper') return nights[0];
    if (slot === 'lower') return nights[1];
    return nights[0];
  };

  // 已死亡的其他狼人角色牌各自的死亡夜晚；任一張推算不出來就視為無法判定。
  const deadCardDeathNights: number[] = [];
  let undetermined = false;
  const noteDeadCard = (player: number, slot: 'upper' | 'lower' | 'single') => {
    const night = getCardDeathNight(player, slot);
    if (night === undefined) undetermined = true;
    else deadCardDeathNights.push(night);
  };

  const resolveAllowance = (conditionMet: boolean): number => {
    if (!conditionMet) return 0;
    // Leo 2026-12-10 確認：僅「出局後的第一晚」多殺一名（當晚共兩名），
    // 之後的晚上恢復一名；第一晚沒用的多殺名額不保留。
    // 出局包含白天投票出局：死亡紀錄的 night 都是該日循環的夜晚編號，
    // 所以不論死因是夜死或白天放逐，條件成立後的第一晚都是最後死亡夜 + 1。
    if (!undetermined && deadCardDeathNights.length > 0) {
      const lastDeathNight = Math.max(...deadCardDeathNights);
      if (currentNight === lastDeathNight + 1) return 2;
    }
    return 1;
  };

  if (gameMode === 'single') {
    const deadWolfPlayers = new Set<number>();
    for (const [roleId, members] of Object.entries(roleMembersMap)) {
      if (!wolfRoleIds.has(roleId)) continue;
      for (const player of members ?? []) {
        if (roleId === 'tengu' && actingTenguPlayers.includes(player)) continue;
        if (deadPlayers.includes(player)) deadWolfPlayers.add(player);
      }
    }
    for (const player of deadWolfPlayers) noteDeadCard(player, 'single');
    return resolveAllowance(deadWolfPlayers.size >= requiredDeadWolfCards);
  }

  let deadWolfCards = 0;
  for (const [playerText, cards] of Object.entries(playerCardMap)) {
    const player = Number(playerText);
    for (const slot of ['upper', 'lower'] as const) {
      const roleId = cards[slot];
      if (!roleId || !wolfRoleIds.has(roleId)) continue;
      const isActingTenguCard =
        roleId === 'tengu' &&
        actingTenguPlayers.includes(player) &&
        (slot === 'upper' ? !upperDeadPlayers.includes(player) : upperDeadPlayers.includes(player));
      if (isActingTenguCard) continue;
      const cardIsDead = slot === 'upper'
        ? upperDeadPlayers.includes(player) || deadPlayers.includes(player)
        : deadPlayers.includes(player);
      if (cardIsDead) {
        deadWolfCards += 1;
        noteDeadCard(player, slot);
      }
    }
  }
  return resolveAllowance(deadWolfCards >= requiredDeadWolfCards);
}

export type GameMode = 'single' | 'dual';

export const BADGE_DEFAULT_MIN_PLAYERS = 10;

/** 「本場是否有警徽」的預設：10 人以上有警徽，少於 10 人沒有。 */
export function defaultBadgeEnabledForPlayerCount(playerCount: number): boolean {
  return playerCount >= BADGE_DEFAULT_MIN_PLAYERS;
}

export const DEFAULT_SINGLE_CONFIG: GameConfigSnapshot = {
  name: '單身分預設',
  mode: 'single',
  playerCount: 9,
  selectedRoles: [...DEFAULT_ROLES],
  goldenBabyConfig: { min: 0, max: 0 },
  singleWinRule: 'edge',
  sheriffExplosionRule: 'double',
  badgeEnabled: false,
  ruleOptions: { ...DEFAULT_RULE_OPTIONS },
};

export const PRESET_12_STANDARD: GameConfigSnapshot = {
  name: '12 人預女獵白',
  mode: 'single',
  playerCount: 12,
  selectedRoles: [
    { roleId: 'werewolf', count: 4 },
    { roleId: 'seer', count: 1 },
    { roleId: 'witch', count: 1 },
    { roleId: 'hunter', count: 1 },
    { roleId: 'idiot', count: 1 },
    { roleId: 'villager', count: 4 },
  ],
  goldenBabyConfig: { min: 0, max: 0 },
  singleWinRule: 'edge',
  sheriffExplosionRule: 'double',
  badgeEnabled: true,
  ruleOptions: { ...DEFAULT_RULE_OPTIONS },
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
  sheriffExplosionRule: 'double',
  badgeEnabled: false,
  ruleOptions: { ...DEFAULT_RULE_OPTIONS },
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
  knightUsed: boolean;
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
  bloodMoonSealedNight: number | null;
  monkVoteTarget: number | null;
  monkVoteCard: { player: number; slot: 'upper' | 'lower' } | null;
  /** 舞者：整局已進過舞池的玩家（每人整局只能進一次） */
  dancerUsedPlayers: number[];
  /** 定序王子：整局限發動一次（每個白天的第一次放逐投票後、確定結果前可翻牌重投） */
  sequencePrinceUsed: boolean;
  /** 定序王子：已翻開角色牌的玩家（只表明身分，不代表死亡，不動警徽） */
  sequencePrinceFlippedPlayers: number[];
  goldenBabyConfig: GoldenBabyConfig;
  goldenBabyPlayers: number[];
  singleWinRule: SingleWinRule;
  sheriffExplosionRule: SheriffExplosionRule;
  /** 本場是否有警徽。沒有警徽時不選警長，也不會吞、撕毀或移交警徽。 */
  badgeEnabled: boolean;
  /** 主持人是否手動改過「本場是否有警徽」；改過後人數變動不再自動調整。 */
  badgeEnabledManual: boolean;
  /** 白天畫面目前的步驟（自動存檔用），-1 表示尚未進入白天。 */
  dayUiStep: number;
  /** 自動存檔：白天定序王子相關的暫存狀態（null＝未設定） */
  dayUiPrince: DayUiPrinceState | null;
  ruleOptions: RuleOptions;
  winResult: WinResult | null;
  /** 這一局已寫入歷史對局時的紀錄 id。與歷史儲存分開，重置對局會清掉它，但不會刪歷史。 */
  historyRecordId: string | null;
  gameLog: GameLogEntry[];
  deathRecords: DeathRecord[];
  nightStepSnapshots: Record<number, GameUndoSnapshot>;
  dayStepSnapshots: Record<number, GameUndoSnapshot>;
  dayCommitSnapshot: PhaseTransitionSnapshot | null;
  dayCommitRestoreVersion: number;
  configName: string;
  lastConfigs: Partial<Record<GameMode, GameConfigSnapshot>>;
  savedConfigs: Partial<Record<GameMode, GameConfigSnapshot[]>>;

  setPlayerCount: (count: number) => void;
  setGoldenBabyConfig: (config: GoldenBabyConfig) => void;
  setGoldenBabyPlayers: (players: number[]) => void;
  setSingleWinRule: (rule: SingleWinRule) => void;
  setSheriffExplosionRule: (rule: SheriffExplosionRule) => void;
  setBadgeEnabled: (enabled: boolean) => void;
  setDayUiStep: (step: number) => void;
  setDayUiPrince: (state: DayUiPrinceState | null) => void;
  setRuleOption: <K extends keyof RuleOptions>(key: K, value: RuleOptions[K]) => void;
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
  recordAction: (action: NightAction) => void;
  captureNightStepSnapshot: (step: number) => void;
  captureDayStepSnapshot: (step: number) => void;
  restoreDayStepSnapshot: (step: number) => void;
  restoreDayCommitSnapshot: () => boolean;
  nextStep: () => void;
  prevStep: () => void;
  rewindNightStep: (step: number) => void;
  setNightStep: (step: number) => void;
  finishNight: () => NightRecord;
  resetNight: () => void;
  resetGameProgress: () => void;
  startNewGame: (mode: GameMode) => void;
  setRoleMembers: (roleId: string, members: number[]) => void;
  setPlayerCardRole: (player: number, slot: 'upper' | 'lower', roleId: string) => void;
  setSheriff: (player: number | null) => void;
  setSheriffExplosionState: (count: number, badgeDestroyed: boolean) => void;
  setBishopHolder: (player: number | null) => void;
  setKnightUsed: (used: boolean) => void;
  setSequencePrinceUsed: (used: boolean) => void;
  setSequencePrinceFlippedPlayers: (players: number[]) => void;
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
  knightUsed: boolean;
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
  bloodMoonSealedNight: number | null;
  monkVoteTarget: number | null;
  monkVoteCard: { player: number; slot: 'upper' | 'lower' } | null;
  goldenBabyPlayers: number[];
  dancerUsedPlayers: number[];
  sequencePrinceUsed: boolean;
  sequencePrinceFlippedPlayers: number[];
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
    knightUsed: state.knightUsed,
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
    bloodMoonSealedNight: state.bloodMoonSealedNight,
    monkVoteTarget: state.monkVoteTarget,
    monkVoteCard: state.monkVoteCard ? { ...state.monkVoteCard } : null,
    goldenBabyPlayers: [...state.goldenBabyPlayers],
    dancerUsedPlayers: [...state.dancerUsedPlayers],
    sequencePrinceUsed: state.sequencePrinceUsed,
    sequencePrinceFlippedPlayers: [...state.sequencePrinceFlippedPlayers],
    winResult: state.winResult ? { ...state.winResult } : null,
    gameLog: state.gameLog.map(log => ({ ...log })),
    deathRecords: state.deathRecords.map(record => ({ ...record })),
  };
}

function restoreGameUndoSnapshot(snapshot: GameUndoSnapshot) {
  return {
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
    knightUsed: snapshot.knightUsed,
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
    bloodMoonSealedNight: snapshot.bloodMoonSealedNight,
    monkVoteTarget: snapshot.monkVoteTarget,
    monkVoteCard: snapshot.monkVoteCard ? { ...snapshot.monkVoteCard } : null,
    goldenBabyPlayers: [...snapshot.goldenBabyPlayers],
    dancerUsedPlayers: [...snapshot.dancerUsedPlayers],
    sequencePrinceUsed: snapshot.sequencePrinceUsed,
    sequencePrinceFlippedPlayers: [...snapshot.sequencePrinceFlippedPlayers],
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

export interface DayUiPrinceState {
  /** 定序王子翻牌後的額外發言期間 */
  extraSpeech: boolean;
  /** 本次放逐投票已按「不發動」 */
  skippedThisVote: boolean;
  /** 放逐投票輪次：1＝第一次，2＝平票後 PK 輪 */
  voteRound: number;
}

export function normalizeDayUiPrince(value: unknown): DayUiPrinceState | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<DayUiPrinceState>;
  return {
    extraSpeech: v.extraSpeech === true,
    skippedThisVote: v.skippedThisVote === true,
    voteRound: v.voteRound === 2 ? 2 : 1,
  };
}

export function mergePersistedGameState(persistedState: unknown, currentState: GameState): GameState {
  if (!persistedState || typeof persistedState !== 'object') return currentState;
  const partial = persistedState as Partial<GameState>;
  return {
    ...currentState,
    ...partial,
    bloodMoonSealedNight: typeof partial.bloodMoonSealedNight === 'number' ? partial.bloodMoonSealedNight : null,
    ruleOptions: normalizeRuleOptions(partial.ruleOptions),
    // 舊存檔沒有「本場是否有警徽」：舊版一律有警長，所以當作有警徽。
    badgeEnabled: typeof partial.badgeEnabled === 'boolean' ? partial.badgeEnabled : true,
    badgeEnabledManual: partial.badgeEnabledManual === true,
    dayUiStep: typeof partial.dayUiStep === 'number' ? partial.dayUiStep : -1,
    dayUiPrince: normalizeDayUiPrince(partial.dayUiPrince),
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
  knightUsed: false,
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
  bloodMoonSealedNight: null,
  monkVoteTarget: null,
  monkVoteCard: null,
  dancerUsedPlayers: [],
  sequencePrinceUsed: false,
  sequencePrinceFlippedPlayers: [],
  goldenBabyConfig: { min: 0, max: 0 },
  goldenBabyPlayers: [],
  singleWinRule: DEFAULT_SINGLE_CONFIG.singleWinRule,
  sheriffExplosionRule: DEFAULT_SINGLE_CONFIG.sheriffExplosionRule ?? 'double',
  badgeEnabled: DEFAULT_SINGLE_CONFIG.badgeEnabled ?? defaultBadgeEnabledForPlayerCount(DEFAULT_SINGLE_CONFIG.playerCount),
  badgeEnabledManual: false,
  dayUiStep: -1,
  dayUiPrince: null,
  ruleOptions: { ...DEFAULT_RULE_OPTIONS },
  winResult: null,
  historyRecordId: null,
  gameLog: [],
  deathRecords: [],
  nightStepSnapshots: {},
  dayStepSnapshots: {},
  dayCommitSnapshot: null,
  dayCommitRestoreVersion: 0,
  configName: DEFAULT_SINGLE_CONFIG.name,
  lastConfigs: {},
  savedConfigs: {},

  setPlayerCount: (count) => set(state => {
    const playerCount = Math.max(1, Math.floor(count));
    return state.badgeEnabledManual
      ? { playerCount }
      : { playerCount, badgeEnabled: defaultBadgeEnabledForPlayerCount(playerCount) };
  }),
  setGoldenBabyConfig: (config) => set({
    goldenBabyConfig: {
      min: Math.max(0, Math.floor(config.min)),
      max: Math.max(0, Math.floor(config.max)),
    },
  }),
  setGoldenBabyPlayers: (players) => set({ goldenBabyPlayers: [...new Set(players)] }),
  setSingleWinRule: (rule) => set({ singleWinRule: rule }),
  setSheriffExplosionRule: (rule) => set({ sheriffExplosionRule: rule }),
  setBadgeEnabled: (enabled) => set({ badgeEnabled: enabled, badgeEnabledManual: true }),
  setDayUiStep: (step) => set({ dayUiStep: step }),
  setDayUiPrince: (state) => set({ dayUiPrince: normalizeDayUiPrince(state) }),
  setRuleOption: (key, value) => set(state => ({
    ruleOptions: { ...state.ruleOptions, [key]: value },
  })),
  setConfigName: (name) => set({ configName: name }),
  applyConfig: (config) => set({
    gameMode: config.mode,
    playerCount: config.playerCount,
    selectedRoles: config.selectedRoles.map(role => ({ ...role })),
    goldenBabyConfig: config.mode === 'dual' ? { ...config.goldenBabyConfig } : { min: 0, max: 0 },
    goldenBabyPlayers: [],
    singleWinRule: config.singleWinRule ?? 'edge',
    sheriffExplosionRule: config.sheriffExplosionRule ?? 'double',
    badgeEnabled: typeof config.badgeEnabled === 'boolean'
      ? config.badgeEnabled
      : defaultBadgeEnabledForPlayerCount(config.playerCount),
    badgeEnabledManual: false,
    ruleOptions: normalizeRuleOptions(config.ruleOptions),
    winResult: null,
    configName: config.name,
    nightOrder: [],
    currentStep: 0,
    nightActions: [],
    nightStepSnapshots: {},
    dayStepSnapshots: {},
    dayCommitSnapshot: null,
    dayCommitRestoreVersion: 0,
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
    dancerUsedPlayers: [],
    sequencePrinceUsed: false,
    sequencePrinceFlippedPlayers: [],
  }),
  saveCurrentConfig: () => {
    const { gameMode, playerCount, selectedRoles, goldenBabyConfig, configName, singleWinRule, sheriffExplosionRule, badgeEnabled, ruleOptions } = get();
    const snapshot: GameConfigSnapshot = {
      name: configName.trim() || (gameMode === 'dual' ? DEFAULT_DUAL_CONFIG.name : DEFAULT_SINGLE_CONFIG.name),
      mode: gameMode,
      playerCount,
      selectedRoles: selectedRoles.map(role => ({ ...role })),
      goldenBabyConfig: gameMode === 'dual' ? { ...goldenBabyConfig } : { min: 0, max: 0 },
      singleWinRule,
      sheriffExplosionRule,
      badgeEnabled,
      ruleOptions: { ...ruleOptions },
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
    const { selectedRoles, goldenBabyConfig, gameMode, singleWinRule, sheriffExplosionRule, badgeEnabled, ruleOptions } = get();
    const roleIds = new Set(selectedRoles.map(r => r.roleId));
    if (gameMode === 'dual' && goldenBabyConfig.max > 0) roleIds.add('golden_baby');
    const order = ROLES
      .filter(r => r.hasNightAction && roleIds.has(r.id))
      .sort((a, b) => a.defaultOrder - b.defaultOrder)
      .map(r => r.id);
    const { playerCount, configName } = get();
    const snapshot: GameConfigSnapshot = {
      name: configName.trim() || (gameMode === 'dual' ? DEFAULT_DUAL_CONFIG.name : DEFAULT_SINGLE_CONFIG.name),
      mode: gameMode,
      playerCount,
      selectedRoles: selectedRoles.map(role => ({ ...role })),
      goldenBabyConfig: gameMode === 'dual' ? { ...goldenBabyConfig } : { min: 0, max: 0 },
      singleWinRule,
      sheriffExplosionRule,
      badgeEnabled,
      ruleOptions: { ...ruleOptions },
    };
    set(state => ({
      nightOrder: order,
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
    set({ nightOrder: newOrder });
  },

  recordAction: (action) => {
    const {
      nightActions, currentNight, currentStep, checkedPlayers, gameMode, upperDeadPlayers,
      playerCardMap, roleMembersMap, nightHistory, ruleOptions, bloodMoonSealedNight,
    } = get();
    const isBloodMoonSealed =
      ruleOptions.bloodMoonMode === 'day_explode' &&
      bloodMoonSealedNight === currentNight;
    const sanitizedAction = sanitizeWolfBeautyAction(sanitizeMaskAction(sanitizeTricksterAction(
      sanitizeBloodMoonSealedAction(
      sanitizeMagicianAction(
        sanitizeWitchHunterAction(
          sanitizeDreamwalkerAction(action),
          currentNight,
          ruleOptions.witchHunterFromNight2,
        ),
        nightHistory,
        ruleOptions.magicianSwapOncePerPlayer,
        currentNight,
      ),
      isBloodMoonSealed,
      ),
      nightHistory,
      currentNight,
    ), nightHistory, currentNight), nightHistory, currentNight);
    let updated = [...nightActions];
    updated[currentStep] = sanitizedAction;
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
                invalidatedByFireWolf: true,
                invalidatedPlayers: [...new Set([...(existing.invalidatedPlayers ?? []), action.fireWolfTarget!])],
              };
        });
      }
    }

    const fortuneLockedPlayers = getFortuneTellerLockedPlayers(updated);
    updated = updated.map(existing =>
      sanitizeFortuneTellerLockAction(existing, fortuneLockedPlayers, ruleOptions.gargoyleMode),
    );
    const magicSwap = getMagicSwap(updated);
    set({ nightActions: updated });

    if (sanitizedAction.roleId === 'witch') {
      if (sanitizedAction.saveTarget !== undefined) set({ saveUsed: true });
      if (sanitizedAction.poisonTarget !== undefined) set({ poisonUsed: true });
    }

    if (sanitizedAction.roleId === 'seer' && sanitizedAction.checkTarget !== undefined && sanitizedAction.checkResult) {
      set({ checkedPlayers: { ...checkedPlayers, [sanitizedAction.checkTarget]: sanitizedAction.checkResult } });
    }

    if (sanitizedAction.roleId === 'cupid' && (sanitizedAction.linkTargets?.length ?? 0) === 2) {
      set({ cupidLovers: applyMagicSwapTargets(sanitizedAction.linkTargets, magicSwap) as [number, number] });
    }

    if (sanitizedAction.roleId === 'anubis' && (sanitizedAction.anubisTargets?.length ?? 0) === 2) {
      const resolvedTargets = applyMagicSwapTargets(sanitizedAction.anubisTargets, magicSwap)!;
      set(state => ({
        anubisScaledPlayers: [...new Set([...state.anubisScaledPlayers, ...resolvedTargets])],
        anubisScaledCards: mergeRoleCards([
          ...state.anubisScaledCards,
          ...getAnubisScaledCardsForTargets(resolvedTargets, gameMode, upperDeadPlayers),
        ]),
      }));
    }

    if (sanitizedAction.roleId === 'golden_baby') {
      set({ goldenBabyPlayers: [...new Set(sanitizedAction.members)] });
    }

    // 舞者：本晚舞池（3 名不重複玩家）整局只能進一次
    const recordedDanceFloor = getDanceFloor([sanitizedAction]);
    if (recordedDanceFloor.length === 3) {
      set(state => ({
        dancerUsedPlayers: [...new Set([...state.dancerUsedPlayers, ...recordedDanceFloor])],
      }));
    }

    if (sanitizedAction.roleId === 'mummy' && sanitizedAction.mummySealedRole) {
      set(state => ({ mummySealedRoles: [...new Set([...state.mummySealedRoles, sanitizedAction.mummySealedRole!])] }));
    }

    if (sanitizedAction.roleId === 'slave_trader' && sanitizedAction.slaveTarget !== undefined) {
      const targetRole = getFireWolfEffectiveRole(
        sanitizedAction.slaveTarget,
        findSingleRoleForPlayer(sanitizedAction.slaveTarget, get().roleMembersMap),
        gameMode,
        upperDeadPlayers,
        get().fireWolfBurnRecords,
      );
      if (isVillagerLikeRoleId(targetRole)) {
        set(state => ({ slaveTraderSlaves: [...new Set([...state.slaveTraderSlaves, sanitizedAction.slaveTarget!])] }));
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

    if (action.roleId === 'spirit_wolf' && action.spiritWolfSaveTarget !== undefined) {
      set({ spiritWolfSaveUsed: true });
    }

    if (action.roleId === 'spirit_wolf' && action.spiritWolfPoisonTarget !== undefined) {
      set({ spiritWolfPoisonUsed: true });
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

    const role = ROLES.find(r => r.id === action.roleId);
    const actorText = action.members.length > 0 ? action.members.map(p => `${p}號`).join('、') : '無活躍位置';
    get().appendLog('夜晚技能', `${role?.name ?? action.roleId}：${actorText}`);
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

  setNightStep: (step) => {
    const { nightOrder } = get();
    set({ currentStep: Math.max(0, Math.min(step, nightOrder.length)) });
  },

  finishNight: () => {
    const {
      nightActions: rawActions, currentNight, roleMembersMap, playerCardMap, upperDeadPlayers, deadPlayers,
      playerCount, nightHistory, cupidLovers, gameMode, fireWolfBurnRecords, ruleOptions, bloodMoonSealedNight,
    } = get();
    const existingRecord = [...nightHistory]
      .reverse()
      .find(record => record.nightNumber === currentNight);
    if (existingRecord && JSON.stringify(existingRecord.actions) === JSON.stringify(rawActions)) {
      return existingRecord;
    }
    const isBloodMoonSealed =
      ruleOptions.bloodMoonMode === 'day_explode' &&
      bloodMoonSealedNight === currentNight;
    const totalPlayers = playerCount;
    const prevDreamwalkerTarget = getPreviousDreamwalkerTarget(nightHistory, currentNight);
    const finalMagicSwap = getMagicSwap(rawActions);
    // 夜晚所有角色記錄完畢後，自動計算訓熊師結果（血月封印當晚不計算）
    const nightActions = rawActions.map(a => {
      if (a.roleId === 'bear_tamer' && !isBloodMoonSealed) {
        return {
          ...a,
          bearTamerResult: computeBearTamerResult(
            a.members,
            roleMembersMap,
            playerCardMap,
            upperDeadPlayers,
            deadPlayers,
            totalPlayers,
            finalMagicSwap,
            {
              ...getMechWolfCampCheckOverrides(nightHistory, currentNight, roleMembersMap),
              // 狼兄在世時，狼弟對訓熊師也算好人（不叫）
              ...getWolfYoungerCampCheckOverrides(roleMembersMap, deadPlayers),
            },
          ),
        };
      }
      return a;
    });
    const cupidAction = nightActions.find(a => a.roleId === 'cupid' && (a.linkTargets?.length ?? 0) === 2);
    const resolvedCupidLovers = cupidAction
      ? applyMagicSwapTargets(cupidAction.linkTargets, finalMagicSwap) as [number, number]
      : cupidLovers;
    const anubisAction = nightActions.find(a => a.roleId === 'anubis' && (a.anubisTargets?.length ?? 0) === 2);
    const resolvedAnubisTargets = anubisAction
      ? applyMagicSwapTargets(anubisAction.anubisTargets, finalMagicSwap) ?? []
      : [];
    const summary = buildNightSummary(
      nightActions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      prevDreamwalkerTarget,
      resolvedCupidLovers,
      gameMode,
      fireWolfBurnRecords,
      ruleOptions.gargoyleMode,
      ruleOptions.bloodMoonMode,
      isBloodMoonSealed,
      deadPlayers,
      currentNight,
    );
    const record: NightRecord = { nightNumber: currentNight, actions: nightActions, summary };
    set(state => ({
      nightHistory: [
        ...state.nightHistory.filter(entry => entry.nightNumber !== currentNight),
        record,
      ],
      nightActions,
      cupidLovers: resolvedCupidLovers,
      anubisScaledPlayers: anubisAction
        ? [...new Set([
            ...state.anubisScaledPlayers.filter(p => !anubisAction.anubisTargets!.includes(p)),
            ...resolvedAnubisTargets,
          ])]
        : state.anubisScaledPlayers,
      anubisScaledCards: anubisAction
        ? mergeRoleCards([
            ...state.anubisScaledCards.filter(card => !anubisAction.anubisTargets!.includes(card.player)),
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
      goldenBabyPlayers, fireWolfBurnedPlayers, fireWolfBurnRecords, currentNight, ruleOptions,
    } = get();
    const prevDreamwalkerTarget = getPreviousDreamwalkerTarget(nightHistory, currentNight);
    const newDeaths = computeNightDeaths(nightActions, roleMembersMap, playerCardMap, upperDeadPlayers, prevDreamwalkerTarget, cupidLovers, gameMode, true, slaveTraderSlaves, fireWolfBurnRecords, ruleOptions.gargoyleMode);
    const nightCauseMap = getNightDeathCauseMap(
      newDeaths.length > 0 ? [newDeaths] : [],
      nightActions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      cupidLovers,
      gameMode,
      slaveTraderSlaves,
      fireWolfBurnRecords,
      prevDreamwalkerTarget,
    );
    const ignoreMartyrEdgeWin = shouldIgnoreWolfBeautyMartyrEdgeWin(
      ruleOptions.wolfBeautyLastWolfMartyrEdgeWin,
      nightCauseMap,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    );
    const martyrEdgeWin =
      ruleOptions.wolfBeautyLastWolfMartyrEdgeWin &&
      hasWolfBeautyMartyrGoodDeath(
        nightCauseMap,
        gameMode,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        fireWolfBurnRecords,
      );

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
        roleMembersMap,
        deadPlayers: nextDead,
        upperDeadPlayers: nextUpperDead,
        playerCardMap,
        goldenBabyPlayers,
        fireWolfBurnedPlayers,
        resolutionPhase: 'night',
        idiotFlippedPlayers: get().idiotFlippedPlayers,
        idiotFlippedCountsAsGod: get().ruleOptions.idiotFlippedCountsAsGod,
        ignoreMartyrEdgeWin,
        martyrEdgeWin,
      });
      set(state => ({
        currentNight: state.currentNight + 1,
        dayUiStep: -1,
        dayUiPrince: null,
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
        roleMembersMap,
        deadPlayers: allDead,
        upperDeadPlayers,
        playerCardMap,
        goldenBabyPlayers,
        fireWolfBurnedPlayers,
        resolutionPhase: 'night',
        idiotFlippedPlayers: get().idiotFlippedPlayers,
        idiotFlippedCountsAsGod: get().ruleOptions.idiotFlippedCountsAsGod,
        ignoreMartyrEdgeWin,
        martyrEdgeWin,
      });
      set(state => ({
        currentNight: state.currentNight + 1,
        dayUiStep: -1,
        dayUiPrince: null,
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
    dayUiStep: -1,
    dayUiPrince: null,
    nightActions: [],
    nightHistory: [],
    nightStepSnapshots: {},
    dayStepSnapshots: {},
    dayCommitSnapshot: null,
    dayCommitRestoreVersion: 0,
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
    knightUsed: false,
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
    bloodMoonSealedNight: null,
    monkVoteTarget: null,
    monkVoteCard: null,
    dancerUsedPlayers: [],
    sequencePrinceUsed: false,
    sequencePrinceFlippedPlayers: [],
    goldenBabyPlayers: [],
    winResult: null,
    historyRecordId: null,
    gameLog: [],
    deathRecords: [],
  }),

  startNewGame: (mode) => {
    const baseConfig = mode === 'dual' ? DEFAULT_DUAL_CONFIG : DEFAULT_SINGLE_CONFIG;
    set({
      gameMode: mode,
      playerCount: baseConfig.playerCount,
      selectedRoles: baseConfig.selectedRoles.map(role => ({ ...role })),
      sheriffExplosionRule: baseConfig.sheriffExplosionRule ?? 'double',
      badgeEnabled: baseConfig.badgeEnabled ?? defaultBadgeEnabledForPlayerCount(baseConfig.playerCount),
      badgeEnabledManual: false,
      dayUiStep: -1,
      dayUiPrince: null,
      nightOrder: [],
      currentNight: 1,
      currentStep: 0,
      nightActions: [],
      nightHistory: [],
      nightStepSnapshots: {},
      dayStepSnapshots: {},
      dayCommitSnapshot: null,
      dayCommitRestoreVersion: 0,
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
      knightUsed: false,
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
      bloodMoonSealedNight: null,
      monkVoteTarget: null,
      monkVoteCard: null,
      dancerUsedPlayers: [],
      sequencePrinceUsed: false,
      sequencePrinceFlippedPlayers: [],
      goldenBabyConfig: { ...baseConfig.goldenBabyConfig },
      goldenBabyPlayers: [],
      singleWinRule: baseConfig.singleWinRule,
      winResult: null,
      historyRecordId: null,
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
  setBishopHolder: (player) => set({ bishopHolder: player }),
  setKnightUsed: (used) => set({ knightUsed: used }),
  setSequencePrinceUsed: (used) => set({ sequencePrinceUsed: used }),
  setSequencePrinceFlippedPlayers: (players) =>
    set({ sequencePrinceFlippedPlayers: [...new Set(players)] }),
  setMonkVoteTarget: (player) => set({ monkVoteTarget: player }),
  setMonkVoteCard: (card) => set({ monkVoteCard: card }),

  endDay: ({ exiledPlayer: votedExiledPlayer, isIdiotFlip = false, nightChainDeaths, dayKills = [], deathCauses = {} }) => {
    const dayCommitSnapshot = createPhaseTransitionSnapshot(get());
    const {
      nightActions, deadPlayers, upperDeadPlayers, gameMode,
      lostVotePlayers, idiotFlippedPlayers, roleMembersMap, playerCardMap,
      nightHistory, cupidLovers, sharpshooterUsed, slaveTraderSlaves,
      singleWinRule, selectedRoles, goldenBabyPlayers, fireWolfBurnedPlayers, fireWolfBurnRecords,
      currentNight, ruleOptions, bloodMoonSealedNight,
    } = get();
    // 詭術師：白天投票選出的人若與另一人被交換號碼，實際被放逐的是另一人
    const exiledPlayer = typeof votedExiledPlayer === 'number'
      ? resolveTricksterExile(votedExiledPlayer, nightActions)
      : votedExiledPlayer;
    const prevDreamwalkerTarget = getPreviousDreamwalkerTarget(nightHistory, currentNight);
    const computedNightDeaths = computeNightDeaths(nightActions, roleMembersMap, playerCardMap, upperDeadPlayers, prevDreamwalkerTarget, cupidLovers, gameMode, true, slaveTraderSlaves, fireWolfBurnRecords, ruleOptions.gargoyleMode);
    const nightDeaths = [...new Set(nightChainDeaths ?? computedNightDeaths)];

    const directDayDeaths = [
      ...(exiledPlayer !== undefined && !isIdiotFlip ? [exiledPlayer] : []),
      ...dayKills,
    ];
    const dayPhaseUpperDeadPlayers = gameMode === 'dual'
      ? [...new Set([...upperDeadPlayers, ...nightDeaths])]
      : upperDeadPlayers;
    // 騎士決鬥出局 → 狼美人魅惑不生效（endDay 的補算路徑也要排除，
    // 否則 DayScreen 已用 opts 排除過一次、這裡又會被加回來）
    const wolfBeautyDuelBlocked = isWolfBeautyKilledByKnightDuel(
      deathCauses,
      gameMode,
      roleMembersMap,
      playerCardMap,
      dayPhaseUpperDeadPlayers,
    );
    const ignoreMartyrEdgeWin = shouldIgnoreWolfBeautyMartyrEdgeWin(
      ruleOptions.wolfBeautyLastWolfMartyrEdgeWin,
      { ...deathCauses },
      gameMode,
      roleMembersMap,
      playerCardMap,
      dayPhaseUpperDeadPlayers,
      fireWolfBurnRecords,
    );
    const resolvedDayDeathRounds = resolveAutomaticDeathRounds(
      directDayDeaths,
      'day',
      nightActions,
      roleMembersMap,
      playerCardMap,
      dayPhaseUpperDeadPlayers,
      deadPlayers,
      prevDreamwalkerTarget,
      cupidLovers,
      gameMode,
      gameMode === 'single' ? nightDeaths : [],
      fireWolfBurnRecords,
      { ignoreWolfBeautyMartyr: wolfBeautyDuelBlocked },
    );
    const resolvedDayDeaths = resolvedDayDeathRounds.flat();
    // 追加輪次的死因要重算：殉情／反傷／戀人／攝夢連帶各自保留原本死因，
    // 不能全部記成「死亡連鎖」或「技能造成死亡」，否則「最後一狼殉情」判勝會失效。
    const recomputedDayCauses = buildDeathCauseMap(
      resolvedDayDeathRounds,
      Object.fromEntries(
        (resolvedDayDeathRounds[0] ?? []).map(player => [player, deathCauses[player] ?? '技能造成死亡']),
      ),
      nightActions,
      roleMembersMap,
      playerCardMap,
      dayPhaseUpperDeadPlayers,
      cupidLovers,
      gameMode,
      fireWolfBurnRecords,
    );
    const mergedDeathCauses: DeathCauseMap = { ...deathCauses, ...recomputedDayCauses };
    // 殉情屠邊判狼勝用重算後的完整死因（追加輪次的殉情死因也在裡面）。
    const martyrEdgeWin =
      ruleOptions.wolfBeautyLastWolfMartyrEdgeWin &&
      hasWolfBeautyMartyrGoodDeath(
        mergedDeathCauses,
        gameMode,
        roleMembersMap,
        playerCardMap,
        dayPhaseUpperDeadPlayers,
        fireWolfBurnRecords,
      );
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
        ? uniqueNewDeaths.map(player => `${player}號（${mergedDeathCauses[player] ?? '技能造成死亡'}）`).join('、')
        : '無'}`,
    );
    const nightDeathSet = new Set(nightDeaths);
    const newDeathRecords: DeathRecord[] = uniqueNewDeaths.map(player => ({
      night: currentNight,
      timing: nightDeathSet.has(player) ? 'night' : 'day',
      player,
      cause: mergedDeathCauses[player] ?? '技能造成死亡',
    }));
    newDeathRecords.forEach(record => {
      get().appendLog(
        record.timing === 'night' ? '夜晚死亡' : '白天死亡',
        `${record.player}號死亡（死因：${record.cause}）`,
      );
    });

    const newLostVote = (exiledPlayer !== undefined && isIdiotFlip && !ruleOptions.idiotFlippedCanVote)
      ? [...new Set([...lostVotePlayers, exiledPlayer])]
      : lostVotePlayers;
    const newIdiotFlipped = (exiledPlayer !== undefined && isIdiotFlip)
      ? [...new Set([...idiotFlippedPlayers, exiledPlayer])]
      : idiotFlippedPlayers;

    const bloodMoonSelfDestructed =
      ruleOptions.bloodMoonMode === 'day_explode' &&
      dayKills.some(player => {
        const cause = deathCauses[player];
        if (cause !== '自爆' && cause !== '警上自爆') return false;
        return getActiveRoleAtPhaseStart(
          player,
          gameMode,
          roleMembersMap,
          playerCardMap,
          dayPhaseUpperDeadPlayers,
          fireWolfBurnRecords,
        ) === 'blood_moon';
      });
    const nextBloodMoonSealedNight = bloodMoonSelfDestructed ? currentNight + 1 : bloodMoonSealedNight;
    if (bloodMoonSelfDestructed) {
      get().appendLog('白天結算', '🌑 血月使徒自爆：今晚所有神職技能封印');
    }

    // Sharpshooter: once declared, ability is permanently consumed
    const declaredThisNight = nightActions.some(a => a.roleId === 'sharpshooter' && a.sharpshooterDeclared);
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
      for (const p of allNewDeaths) {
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
        roleMembersMap,
        deadPlayers: nextDead,
        upperDeadPlayers: nextUpperDead,
        playerCardMap,
        goldenBabyPlayers,
        fireWolfBurnedPlayers,
        resolutionPhase: 'day',
        idiotFlippedPlayers: newIdiotFlipped,
        idiotFlippedCountsAsGod: ruleOptions.idiotFlippedCountsAsGod,
        ignoreMartyrEdgeWin,
        martyrEdgeWin,
      });
      set(state => ({
        currentNight: state.currentNight + 1,
        dayUiStep: -1,
        dayUiPrince: null,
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
        bloodMoonSealedNight: nextBloodMoonSealedNight,
        winResult,
        deathRecords: [...state.deathRecords, ...newDeathRecords],
      }));
    } else {
      const allDead = [...new Set([...deadPlayers, ...allNewDeaths])];
      const winResult = computeWinResult({
        gameMode,
        singleWinRule,
        selectedRoles,
        roleMembersMap,
        deadPlayers: allDead,
        upperDeadPlayers,
        playerCardMap,
        goldenBabyPlayers,
        fireWolfBurnedPlayers,
        resolutionPhase: 'day',
        idiotFlippedPlayers: newIdiotFlipped,
        idiotFlippedCountsAsGod: ruleOptions.idiotFlippedCountsAsGod,
        ignoreMartyrEdgeWin,
        martyrEdgeWin,
      });
      set(state => ({
        currentNight: state.currentNight + 1,
        dayUiStep: -1,
        dayUiPrince: null,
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
        bloodMoonSealedNight: nextBloodMoonSealedNight,
        winResult,
        deathRecords: [...state.deathRecords, ...newDeathRecords],
      }));
    }
  },

  setRoleMembers: (roleId, members) => {
    const { upperDeadPlayers, deadPlayers, playerCardMap } = get();
    const forcedLowerRoles = new Set(['shapeshifter', 'sharpshooter']);
    const forcedUpperRoles = new Set(['thief']);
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
        if (forcedLowerRoles.has(roleId)) slots.add('lower');
        else if (forcedUpperRoles.has(roleId)) slots.add('upper');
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

    // 強制下牌角色（第二張）：変形怪、神射手
    const FORCED_LOWER = new Set(['shapeshifter', 'sharpshooter']);
    // 強制上牌角色（第一張）：盜賊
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
  name: GAME_STATE_STORAGE_KEY,
  version: GAME_PERSISTENCE_VERSION,
  storage: createJSONStorage(() => gamePersistStorage),
  // 版本不一致時保留舊 state，再由 merge 補上新欄位。不要在沒有 migrate 的情況上升版，否則進行中的對局會被丟掉。
  migrate: persistedState => persistedState as GameState,
  merge: (persistedState, currentState) => mergePersistedGameState(persistedState, currentState),
}));

function fmt(n: number) { return `${n}號`; }

/** 兩組交換是否為完全相同的兩人（不分先後） */
export function isSameSwapPair(a?: [number, number], b?: [number, number]): boolean {
  if (!a || !b || a.length !== 2 || b.length !== 2) return false;
  return (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
}

function rawMagicianSwap(actions: NightAction[]): [number, number] | undefined {
  return actions.find(a => a.roleId === 'magician')?.magicianSwap;
}

function rawTricksterSwap(actions: NightAction[]): [number, number] | undefined {
  return actions.find(a => a.roleId === 'trickster')?.tricksterSwap;
}

/** 詭術師與魔術師同一晚交換完全相同的兩人 → 兩邊交換都失效 */
export function areSwapRolesCancelled(actions: NightAction[]): boolean {
  return isSameSwapPair(rawMagicianSwap(actions), rawTricksterSwap(actions));
}

/** 當晚有效的魔術師交換（與詭術師完全相同時失效） */
export function getMagicSwap(actions: NightAction[]): [number, number] | undefined {
  if (areSwapRolesCancelled(actions)) return undefined;
  return rawMagicianSwap(actions);
}

/** 當晚有效的詭術師交換（只影響當天白天放逐；與魔術師完全相同時失效） */
export function getTricksterExileSwap(actions: NightAction[]): [number, number] | undefined {
  if (areSwapRolesCancelled(actions)) return undefined;
  const swap = rawTricksterSwap(actions);
  return swap?.length === 2 ? swap : undefined;
}

/** 白天投票選出的放逐者 → 實際被放逐的人（詭術師交換） */
export function resolveTricksterExile(voted: number, actions: NightAction[]): number {
  return applyMagicSwapTarget(voted, getTricksterExileSwap(actions))!;
}

/** 詭術師已換過的號碼（與魔術師同一對而失效的交換仍計入），只看 currentNight 之前的夜晚 */
export function getTricksterSwappedPlayers(nightHistory: NightRecord[], currentNight?: number): number[] {
  return uniqueNums(
    nightHistory
      .filter(night => currentNight === undefined || night.nightNumber < currentNight)
      .flatMap(night => {
        const swap = rawTricksterSwap(night.actions);
        return swap?.length === 2 ? swap : [];
      }),
  );
}

export function applyMagicSwapTarget(target: number | undefined, magicSwap?: [number, number]): number | undefined {
  if (!magicSwap || target === undefined) return target;
  if (target === magicSwap[0]) return magicSwap[1];
  if (target === magicSwap[1]) return magicSwap[0];
  return target;
}

export function applyMagicSwapTargets(targets: number[] | undefined, magicSwap?: [number, number]): number[] | undefined {
  return targets?.map(t => applyMagicSwapTarget(t, magicSwap)!);
}

// ── 機械狼 mech_wolf ──────────────────────────────────────────────────────────
export type MechWolfSkill = 'check_camp' | 'check_exact' | 'poison' | 'gun' | 'protect' | 'pierce_kill' | 'none';

/** 機械狼學到某身分後獲得的技能。 */
export function getMechWolfSkillForRole(roleId: string | undefined): MechWolfSkill {
  if (!roleId) return 'none';
  if (roleId === 'seer') return 'check_camp';
  if (roleId === 'medium') return 'check_exact';
  if (roleId === 'witch') return 'poison';
  if (roleId === 'hunter') return 'gun';
  if (roleId === 'guard') return 'protect';
  // 隱狼自己沒有刀，機械狼學到隱狼也沒有技能
  if (roleId === 'hidden_wolf') return 'none';
  if (ROLES.find(r => r.id === roleId)?.team === 'wolf') return 'pierce_kill';
  return 'none';
}

/**
 * 石像鬼、靈狼、通靈師等「具體身分查驗」看到某玩家時應顯示的角色：
 * 目標是機械狼且其學習已生效 → 所學身分；否則原樣顯示。
 */
export function getExactCheckDisplayedRole(
  target: number | undefined,
  actualRole: string | undefined,
  nightHistory: NightRecord[],
  currentNight: number,
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]>,
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
): string | undefined {
  if (target === undefined) return actualRole;
  const targetRole = actualRole ?? getActiveRoleAtPhaseStart(target, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers);
  if (targetRole !== 'mech_wolf') return actualRole;
  return getMechWolfDisguisedRole(getMechWolfState(nightHistory, currentNight));
}

export interface MechWolfState {
  learnTarget?: number;
  learnedRole?: string;
  learnNight?: number;
  /** 已生效的學習身分（學習當晚之後的夜晚才有） */
  activeRole?: string;
  skill: MechWolfSkill;
  pierceUsed: boolean;
  poisonUsed: boolean;
  /** 前一晚機械守衛守護的目標（不可連續守同一人） */
  lastProtectTarget?: number;
}

/** 依已結束的夜晚紀錄推算機械狼目前的學習狀態（不含正在進行的這一晚）。 */
export function getMechWolfState(nightHistory: NightRecord[], currentNight: number): MechWolfState {
  const state: MechWolfState = { skill: 'none', pierceUsed: false, poisonUsed: false };
  const pastNights = nightHistory
    .filter(night => night.nightNumber < currentNight)
    .sort((a, b) => a.nightNumber - b.nightNumber);
  for (const night of pastNights) {
    for (const action of night.actions) {
      if (action.roleId !== 'mech_wolf') continue;
      if (state.learnNight === undefined && action.mechWolfLearnTarget !== undefined) {
        state.learnTarget = action.mechWolfLearnTarget;
        state.learnedRole = action.mechWolfLearnRole ?? 'villager';
        state.learnNight = night.nightNumber;
      }
      if (action.mechWolfKillTarget !== undefined) state.pierceUsed = true;
      if (action.mechWolfPoisonTarget !== undefined) state.poisonUsed = true;
    }
  }
  if (state.learnNight !== undefined && state.learnNight < currentNight) {
    state.activeRole = state.learnedRole;
    state.skill = getMechWolfSkillForRole(state.learnedRole);
  }
  const previousNight = pastNights.find(night => night.nightNumber === currentNight - 1);
  state.lastProtectTarget = previousNight?.actions.find(action => action.roleId === 'mech_wolf')?.mechWolfProtectTarget;
  return state;
}

/** 通靈師（具體身分查驗）查到機械狼時應顯示的身分：未學習顯示機械狼，學習生效後顯示所學身分。 */
export function getMechWolfDisguisedRole(state: MechWolfState): string {
  return state.activeRole ?? 'mech_wolf';
}

/** 顯示用名稱：機械狼（學到的角色）；尚未學習或學習未生效則只顯示「機械狼」。 */
export function getMechWolfLabel(activeRoleId: string | undefined): string {
  const name = activeRoleId ? ROLES.find(r => r.id === activeRoleId)?.name : undefined;
  return name ? `機械狼（${name}）` : '機械狼';
}

/**
 * 預言家、訓熊師等「陣營查驗」看到機械狼時的陣營：
 * 未學習（或學習尚未生效）＝狼人陣營；學習生效後＝所學身分的陣營（學獵人 → 好人，學狼 → 狼人）。
 * 回傳 玩家號碼 → 是否顯示為狼；沒有機械狼或尚未生效時為空物件。
 */
export function getMechWolfCampCheckOverrides(
  nightHistory: NightRecord[],
  currentNight: number,
  roleMembersMap: Record<string, number[]>,
): Record<number, boolean> {
  const members = roleMembersMap['mech_wolf'] ?? [];
  const state = getMechWolfState(nightHistory, currentNight);
  if (members.length === 0 || !state.activeRole) return {};
  const learnedIsWolf = state.activeRole === 'wild_child' || ROLES.find(r => r.id === state.activeRole)?.team === 'wolf';
  return Object.fromEntries(members.map(player => [player, learnedIsWolf]));
}

/** 機械狼是否在本組夜晚行動中具有「死亡時帶人」的槍（學到獵人且已生效）。 */
export function mechWolfHasGun(actions: NightAction[]): boolean {
  return actions.some(action => action.roleId === 'mech_wolf' && getMechWolfSkillForRole(action.mechWolfActiveRole) === 'gun');
}

/** 全程不能刀的狼人角色（目前只有隱狼）。不加入狼刀，也不阻擋官方石像鬼等「其他狼死光才接手」的角色接手。 */
export const NEVER_KILL_WOLF_IDS = new Set(['hidden_wolf']);

/** 完全不能自爆（白天一般自爆與警上自爆都禁止）：隱狼、機械狼、假面、夢魘、狼兄、狼弟、狼美人、惡靈騎士、黑狼王。 */
export const NEVER_SELF_DESTRUCT_ROLE_IDS = new Set(['hidden_wolf', 'mech_wolf', 'mask', 'nightmare', 'wolf_elder', 'wolf_younger', 'wolf_beauty', 'evil_knight', 'black_wolf_king']);

/** 該角色現在能不能自爆。警上自爆另須是狼人陣營（老流氓不能警上自爆）。 */
export function canRoleSelfDestruct(
  roleId: string | undefined,
  options?: { bigGrayWolfCanSelfDestruct?: boolean },
): boolean {
  if (!roleId) return false;
  if (NEVER_SELF_DESTRUCT_ROLE_IDS.has(roleId)) return false;
  if (roleId === 'big_gray_wolf' && options?.bigGrayWolfCanSelfDestruct === false) return false;
  if (roleId === 'old_rogue') return true;
  return ROLES.find(r => r.id === roleId)?.team === 'wolf';
}

// ── 夢魘 nightmare ──────────────────────────────────────────────────────────
/** 當晚夢魘的恐懼目標（不套用魔術師交換：夢魘在盜賊之後、魔術師之前行動，一定先於魔術師） */
export function getNightmareTarget(
  actions: NightAction[],
): number | undefined {
  return actions.find(a => a.roleId === 'nightmare')?.nightmareTarget;
}

/** 上一晚（已結束夜晚）的夢魘目標：不可連續兩晚恐懼同一人 */
export function getPreviousNightmareTarget(
  nightHistory: NightRecord[],
  currentNight: number,
): number | undefined {
  const previous = [...nightHistory].reverse().find(record => record.nightNumber < currentNight);
  return getNightmareTarget(previous?.actions ?? []);
}

function isWolfTeamRoleId(roleId: string | undefined): boolean {
  if (!roleId) return false;
  return ROLES.find(r => r.id === roleId)?.team === 'wolf';
}

/** 該玩家是否被夢魘恐懼（不套用魔術師交換：恐懼目標是原始值） */
export function isPlayerFearedByNightmare(
  actions: NightAction[],
  player: number,
): boolean {
  return getNightmareTarget(actions) === player;
}

/** 該行動的執行者是否被夢魘恐懼（以行動 members 判斷；members 為空時不算被恐懼） */
export function isNightmareFearedAction(
  action: NightAction,
  actions: NightAction[],
): boolean {
  const target = getNightmareTarget(actions);
  return target !== undefined && action.members.includes(target);
}

/**
 * 夢魘恐懼到狼隊的狼 → 當晚狼人沒有刀人權力，集體狼刀空刀（女巫看不到集體刀口）。
 * 恐懼只取消集體狼刀：有額外技能的狼自己的刀不受影響（狼弟覺醒刀、機械狼穿盾刀、
 * 大灰狼追刀、天狗刀、靈狼刀、火狼代刀等，結算時照常可用；Leo 2026-12-10 最終版）。
 * 大灰狼首夜與小狼相認，算狼隊的狼：恐到大狼一樣讓集體刀空刀，追刀仍可用。
 */
export function isNightmareCancelingWolfKnife(
  actions: NightAction[],
  gameMode: GameMode = 'single',
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
): boolean {
  const target = getNightmareTarget(actions);
  if (target === undefined) return false;
  const roleId = getActiveRoleAtPhaseStart(
    target, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers,
  );
  return isWolfTeamRoleId(roleId) || roleId === 'wild_child';
}

// ── 狼兄 wolf_elder / 狼弟 wolf_younger ─────────────────────────────────────
/** 狼兄是否仍存活（狼弟以此判斷是否覺醒） */
export function isWolfElderAlive(
  roleMembersMap: Record<string, number[]> = {},
  deadPlayers: number[] = [],
): boolean {
  return (roleMembersMap['wolf_elder'] ?? []).some(player => !deadPlayers.includes(player));
}

/** 狼弟是否已度過覺醒夜（覺醒當晚用過刀或空過之後即入隊）。
 *  只有標記為覺醒夜的行動才算：狼兄在世時每晚的身分確認步驟也會被記錄，
 *  若把那些算進去，覺醒夜永遠不會出現。 */
export function hasWolfYoungerActed(nightHistory: NightRecord[]): boolean {
  return nightHistory.some(record =>
    record.actions.some(action => action.roleId === 'wolf_younger' && action.wolfYoungerAwakeningNight === true),
  );
}

/** 覺醒刀（整局一次）是否已使用 */
export function isWolfYoungerKnifeUsed(nightHistory: NightRecord[]): boolean {
  return nightHistory.some(record =>
    record.actions.some(action => action.roleId === 'wolf_younger' && action.wolfYoungerKillTarget !== undefined),
  );
}

/** 覺醒刀夜：狼兄已出局、狼弟還活著、覺醒刀未用過、且狼弟尚未度過覺醒夜。
 *  覺醒是「出局後的下一晚」（N+1，Leo 2026-12-10）：狼兄第一晚死 → 第二晚覺醒；
 *  白天放逐死的亦同，出局後的下一晚覺醒。狼兄出局的當晚不算；狼弟若與狼兄同晚出局也沒有覺醒刀。 */
export function isWolfYoungerSoloKnifeNight(
  nightHistory: NightRecord[],
  roleMembersMap: Record<string, number[]> = {},
  deadPlayers: number[] = [],
): boolean {
  if (isWolfElderAlive(roleMembersMap, deadPlayers)) return false;
  if (!(roleMembersMap['wolf_younger'] ?? []).some(player => !deadPlayers.includes(player))) return false;
  if (isWolfYoungerKnifeUsed(nightHistory)) return false;
  return !hasWolfYoungerActed(nightHistory);
}

/** 狼弟是否已加入狼隊集體刀（覺醒之後的夜晚） */
export function isWolfYoungerJoinedWolf(
  nightHistory: NightRecord[],
  roleMembersMap: Record<string, number[]> = {},
  deadPlayers: number[] = [],
): boolean {
  if (isWolfElderAlive(roleMembersMap, deadPlayers)) return false;
  return isWolfYoungerKnifeUsed(nightHistory) || hasWolfYoungerActed(nightHistory);
}

/** 陣營查驗（預言家、訓熊師、天秤）：狼兄還在時，狼弟顯示好人（金水） */
export function getWolfYoungerCampCheckOverrides(
  roleMembersMap: Record<string, number[]> = {},
  deadPlayers: number[] = [],
): Record<number, boolean> {
  if (!isWolfElderAlive(roleMembersMap, deadPlayers)) return {};
  return Object.fromEntries(
    (roleMembersMap['wolf_younger'] ?? []).map(player => [player, false]),
  );
}

/** 預言家、訓熊師等「陣營查驗」：隱狼顯示好人；野孩子顯示狼人。 */
export function isRoleWolfForCampCheck(roleId: string | undefined): boolean {
  if (!roleId) return false;
  if (NEVER_KILL_WOLF_IDS.has(roleId)) return false;
  if (roleId === 'wild_child') return true;
  return ROLES.find(r => r.id === roleId)?.team === 'wolf';
}

function isNeverKillWolfRole(roleId: string | undefined): boolean {
  return roleId !== undefined && NEVER_KILL_WOLF_IDS.has(roleId);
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
    isWolf: ROLES.find(r => r.id === lowerRoleId)?.team === 'wolf' || lowerRoleId === 'wild_child',
  };
}

export function getGravediggerSingleInfo(
  lastDayExileInfo: { player: number; upperWasAlive: boolean } | null,
  lastDayExiledRoleId: string | null,
  roleMembersMap: Record<string, number[]> = {},
): { player: number; isWolf: boolean } | null {
  if (!lastDayExileInfo) return null;
  const player = lastDayExileInfo.player;
  const roleId = lastDayExiledRoleId ?? findSingleRoleForPlayer(player, roleMembersMap);
  if (!roleId) return { player, isWolf: false };
  return {
    player,
    isWolf: ROLES.find(r => r.id === roleId)?.team === 'wolf' || roleId === 'wild_child',
  };
}

export function isWitchHunterSelfTarget(members: number[], target: number | undefined): boolean {
  return target !== undefined && members.includes(target);
}

export function sanitizeWitchHunterAction(
  action: NightAction,
  currentNight: number = 1,
  witchHunterFromNight2: boolean = false,
): NightAction {
  if (action.roleId !== 'witch_hunter') return action;
  const blockedByNight1 = witchHunterFromNight2 && currentNight <= 1;
  if (!blockedByNight1 && !isWitchHunterSelfTarget(action.members, action.witchHunterTarget)) {
    return action;
  }
  const { witchHunterTarget: _, ...rest } = action;
  return rest;
}

export function getMagicianSwappedPlayers(
  nightHistory: NightRecord[],
  currentNight?: number,
): number[] {
  return uniqueNums(
    nightHistory
      .filter(record => currentNight === undefined || record.nightNumber < currentNight)
      .filter(record => !areSwapRolesCancelled(record.actions))
      .flatMap(record =>
        record.actions
          .filter(action => action.roleId === 'magician' && action.magicianSwap?.length === 2)
          .flatMap(action => action.magicianSwap!),
      ),
  );
}

export function sanitizeMagicianAction(
  action: NightAction,
  nightHistory: NightRecord[] = [],
  magicianSwapOncePerPlayer: boolean = true,
  currentNight?: number,
): NightAction {
  if (action.roleId !== 'magician' || !magicianSwapOncePerPlayer || !action.magicianSwap) {
    return action;
  }
  const swappedSet = new Set(getMagicianSwappedPlayers(nightHistory, currentNight));
  if (!action.magicianSwap.some(player => swappedSet.has(player))) {
    return action;
  }
  const { magicianSwap: _, ...rest } = action;
  return rest;
}

/** 詭術師：交換用到之前已換過的號碼 → 移除交換（視為空過） */
export function sanitizeTricksterAction(
  action: NightAction,
  nightHistory: NightRecord[] = [],
  currentNight?: number,
): NightAction {
  if (action.roleId !== 'trickster' || !action.tricksterSwap) return action;
  const swappedSet = new Set(getTricksterSwappedPlayers(nightHistory, currentNight));
  if (!action.tricksterSwap.some(player => swappedSet.has(player))) return action;
  const { tricksterSwap: _removed, ...rest } = action;
  return rest;
}

/** 假面前一晚的查驗／面具對象（「連續兩晚」只看緊鄰的上一晚）。 */
export function getMaskPreviousTargets(
  nightHistory: NightRecord[] = [],
  currentNight?: number,
): { checkTarget?: number; maskTarget?: number } {
  const previous = [...nightHistory]
    .reverse()
    .find(record => currentNight === undefined ? true : record.nightNumber === currentNight - 1);
  const action = previous?.actions.find(a => a.roleId === 'mask');
  return { checkTarget: action?.maskCheckTarget, maskTarget: action?.maskTarget };
}

/** 假面：連續兩晚查驗同一人、或連續兩晚給同一人面具 → 該項視為空過。面具可以給自己。 */
/** 狼美人不能連續兩晚魅惑同一人：與上一晚相同就把本次魅惑清掉。 */
export function sanitizeWolfBeautyAction(
  action: NightAction,
  nightHistory: NightRecord[] = [],
  currentNight?: number,
): NightAction {
  if (action.roleId !== 'wolf_beauty' || action.wolfBeautyTarget === undefined) return action;
  if (currentNight === undefined) return action;
  if (action.wolfBeautyTarget === getLastWolfBeautyCharmTarget(nightHistory, currentNight)) {
    const { wolfBeautyTarget: _t, ...rest } = action;
    return rest;
  }
  return action;
}

export function sanitizeMaskAction(
  action: NightAction,
  nightHistory: NightRecord[] = [],
  currentNight?: number,
): NightAction {
  if (action.roleId !== 'mask') return action;
  const previous = getMaskPreviousTargets(nightHistory, currentNight);
  let result = action;
  if (result.maskCheckTarget !== undefined && result.maskCheckTarget === previous.checkTarget) {
    const { maskCheckTarget: _t, maskCheckInPool: _p, ...rest } = result;
    result = rest;
  }
  if (result.maskTarget !== undefined && result.maskTarget === previous.maskTarget) {
    const { maskTarget: _m, ...rest } = result;
    result = rest;
  }
  return result;
}

// ── 舞池（舞者 dancer）與假面 mask ───────────────────────────────────────────
export type DanceFloorCamp = 'wolf' | 'good';

/** 本晚舞池成員：舞者行動裡 3 名不重複玩家（舞者實作寫入 dancerTargets）；沒有舞者或沒跳舞則為空。 */
export function getDanceFloor(actions: NightAction[]): number[] {
  const targets = actions.find(a => a.roleId === 'dancer')?.dancerTargets;
  return targets && targets.length === 3 && new Set(targets).size === 3 ? [...targets] : [];
}

/** 本晚戴上面具的玩家（假面當晚的 maskTarget）。 */
export function getMaskedPlayer(actions: NightAction[]): number | undefined {
  return actions.find(a => a.roleId === 'mask')?.maskTarget;
}

/**
 * 舞池陣營判定（掛勾）：輸入舞池成員，回傳每人在舞池裡的陣營。
 * 以當晚開頭的活躍身分 `team` 為準（狼人陣營＝wolf，其餘＝good）；
 * 戴面具且在舞池的玩家陣營翻轉。面具不在舞池就沒有效果。
 */
export function getDanceFloorCamps(
  danceFloor: number[],
  getRoleId: (player: number) => string | undefined,
  maskedPlayer?: number,
): Record<number, DanceFloorCamp> {
  const camps: Record<number, DanceFloorCamp> = {};
  for (const player of danceFloor) {
    const base: DanceFloorCamp = ROLES.find(r => r.id === getRoleId(player))?.team === 'wolf' ? 'wolf' : 'good';
    camps[player] = player === maskedPlayer ? (base === 'wolf' ? 'good' : 'wolf') : base;
  }
  return camps;
}

/** 舞池死亡名單：陣營不同時人數較少的陣營全部死亡；同陣營或人數相同則無人死。受攝夢人保護的人仍計入陣營人數，本人稍後才因攝夢免疫而不死。 */
export function resolveDanceFloorDeaths(
  danceFloor: number[],
  getRoleId: (player: number) => string | undefined,
  maskedPlayer?: number,
): number[] {
  if (danceFloor.length === 0) return [];
  const camps = getDanceFloorCamps(danceFloor, getRoleId, maskedPlayer);
  const wolves = danceFloor.filter(p => camps[p] === 'wolf');
  const goods = danceFloor.filter(p => camps[p] === 'good');
  if (wolves.length === 0 || goods.length === 0 || wolves.length === goods.length) return [];
  return wolves.length < goods.length ? wolves : goods;
}

export function isDreamwalkerSelfTarget(members: number[], target: number | undefined): boolean {
  return target !== undefined && members.includes(target);
}

export function sanitizeDreamwalkerAction(action: NightAction): NightAction {
  if (action.roleId !== 'dreamwalker' || !isDreamwalkerSelfTarget(action.members, action.dreamwalkerTarget)) {
    return action;
  }
  const { dreamwalkerTarget: _, ...rest } = action;
  return rest;
}

/**
 * 舞者本人也在舞池的那一晚，舞池三人免疫「狼刀」（只擋狼刀：天狗刀、薩滿刀、靈狼刀、火狼刀、
 * 機械穿盾刀、大灰狼追刀都不被擋；也不擋舞池陣營判定造成的死亡）。
 */
export function isDanceWolfKnifeImmune(
  player: number,
  danceFloor: number[],
  getRoleId: (player: number) => string | undefined,
): boolean {
  return danceFloor.includes(player) && danceFloor.some(member => getRoleId(member) === 'dancer');
}

export function sanitizeBloodMoonSealedAction(
  action: NightAction,
  isBloodMoonSealed: boolean = false,
): NightAction {
  if (!isBloodMoonSealed) return action;
  const roleDef = ROLES.find(r => r.id === action.roleId);
  if (roleDef?.category !== 'god') return action;
  const sanitized: NightAction = {
    roleId: action.roleId,
    members: [...action.members],
  };
  if (action.invalidatedByFireWolf) sanitized.invalidatedByFireWolf = true;
  if (action.invalidatedPlayers) sanitized.invalidatedPlayers = [...action.invalidatedPlayers];
  // 黑市商人被血月封印只封印商人自己送禮物；幸運兒的技能是幸運兒的，不受影響
  if (action.roleId === 'black_market') {
    if (action.luckyCheckTarget !== undefined) sanitized.luckyCheckTarget = action.luckyCheckTarget;
    if (action.luckyCheckResult !== undefined) sanitized.luckyCheckResult = action.luckyCheckResult;
    if (action.luckyPoisonTarget !== undefined) sanitized.luckyPoisonTarget = action.luckyPoisonTarget;
  }
  return sanitized;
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
  const knownMembers = roleMembersMap[roleId] ?? [];
  const forcedLowerRoles = new Set(['shapeshifter', 'sharpshooter']);
  const forcedUpperRoles = new Set(['thief']);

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
    if (forcedLowerRoles.has(roleId)) return upperIsDead;
    if (forcedUpperRoles.has(roleId)) return !upperIsDead;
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
  if (deadPlayers.includes(player)) return false;
  const cards = playerCardMap[player] ?? {};
  if (gameMode === 'single') {
    return cards.upper === undefined || cards.upper === roleId;
  }

  const upperIsDead = upperDeadPlayers.includes(player);
  if (roleId === 'shapeshifter' || roleId === 'sharpshooter') {
    return cards.lower === undefined || cards.lower === roleId;
  }
  if (roleId === 'thief') {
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
  gargoyleMode: GargoyleRuleMode = 'ambush',
  wolfYoungerJoined: boolean = false,   // ← 新增：狼弟覺醒後才加入狼刀
): number[] {
  const wolfRoleIds = new Set(ROLES.filter(role => role.team === 'wolf').map(role => role.id));
  const wolfPlayers = new Set<number>();

  // 單獨行動、其他能刀的狼人全部出局後才加入狼刀的角色：官方石像鬼、機械狼、大灰狼、假面
  const soloWolfIds = new Set<string>(['mech_wolf', 'big_gray_wolf', 'mask', ...(gargoyleMode === 'official' ? ['gargoyle'] : [])]);

  if (gameMode === 'single') {
    const hasLivingNonSoloWolf = Object.entries(roleMembersMap).some(([roleId, members]) =>
      wolfRoleIds.has(roleId) &&
      !soloWolfIds.has(roleId) &&
      !isNeverKillWolfRole(roleId) &&
      (members ?? []).some(player => !deadPlayers.includes(player)),
    );
    for (const [roleId, members] of Object.entries(roleMembersMap)) {
      // 狼弟：狼兄在世或尚未覺醒時，不參加狼隊集體刀
      if (roleId === 'wolf_younger' && !wolfYoungerJoined) continue;
      if (!wolfRoleIds.has(roleId) && roleId !== 'wild_child') continue;
      if (isNeverKillWolfRole(roleId)) continue;
      if (hasLivingNonSoloWolf && soloWolfIds.has(roleId)) continue;
      for (const player of members ?? []) {
        if (!deadPlayers.includes(player)) wolfPlayers.add(player);
      }
    }
    return [...wolfPlayers];
  }

  // 雙身分：下牌狼卡只有在上牌已死時才參與狼刀（Leo 2026-12-10 確認：
  // 上牌還活著時，下牌是狼的玩家不能參與狼刀）。上牌檢查與此對稱。
  // 例外：變形怪是強制下牌，角色說明明文「無論上牌是否存活，每晚仍與狼人
  // 一同睜眼並參與刀人決策」，所以下牌變形怪不受此限。
  const lowerIsActive = (player: number, cards: { upper?: string; lower?: string }): boolean =>
    upperDeadPlayers.includes(player) || cards.lower === 'shapeshifter';
  const hasLivingNonSoloWolf = Object.entries(playerCardMap).some(([playerStr, cards]) => {
    const player = Number(playerStr);
    if (deadPlayers.includes(player)) return false;
    const upperNonSoloWolf = cards.upper !== undefined &&
      !upperDeadPlayers.includes(player) &&
      wolfRoleIds.has(cards.upper) &&
      !soloWolfIds.has(cards.upper) &&
      !isNeverKillWolfRole(cards.upper);
    const lowerNonSoloWolf = cards.lower !== undefined &&
      lowerIsActive(player, cards) &&
      wolfRoleIds.has(cards.lower) &&
      !soloWolfIds.has(cards.lower) &&
      !isNeverKillWolfRole(cards.lower);
    return upperNonSoloWolf || lowerNonSoloWolf;
  });

  for (const [playerStr, cards] of Object.entries(playerCardMap)) {
    const player = Number(playerStr);
    if (deadPlayers.includes(player)) continue;
    const upperWolf = cards.upper !== undefined &&
      !upperDeadPlayers.includes(player) &&
      (wolfRoleIds.has(cards.upper) || cards.upper === 'wild_child') &&
      !isNeverKillWolfRole(cards.upper) &&
      (!hasLivingNonSoloWolf || !soloWolfIds.has(cards.upper));
    const lowerWolf = cards.lower !== undefined &&
      lowerIsActive(player, cards) &&
      (wolfRoleIds.has(cards.lower) || cards.lower === 'wild_child') &&
      !isNeverKillWolfRole(cards.lower) &&
      (!hasLivingNonSoloWolf || !soloWolfIds.has(cards.lower));
    if (upperWolf || lowerWolf) {
      wolfPlayers.add(player);
    }
  }
  return [...wolfPlayers];
}

// ── 狼美人 wolf_beauty ──────────────────────────────────────────────────────
export const WOLF_BEAUTY_MARTYR_CAUSE = '狼美人殉情';

/** 最近一次魅惑目標（以「最後一筆含 wolf_beauty 行動」的紀錄為準）。 */
export function getWolfBeautyCharmTarget(actions: NightAction[]): number | undefined {
  let last: number | undefined;
  for (const action of actions) {
    if (action.roleId === 'wolf_beauty' && action.wolfBeautyTarget !== undefined) {
      last = action.wolfBeautyTarget;
    }
  }
  return last;
}

/** 上一晚（currentNight 之前最近一晚）的魅惑目標：不可連續兩晚魅惑同一人。 */
export function getLastWolfBeautyCharmTarget(
  nightHistory: NightRecord[],
  currentNight: number,
): number | undefined {
  const previous = [...nightHistory]
    .sort((a, b) => a.nightNumber - b.nightNumber)
    .filter(record => record.nightNumber < currentNight)
    .at(-1);
  return getWolfBeautyCharmTarget(previous?.actions ?? []);
}

/** 目前活躍牌為狼美人的玩家（單／雙身分通用）。 */
export function getActiveWolfBeautyPlayers(
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  deadPlayers: number[] = [],
): number[] {
  if (gameMode !== 'dual') {
    return (roleMembersMap['wolf_beauty'] ?? []).filter(player => !deadPlayers.includes(player));
  }
  return Object.entries(playerCardMap).flatMap(([playerText, cards]) => {
    const player = Number(playerText);
    if (deadPlayers.includes(player)) return [];
    const activeRole = upperDeadPlayers.includes(player) ? cards.lower : cards.upper;
    return activeRole === 'wolf_beauty' ? [player] : [];
  });
}

// ── 惡靈騎士 evil_knight ────────────────────────────────────────────────────
export const EVIL_KNIGHT_REFLECT_CAUSE = '惡靈騎士反傷';
export const KNIGHT_DUEL_CAUSE = '騎士決鬥';

/** 目前活躍牌為惡靈騎士的玩家（單／雙身分通用）。 */
export function getEvilKnightPlayers(
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  deadPlayers: number[] = [],
): number[] {
  if (gameMode !== 'dual') {
    return (roleMembersMap['evil_knight'] ?? []).filter(player => !deadPlayers.includes(player));
  }
  return Object.entries(playerCardMap).flatMap(([playerText, cards]) => {
    const player = Number(playerText);
    if (deadPlayers.includes(player)) return [];
    const activeRole = upperDeadPlayers.includes(player) ? cards.lower : cards.upper;
    return activeRole === 'evil_knight' ? [player] : [];
  });
}

/** 夜槍可選規則②：關閉時，夜間的獵人槍／幸運兒獵槍打不死惡靈騎士。 */
export function isEvilKnightNightGunBlocked(
  target: number | undefined,
  evilKnightPlayers: number[],
  nightGunLethal: boolean,
): boolean {
  return !nightGunLethal && target !== undefined && evilKnightPlayers.includes(target);
}

/** 死因是否為騎士決鬥（用於排除殉情）。 */
export function isKnightDuelCause(cause: string | undefined): boolean {
  return cause !== undefined && cause.includes(KNIGHT_DUEL_CAUSE);
}

// ── 共用特殊結算：反傷 ＋ 殉情 ──────────────────────────────────────────────
export interface SpecialDeathContext {
  gameMode: GameMode;
  roleMembersMap: Record<string, number[]>;
  playerCardMap: Record<number, { upper?: string; lower?: string }>;
  upperDeadPlayers: number[];
  /** 同一輪內已判定「上牌死亡」的玩家（雙身分同晚兩牌皆死用） */
  pendingUpperDeaths?: number[];
  prevDreamwalkerTarget?: number;
  fireWolfBurnRecords?: FireWolfBurnRecord[];
  /** 狼美人被騎士決鬥出局 → 魅惑不生效 */
  ignoreWolfBeautyMartyr?: boolean;
  /** 只有夜晚死訊才結算反傷（預設 true） */
  allowEvilKnightReflect?: boolean;
  /** 死亡發生的時段：白天時攝夢／科學怪人的夜間免疫不擋殉情（預設視為夜晚）。 */
  timing?: DeathTiming;
}

/** 被動免疫（非連續攝夢、科學怪人）：反傷與殉情都不穿透。 */
function isPassivelyImmuneTarget(
  player: number,
  actions: NightAction[],
  ctx: SpecialDeathContext,
): boolean {
  const dreamwalkerTarget = getEffectiveDreamwalkerTarget(actions);
  const consecutiveDreamwalk =
    dreamwalkerTarget !== undefined &&
    ctx.prevDreamwalkerTarget !== undefined &&
    dreamwalkerTarget === ctx.prevDreamwalkerTarget;
  if (dreamwalkerTarget === player && !consecutiveDreamwalk) return true;
  return getActiveRoleAtPhaseStart(
    player,
    ctx.gameMode,
    ctx.roleMembersMap,
    ctx.playerCardMap,
    ctx.upperDeadPlayers,
    ctx.fireWolfBurnRecords ?? [],
  ) === 'frankenstein';
}

/**
 * 狼美人的某張牌是否「完全出局」。
 * 單身分＝死亡即出局；
 * 雙身分＝死亡當晚的活躍牌就是狼美人即觸發（Leo 2026-12-10 確認：上牌死了才能玩
 * 下牌，所以「下牌先死、上牌後死再觸發第二次殉情」的情況不成立；也不要求兩張牌都死）。
 * 上牌是狼美人、上牌死 → 觸發；下牌是狼美人、上牌已死、下牌死 → 觸發；
 * 下牌是狼美人、上牌還沒死 → 下牌還沒開始玩，不觸發。
 */
export function wolfBeautyCardIsOut(
  player: number,
  deaths: Set<number>,
  ctx: SpecialDeathContext,
): boolean {
  if (!deaths.has(player)) return false;
  const cards = ctx.playerCardMap[player];
  if (ctx.gameMode === 'dual' && cards !== undefined) {
    const upperDead =
      ctx.upperDeadPlayers.includes(player) ||
      (ctx.pendingUpperDeaths ?? []).includes(player);
    const activeRole = upperDead ? cards.lower : cards.upper;
    return activeRole === 'wolf_beauty';
  }
  return (
    getActiveRoleAtPhaseStart(
      player,
      ctx.gameMode,
      ctx.roleMembersMap,
      ctx.playerCardMap,
      ctx.upperDeadPlayers,
      ctx.fireWolfBurnRecords ?? [],
    ) === 'wolf_beauty'
  );
}

/** 本輪是否有狼美人完全出局。 */
export function isWolfBeautyOutInDeaths(
  deaths: Set<number>,
  ctx: SpecialDeathContext,
): boolean {
  if (ctx.gameMode !== 'dual') {
    const members = getActiveWolfBeautyPlayers(
      ctx.gameMode,
      ctx.roleMembersMap,
      ctx.playerCardMap,
      ctx.upperDeadPlayers,
      [],
    );
    return members.some(player => wolfBeautyCardIsOut(player, deaths, ctx));
  }
  return Object.entries(ctx.playerCardMap).some(([playerText, cards]) => {
    const player = Number(playerText);
    if (cards?.upper !== 'wolf_beauty' && cards?.lower !== 'wolf_beauty') return false;
    return wolfBeautyCardIsOut(player, deaths, ctx);
  });
}

/**
 * 惡靈騎士反傷 ＋ 狼美人殉情的【共用】結算函式。
 * - `deaths` 為可變集合，會就地加入新死亡，並回傳本次新增的玩家。
 * - 守衛的盾、女巫解藥都擋不住；但攝夢（非連續）與科學怪人仍免疫。
 * - `computeNightDeaths`（夜晚）與 `resolveAutomaticDeathRounds`（天亮公布）皆呼叫此函式。
 */
export function computeSpecialDeathAdditions(
  deaths: Set<number>,
  actions: NightAction[],
  ctx: SpecialDeathContext,
): number[] {
  const added: number[] = [];

  // 攝夢／科學怪人免疫只在夜間有效；白天殉情不被它們擋住。
  const nightTiming = ctx.timing !== 'day';
  if (ctx.allowEvilKnightReflect !== false) {
    for (const action of actions) {
      if (action.evilKnightReflected !== true) continue;
      const target = action.evilKnightReflectTarget;
      if (target === undefined || deaths.has(target)) continue;
      if (nightTiming && isPassivelyImmuneTarget(target, actions, ctx)) continue;
      deaths.add(target);
      added.push(target);
    }
  }

  if (ctx.ignoreWolfBeautyMartyr) return added;
  const charmTarget = getWolfBeautyCharmTarget(actions);
  if (charmTarget === undefined || deaths.has(charmTarget)) return added;
  if (nightTiming && isPassivelyImmuneTarget(charmTarget, actions, ctx)) return added;
  if (isWolfBeautyOutInDeaths(deaths, ctx)) {
    deaths.add(charmTarget);
    added.push(charmTarget);
  }
  return added;
}

/**
 * 該玩家是否「因狼美人殉情」而死。
 * 【重要】不使用任何 round index 條件：只要本次結算的死訊集合中同時有
 * 被魅惑者與已完全出局的狼美人，即成立（夜晚第一輪就成立）。
 */
export function isWolfBeautyMartyrDeath(
  player: number,
  rounds: number[][],
  actions: NightAction[],
  ctx: SpecialDeathContext,
): boolean {
  if (getWolfBeautyCharmTarget(actions) !== player) return false;
  if (ctx.ignoreWolfBeautyMartyr) return false;
  const deaths = new Set(rounds.flat());
  if (!deaths.has(player)) return false;
  return isWolfBeautyOutInDeaths(deaths, ctx);
}

export interface NightContextSnapshot {
  gameMode: GameMode;
  roleMembersMap: Record<string, number[]>;
  playerCardMap: Record<number, { upper?: string; lower?: string }>;
  upperDeadPlayers: number[];
  deadPlayers: number[];
  fireWolfBurnRecords: FireWolfBurnRecord[];
  gargoyleMode: GargoyleRuleMode;
  /** 惡靈騎士反傷不限次數（進階規則）：開啟時永遠不算消耗。 */
  evilKnightReflectUnlimited?: boolean;
}

/**
 * 反傷額度是否已消耗。
 * 【規則】反傷只要被標記發動就算消耗，即使觸發者被攝夢／科學怪人擋下也一樣
 * （Leo 2026-12-10 確認：被擋下視為已發動）。
 * 此函式由 nightHistory 重算，因此 NightScreen／DayScreen／resetNight 任何路徑都一致，
 * 不需要（也不應該）另加持久化 flag。
 */
export function isEvilKnightReflectConsumed(
  nightHistory: NightRecord[],
  currentNight: number,
  ctx: NightContextSnapshot,
  cupidLovers?: [number, number] | null,
): boolean {
  if (ctx.evilKnightReflectUnlimited) return false;
  const sorted = [...nightHistory].sort((a, b) => a.nightNumber - b.nightNumber);
  for (const record of sorted) {
    if (record.nightNumber >= currentNight) continue;
    if (record.actions.some(action => action.evilKnightReflected === true)) return true;
  }
  return false;
}

/** 是否有好人陣營玩家因狼美人殉情而死（供殉情屠邊判勝用）。 */
export function hasWolfBeautyMartyrGoodDeath(
  deathCauses: DeathCauseMap,
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): boolean {
  const martyrPlayers = Object.entries(deathCauses)
    .filter(([, cause]) => cause.includes(WOLF_BEAUTY_MARTYR_CAUSE))
    .map(([playerText]) => Number(playerText));
  if (martyrPlayers.length === 0) return false;
  return martyrPlayers.some(player => {
    const roleId = getActiveRoleAtPhaseStart(
      player,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    );
    return roleId !== undefined && ROLES.find(r => r.id === roleId)?.team !== 'wolf';
  });
}

/** 「最後一狼被放逐而殉情」可選規則關閉時，是否要把殉情造成的屠邊改判好人獲勝。 */
export function shouldIgnoreWolfBeautyMartyrEdgeWin(
  ruleEnabled: boolean,
  deathCauses: DeathCauseMap,
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): boolean {
  if (ruleEnabled) return false;
  return hasWolfBeautyMartyrGoodDeath(
    deathCauses,
    gameMode,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    fireWolfBurnRecords,
  );
}

/** endDay 用：狼美人是否被騎士決鬥出局（此種死因明文不觸發殉情）。 */
export function isWolfBeautyKilledByKnightDuel(
  deathCauses: DeathCauseMap,
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]>,
  playerCardMap: Record<number, { upper?: string; lower?: string }>,
  upperDeadPlayers: number[] = [],
): boolean {
  if (gameMode !== 'dual') {
    const members = getActiveWolfBeautyPlayers(gameMode, roleMembersMap, playerCardMap, upperDeadPlayers, []);
    if (members.length === 0) return false;
    return Object.entries(deathCauses).some(([playerText, cause]) =>
      isKnightDuelCause(cause) && members.includes(Number(playerText)),
    );
  }
  return Object.entries(deathCauses).some(([playerText, cause]) => {
    if (!isKnightDuelCause(cause)) return false;
    const player = Number(playerText);
    // 決鬥殺死的是當時的活躍牌：上牌存活就是上牌，上牌已死才是下牌。
    const activeRole = getActiveRoleAtPhaseStart(
      player,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      [],
    );
    return activeRole === 'wolf_beauty';
  });
}

export type NightDeathAbilityStatus = 'can_trigger' | 'poisoned' | 'sealed';

export type DeathTiming = 'night' | 'day';

export interface DeathSkillTrigger {
  player: number;
  /** 死亡時可開槍／帶人的角色（黑狼王比照獵人） */
  roleId: 'hunter' | 'wolf_king' | 'black_wolf_king';
  /** 機械狼學到獵人而發動的槍（流程沿用 wolf_king，畫面顯示「機械狼（獵人）」） */
  viaMechWolf?: boolean;
  /** 黑市商人送出的獵槍（幸運兒）發動的槍（流程沿用獵人，畫面顯示「幸運兒（獵槍）」） */
  viaBlackMarket?: boolean;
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
    originalRoleId = Object.entries(roleMembersMap)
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
  const currentDreamwalkerTarget = getEffectiveDreamwalkerTarget(actions);
  const isConsecutiveDreamwalk =
    currentDreamwalkerTarget !== undefined &&
    prevDreamwalkerTarget !== undefined &&
    currentDreamwalkerTarget === prevDreamwalkerTarget;
  if (currentDreamwalkerTarget === player && !isConsecutiveDreamwalk) return true;
  return getActiveRoleAtPhaseStart(
    player,
    gameMode,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    fireWolfBurnRecords,
  ) === 'frankenstein';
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
  evilKnightPlayers: number[] = [],
  evilKnightNightGunLethal: boolean = true,
): number | undefined {
  const effectiveTarget = timing === 'night'
    ? applyMagicSwapTarget(selectedTarget, getMagicSwap(actions))
    : selectedTarget;
  if (effectiveTarget === undefined) return undefined;
  // 可選規則②：夜間的獵人槍／幸運兒獵槍打不死惡靈騎士（預設仍可打死）
  if (timing === 'night' && isEvilKnightNightGunBlocked(effectiveTarget, evilKnightPlayers, evilKnightNightGunLethal)) {
    return undefined;
  }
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
  options?: { ignoreWolfBeautyMartyr?: boolean },
): number[][] {
  const seen = new Set([...deadPlayers, ...existingChainDeaths]);
  let firstRound = [...new Set(initialDeaths)].filter(player => !seen.has(player));
  // 反傷可以是整晚唯一的死訊（例如狼刀被擋下，只有反傷殺人）：首輪沒有直接死訊
  // 時，仍要從反傷標記展開第一輪，否則反傷死亡不會被公布。
  // 白天時段不適用（allowEvilKnightReflect 為 false，反傷不會被展開；殉情也需要
  // 狼美人已在死訊中，所以空集合不會展開任何死訊）。
  if (firstRound.length === 0) {
    const seed = new Set<number>();
    computeSpecialDeathAdditions(seed, actions, {
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      pendingUpperDeaths: [],
      prevDreamwalkerTarget,
      fireWolfBurnRecords,
      ignoreWolfBeautyMartyr: options?.ignoreWolfBeautyMartyr,
      allowEvilKnightReflect: timing === 'night',
      timing,
    });
    firstRound = [...seed].filter(player => !seen.has(player));
    if (firstRound.length === 0) return [];
  }

  const rounds: number[][] = [];
  let currentRound = firstRound;
  const dreamwalkerTarget = getEffectiveDreamwalkerTarget(actions);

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
      // 攝夢人因反傷死亡時，不連帶殺死他今晚保護的對象（Leo 2026-12-10 確認：
      // 攝夢人保護惡靈騎士 → 反傷先觸發、攝夢人先死，但保護那晚仍然生效）。
      // 只有反傷標記的攝夢人才適用；被狼刀／毒藥等其他原因殺死的攝夢人，
      // 連帶死亡照常（既有測試「dreamwalker dies at night and carries current
      // protected target」釘死的行為）。白天時段不適用（反傷只在夜晚結算）。
      const diedByReflect = timing === 'night' && actions.some(
        action => action.evilKnightReflected === true && action.evilKnightReflectTarget === player,
      );
      if (
        activeRole === 'dreamwalker' &&
        dreamwalkerTarget !== undefined &&
        !diedByReflect &&
        !seen.has(dreamwalkerTarget)
      ) {
        nextRound.add(dreamwalkerTarget);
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

    // 惡靈騎士反傷（僅夜晚）＋ 狼美人殉情：與 computeNightDeaths 共用同一結算。
    // 這使 DayScreen（computeNightDeaths(includeAutomaticEffects=false) → resolveAutomaticDeathRounds）
    // 與夜晚預覽路徑（computeNightDeaths(includeAutomaticEffects=true)）結果一致。
    const cumulative = new Set<number>([...seen, ...nextRound]);
    const additions = computeSpecialDeathAdditions(cumulative, actions, {
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      // 本鏈前面輪次已死的上牌：雙身分下牌是否已開始玩，以此判斷。
      pendingUpperDeaths: rounds.flat(),
      prevDreamwalkerTarget,
      fireWolfBurnRecords,
      ignoreWolfBeautyMartyr: options?.ignoreWolfBeautyMartyr,
      allowEvilKnightReflect: timing === 'night',
      timing,
    });
    additions.forEach(player => {
      if (!seen.has(player)) nextRound.add(player);
    });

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
): DeathCauseMap {
  const causes: DeathCauseMap = { ...firstRoundCauses };
  const dreamwalkerTarget = getEffectiveDreamwalkerTarget(actions);

  rounds.forEach((round, roundIndex) => {
    if (roundIndex === 0) {
      round.forEach(player => {
        if (!causes[player]) causes[player] = '技能造成死亡';
      });
      return;
    }
    const previousRound = rounds[roundIndex - 1] ?? [];
    for (const player of round) {
      const dreamwalkerDied = dreamwalkerTarget === player && previousRound.some(previousPlayer =>
        getActiveRoleAtPhaseStart(
          previousPlayer,
          gameMode,
          roleMembersMap,
          playerCardMap,
          upperDeadPlayers,
          fireWolfBurnRecords,
        ) === 'dreamwalker'
      );
      if (dreamwalkerDied) appendDeathCause(causes, player, '攝夢人連帶死亡');

      if (cupidLovers && gameMode !== 'dual') {
        const [first, second] = cupidLovers;
        const linkedDeath = (player === first && previousRound.includes(second)) ||
          (player === second && previousRound.includes(first));
        if (linkedDeath) appendDeathCause(causes, player, '戀人殉情');
      }
      const charmTarget = getWolfBeautyCharmTarget(actions);
      if (
        charmTarget === player &&
        previousRound.some(previousPlayer =>
          getActiveRoleAtPhaseStart(
            previousPlayer,
            gameMode,
            roleMembersMap,
            playerCardMap,
            upperDeadPlayers,
            fireWolfBurnRecords,
          ) === 'wolf_beauty'
        )
      ) {
        appendDeathCause(causes, player, WOLF_BEAUTY_MARTYR_CAUSE);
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

  for (const action of actions) {
    if ((action.roleId === 'werewolf' || action.roleId === 'wolf_king' || action.roleId === 'black_wolf_king') && isFortuneTellerLockTargetAllowed(actions, action.killTarget)) {
      addTarget(action.killTarget, '狼刀');
    }
    if (action.roleId === 'witch') addTarget(action.poisonTarget, '女巫毒藥');
    if (action.roleId === 'black_market' && action.luckyPoisonTarget !== undefined && firstRound.includes(action.luckyPoisonTarget)) {
      appendDeathCause(causes, action.luckyPoisonTarget, '幸運兒毒藥');
    }
    if (action.roleId === 'spirit_wolf') {
      if (isFortuneTellerLockTargetAllowed(actions, action.spiritWolfKillTarget)) addTarget(action.spiritWolfKillTarget, '靈狼刀');
      addTarget(action.spiritWolfPoisonTarget, '靈狼毒藥');
    }
    if (action.roleId === 'shaman' && action.shamanMode === 'knife') addTarget(action.shamanTarget, '薩滿刀');
    if (action.roleId === 'tengu') {
      action.tenguKillTargets?.filter(t => isFortuneTellerLockTargetAllowed(actions, t)).forEach(target => addTarget(target, '天狗刀'));
    }
    if (action.roleId === 'big_gray_wolf' && isFortuneTellerLockTargetAllowed(actions, action.bigGrayWolfKillTarget)) {
      addTarget(action.bigGrayWolfKillTarget, '大灰狼追刀');
    }
    if (action.roleId === 'fire_wolf' && isFortuneTellerLockTargetAllowed(actions, action.fireWolfKillTarget)) {
      addTarget(action.fireWolfKillTarget, '火狼刀');
    }
    if (action.roleId === 'wolf_younger' && isFortuneTellerLockTargetAllowed(actions, action.wolfYoungerKillTarget)) addTarget(action.wolfYoungerKillTarget, '狼弟覺醒刀（穿盾）');
    if (action.roleId === 'mech_wolf') {
      if (isFortuneTellerLockTargetAllowed(actions, action.mechWolfKillTarget)) {
        addTarget(action.mechWolfKillTarget, `${getMechWolfLabel(action.mechWolfActiveRole)}穿盾刀`);
      }
      addTarget(action.mechWolfPoisonTarget, `${getMechWolfLabel(action.mechWolfActiveRole)}毒藥`);
    }
    if (action.roleId === 'gargoyle' && isFortuneTellerLockTargetAllowed(actions, action.gargoyleTarget)) {
      addTarget(action.gargoyleTarget, '石像鬼偷襲');
    }
    // 反傷目標由 NightScreen 直接記錄「觸發者位置」，此處【不可】再套 magicSwap
    if (action.evilKnightReflected === true && action.evilKnightReflectTarget !== undefined) {
      if (firstRound.includes(action.evilKnightReflectTarget)) {
        appendDeathCause(causes, action.evilKnightReflectTarget, EVIL_KNIGHT_REFLECT_CAUSE);
      }
    }
    if (action.roleId === 'anubis') action.anubisTargets?.forEach(target => addTarget(target, '阿努比斯天秤'));
    if (action.roleId === 'sharpshooter' && action.sharpshooterDeclared) addTarget(action.sharpshooterTarget, '神射手擊殺');

    if (action.roleId === 'blind_swordsman') {
      if (action.blindSwordsmanTarget !== undefined) addTarget(action.blindSwordsmanTarget, '盲人武士擊殺');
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

  for (const action of actions) {
    if (action.roleId === 'black_market' && action.blackMarketTradeFailed === true && action.blackMarketTarget !== undefined) {
      action.members.forEach(player => {
        if (firstRound.includes(player)) appendDeathCause(causes, player, BLACK_MARKET_DEATH_CAUSE);
      });
    }
  }

  const rawWolfKillForCause = actions.find(action => action.roleId === 'werewolf' || action.roleId === 'wolf_king' || action.roleId === 'black_wolf_king')?.killTarget;
  const effectiveWolfKill = isFortuneTellerLockTargetAllowed(actions, rawWolfKillForCause)
    ? applyMagicSwapTarget(rawWolfKillForCause, magicSwap)
    : undefined;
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
  const mechWolfAction = actions.find(action => action.roleId === 'mech_wolf');
  // 被夢魘恐懼的機械狼：學到的守護當晚封印，死因文字不計入（Leo 2026-12-10）
  const effectiveMechProtect = mechWolfAction !== undefined && isNightmareFearedAction(mechWolfAction, actions)
    ? undefined
    : applyMagicSwapTarget(mechWolfAction?.mechWolfProtectTarget, magicSwap);
  if (
    effectiveWolfKill !== undefined &&
    effectiveWolfKill === effectiveMechProtect &&
    effectiveWolfKill === effectiveWitchSave &&
    firstRound.includes(effectiveWolfKill)
  ) {
    appendDeathCause(causes, effectiveWolfKill, `${getMechWolfLabel(mechWolfAction?.mechWolfActiveRole)}守護與解藥同時使用`);
  }
  const effectiveWitchPoison = applyMagicSwapTarget(
    actions.find(action => action.roleId === 'witch')?.poisonTarget,
    magicSwap,
  );
  if (
    mechWolfAction?.mechWolfReflectPoison &&
    effectiveMechProtect !== undefined &&
    effectiveWitchPoison === effectiveMechProtect
  ) {
    actions.find(action => action.roleId === 'witch')?.members.forEach(player => {
      if (firstRound.includes(player)) appendDeathCause(causes, player, `${getMechWolfLabel(mechWolfAction?.mechWolfActiveRole)}反彈毒藥`);
    });
  }
  // 舞池陣營判定造成的死亡（只標真正落在少數陣營的人）
  for (const player of resolveDanceFloorDeaths(
    getDanceFloor(actions),
    p => getActiveRoleAtPhaseStart(p, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers, fireWolfBurnRecords),
    getMaskedPlayer(actions),
  )) {
    if (firstRound.includes(player)) appendDeathCause(causes, player, '舞池陣營判定');
  }
  const luckyPoisonCauseTarget = actions.find(action => action.roleId === 'black_market')?.luckyPoisonTarget;
  const luckyPoisonCauseUser = actions.find(action => action.roleId === 'black_market')?.luckyPoisonUser;
  if (
    mechWolfAction?.mechWolfReflectPoison &&
    effectiveMechProtect !== undefined &&
    luckyPoisonCauseTarget === effectiveMechProtect &&
    luckyPoisonCauseUser !== undefined &&
    firstRound.includes(luckyPoisonCauseUser)
  ) {
    appendDeathCause(causes, luckyPoisonCauseUser, `${getMechWolfLabel(mechWolfAction?.mechWolfActiveRole)}反彈毒藥`);
  }

  const dreamwalkerTarget = getEffectiveDreamwalkerTarget(actions);
  if (
    dreamwalkerTarget !== undefined &&
    dreamwalkerTarget === prevDreamwalkerTarget &&
    firstRound.includes(dreamwalkerTarget)
  ) {
    appendDeathCause(causes, dreamwalkerTarget, '連續攝夢');
  }
  const wolfBeautyCharm = getWolfBeautyCharmTarget(actions);
  if (wolfBeautyCharm !== undefined && firstRound.includes(wolfBeautyCharm)) {
    const specialCtx: SpecialDeathContext = {
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    };
    if (isWolfBeautyOutInDeaths(new Set(firstRound), specialCtx)) {
      appendDeathCause(causes, wolfBeautyCharm, WOLF_BEAUTY_MARTYR_CAUSE);
    }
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

export function isDreamwalkerDeathForPlayer(
  player: number,
  rounds: number[][],
  timing: DeathTiming,
  actions: NightAction[],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  gameMode: GameMode = 'single',
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
  prevDreamwalkerTarget?: number,
): boolean {
  const dreamwalkerTarget = getEffectiveDreamwalkerTarget(actions);
  if (dreamwalkerTarget === undefined || dreamwalkerTarget !== player) return false;
  const allDeaths = rounds.flat();
  if (!allDeaths.includes(player)) return false;
  if (timing === 'night' && dreamwalkerTarget === prevDreamwalkerTarget) {
    return true;
  }
  return allDeaths.some(deadPlayer =>
    deadPlayer !== player &&
    getActiveRoleAtPhaseStart(
      deadPlayer,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    ) === 'dreamwalker',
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
  prevDreamwalkerTarget?: number,
  dreamwalkerDeathSealsSkills: boolean = true,
  bloodMoonSealed: boolean = false,
  blackMarketGunHolder?: number,
): DeathSkillTrigger[] {
  const magicSwap = getMagicSwap(actions);
  const nightmareTarget = getNightmareTarget(actions);
  const poisonTargets = timing === 'night'
    ? new Set(actions
        .flatMap(action => [
          applyMagicSwapTarget(action.roleId === 'witch' ? action.poisonTarget : undefined, magicSwap),
          // 被夢魘恐懼的靈狼／機械狼：學到的毒藥當晚封印，不算毒殺
          isNightmareFearedAction(action, actions) ? undefined : applyMagicSwapTarget(action.spiritWolfPoisonTarget, magicSwap),
          isNightmareFearedAction(action, actions) ? undefined : applyMagicSwapTarget(action.mechWolfPoisonTarget, magicSwap),
          action.roleId === 'black_market' ? action.luckyPoisonTarget : undefined,
        ])
        .filter((target): target is number => target !== undefined))
    : new Set<number>();
  const triggers: DeathSkillTrigger[] = [];

  for (const player of rounds.flat()) {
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
      roleId,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
    );
    const sealedByDreamwalker = dreamwalkerDeathSealsSkills && isDreamwalkerDeathForPlayer(
      player,
      rounds,
      timing,
      actions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      gameMode,
      fireWolfBurnRecords,
      prevDreamwalkerTarget,
    );
    const roleCategory = ROLES.find(r => r.id === roleId)?.category;
    const sealedByBloodMoon = timing === 'night' && bloodMoonSealed && roleCategory === 'god';
    const specialCtx: SpecialDeathContext = {
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      prevDreamwalkerTarget,
      fireWolfBurnRecords,
    };
    // 因狼美人殉情死亡 → 不能發動任何死亡技能（獵人／狼王／黑狼王／機械狼／幸運兒）
    const sealedByMartyr = isWolfBeautyMartyrDeath(player, rounds, actions, specialCtx);
    if (
      (roleId === 'hunter' || roleId === 'wolf_king' || roleId === 'black_wolf_king') &&
      !poisonTargets.has(player) &&
      nightmareTarget !== player &&
      !sealedByMummy &&
      !sealedByDreamwalker &&
      !sealedByBloodMoon &&
      !sealedByMartyr
    ) {
      triggers.push({ player, roleId });
    }
    // 機械狼學到獵人：比照狼王帶人流程（被毒、攝夢連帶等限制相同）；
    // 被夢魘恐懼時學到的槍當晚封印（Leo 2026-12-10）
    if (
      roleId === 'mech_wolf' &&
      mechWolfHasGun(actions) &&
      !poisonTargets.has(player) &&
      nightmareTarget !== player &&
      !sealedByDreamwalker &&
      !sealedByMartyr
    ) {
      triggers.push({ player, roleId: 'wolf_king', viaMechWolf: true });
    }
    // 幸運兒（獵槍）：比照獵人開槍；被毒殺不能開槍；本人已是獵人／狼王則不重複；
    // 被夢魘恐懼時槍當晚封印（Leo 2026-12-10）
    if (
      blackMarketGunHolder !== undefined &&
      player === blackMarketGunHolder &&
      !triggers.some(trigger => trigger.player === player) &&
      !poisonTargets.has(player) &&
      !poisonTargets.has(player) &&
      nightmareTarget !== player &&
      !sealedByDreamwalker &&
      !sealedByMartyr
    ) {
      triggers.push({ player, roleId: 'hunter', viaBlackMarket: true });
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
  dreamwalkerDeathSealsSkills: boolean = true,
  bloodMoonSealed: boolean = false,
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
    .flatMap(action => [
      applyMagicSwapTarget(action.roleId === 'witch' ? action.poisonTarget : undefined, magicSwap),
      // 被夢魘恐懼的靈狼／機械狼：學到的毒藥當晚封印，不算毒殺
      isNightmareFearedAction(action, actions) ? undefined : applyMagicSwapTarget(action.spiritWolfPoisonTarget, magicSwap),
      isNightmareFearedAction(action, actions) ? undefined : applyMagicSwapTarget(action.mechWolfPoisonTarget, magicSwap),
      action.roleId === 'black_market' ? action.luckyPoisonTarget : undefined,
    ])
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
  if (getNightmareTarget(actions) === player) return 'sealed';
  if (sealedByMummy) return 'sealed';
  if (bloodMoonSealed && ROLES.find(r => r.id === activeRole)?.category === 'god') return 'sealed';
  if (
    dreamwalkerDeathSealsSkills &&
    isDreamwalkerDeathForPlayer(
      player,
      [deaths],
      'night',
      actions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      gameMode ?? 'single',
      fireWolfBurnRecords,
      prevDreamwalkerTarget,
    )
  ) {
    return 'sealed';
  }
  // 因狼美人殉情死亡 → 不能發動任何死亡技能（與 getDeathSkillTriggers 一致）
  if (
    isWolfBeautyMartyrDeath(player, [deaths], actions, {
      gameMode: gameMode ?? 'single',
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      prevDreamwalkerTarget,
      fireWolfBurnRecords,
    })
  ) {
    return 'sealed';
  }
  return isPoisonDeath ? 'poisoned' : 'can_trigger';
}

export function resolveDreamwalkerCarryDeaths(
  initialDeaths: number[],
  actions: NightAction[],
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  pendingUpperDeaths: number[] = [],
  gameMode: GameMode = Object.keys(playerCardMap).length > 0 ? 'dual' : 'single',
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): number[] {
  const deaths = new Set(initialDeaths);
  const dreamwalkerTarget = getEffectiveDreamwalkerTarget(actions);
  if (dreamwalkerTarget === undefined) return [...deaths];

  const isActiveDreamwalker = (player: number) => {
    const projectedUpperDeaths = [...upperDeadPlayers, ...pendingUpperDeaths];
    return getActiveRoleAtPhaseStart(
      player,
      gameMode,
      roleMembersMap,
      playerCardMap,
      projectedUpperDeaths,
      fireWolfBurnRecords,
    ) === 'dreamwalker';
  };

  if ([...deaths].some(isActiveDreamwalker)) deaths.add(dreamwalkerTarget);
  return [...deaths];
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
  gargoyleMode: GargoyleRuleMode = 'ambush',
): number[] {
  let wolfKill: number | undefined;
  let guardProtect: number | undefined;
  let dreamwalkerProtect: number | undefined;
  let witchSave: number | undefined;
  let witchPoison: number | undefined;
  let shamanShield: number | undefined;
  const spiritWolfSaveTargets: number[] = [];
  const spiritWolfPoisonTargets: number[] = [];

  const isAllowedByFortuneTeller = (target: number | undefined) => isFortuneTellerLockTargetAllowed(actions, target);

  for (const a of actions) {
    if ((a.roleId === 'werewolf' || a.roleId === 'wolf_king' || a.roleId === 'black_wolf_king') && a.killTarget !== undefined && isAllowedByFortuneTeller(a.killTarget)) {
      wolfKill = a.killTarget;
    }
    if (a.roleId === 'guard') guardProtect = a.protectTarget;
    if (a.roleId === 'dreamwalker') dreamwalkerProtect = a.dreamwalkerTarget;
    if (a.roleId === 'witch') { witchSave = a.saveTarget; witchPoison = a.poisonTarget; }
    if (a.roleId === 'shaman' && a.shamanMode === 'shield') shamanShield = a.shamanTarget;
    // 被夢魘恐懼的靈狼：學到的神技能（女巫解藥／毒藥）當晚封印，不計入結算；
    // 靈狼自己的刀是狼技能，不受影響（Leo 2026-12-10）
    if (a.roleId === 'spirit_wolf' && !isNightmareFearedAction(a, actions) && a.spiritWolfSaveTarget !== undefined) spiritWolfSaveTargets.push(a.spiritWolfSaveTarget);
    if (a.roleId === 'spirit_wolf' && !isNightmareFearedAction(a, actions) && a.spiritWolfPoisonTarget !== undefined) spiritWolfPoisonTargets.push(a.spiritWolfPoisonTarget);
  }
  const mechWolfAction = actions.find(a => a.roleId === 'mech_wolf');
  // 被夢魘恐懼的機械狼：學到的神技能（守衛守護、女巫毒藥）當晚封印；穿盾刀是狼技能，不受影響
  const mechWolfFeared = mechWolfAction !== undefined && isNightmareFearedAction(mechWolfAction, actions);

  // 魔術師互換：重新導向所有夜晚技能目標（技能並非真的交換身分，而是物理位置互換）
  const magicSwap = getMagicSwap(actions);
  // 夢魘恐懼到狼隊的狼 → 當晚集體狼刀空刀（女巫看不到集體刀口）；單獨刀不受影響
  if (
    isNightmareCancelingWolfKnife(actions, gameMode ?? 'single', roleMembersMap, playerCardMap, upperDeadPlayers)
  ) {
    wolfKill = undefined;
  }
  wolfKill      = applyMagicSwapTarget(wolfKill, magicSwap);
  guardProtect  = applyMagicSwapTarget(guardProtect, magicSwap);
  dreamwalkerProtect = applyMagicSwapTarget(dreamwalkerProtect, magicSwap);
  witchSave     = applyMagicSwapTarget(witchSave, magicSwap);
  witchPoison   = applyMagicSwapTarget(witchPoison, magicSwap);
  shamanShield  = applyMagicSwapTarget(shamanShield, magicSwap);
  // 女巫本人的解藥 vs 靈狼學來的解藥：普通狼刀兩者都能救，狼弟覺醒刀只認女巫本人的解藥（Leo 2026-12-10）。
  const witchSaveTargets = new Set(
    [witchSave].filter((target): target is number => target !== undefined),
  );
  const saveTargets = new Set([
    ...witchSaveTargets,
    ...spiritWolfSaveTargets.map(target => applyMagicSwapTarget(target, magicSwap)),
  ].filter((target): target is number => target !== undefined));
  // 機械狼：學守衛的守護（擋狼刀，並擋毒或反彈毒）、學女巫的毒藥、學狼的穿盾刀；
  // 被恐懼時守護與毒藥（學到的神技能）失效，穿盾刀仍可用
  const mechProtect = mechWolfFeared ? undefined : applyMagicSwapTarget(mechWolfAction?.mechWolfProtectTarget, magicSwap);
  const mechPoison = mechWolfFeared ? undefined : applyMagicSwapTarget(mechWolfAction?.mechWolfPoisonTarget, magicSwap);
  const mechPierceKill = isAllowedByFortuneTeller(mechWolfAction?.mechWolfKillTarget)
    ? applyMagicSwapTarget(mechWolfAction?.mechWolfKillTarget, magicSwap)
    : undefined;
  // 狼弟覺醒刀：穿守衛的盾，但女巫本人的解藥可以救（靈狼學來的解藥救不了）；同其他狼刀，受占卜師神算鎖定限制
  const wolfYoungerKill = isAllowedByFortuneTeller(actions.find(a => a.roleId === 'wolf_younger')?.wolfYoungerKillTarget)
    ? applyMagicSwapTarget(
        actions.find(a => a.roleId === 'wolf_younger')?.wolfYoungerKillTarget,
        magicSwap,
      )
    : undefined;
  const witchPoisonReflected =
    mechProtect !== undefined &&
    witchPoison === mechProtect &&
    mechWolfAction?.mechWolfReflectPoison === true;
  const blackMarketAction = actions.find(a => a.roleId === 'black_market');
  // 幸運兒毒藥不套用魔術師交換：寫給誰就給誰
  const luckyPoison = blackMarketAction?.luckyPoisonTarget;
  const luckyPoisonReflected =
    mechProtect !== undefined &&
    luckyPoison === mechProtect &&
    mechWolfAction?.mechWolfReflectPoison === true;
  // 舞者本人免疫「女巫」毒藥（只算女巫本人的毒；靈狼、機械狼、幸運兒的毒不在此列）。
  // witchPoison 上面已經套過一次魔術師互換，這裡不能再套（對調套兩次會還原）。
  const witchPoisonOnDancer =
    witchPoison !== undefined &&
    getActiveRoleAtPhaseStart(
      witchPoison,
      gameMode ?? 'single',
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    ) === 'dancer';
  const poisonTargets = [
    witchPoisonOnDancer ? undefined : witchPoison,
    ...spiritWolfPoisonTargets.map(target => applyMagicSwapTarget(target, magicSwap)),
    mechPoison,
    luckyPoison,
  ].filter((target): target is number => target !== undefined && target !== mechProtect);

  // 科學怪人：免疫夜間所有傷害
  // 攝夢人連續守護同一人 → 保護失效且目標死亡
  const consecutiveDreamwalk =
    prevDreamwalkerTarget !== undefined &&
    dreamwalkerProtect !== undefined &&
    dreamwalkerProtect === prevDreamwalkerTarget;

  // 攝夢人保護（非連續）或科學怪人本體 → 免疫一切
  const isPassiveShielded = (p: number) => {
    if (p === dreamwalkerProtect && !consecutiveDreamwalk) return true;
    if (getActiveRoleAtPhaseStart(
      p,
      gameMode ?? 'single',
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    ) === 'frankenstein') return true;
    return false;
  };
  const isShielded = (p: number) => {
    if (p === guardProtect) return true;
    if (p === shamanShield) return true;
    if (p === mechProtect) return true;
    return isPassiveShielded(p);
  };

  const wolfTeamIds = new Set(ROLES.filter(r => r.team === 'wolf').map(r => r.id));
  // wild_child 有夜間識別步驟但不是神職，排除在石像鬼偷中判定之外
  const villageNightIds = new Set(ROLES.filter(r => r.team === 'village' && r.hasNightAction && r.id !== 'wild_child').map(r => r.id));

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
  // 惡靈騎士：夜間免疫所有狼刀（狼隊主刀＋天狗／靈狼／火狼／大灰狼／機械狼穿盾刀）
  // 與毒藥。薩滿刀、阿努比斯天秤、神射手、盲人武士、夜槍仍可殺死他。
  const isEvilKnight = (p: number | undefined): boolean =>
    p !== undefined && getActiveCardRoleId(p) === 'evil_knight';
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

  // 本晚舞池（舞者在假面之前行動）；舞者本人在舞池時，舞池三人免疫狼刀
  const nightDanceFloor = getDanceFloor(actions);
  const deaths = new Set<number>();
  const knifeCounts = new Map<number, number>();
  // 薩滿刀是神職的刀，另記：惡靈騎士只對狼刀免疫，薩滿刀仍可殺他。
  const knifeHasShamanSource = new Set<number>();
  const activeShieldCounts = new Map<number, number>();
  const addKnife = (target: number | undefined, source: 'wolf' | 'other' | 'shaman' = 'other') => {
    if (target === undefined) return;
    knifeCounts.set(target, (knifeCounts.get(target) ?? 0) + 1);
    if (source === 'shaman') knifeHasShamanSource.add(target);
  };
  const addActiveShield = (target: number | undefined) => {
    if (target === undefined) return;
    activeShieldCounts.set(target, (activeShieldCounts.get(target) ?? 0) + 1);
  };
  // 舞者自己也在舞池 → 舞池三人免疫狼刀：這一刀根本不成立，也不會觸發「守衛＋解藥視為毒藥」
  addKnife(
    wolfKill !== undefined && isDanceWolfKnifeImmune(wolfKill, nightDanceFloor, getActiveCardRoleId)
      ? undefined
      : wolfKill,
    'wolf',
  );
  addActiveShield(guardProtect);
  addActiveShield(shamanShield);
  addActiveShield(mechProtect);

  // 狼刀在下方「刀數結算」迴圈統一處理（守衛／解藥／盾的邏輯沿用原實作）。

  // 女巫毒藥（獵魔人免疫毒藥）
  const isActiveWitchHunter = (p: number) => {
    const cards = playerCardMap[p];
    const activeRole = getActiveCardRoleId(p);
    if (cards) return activeRole === 'witch_hunter';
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
  // 假面免疫「女巫」毒藥（只算女巫本人的毒；靈狼、機械狼、幸運兒的毒不在此列）
  const isActiveMask = (p: number) => getActiveCardRoleId(p) === 'mask';
  let witchPoisonIgnoredForMask = false;
  for (const poisonTarget of poisonTargets) {
    if (
      !witchPoisonIgnoredForMask &&
      witchPoison !== undefined &&
      witchPoison !== mechProtect &&
      poisonTarget === witchPoison &&
      isActiveMask(poisonTarget)
    ) {
      witchPoisonIgnoredForMask = true;
      continue;
    }
    // 惡靈騎士免疫毒藥（女巫／機械狼／幸運兒毒藥都被浪費）
    if (isEvilKnight(poisonTarget)) continue;
    if (!isPassiveShielded(poisonTarget) && !isActiveWitchHunter(poisonTarget)) deaths.add(poisonTarget);
  }
  // 機械守衛反彈毒藥：被守護者不死，下毒的女巫或幸運兒死亡
  if (witchPoisonReflected) {
    for (const action of actions) {
      if (action.roleId !== 'witch') continue;
      action.members.forEach(player => {
        if (!isPassiveShielded(player)) deaths.add(player);
      });
    }
  }
  if (luckyPoisonReflected) {
    const luckyUser = blackMarketAction?.luckyPoisonUser;
    if (luckyUser !== undefined && !isPassiveShielded(luckyUser) && !isActiveWitchHunter(luckyUser)) {
      deaths.add(luckyUser);
    }
  }
  // 機械狼穿盾刀：無視守衛／機械守護，女巫看不到也救不了；攝夢、科學怪人仍免疫。
  // 機械狼沒跟惡靈騎士相認，刀到他也不會死（Leo 2026-12-10 確認），也不觸發反傷。
  if (mechPierceKill !== undefined && !isPassiveShielded(mechPierceKill) && !isEvilKnight(mechPierceKill)) deaths.add(mechPierceKill);
  // 狼弟覺醒刀：舞池守得住（舞者本人在舞池時，舞池三人免疫狼刀，覺醒刀亦同；Leo 2026-12-10）；
  // 解藥只認女巫本人，靈狼學來的解藥救不了覺醒刀。
  if (
    wolfYoungerKill !== undefined &&
    !isPassiveShielded(wolfYoungerKill) &&
    !witchSaveTargets.has(wolfYoungerKill) &&
    !isDanceWolfKnifeImmune(wolfYoungerKill, nightDanceFloor, getActiveCardRoleId)
  ) {
    deaths.add(wolfYoungerKill);
  }

  for (const a of actions) {
    // 石像鬼：偷中神職則神職死亡（僅限偷襲模式）
    if (gargoyleMode === 'ambush' && a.roleId === 'gargoyle' && a.gargoyleTarget !== undefined && isAllowedByFortuneTeller(a.gargoyleTarget)) {
      const t = applyMagicSwapTarget(a.gargoyleTarget, magicSwap)!;
      if (isVillageNightRole(t) && !isShielded(t)) deaths.add(t);
    }

    // 獵魔人：目標是狼人 → 目標死；目標不是狼人 → 獵魔人自己死
    if (a.roleId === 'witch_hunter' && a.witchHunterTarget !== undefined) {
      const t = applyMagicSwapTarget(a.witchHunterTarget, magicSwap)!;
      if (isEvilKnight(t)) {
        // 惡靈騎士夜間不會死；獵魔人也不因此自死。獵魔人被反傷由 NightScreen 標記 evilKnightReflected，於共用結算處理。
      } else if (isWolfTeam(t)) {
        if (!isShielded(t)) deaths.add(t);
      } else {
        for (const wh of a.members) { if (!isShielded(wh)) deaths.add(wh); }
      }
    }

    // 阿努比斯：天秤一端狼一端好人 → 好人死（野孩子視為狼，依 active card 判斷）
    if (a.roleId === 'anubis' && (a.anubisTargets?.length ?? 0) === 2) {
      const isWolfTeamForAnubis = (p: number) => {
        const cards = playerCardMap[p];
        const activeRole = getActiveCardRoleId(p);
        if (cards) return activeRole !== undefined && (wolfTeamIds.has(activeRole) || activeRole === 'wild_child');
        if (activeRole !== undefined) return wolfTeamIds.has(activeRole) || activeRole === 'wild_child';
        return getPlayerRoleIds(p).some(rid => wolfTeamIds.has(rid) || rid === 'wild_child');
      };
      const [t1, t2] = applyMagicSwapTargets(a.anubisTargets, magicSwap)!;
      const w1 = isWolfTeamForAnubis(t1), w2 = isWolfTeamForAnubis(t2);
      if (w1 && !w2 && !isShielded(t2)) deaths.add(t2);
      else if (!w1 && w2 && !isShielded(t1)) deaths.add(t1);
    }

    // 天狗刀視為狼刀。目標數上限兩名（Leo 2026-12-10：僅出局後第一晚可殺兩名，
    // 其餘夜晚一名）；每晚實際可選幾名由 NightScreen 的額度
    //（getTenguKillAllowance）限制，此處只防異常的多目標行動。
    if (a.roleId === 'tengu' && a.tenguKillTargets) {
      const allowedRaw = a.tenguKillTargets.filter(target => isAllowedByFortuneTeller(target));
      const targets = (applyMagicSwapTargets(allowedRaw, magicSwap) ?? []).slice(0, 2);
      targets.forEach(target => addKnife(target, 'other'));
    }

    if (a.roleId === 'shaman' && a.shamanMode === 'knife' && a.shamanTarget !== undefined) {
      const t = applyMagicSwapTarget(a.shamanTarget, magicSwap)!;
      addKnife(t, 'shaman');
    }

    if (a.roleId === 'spirit_wolf' && a.spiritWolfKillTarget !== undefined && isAllowedByFortuneTeller(a.spiritWolfKillTarget)) {
      const t = applyMagicSwapTarget(a.spiritWolfKillTarget, magicSwap)!;
      addKnife(t, 'other');
    }

    if (a.roleId === 'fire_wolf' && a.fireWolfKillTarget !== undefined && isAllowedByFortuneTeller(a.fireWolfKillTarget)) {
      const t = applyMagicSwapTarget(a.fireWolfKillTarget, magicSwap)!;
      addKnife(t, 'other');
    }

    // 大灰狼追刀：算一刀，守衛可擋。與其他刀（狼刀、天狗刀、薩滿刀、靈狼刀、火狼刀）同一目標時
    // 不疊成多刀：和其他刀一樣，守衛或解藥任一都可以救（沒有刀穿）
    if (a.roleId === 'big_gray_wolf' && a.bigGrayWolfKillTarget !== undefined && isAllowedByFortuneTeller(a.bigGrayWolfKillTarget)) {
      const grayKill = applyMagicSwapTarget(a.bigGrayWolfKillTarget, magicSwap)!;
      if ((knifeCounts.get(grayKill) ?? 0) === 0) addKnife(grayKill, 'other');
    }

    if (a.roleId === 'blind_swordsman') {
      const monkPlayers = gameMode === 'dual'
        ? Object.keys(playerCardMap).map(Number)
        : roleMembersMap['monk'] ?? [];
      const monkActive = monkPlayers.some(player =>
        !deaths.has(player) &&
        getActiveRoleAtPhaseStart(
          player,
          gameMode ?? 'single',
          roleMembersMap,
          playerCardMap,
          upperDeadPlayers,
          fireWolfBurnRecords,
        ) === 'monk'
      );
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
    // 惡靈騎士免疫所有狼刀（狼隊主刀＋天狗／靈狼／火狼／大灰狼等沒相認的狼刀；
    // 沒相認的狼刀到他，他不會死也不觸發反傷）。薩滿刀是神職的刀，不在此限。
    // 免疫時不消耗盾／解藥。
    if (isEvilKnight(target) && !knifeHasShamanSource.has(target)) continue;
    const shieldCount = activeShieldCounts.get(target) ?? 0;
    let remainingKnives = Math.max(0, knifeCount - shieldCount);
    const saved = saveTargets.has(target);
    if (saved && remainingKnives > 0) remainingKnives -= 1;
    if (remainingKnives > 0) deaths.add(target);
    if (saved && remainingKnives === 0 && knifeCount > 0 && knifeCount <= shieldCount) deaths.add(target);
  }

  if (consecutiveDreamwalk && dreamwalkerProtect !== undefined) {
    deaths.add(dreamwalkerProtect);
  }

  // 舞池：陣營不同時人數較少的陣營死亡（假面的面具會翻轉目標在舞池裡的陣營）。
  // 不是刀：守衛、解藥、薩滿盾救不了；攝夢人保護與科學怪人仍免疫。
  for (const player of resolveDanceFloorDeaths(getDanceFloor(actions), getActiveCardRoleId, getMaskedPlayer(actions))) {
    if (!isPassiveShielded(player)) deaths.add(player);
  }

  // 黑市商人：把禮物交給狼人 → 交易失敗，商人出局（不是刀，守衛／解藥／攝夢都救不了；科學怪人仍免疫）
  for (const a of actions) {
    if (a.roleId === 'black_market' && a.blackMarketTradeFailed === true && a.blackMarketTarget !== undefined) {
      a.members.forEach(player => {
        if (getActiveRoleAtPhaseStart(
          player,
          gameMode ?? 'single',
          roleMembersMap,
          playerCardMap,
          upperDeadPlayers,
          fireWolfBurnRecords,
        ) === 'frankenstein') return;
        deaths.add(player);
      });
    }
  }

  // 神射手：宣告發動且本晚確定死亡時，擊殺目標（首輪死亡先判一次；
  // 反傷／殉情等自動追加的死亡在下方迴圈內再判一次）。
  for (const a of actions) {
    if (a.roleId === 'sharpshooter' && a.sharpshooterDeclared && a.sharpshooterTarget !== undefined) {
      const swappedSharpshooterTarget = applyMagicSwapTarget(a.sharpshooterTarget, magicSwap)!;
      if (a.members.some(m => deaths.has(m)) && !isShielded(swappedSharpshooterTarget)) {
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
      // 例外（Leo 2026-12-10 確認）：攝夢人因反傷死亡時不連帶——他保護惡靈騎士
      // 觸發反傷先死，但保護那晚仍然生效，惡靈騎士不會因此被連帶死亡。
      const dreamwalkerDiedByReflect = [...deaths].some(player =>
        isActiveDreamwalker(player) &&
        actions.some(action => action.evilKnightReflected === true && action.evilKnightReflectTarget === player),
      );
      if ([...deaths].some(isActiveDreamwalker) && dreamwalkerProtect !== undefined && !dreamwalkerDiedByReflect) {
        deaths.add(dreamwalkerProtect);
      }

      // 丘比特戀人：單身分模式下一方死亡→另一方同死
      if (cupidLovers && gameMode !== 'dual') {
        const [la, lb] = cupidLovers;
        if (deaths.has(la) && !isShielded(lb)) deaths.add(lb);
        if (deaths.has(lb) && !isShielded(la)) deaths.add(la);
      }

      // 惡靈騎士反傷 ＋ 狼美人殉情（與 DayScreen 共用同一結算函式）
      computeSpecialDeathAdditions(deaths, actions, {
        gameMode: gameMode ?? 'single',
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        prevDreamwalkerTarget,
        fireWolfBurnRecords,
        allowEvilKnightReflect: true,
        timing: 'night',
      });

      // 神射手：宣告發動且本晚確定死亡時，擊殺目標。「確定死亡」包含反傷／殉情
      // 等自動追加的死亡（Leo 2026-12-10 確認），所以要在反傷／殉情結算之後才判斷；
      // 放在迴圈內，神射手擊殺的目標仍可觸發戀人／攝夢連帶。
      for (const a of actions) {
        if (a.roleId === 'sharpshooter' && a.sharpshooterDeclared && a.sharpshooterTarget !== undefined) {
          const swappedSharpshooterTarget = applyMagicSwapTarget(a.sharpshooterTarget, magicSwap)!;
          if (a.members.some(m => deaths.has(m)) && !isShielded(swappedSharpshooterTarget)) {
            deaths.add(swappedSharpshooterTarget);
          }
        }
      }

      deathEffectsChanged = deaths.size !== previousSize;
    }
  }

  const resolvedDeaths = [...deaths];
  const slaveTrader = roleMembersMap['slave_trader']?.find(p =>
    resolvedDeaths.includes(p) &&
    getActiveRoleAtPhaseStart(
      p,
      gameMode ?? 'single',
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    ) === 'slave_trader'
  );
  if (slaveTrader !== undefined) {
    const substitute = slaveTraderSlaves.find(p => p !== slaveTrader && !resolvedDeaths.includes(p));
    if (substitute !== undefined) {
      return [...new Set(resolvedDeaths.map(p => p === slaveTrader ? substitute : p))];
    }
  }

  return resolvedDeaths;
}

// ── 黑市商人 black_market ────────────────────────────────────────────────────
export const BLACK_MARKET_GIFT_LABELS: Record<BlackMarketGift, string> = {
  check: '查驗',
  poison: '毒藥',
  gun: '獵槍',
};

export const BLACK_MARKET_DEATH_CAUSE = '黑市商人交易失敗';

export interface BlackMarketState {
  /** 已送出禮物的夜晚（交易成功或失敗都算送出，整局一次） */
  giftNight?: number;
  gift?: BlackMarketGift;
  /** 幸運兒（選中的玩家，不套用魔術師交換） */
  luckyPlayer?: number;
  /** 交易失敗：幸運兒是狼人，商人出局 */
  failed: boolean;
  /** 交易失敗出局的黑市商人 */
  failedMerchants: number[];
  /** 幸運兒的毒藥是否已用掉（只看 currentNight 之前的夜晚） */
  luckyPoisonUsedBefore: boolean;
}

function collectBlackMarketNights(
  nightHistory: NightRecord[],
  currentNight: number | undefined,
  includeCurrentNight: boolean,
): NightRecord[] {
  const byNight = new Map<number, NightRecord>();
  for (const record of nightHistory) {
    if (currentNight !== undefined) {
      if (record.nightNumber > currentNight) continue;
      if (record.nightNumber === currentNight && !includeCurrentNight) continue;
    }
    byNight.set(record.nightNumber, record);
  }
  return [...byNight.values()].sort((a, b) => a.nightNumber - b.nightNumber);
}

/**
 * 黑市商人狀態。includeCurrentNight=true 時也看當晚（白天階段用，獵槍當天白天可用）。
 */
export function getBlackMarketState(
  nightHistory: NightRecord[],
  currentNight?: number,
  includeCurrentNight: boolean = false,
): BlackMarketState {
  const state: BlackMarketState = { failed: false, failedMerchants: [], luckyPoisonUsedBefore: false };
  for (const record of collectBlackMarketNights(nightHistory, currentNight, includeCurrentNight)) {
    const action = record.actions.find(a =>
      a.roleId === 'black_market' && a.blackMarketGift !== undefined && a.blackMarketTarget !== undefined,
    );
    if (action && state.giftNight === undefined) {
      state.giftNight = record.nightNumber;
      state.gift = action.blackMarketGift;
      state.luckyPlayer = action.blackMarketTarget;
      state.failed = action.blackMarketTradeFailed === true;
      state.failedMerchants = state.failed ? [...action.members] : [];
    }
    if (
      currentNight !== undefined &&
      record.nightNumber < currentNight &&
      record.actions.some(a => a.roleId === 'black_market' && a.luckyPoisonTarget !== undefined)
    ) {
      state.luckyPoisonUsedBefore = true;
    }
  }
  return state;
}

/**
 * 黑市商人交易判定：幸運兒當下生效的牌是狼人陣營 → 交易失敗。
 * 隱狼實際是狼人，算狼人；野孩子是好人平民，不算。機械狼就算學了好人牌，實際仍是狼人，算狼人。
 */
export function isBlackMarketTradeFailed(
  luckyPlayer: number | undefined,
  gameMode: GameMode,
  roleMembersMap: Record<string, number[]> = {},
  playerCardMap: Record<number, { upper?: string; lower?: string }> = {},
  upperDeadPlayers: number[] = [],
  fireWolfBurnRecords: FireWolfBurnRecord[] = [],
): boolean {
  if (luckyPlayer === undefined) return false;
  const roleId = getActiveRoleAtPhaseStart(
    luckyPlayer,
    gameMode,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    fireWolfBurnRecords,
  );
  return roleId !== undefined && ROLES.find(r => r.id === roleId)?.team === 'wolf';
}

/** 幸運兒下一晚起可以使用查驗／毒藥（可空過）；幸運兒已出局則不能用。 */
export function getLuckyNightSkill(
  state: BlackMarketState,
  currentNight: number,
  deadPlayers: number[] = [],
): 'check' | 'poison' | null {
  if (state.giftNight === undefined || state.failed || state.luckyPlayer === undefined) return null;
  if (currentNight <= state.giftNight) return null;
  if (deadPlayers.includes(state.luckyPlayer)) return null;
  if (state.gift === 'check') return 'check';
  if (state.gift === 'poison' && !state.luckyPoisonUsedBefore) return 'poison';
  return null;
}

/** 持有獵槍的幸運兒（交易成功且禮物是獵槍；含當晚送出）。 */
export function getBlackMarketGunHolder(
  nightHistory: NightRecord[],
  currentNight?: number,
): number | undefined {
  const state = getBlackMarketState(nightHistory, currentNight, true);
  if (state.gift !== 'gun' || state.failed) return undefined;
  return state.luckyPlayer;
}

// ── 大灰狼 big_gray_wolf ──────────────────────────────────────────────────────
/** 追刀整局限一次：依已結束的夜晚紀錄判斷是否已使用。 */
export function isBigGrayWolfPierceUsed(nightHistory: NightRecord[], currentNight: number): boolean {
  return nightHistory.some(night =>
    night.nightNumber < currentNight &&
    night.actions.some(action => action.roleId === 'big_gray_wolf' && action.bigGrayWolfKillTarget !== undefined),
  );
}

/** 追刀：第二夜起、整局一次。 */
export function canBigGrayWolfPierce(nightHistory: NightRecord[], currentNight: number): boolean {
  return currentNight >= 2 && !isBigGrayWolfPierceUsed(nightHistory, currentNight);
}

// ── 占卜師 fortune_teller ─────────────────────────────────────────────────────
/** 計算神算鎖定圈（中心＋左右存活鄰座，去重並遞增排序；若中心已死亡則不包含中心）。 */
export function computeFortuneTellerLock(
  center: number,
  deadPlayers: number[],
  totalPlayers: number,
): number[] {
  if (totalPlayers <= 0 || center < 1 || center > totalPlayers) return [];
  const isAlive = (p: number) => !deadPlayers.includes(p);
  const result = new Set<number>();
  if (isAlive(center)) result.add(center);
  const idx = center - 1;
  for (let i = 1; i < totalPlayers; i++) {
    const c = ((idx - i) % totalPlayers + totalPlayers) % totalPlayers + 1;
    if (isAlive(c) && c !== center) { result.add(c); break; }
  }
  for (let i = 1; i < totalPlayers; i++) {
    const c = (idx + i) % totalPlayers + 1;
    if (isAlive(c) && c !== center) { result.add(c); break; }
  }
  return [...result].sort((a, b) => a - b);
}

/** 從當晚行動中取得占卜師鎖定圈（若無則回傳 undefined）。 */
export function getFortuneTellerLockedPlayers(actions: NightAction[]): number[] | undefined {
  const locked = actions.find(a => a.roleId === 'fortune_teller')?.fortuneTellerLockedPlayers;
  return locked && locked.length > 0 ? locked : undefined;
}

/** 神算整局限一次：依已結束的夜晚紀錄判斷是否已使用。 */
export function isFortuneTellerUsed(nightHistory: NightRecord[], currentNight: number): boolean {
  return nightHistory.some(night =>
    night.nightNumber < currentNight &&
    night.actions.some(action => action.roleId === 'fortune_teller' && action.fortuneTellerTarget !== undefined),
  );
}

/** 神算：第一夜起、整局一次。 */
export function canFortuneTellerUse(nightHistory: NightRecord[], currentNight: number): boolean {
  return currentNight >= 1 && !isFortuneTellerUsed(nightHistory, currentNight);
}

/** 檢查目標是否在當晚占卜師鎖定圈內（沒有鎖定圈時一律回傳 true）。 */
export function isFortuneTellerLockTargetAllowed(
  actions: NightAction[],
  target: number | undefined,
): boolean {
  if (target === undefined) return true;
  const locked = getFortuneTellerLockedPlayers(actions);
  if (!locked || locked.length === 0) return true;
  return locked.includes(target);
}

/** 若當晚已有占卜師鎖定圈，清除不在鎖定圈內的狼人陣營刀人目標。 */
export function sanitizeFortuneTellerLockAction(
  action: NightAction,
  lockedPlayers: number[] | undefined,
  gargoyleMode: GargoyleRuleMode = 'ambush',
): NightAction {
  if (!lockedPlayers || lockedPlayers.length === 0) return action;
  const allowed = (t: number) => lockedPlayers.includes(t);
  switch (action.roleId) {
    case 'werewolf':
    case 'wolf_king':
    case 'black_wolf_king':
      if (action.killTarget !== undefined && !allowed(action.killTarget)) {
        const { killTarget: _, ...rest } = action;
        return rest;
      }
      return action;
    case 'big_gray_wolf':
      if (action.bigGrayWolfKillTarget !== undefined && !allowed(action.bigGrayWolfKillTarget)) {
        const { bigGrayWolfKillTarget: _, ...rest } = action;
        return rest;
      }
      return action;
    case 'tengu':
      if (action.tenguKillTargets?.some(t => !allowed(t))) {
        const filtered = action.tenguKillTargets.filter(allowed);
        const { tenguKillTargets: _, ...rest } = action;
        return filtered.length > 0 ? { ...rest, tenguKillTargets: filtered } : rest;
      }
      return action;
    case 'spirit_wolf':
      if (action.spiritWolfKillTarget !== undefined && !allowed(action.spiritWolfKillTarget)) {
        const { spiritWolfKillTarget: _, ...rest } = action;
        return rest;
      }
      return action;
    case 'fire_wolf':
      if (action.fireWolfKillTarget !== undefined && !allowed(action.fireWolfKillTarget)) {
        const { fireWolfKillTarget: _, ...rest } = action;
        return rest;
      }
      return action;
    case 'mech_wolf':
      if (action.mechWolfKillTarget !== undefined && !allowed(action.mechWolfKillTarget)) {
        const { mechWolfKillTarget: _, ...rest } = action;
        return rest;
      }
      return action;
    case 'wolf_younger':
      if (action.wolfYoungerKillTarget !== undefined && !allowed(action.wolfYoungerKillTarget)) {
        const { wolfYoungerKillTarget: _, ...rest } = action;
        return rest;
      }
      return action;
    case 'gargoyle':
      if (gargoyleMode === 'ambush' && action.gargoyleTarget !== undefined && !allowed(action.gargoyleTarget)) {
        const { gargoyleTarget: _, ...rest } = action;
        return rest;
      }
      return action;
    default:
      return action;
  }
}

export function computeBearTamerResult(
  bearTamerMembers: number[],
  roleMembersMap: Record<string, number[]>,
  playerCardMap: Record<number, { upper?: string; lower?: string }>,
  upperDeadPlayers: number[],
  deadPlayers: number[],
  totalPlayers: number,
  magicSwap?: [number, number],
  campOverrides: Record<number, boolean> = {},
): 'growl' | 'silent' {
  if (!bearTamerMembers.length || totalPlayers < 2) return 'silent';
  const wolfTeamIds = new Set(ROLES.filter(r => r.team === 'wolf').map(r => r.id));
  const isAlive = (p: number) => !deadPlayers.includes(p);
  const checkIsWolf = (p: number): boolean => {
    // 機械狼學習生效後，陣營依所學身分（與預言家查驗一致）
    if (campOverrides[p] !== undefined) return campOverrides[p];
    const cards = playerCardMap[p];
    if (cards) {
      const activeRole = upperDeadPlayers.includes(p) ? cards.lower : cards.upper;
      return isRoleWolfForCampCheck(activeRole);
    }
    for (const [rid, ms] of Object.entries(roleMembersMap)) {
      if ((ms ?? []).includes(p) && isRoleWolfForCampCheck(rid)) return true;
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
  gargoyleMode: GargoyleRuleMode = 'ambush',
  bloodMoonMode: BloodMoonRuleMode = 'night_delay',
  bloodMoonSealed: boolean = false,
  deadPlayers: number[] = [],   // 補：草稿使用但未宣告
  currentNight: number = 1,     // 補：草稿使用但未宣告
): string[] {
  const lines: string[] = [];
  let wolfKill: number | undefined;
  let guardProtect: number | undefined;
  let dreamwalkerProtect: number | undefined;
  let witchSave: number | undefined;
  let witchPoison: number | undefined;

  for (const a of actions) {
    if ((a.roleId === 'werewolf' || a.roleId === 'wolf_king' || a.roleId === 'black_wolf_king') && a.killTarget !== undefined && isFortuneTellerLockTargetAllowed(actions, a.killTarget)) {
      wolfKill = a.killTarget;
    }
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
  if (
    wolfKill !== undefined &&
    isNightmareCancelingWolfKnife(actions, gameMode ?? 'single', roleMembersMap, playerCardMap, upperDeadPlayers)
  ) {
    wolfKill = undefined; // 夢魘恐懼到狼人 → 空刀
  }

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
    if (bloodMoonSealed && role.category === 'god') {
      lines.push(`${role.emoji} ${role.name}${who} → 🌑 血月封印，本晚技能失效`);
      continue;
    }
    switch (a.roleId) {
      case 'werewolf':
        lines.push(`${role.emoji} ${role.name}${who} → ${
          isNightmareCancelingWolfKnife(actions, gameMode ?? 'single', roleMembersMap, playerCardMap, upperDeadPlayers)
            ? '空刀（夢魘恐懼到狼人）'
            : a.killTarget ? `攻擊 ${fmt(a.killTarget)}` : '未達成攻擊'
        }`);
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
      case 'medium':
        if (a.mediumCheckTarget !== undefined) {
          const checkedRoleName = a.mediumCheckRole
            ? (ROLES.find(item => item.id === a.mediumCheckRole)?.name ?? a.mediumCheckRole)
            : '未知';
          lines.push(`${role.emoji} ${role.name}${who} → 查驗 ${fmt(a.mediumCheckTarget)} → ${checkedRoleName}`);
        } else {
          lines.push(`${role.emoji} ${role.name}${who} → 未查驗`);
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
        if (bloodMoonMode === 'day_explode' && !a.bloodMoonActivated) {
          lines.push(`${role.emoji} ${role.name}${who} → 白天自爆後封印當晚神職技能`);
        } else {
          lines.push(`${role.emoji} ${role.name}${who} → ${a.bloodMoonActivated ? '發動技能（清晨公布平安夜，延後夜晚資訊與死亡結算）' : '未發動'}`);
        }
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
        if (a.gargoyleCheckTarget !== undefined) {
          const checkedRoleName = a.gargoyleCheckRole
            ? (ROLES.find(item => item.id === a.gargoyleCheckRole)?.name ?? a.gargoyleCheckRole)
            : '未知';
          lines.push(`${role.emoji} ${role.name}${who} → 查驗 ${fmt(a.gargoyleCheckTarget)} → ${checkedRoleName}`);
        } else if (gargoyleMode === 'official') {
          lines.push(`${role.emoji} ${role.name}${who} → 未查驗`);
        } else {
          lines.push(`${role.emoji} ${role.name}${who} → ${a.gargoyleTarget ? `偷襲 ${fmt(a.gargoyleTarget)}` : '未偷襲'}`);
        }
        break;
      case 'anubis':
        if (a.anubisTargets?.length === 2)
          lines.push(`${role.emoji} ${role.name}${who} → 天秤：${fmt(a.anubisTargets[0])} vs ${fmt(a.anubisTargets[1])}`);
        else
          lines.push(`${role.emoji} ${role.name}${who} → 未放天秤`);
        break;
      case 'fortune_teller':
        lines.push(`${role.emoji} ${role.name}${who} → ${
          a.fortuneTellerLockedPlayers?.length
            ? `鎖定 ${a.fortuneTellerLockedPlayers.map(fmt).join('、')}`
            : '未發動'
        }`);
        break;
      case 'wolf_beauty':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.wolfBeautyTarget !== undefined ? `魅惑 ${fmt(a.wolfBeautyTarget)}（完全出局時殉情）` : '未魅惑'}`);
        break;
      case 'evil_knight':
        lines.push(`${role.emoji} ${role.name}${who} → 隨狼隊行動（夜間免疫狼刀與毒藥）${a.evilKnightReflected && a.evilKnightReflectTarget !== undefined ? `；💀 反傷 ${fmt(a.evilKnightReflectTarget)}` : ''}`);
        break;
      case 'black_wolf_king':
        lines.push(`${role.emoji} ${role.name}${who} → 隨狼隊行動；已確認死亡技能狀態`);
        break;
      case 'witch_hunter':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.witchHunterTarget ? `狩獵 ${fmt(a.witchHunterTarget)}` : '未狩獵'}`);
        break;
      case 'magician':
        if (a.magicianSwap)
          lines.push(`${role.emoji} ${role.name}${who} → 互換 ${fmt(a.magicianSwap[0])} ↔ ${fmt(a.magicianSwap[1])}${areSwapRolesCancelled(actions) ? '（與詭術師交換相同，失效）' : ''}`);
        else
          lines.push(`${role.emoji} ${role.name}${who} → 未互換`);
        break;
      case 'trickster':
        if (a.tricksterSwap)
          lines.push(`${role.emoji} ${role.name}${who} → 交換 ${fmt(a.tricksterSwap[0])} ↔ ${fmt(a.tricksterSwap[1])}（只影響白天放逐）${areSwapRolesCancelled(actions) ? '（與魔術師交換相同，失效）' : ''}`);
        else
          lines.push(`${role.emoji} ${role.name}${who} → 空過`);
        break;
      case 'thief':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.thiefRole ? `選擇：${ROLES.find(r => r.id === a.thiefRole)?.name ?? a.thiefRole}` : '未選牌'}`);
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
      case 'mech_wolf': {
        const roleNameOf = (id?: string) => ROLES.find(item => item.id === id)?.name ?? id ?? '未知角色';
        const mechLabel = `${role.emoji} ${getMechWolfLabel(a.mechWolfActiveRole)}${who}`;
        const actionsTaken: string[] = [];
        if (a.mechWolfLearnTarget !== undefined) {
          actionsTaken.push(`學習 ${fmt(a.mechWolfLearnTarget)}：${roleNameOf(a.mechWolfLearnRole)}（下一晚生效）`);
        }
        if (a.mechWolfCheckTarget !== undefined) {
          const result = a.mechWolfCheckRole
            ? roleNameOf(a.mechWolfCheckRole)
            : (a.mechWolfCheckResult === 'wolf' ? '狼人 🐺' : '好人 ✅');
          actionsTaken.push(`查驗 ${fmt(a.mechWolfCheckTarget)}：${result}`);
        }
        if (a.mechWolfProtectTarget !== undefined) {
          actionsTaken.push(`機械守護 ${fmt(a.mechWolfProtectTarget)}（${a.mechWolfReflectPoison ? '反彈毒' : '擋毒'}）`);
        }
        if (a.mechWolfPoisonTarget !== undefined) actionsTaken.push(`毒藥毒 ${fmt(a.mechWolfPoisonTarget)}`);
        if (a.mechWolfKillTarget !== undefined) actionsTaken.push(`穿盾刀 ${fmt(a.mechWolfKillTarget)}`);
        lines.push(`${mechLabel} → ${actionsTaken.join('；') || '未發動技能'}`);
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
        if (a.fireWolfTarget !== undefined) actionsTaken.push(`燒成平民 ${fmt(a.fireWolfTarget)}`);
        if (a.fireWolfKillTarget !== undefined) actionsTaken.push(`代替狼刀攻擊 ${fmt(a.fireWolfKillTarget)}`);
        lines.push(`${role.emoji} ${role.name}${who} → ${actionsTaken.join('；') || '未發動技能'}`);
        break;
      }
      case 'big_gray_wolf':
        lines.push(`${role.emoji} ${role.name}${who} → ${a.bigGrayWolfKillTarget !== undefined ? `追刀 ${fmt(a.bigGrayWolfKillTarget)}` : '未追刀'}`);
        break;
      case 'nightmare': {
        if (a.nightmareTarget === undefined) {
          lines.push(`${role.emoji} ${role.name}${who} → 未恐懼（空過）`);
          break;
        }
        const nightmareCancels = isNightmareCancelingWolfKnife(actions, gameMode ?? 'single', roleMembersMap, playerCardMap, upperDeadPlayers);
        const targetRole = getActiveRoleAtPhaseStart(a.nightmareTarget, gameMode ?? 'single', roleMembersMap, playerCardMap, upperDeadPlayers);
        const targetCategory = ROLES.find(r => r.id === targetRole)?.category;
        const note = nightmareCancels
          ? '（狼人：本晚集體狼刀空刀，單獨刀不受影響）'
          : targetCategory === 'god' ? '（神職：本晚技能失效）' : '';
        lines.push(`${role.emoji} ${role.name}${who} → 恐懼 ${fmt(a.nightmareTarget)}${note}`);
        break;
      }
      case 'wolf_elder':
        lines.push(`${role.emoji} ${role.name}${who} → ${
          currentNight <= 1 ? '與狼弟互相確認身分' : '入狼隊（與狼隊一起刀人）'
        }`);
        break;
      case 'wolf_younger':
        lines.push(`${role.emoji} ${role.name}${who} → ${
          a.wolfYoungerKillTarget !== undefined
            ? `覺醒刀 ${fmt(a.wolfYoungerKillTarget)}（穿守衛盾、解藥可救）`
            : a.wolfYoungerAwakeningNight === true
            ? '覺醒刀空過（作廢，下一晚起入隊）'
            : isWolfElderAlive(roleMembersMap, deadPlayers)
            ? '狼兄仍在，未參與狼刀'
            : '已入隊（與狼隊一起刀人）'
        }`);
        break;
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
      case 'dancer': {
        const floor = getDanceFloor([a]);
        // 舞者本人（可能多名成員）有任何一人在舞池就算「本人在舞池」
        const dancerOnFloor = a.members.some(member => floor.includes(member));
        lines.push(`${role.emoji} ${role.name}${who} → ${
          floor.length === 3
            ? `舞池：${floor.map(fmt).join('、')}${dancerOnFloor ? '（舞者本人也在舞池：舞池三人免疫狼刀）' : ''}`
            : '未跳舞'
        }`);
        break;
      }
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
      case 'hidden_wolf':
        lines.push(`${role.emoji} ${role.name}${who} → 確認身分（無刀）`);
        break;
      case 'mask': {
        const danceFloor = getDanceFloor(actions);
        const parts: string[] = [];
        if (a.maskCheckTarget !== undefined) {
          parts.push(`詢問 ${fmt(a.maskCheckTarget)}：${danceFloor.includes(a.maskCheckTarget) ? '在' : '不在'}舞池`);
        }
        if (a.maskTarget !== undefined) {
          parts.push(`給 ${fmt(a.maskTarget)} 面具${danceFloor.includes(a.maskTarget) ? '（在舞池，陣營判定翻轉）' : '（不在舞池，無效果）'}`);
        }
        lines.push(`${role.emoji} ${role.name}${who} → ${parts.join('；') || '未行動'}`);
        break;
      }
      case 'black_market': {
        const parts: string[] = [];
        if (a.blackMarketGift !== undefined && a.blackMarketTarget !== undefined) {
          parts.push(`把「${BLACK_MARKET_GIFT_LABELS[a.blackMarketGift]}」交給 ${fmt(a.blackMarketTarget)}${
            a.blackMarketTradeFailed ? '（交易失敗：對方是狼人，黑市商人出局，死訊在公布警長結果之後公布）' : '（交易成功）'
          }`);
        } else {
          parts.push('未送出禮物');
        }
        if (a.luckyCheckTarget !== undefined) {
          parts.push(`幸運兒查驗 ${fmt(a.luckyCheckTarget)} → ${a.luckyCheckResult === 'wolf' ? '狼人陣營' : '好人陣營'}`);
        }
        if (a.luckyPoisonTarget !== undefined) parts.push(`幸運兒毒殺 ${fmt(a.luckyPoisonTarget)}`);
        lines.push(`${role.emoji} ${role.name}${who} → ${parts.join('；')}`);
        break;
      }
      default:
        lines.push(`${role.emoji} ${role.name}${who} → 無行動`);
    }
  }

  // 舞者在舞池 → 舞池三人免疫狼刀，這一刀不成立（不顯示保護／解藥視為毒藥的說明）
  const wolfKillDanceImmune =
    wolfKill !== undefined &&
    isDanceWolfKnifeImmune(wolfKill, getDanceFloor(actions), player =>
      getActiveRoleAtPhaseStart(player, gameMode ?? 'single', roleMembersMap, playerCardMap, upperDeadPlayers, fireWolfBurnRecords));
  const guardBySave  = !wolfKillDanceImmune && wolfKill !== undefined && wolfKill === guardProtect && wolfKill === witchSave;
  const killBlocked  = !wolfKillDanceImmune && wolfKill !== undefined && !guardBySave && (wolfKill === guardProtect || wolfKill === witchSave);
  const poisonedByGuardSave = guardBySave;

  lines.push('');
  const consecutiveDreamwalk =
    prevDreamwalkerTarget !== undefined &&
    dreamwalkerProtect !== undefined &&
    dreamwalkerProtect === prevDreamwalkerTarget;
  if (dreamwalkerProtect !== undefined) {
    lines.push(consecutiveDreamwalk
      ? `💤 ${fmt(dreamwalkerProtect)} 被連續兩晚攝夢，保護失效並死亡`
      : `💤 ${fmt(dreamwalkerProtect)} 受攝夢人保護，免疫本晚所有傷害`);
  }
  if (wolfKillDanceImmune) lines.push(`（${fmt(wolfKill!)} 在舞池且舞者也在舞池，免疫狼刀）`);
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
    gargoyleMode,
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
