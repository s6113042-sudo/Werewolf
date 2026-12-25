import { FISH_ROLES, getRole, getRoleTeam, roleMechanic, type RoleDefinition } from '../data/roles';
import type { NightAction, RoleEntry } from '../store/gameStore';

export interface BoardState {
  weak: number[]; flares: number[]; marked: number[];
  pressure: Record<number, number>; health: Record<number, number>;
  vampireThirsty: Record<number, boolean>;
}
export const emptyBoardState = (): BoardState => ({ weak: [], flares: [], marked: [], pressure: {}, health: {}, vampireThirsty: {} });
export interface BoardContext { before: BoardState; night: number; dead: number[]; playerCount: number }
export const cloneBoard = (state: BoardState): BoardState => JSON.parse(JSON.stringify(state));
const unique = (values: number[]) => [...new Set(values)];
export function swapTarget(player: number, actions: NightAction[]): number {
  return actions.filter(a => a.magicianSwap && !actions.some(t => t.tricksterSwap && a.magicianSwap && t.tricksterSwap.length === 2 && a.magicianSwap.every(p => t.tricksterSwap!.includes(p)))).reduce((p, a) => p === a.magicianSwap![0] ? a.magicianSwap![1] : p === a.magicianSwap![1] ? a.magicianSwap![0] : p, player);
}
export function boardContext(actions: NightAction[]): BoardContext | undefined { return actions.find(a => a.boardContext)?.boardContext; }
export function roleForPlayer(player: number, cards: Record<number, { upper?: string; lower?: string }>, members: Record<string, number[]>, upperDead: number[] = []): string | undefined {
  return cards[player]?.[upperDead.includes(player) ? 'lower' : 'upper'] ?? Object.keys(members).find(id => members[id]?.includes(player));
}
export function getIlluminated(actions: NightAction[]): number[] {
  return unique(actions.filter(a => a.members.length && a.sunTarget !== undefined).map(a => swapTarget(a.sunTarget!, actions)));
}
export function getCircus(actions: NightAction[]): number[] {
  return unique(actions.filter(a => a.members.length).flatMap(a => a.circusTargets ?? []).map(p => swapTarget(p, actions)));
}
export function getWolfKnifeTargetError(target: number | undefined, actions: NightAction[]): string | undefined {
  if (target === undefined) return;
  const actual = swapTarget(target, actions);
  if (getIlluminated(actions).includes(actual)) return '該目標當晚受到照耀，不能指定狼刀。';
  const circus = getCircus(actions);
  if (circus.length && !circus.includes(actual)) return '狼刀只能選擇馬戲團成員：' + circus.map(p => p + '號').join('、');
}
export function fishCanAct(roleId: string, night: number): boolean {
  const rank = FISH_ROLES.indexOf(roleMechanic(roleId)!);
  return rank < 0 || night >= rank + 1;
}
export function vampireSequence(targets: number[], before: BoardState, roleAt: (p: number) => string | undefined) {
  const state = cloneBoard(before), deaths: number[] = [], reports: string[] = [];
  let available = true;
  for (const player of targets) {
    if (!available) return { error: '本晚吸血次數已用完；只有未虛弱神職可重置次數', state, deaths, reports, available };
    const role = getRole(roleAt(player));
    if (!role) return { error: '請先確認吸血目標的身分', state, deaths, reports, available };
    const weakened = state.weak.includes(player);
    available = !weakened && role.sideCategory === 'god';
    if (weakened) deaths.push(player); else state.weak.push(player);
    reports.push(`${player}號：${role.name}${weakened ? '，已虛弱，產生致死吸血效果（仍須檢查死亡免疫）' : '，獲得虛弱'}${available ? '；吸血次數重置' : ''}`);
  }
  return { error: null, state, deaths: unique(deaths), reports, available };
}
export function evaluateBoard(actions: NightAction[], roleAt: (p: number) => string | undefined) {
  const context = boardContext(actions);
  const state = cloneBoard(context?.before ?? emptyBoardState());
  // Normal status never carries across the boundary into a new night.
  state.vampireThirsty = {};
  const directDeaths: number[] = [], poisonDeaths: number[] = [], reports: string[] = [];
  state.flares = unique([...state.flares, ...getIlluminated(actions)]);
  for (const action of actions.filter(a => a.members.length)) {
    if (action.guiltMarkTarget !== undefined) state.marked = unique([...state.marked, swapTarget(action.guiltMarkTarget, actions)]);
  }
  for (const player of getCircus(actions)) state.pressure[player] = Math.max(0, (state.pressure[player] ?? 0) - 1);
  for (const action of actions.filter(a => a.members.length)) {
    if (roleMechanic(action.sourceRoleId ?? action.roleId) === 'vampire') for (const player of action.members) state.vampireThirsty[player] = true;
    if (action.vampireTargets) {
      const result = vampireSequence(action.vampireTargets.map(p => swapTarget(p, actions)), state, roleAt);
      state.weak = result.state.weak; reports.push(...result.reports); directDeaths.push(...result.deaths);
      if (action.vampireTargets.length) {
        const last = action.vampireTargets.at(-1)!;
        const target = swapTarget(last, actions);
        const wasWeak = state.weak.includes(target) && result.deaths.includes(target);
        for (const actor of action.members) state.vampireThirsty[actor] = wasWeak || getRoleTeam(roleAt(target)) === 'wolf';
      }
    }
    for (const p of action.guiltKillTargets ?? []) {
      const target = swapTarget(p, actions);
      if ((state.pressure[target] ?? 0) >= 2) directDeaths.push(target);
    }
    if (action.circusTargets?.length) {
      const troupe = action.circusTargets.map(p => swapTarget(p, actions));
      if (troupe.filter(p => getRoleTeam(roleAt(p)) === 'wolf').length > troupe.length / 2) directDeaths.push(...action.members);
    }
    if (action.toxicTarget !== undefined) poisonDeaths.push(swapTarget(action.toxicTarget, actions));
  }
  return { state, directDeaths: unique(directDeaths), poisonDeaths, reports };
}
export function sunConditions(state: BoardState, living: number[], roleAt: (p: number) => string | undefined, enabled: boolean) {
  if (!enabled || living.some(p => roleAt(p) === undefined)) return { deaths: [] as number[], specialWin: false };
  const wolves = living.filter(p => getRoleTeam(roleAt(p)) === 'wolf');
  const good = living.filter(p => getRoleTeam(roleAt(p)) !== 'wolf');
  return { deaths: wolves.length && wolves.every(p => state.flares.includes(p))
    ? living.filter(p => roleMechanic(roleAt(p)) === 'sun_knight') : [],
    specialWin: good.length > 0 && good.every(p => state.flares.includes(p)) };
}
export function nearestFisher(actor: number, playerCount: number, dead: number[], roleAt: (p: number) => string | undefined, night: number): string {
  const living = Array.from({ length: playerCount }, (_, i) => i + 1).filter(p => !dead.includes(p));
  const index = living.indexOf(actor);
  if (index < 0) return '等距';
  let clockwise = Infinity, counter = Infinity;
  for (let distance = 0; distance < living.length; distance++) {
    const right = living[(index + distance) % living.length], left = living[(index - distance + living.length) % living.length];
    if (FISH_ROLES.includes(roleMechanic(roleAt(right))!) && fishCanAct(roleAt(right)!, night)) clockwise = Math.min(clockwise, distance);
    if (FISH_ROLES.includes(roleMechanic(roleAt(left))!) && fishCanAct(roleAt(left)!, night)) counter = Math.min(counter, distance);
  }
  return clockwise === counter ? '等距' : clockwise < counter ? '順時針' : '逆時針';
}
export function recordPressureVote(state: BoardState, target: number | null, voters: number[]): BoardState {
  const next = cloneBoard(state);
  if (target !== null && state.marked.includes(target)) for (const voter of unique(voters)) next.pressure[voter] = (next.pressure[voter] ?? 0) + 1;
  return next;
}
export function replacementDeck(roles: RoleEntry[], random = Math.random): RoleEntry[] {
  const count = roles.find(r => r.roleId === 'nurarihyon')?.count ?? 0;
  const gods = roles.flatMap(r => getRole(r.roleId)?.sideCategory === 'god' ? Array.from({ length: r.count }, () => r.roleId) : []);
  if (gods.length < count) throw new Error('神職張數不足，無法加入這些滑瓢鬼');
  const result = roles.filter(r => r.roleId !== 'nurarihyon').map(r => ({ ...r }));
  for (let i = 0; i < count; i++) {
    const index = Math.min(gods.length - 1, Math.floor(random() * gods.length));
    const base = gods.splice(index, 1)[0];
    result.find(r => r.roleId === base)!.count--;
    const id = 'nurarihyon_' + base;
    const entry = result.find(r => r.roleId === id);
    if (entry) entry.count++; else result.push({ roleId: id, count: 1 });
  }
  return result.filter(r => r.count > 0);
}
export function configurationError(roles: RoleEntry[], playerCount: number, mode: 'single' | 'dual'): string | null {
  const count = (id: string) => roles.find(r => r.roleId === id)?.count ?? 0;
  const required = playerCount * (mode === 'dual' ? 2 : 1) + (count('thief') ? 2 : 0) + count('nurarihyon');
  if (roles.reduce((n, r) => n + r.count, 0) !== required) return `需要${required}張配置牌`;
  if (roles.filter(r => getRole(r.roleId)?.sideCategory === 'god').reduce((n, r) => n + r.count, 0) < count('nurarihyon')) return '神職張數不足';
  if (FISH_ROLES.some(id => count(id) > 1)) return '每種漁民最多一張';
  if (count('zombie') > 1) return '殭屍最多一張';
  return null;
}
export function boardOrderError(order: string[]): string | null {
  const mechanics = order.map(id => roleMechanic(id)!);
  if (!mechanics.some(id => ['vampire','sun_knight','clown','guilt',...FISH_ROLES].includes(id))) return null;
  const before = (first: string, later: string[]) => !mechanics.includes(first) || !mechanics.some(id => later.includes(id)) ||
    mechanics.lastIndexOf(first) < Math.min(...mechanics.map((id,i) => later.includes(id) ? i : Infinity));
  if (!before('magician', ['sun_knight','vampire','werewolf','clown','guilt',...FISH_ROLES])) return '魔術師須先完成號碼牌交換，再執行新板指定目標技能。';
  if (!before('sun_knight', ['vampire','werewolf','guilt',...FISH_ROLES])) return '太陽騎士須先於吸血鬼與狼隊指定目標技能。';
  if (!before('clown', ['werewolf','guilt'])) return '小丑須先公布馬戲團並減壓，再執行狼刀與愧疚處決。';
  const fish = mechanics.filter(id => FISH_ROLES.includes(id));
  if (fish.some((id,i) => i > 0 && FISH_ROLES.indexOf(id) < FISH_ROLES.indexOf(fish[i-1]))) return '漁人依重、中、輕、健順序獨立出刀。';
  return null;
}
