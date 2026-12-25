import type { StateStorage } from 'zustand/middleware';
import { ROLES } from '../data/roles';
import {
  DeathRecord,
  FireWolfBurnRecord,
  GameLogEntry,
  GameMode,
  MAX_GAME_LOG_ENTRIES,
  NightAction,
  NightRecord,
  RuleOptions,
  SheriffExplosionRule,
  WinResult,
  WinnerTeam,
  computeNightDeaths,
  getNightDeathCauseMap,
  getPreviousDreamwalkerTarget,
  normalizeRuleOptions,
  useGameStore,
} from './gameStore';
import { gamePersistStorage } from './persistStorage';

/** 與進行中對局（werewolf-host-game-state）分開，避免開新局或 persist 升版時清掉歷史。 */
export const GAME_HISTORY_STORAGE_KEY = 'werewolf-host-game-history';
export const GAME_HISTORY_VERSION = 1;
export const MAX_GAME_HISTORY_RECORDS = 40;

export interface HistorySeat {
  player: number;
  roleId: string | null;
  upperRoleId: string | null;
  lowerRoleId: string | null;
}

export interface GameHistoryRecord {
  id: string;
  savedAt: string;
  outcome: 'win' | 'abandoned';
  mode: GameMode;
  configName: string;
  playerCount: number;
  sheriffExplosionRule: SheriffExplosionRule;
  ruleOptions: RuleOptions;
  seats: HistorySeat[];
  winner: WinnerTeam | null;
  winReason: string | null;
  nightCount: number;
  gameLog: GameLogEntry[];
  deathRecords: DeathRecord[];
}

export interface GameHistorySource {
  gameMode: GameMode;
  playerCount: number;
  configName: string;
  sheriffExplosionRule: SheriffExplosionRule;
  ruleOptions?: RuleOptions;
  currentNight: number;
  currentStep: number;
  nightActions: NightAction[];
  nightHistory: NightRecord[];
  roleMembersMap: Record<string, number[]>;
  playerCardMap: Record<number, { upper?: string; lower?: string }>;
  upperDeadPlayers: number[];
  cupidLovers: [number, number] | null;
  slaveTraderSlaves: number[];
  fireWolfBurnRecords: FireWolfBurnRecord[];
  winResult: WinResult | null;
  gameLog: GameLogEntry[];
  deathRecords: DeathRecord[];
}

export interface BuildHistoryOptions {
  outcome: 'win' | 'abandoned';
  winner?: WinnerTeam | null;
  winReason?: string | null;
  extraDeathRecords?: DeathRecord[];
  id?: string;
  savedAt?: string;
}

export function gameHasSavableProgress(state: {
  gameLog: { length: number };
  nightHistory: { length: number };
  deathRecords: { length: number };
  nightActions: { length: number };
  roleMembersMap: object;
  playerCardMap: object;
}): boolean {
  return state.gameLog.length > 0
    || state.nightHistory.length > 0
    || state.deathRecords.length > 0
    || state.nightActions.length > 0
    || Object.keys(state.roleMembersMap).length > 0
    || Object.keys(state.playerCardMap).length > 0;
}

export function countPlayedNights(source: Pick<GameHistorySource, 'nightHistory' | 'nightActions' | 'currentStep' | 'currentNight'>): number {
  const completed = source.nightHistory.reduce((max, record) => Math.max(max, record.nightNumber), 0);
  const inProgress = source.nightActions.length > 0 || source.currentStep > 0;
  return inProgress ? Math.max(completed, source.currentNight) : completed;
}

export function modeText(mode: GameMode): string {
  return mode === 'dual' ? '雙身分' : '單身分';
}

export function normalizeSheriffExplosionRule(value: unknown): SheriffExplosionRule {
  if (value === 'none' || value === 'single' || value === 'double') return value;
  return 'none';
}

export function sheriffRuleText(rule: SheriffExplosionRule): string {
  if (rule === 'single') return '單爆吞警徽';
  if (rule === 'double') return '雙爆吞警徽';
  return '不吞';
}

export function winnerText(winner: WinnerTeam | null): string {
  if (winner === 'wolf') return '狼人勝利';
  if (winner === 'village') return '好人勝利';
  if (winner === 'zombie') return '殭屍勝利';
  if (winner === 'third_party') return '第三方勝利';
  return '未分勝負';
}

export function formatRoleId(roleId: string | null | undefined): string {
  if (!roleId) return '未分配';
  const role = ROLES.find(item => item.id === roleId);
  return role ? `${role.emoji} ${role.name}` : roleId;
}

export function formatSavedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function createHistoryId(now: number): string {
  return `${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function cardsFor(
  map: GameHistorySource['playerCardMap'],
  player: number,
): { upper?: string; lower?: string } {
  const record = map as Record<string, { upper?: string; lower?: string } | undefined>;
  return map[player] ?? record[String(player)] ?? {};
}

function roleFromMembers(player: number, roleMembersMap: Record<string, number[]>): string | null {
  const found = Object.entries(roleMembersMap).find(([, members]) => (members ?? []).includes(player));
  return found?.[0] ?? null;
}

export function buildSeatList(source: Pick<GameHistorySource, 'gameMode' | 'playerCount' | 'playerCardMap' | 'roleMembersMap'>): HistorySeat[] {
  const count = Number.isFinite(source.playerCount) ? Math.max(0, source.playerCount) : 0;
  const seats: HistorySeat[] = [];
  for (let player = 1; player <= count; player += 1) {
    const cards = cardsFor(source.playerCardMap, player);
    if (source.gameMode === 'dual') {
      seats.push({
        player,
        roleId: null,
        upperRoleId: cards.upper ?? null,
        lowerRoleId: cards.lower ?? null,
      });
    } else {
      seats.push({
        player,
        roleId: cards.upper ?? cards.lower ?? roleFromMembers(player, source.roleMembersMap),
        upperRoleId: null,
        lowerRoleId: null,
      });
    }
  }
  return seats;
}

function deathKey(record: DeathRecord): string {
  return `${record.night}:${record.timing}:${record.player}`;
}

function nightRecordsForSupplement(source: GameHistorySource): { nightNumber: number; actions: NightAction[] }[] {
  const byNight = new Map<number, NightAction[]>();
  for (const record of source.nightHistory) {
    if (!Number.isFinite(record.nightNumber)) continue;
    byNight.set(record.nightNumber, record.actions ?? []);
  }
  if (source.nightActions.length > 0 && !byNight.has(source.currentNight)) {
    byNight.set(source.currentNight, source.nightActions);
  }
  return [...byNight.entries()]
    .map(([nightNumber, actions]) => ({ nightNumber, actions }))
    .sort((a, b) => a.nightNumber - b.nightNumber);
}

function supplementNightDeaths(source: GameHistorySource, existing: DeathRecord[]): DeathRecord[] {
  const recordedNights = new Set(existing.map(record => record.night));
  const added: DeathRecord[] = [];
  for (const night of nightRecordsForSupplement(source)) {
    if (recordedNights.has(night.nightNumber) || night.actions.length === 0) continue;
    const prevDreamwalkerTarget = getPreviousDreamwalkerTarget(source.nightHistory, night.nightNumber);
    const deaths = computeNightDeaths(
      night.actions,
      source.roleMembersMap,
      source.playerCardMap,
      source.upperDeadPlayers,
      prevDreamwalkerTarget,
      source.cupidLovers,
      source.gameMode,
      true,
      source.slaveTraderSlaves,
      source.fireWolfBurnRecords,
      source.ruleOptions?.gargoyleMode ?? 'ambush',
    );
    if (deaths.length === 0) continue;
    const causes = getNightDeathCauseMap(
      [deaths],
      night.actions,
      source.roleMembersMap,
      source.playerCardMap,
      source.upperDeadPlayers,
      source.cupidLovers,
      source.gameMode,
      source.slaveTraderSlaves,
      source.fireWolfBurnRecords,
      prevDreamwalkerTarget,
    );
    for (const player of deaths) {
      added.push({
        night: night.nightNumber,
        timing: 'night',
        player,
        cause: causes[player] ?? '技能造成死亡',
      });
    }
  }
  return added;
}

function sortDeathRecords(records: DeathRecord[]): DeathRecord[] {
  return [...records].sort((a, b) => {
    if (a.night !== b.night) return a.night - b.night;
    if (a.timing !== b.timing) return a.timing === 'night' ? -1 : 1;
    return a.player - b.player;
  });
}

function mergeDeathRecords(source: GameHistorySource, extra: DeathRecord[] = []): DeathRecord[] {
  const merged = new Map<string, DeathRecord>();
  for (const record of source.deathRecords) merged.set(deathKey(record), { ...record });
  for (const record of supplementNightDeaths(source, [...merged.values()])) {
    const key = deathKey(record);
    if (!merged.has(key)) merged.set(key, record);
  }
  for (const record of extra) merged.set(deathKey(record), { ...record });
  return sortDeathRecords([...merged.values()]);
}

function appendLogLines(
  log: GameLogEntry[],
  deaths: DeathRecord[],
  winLine: string | null,
  night: number,
): GameLogEntry[] {
  const next = log.map(entry => ({ ...entry }));
  const seen = new Set(next.map(entry => entry.text));
  let nextId = next.reduce((max, entry) => Math.max(max, entry.id), 0);
  const push = (entryNight: number, phase: string, text: string) => {
    if (seen.has(text)) return;
    seen.add(text);
    nextId += 1;
    next.push({ id: nextId, night: entryNight, phase, text });
  };
  for (const death of deaths) {
    push(
      death.night,
      death.timing === 'night' ? '夜晚死亡' : '白天死亡',
      `${death.player}號死亡（死因：${death.cause}）`,
    );
  }
  if (winLine) push(night, '遊戲結束', winLine);
  return next.slice(-MAX_GAME_LOG_ENTRIES);
}

export function buildGameHistoryRecord(source: GameHistorySource, options: BuildHistoryOptions): GameHistoryRecord {
  const outcome = options.outcome;
  const winner = outcome === 'abandoned'
    ? null
    : options.winner ?? source.winResult?.winner ?? null;
  const winReason = outcome === 'abandoned'
    ? null
    : options.winReason ?? source.winResult?.reason ?? null;
  const deathRecords = mergeDeathRecords(source, options.extraDeathRecords);
  const nightCount = countPlayedNights(source);
  const winLine = winner
    ? `${winnerText(winner)}${winReason ? `：${winReason}` : ''}`
    : null;
  return {
    id: options.id ?? createHistoryId(Date.now()),
    savedAt: options.savedAt ?? new Date().toISOString(),
    outcome,
    mode: source.gameMode,
    configName: source.configName,
    playerCount: source.playerCount,
    sheriffExplosionRule: normalizeSheriffExplosionRule(source.sheriffExplosionRule),
    ruleOptions: normalizeRuleOptions(source.ruleOptions),
    seats: buildSeatList(source),
    winner,
    winReason,
    nightCount,
    gameLog: appendLogLines(source.gameLog, deathRecords, winLine, nightCount || source.currentNight),
    deathRecords,
  };
}

export function formatSeatLine(seat: HistorySeat, mode: GameMode): string {
  if (mode === 'dual') {
    return `${seat.player}號　上：${formatRoleId(seat.upperRoleId)}　下：${formatRoleId(seat.lowerRoleId)}`;
  }
  return `${seat.player}號　${formatRoleId(seat.roleId)}`;
}

export function formatRuleOptionsSummary(ruleOptions: RuleOptions, seats: HistorySeat[]): string {
  const roleIds = new Set<string>();
  for (const seat of seats) {
    if (seat.roleId) roleIds.add(seat.roleId);
    if (seat.upperRoleId) roleIds.add(seat.upperRoleId);
    if (seat.lowerRoleId) roleIds.add(seat.lowerRoleId);
  }
  const parts: string[] = [];
  if (roleIds.has('idiot')) {
    parts.push(
      `白痴翻牌${ruleOptions.idiotFlippedCanVote ? '保留投票' : '不能投票'}${
        ruleOptions.idiotFlippedCountsAsGod ? '（追刀）' : ''
      }`,
    );
  }
  if (roleIds.has('gargoyle')) {
    parts.push(ruleOptions.gargoyleMode === 'ambush' ? '石像鬼偷襲' : '石像鬼官方');
  }
  if (roleIds.has('blood_moon')) {
    parts.push(ruleOptions.bloodMoonMode === 'night_delay' ? '血月夜晚延後' : '血月官方');
  }
  if (roleIds.has('witch_hunter')) {
    parts.push(ruleOptions.witchHunterFromNight2 ? '獵魔人第二晚起' : '獵魔人首晚可狩');
  }
  if (roleIds.has('dreamwalker')) {
    parts.push(ruleOptions.dreamwalkerDeathSealsSkills ? '攝夢死封技' : '攝夢死不封技');
  }
  if (roleIds.has('magician')) {
    parts.push(ruleOptions.magicianSwapOncePerPlayer ? '魔術師每號限換一次' : '魔術師不限次數');
  }
  return parts.join('、');
}

export function formatGameHistoryRecord(record: GameHistoryRecord): string {
  const ruleSummary = formatRuleOptionsSummary(record.ruleOptions, record.seats);
  const lines = [
    '狼人殺對局紀錄',
    `時間：${formatSavedAt(record.savedAt)}`,
    `模式：${modeText(record.mode)}`,
    `配置：${record.configName || '未命名'}`,
    `人數：${record.playerCount}`,
    `警徽：${sheriffRuleText(record.sheriffExplosionRule)}`,
    ...(ruleSummary ? [`規則選項：${ruleSummary}`] : []),
    `狀態：${record.outcome === 'abandoned' ? '未完成' : '已結束'}`,
    `勝負：${winnerText(record.winner)}`,
    `原因：${record.winReason || '無'}`,
    `夜晚數：${record.nightCount}`,
    '',
    '座位身分：',
    ...(record.seats.length > 0
      ? record.seats.map(seat => formatSeatLine(seat, record.mode))
      : ['（無）']),
    '',
    '死亡紀錄：',
    ...(record.deathRecords.length > 0
      ? record.deathRecords.map(death =>
          `第${death.night}${death.timing === 'night' ? '晚' : '天'}　${death.player}號　${death.cause}`,
        )
      : ['（無）']),
    '',
    '完整日誌：',
    ...(record.gameLog.length > 0
      ? record.gameLog.map(entry => `第${entry.night}晚 ${entry.phase}：${entry.text}`)
      : ['（無）']),
  ];
  return lines.join('\n');
}

export function appendHistoryRecord(
  records: GameHistoryRecord[],
  record: GameHistoryRecord,
  max = MAX_GAME_HISTORY_RECORDS,
): GameHistoryRecord[] {
  return [record, ...records.filter(item => item.id !== record.id)].slice(0, max);
}

export function removeHistoryRecord(records: GameHistoryRecord[], id: string): GameHistoryRecord[] {
  return records.filter(item => item.id !== id);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function normalizeLog(value: unknown): GameLogEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: GameLogEntry[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.text !== 'string') continue;
    entries.push({
      id: typeof item.id === 'number' ? item.id : entries.length + 1,
      night: typeof item.night === 'number' ? item.night : 0,
      phase: typeof item.phase === 'string' ? item.phase : '',
      text: item.text,
    });
  }
  return entries;
}

function normalizeDeaths(value: unknown): DeathRecord[] {
  if (!Array.isArray(value)) return [];
  const records: DeathRecord[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.player !== 'number') continue;
    const timing = item.timing === 'day' ? 'day' : 'night';
    records.push({
      night: typeof item.night === 'number' ? item.night : 0,
      timing,
      player: item.player,
      cause: typeof item.cause === 'string' ? item.cause : '技能造成死亡',
    });
  }
  return records;
}

function normalizeSeats(value: unknown): HistorySeat[] {
  if (!Array.isArray(value)) return [];
  const seats: HistorySeat[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.player !== 'number') continue;
    const role = (key: string) => typeof item[key] === 'string' ? item[key] as string : null;
    seats.push({
      player: item.player,
      roleId: role('roleId'),
      upperRoleId: role('upperRoleId'),
      lowerRoleId: role('lowerRoleId'),
    });
  }
  return seats.sort((a, b) => a.player - b.player);
}

function normalizeRecord(value: unknown): GameHistoryRecord | null {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.length === 0) return null;
  const mode = value.mode === 'dual' ? 'dual' : value.mode === 'single' ? 'single' : null;
  if (!mode) return null;
  const winner: WinnerTeam | null =
    value.winner === 'wolf' || value.winner === 'village' || value.winner === 'zombie' || value.winner === 'third_party'
      ? value.winner
      : null;
  const outcome = value.outcome === 'abandoned' || value.outcome === 'win'
    ? value.outcome
    : winner ? 'win' : 'abandoned';
  return {
    id: value.id,
    savedAt: typeof value.savedAt === 'string' ? value.savedAt : new Date(0).toISOString(),
    outcome,
    mode,
    configName: typeof value.configName === 'string' ? value.configName : '',
    playerCount: typeof value.playerCount === 'number' && Number.isFinite(value.playerCount) ? value.playerCount : 0,
    sheriffExplosionRule: normalizeSheriffExplosionRule(value.sheriffExplosionRule),
    ruleOptions: normalizeRuleOptions(value.ruleOptions),
    seats: normalizeSeats(value.seats),
    winner: outcome === 'abandoned' ? null : winner,
    winReason: outcome === 'abandoned'
      ? null
      : typeof value.winReason === 'string' ? value.winReason : null,
    nightCount: typeof value.nightCount === 'number' && Number.isFinite(value.nightCount) ? value.nightCount : 0,
    gameLog: normalizeLog(value.gameLog),
    deathRecords: normalizeDeaths(value.deathRecords),
  };
}

function extractRawRecords(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (!isRecord(data)) return [];
  return Array.isArray(data.records) ? data.records : [];
}

/** 讀取舊版、未來版或損壞內容時盡量保留能辨識的紀錄，不丟整包、也不影響進行中的對局。 */
export function parseGameHistoryPayload(raw: unknown): GameHistoryRecord[] {
  let data = raw;
  if (typeof raw === 'string') {
    if (raw.trim() === '') return [];
    try {
      data = JSON.parse(raw) as unknown;
    } catch {
      return [];
    }
  }
  return extractRawRecords(data)
    .map(normalizeRecord)
    .filter((record): record is GameHistoryRecord => record !== null)
    .slice(0, MAX_GAME_HISTORY_RECORDS);
}

async function readRaw(storage: StateStorage): Promise<unknown> {
  return storage.getItem(GAME_HISTORY_STORAGE_KEY);
}

export async function loadGameHistory(storage: StateStorage = gamePersistStorage): Promise<GameHistoryRecord[]> {
  return parseGameHistoryPayload(await readRaw(storage));
}

export async function writeGameHistory(
  records: GameHistoryRecord[],
  storage: StateStorage = gamePersistStorage,
): Promise<GameHistoryRecord[]> {
  const capped = records.slice(0, MAX_GAME_HISTORY_RECORDS);
  await storage.setItem(GAME_HISTORY_STORAGE_KEY, JSON.stringify({
    version: GAME_HISTORY_VERSION,
    records: capped,
  }));
  return capped;
}

export async function saveGameHistoryRecord(
  record: GameHistoryRecord,
  storage: StateStorage = gamePersistStorage,
): Promise<GameHistoryRecord[]> {
  const existing = await loadGameHistory(storage);
  return writeGameHistory(appendHistoryRecord(existing, record), storage);
}

export async function deleteGameHistoryRecord(
  id: string,
  storage: StateStorage = gamePersistStorage,
): Promise<GameHistoryRecord[]> {
  const existing = await loadGameHistory(storage);
  return writeGameHistory(removeHistoryRecord(existing, id), storage);
}

export async function clearGameHistory(storage: StateStorage = gamePersistStorage): Promise<GameHistoryRecord[]> {
  return writeGameHistory([], storage);
}

let archiveLock = false;

export async function archiveCurrentGame(
  options: BuildHistoryOptions,
  storage: StateStorage = gamePersistStorage,
): Promise<GameHistoryRecord | null> {
  if (archiveLock) return null;
  const state = useGameStore.getState();
  if (state.historyRecordId) return null;
  if (options.outcome === 'win' && !options.winner && !options.winReason && !state.winResult) return null;
  archiveLock = true;
  try {
    const record = buildGameHistoryRecord(state, options);
    await saveGameHistoryRecord(record, storage);
    useGameStore.setState({
      historyRecordId: record.id,
      ...(options.outcome === 'win' && record.winner
        ? { winResult: state.winResult ?? { winner: record.winner, reason: record.winReason ?? '' } }
        : {}),
    });
    return record;
  } finally {
    archiveLock = false;
  }
}
