import { getRole, roleMechanic, FISH_ROLES, getForcedCardSlot, isRoleAvailableInMode, type IdentityConfirmationDefinition } from '../data/roles';

export interface IdentityConfirmationRecord {
  key: string;
  sourceRoleId: string;
  night: number;
  answers: Record<string, number[]>;
}
export interface IdentityContext {
  gameMode: 'single' | 'dual';
  currentNight: number;
  selectedRoles: Array<{ roleId: string; count: number }>;
  history: IdentityConfirmationRecord[];
}
export interface IdentityTask {
  id: string;
  prompt: string;
  roleId?: string;
}
export interface PendingIdentityConfirmation {
  key: string;
  sourceRoleId: string;
  title: string;
  definition: IdentityConfirmationDefinition;
  tasks: IdentityTask[];
}

export function getIdentityConfirmations(context: IdentityContext): PendingIdentityConfirmation[] {
  const configured = context.selectedRoles.filter(entry => entry.count > 0 && isRoleAvailableInMode(entry.roleId, context.gameMode));
  const requirements = configured.flatMap(entry => {
    const role = getRole(entry.roleId);
    return (role?.identityConfirmations ?? []).flatMap(definition => {
      const key = definition.sharedKey ?? `${entry.roleId}:${definition.id}`;
      const prior = context.history.filter(record => record.key === key);
      const schedule = definition.scheduleByMode?.[context.gameMode] ?? definition.schedule;
      const first = schedule.firstNight ?? 1;
      const interval = schedule.everyNights ?? 1;
      if (context.currentNight < first || interval < 1 || (context.currentNight - first) % interval !== 0 ||
        prior.some(record => record.night === context.currentNight) ||
        (schedule.maxTimes !== null && prior.length >= schedule.maxTimes)) return [];
      const tasks = definition.steps.flatMap(step => {
        if (step.kind === 'acknowledge') return [{ id: step.id, prompt: step.prompt }];
        return configured.filter(target => {
          const targetRole = getRole(target.roleId);
          return !targetRole?.isExtraOption && (step.roleIds?.includes(target.roleId) ||
            ((targetRole?.sideCategory === 'god' || !!targetRole?.copiedFrom) && step.categories?.includes('god')) ||
            (targetRole?.sideCategory === 'wolf' && step.categories?.includes('wolf')));
        }).map(target => ({ id: `${step.id}:${target.roleId}`, roleId: target.roleId, prompt: `${step.prompt}（${getRole(target.roleId)?.name}）` }));
      });
      if (tasks.length === 0) return [];
      return [{ key, sourceRoleId: entry.roleId, title: definition.title, definition, tasks }];
    });
  });
  const fish = configured.filter(r => FISH_ROLES.includes(r.roleId));
  if (fish.length && !context.history.some(r => r.key === 'fish_discussion' && r.night === context.currentNight)) {
    const names = fish.filter(r => FISH_ROLES.indexOf(r.roleId) + 1 >= context.currentNight).map(r => getRole(r.roleId)?.name).join('、');
    const definition = { id: 'fish_discussion', title: '漁民共同討論與轉化', schedule: { maxTimes: null }, steps: [] };
    requirements.push({ key: 'fish_discussion', sourceRoleId: fish[0].roleId, title: definition.title, definition,
      tasks: [...fish.map(r => ({ id: 'fish_identity:' + r.roleId, roleId: r.roleId, prompt: '確認' + getRole(r.roleId)?.name + '的存活位置（僅確認，不出刀）' })), { id: 'discussion', prompt: '僅叫醒尚未轉化且存活的漁民：' + (names || '無') + '。討論後閉眼，再按固定重中輕健順位轉化本晚漁民（死亡不跳順位）。漁人不得參與討論。' }] });
  }
  return requirements;
}

export function canConfirmActiveCard(
  roleId: string, player: number, gameMode: 'single' | 'dual',
  cards: Record<number, { upper?: string; lower?: string }>, upperDead: number[], dead: number[],
): boolean {
  if (dead.includes(player) || !isRoleAvailableInMode(roleId, gameMode)) return false;
  const slot = gameMode === 'dual' && upperDead.includes(player) ? 'lower' : 'upper';
  const forced = getForcedCardSlot(roleId);
  if (gameMode === 'dual' && forced && forced !== slot) return false;
  return cards[player]?.[slot] === undefined || cards[player]?.[slot] === roleId;
}
