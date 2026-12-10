import { applyMagicSwapTarget, getMagicSwap, NightRecord } from '../store/gameStore';

export interface StatusMarker {
  key: string;
  text: string;
}

export interface PlayerStatusInput {
  player: number;
  isDead: boolean;
  /** 上一晚（白天階段＝剛結束的那一晚）的行動 */
  lastNightActions: NightRecord['actions'];
  guardedPlayers: number[];
  poisonedPlayers: number[];
  blackMarket?: { luckyPlayer?: number; gift?: 'check' | 'poison' | 'gun'; failed: boolean };
  /** 持有槍（獵人、狼王、機械狼學獵人、幸運兒獵槍）但因毒殺／封印不能開槍 */
  cannotShoot: boolean;
  lostVote: boolean;
  idiotFlipped: boolean;
}

/** 白天玩家格子下方的狀態標記（主持人需要記住的狀態）。 */
export function getPlayerStatusMarkers(input: PlayerStatusInput): StatusMarker[] {
  const markers: StatusMarker[] = [];
  if (input.isDead) markers.push({ key: 'dead', text: '💀死' });
  if (input.guardedPlayers.includes(input.player)) markers.push({ key: 'guarded', text: '🛡️守' });
  if (input.poisonedPlayers.includes(input.player)) markers.push({ key: 'poisoned', text: '☠️毒' });
  const bm = input.blackMarket;
  if (bm && !bm.failed && bm.luckyPlayer === input.player && bm.gift) {
    const giftText = bm.gift === 'check' ? '🔍' : bm.gift === 'poison' ? '☠️' : '🔫';
    markers.push({ key: 'lucky', text: `💰${giftText}` });
  }
  if (input.cannotShoot) markers.push({ key: 'no_gun', text: '🚫🔫' });
  if (input.lostVote) markers.push({ key: 'lost_vote', text: '🚫🗳️' });
  if (input.idiotFlipped) markers.push({ key: 'idiot', text: '😶翻' });
  return markers;
}

/** 某一晚被守衛／機械守衛守護的玩家（未套用魔術師交換的畫面號碼）。 */
export function getGuardedPlayers(actions: NightRecord['actions']): number[] {
  const result = new Set<number>();
  const magicSwap = getMagicSwap(actions);
  for (const action of actions) {
    if (action.roleId === 'guard' && action.protectTarget !== undefined) {
      result.add(applyMagicSwapTarget(action.protectTarget, magicSwap)!);
    }
    if (action.mechWolfProtectTarget !== undefined) {
      result.add(applyMagicSwapTarget(action.mechWolfProtectTarget, magicSwap)!);
    }
  }
  return [...result];
}

/** 某一晚被毒藥指定的玩家（女巫、靈狼、機械狼、幸運兒）。 */
export function getPoisonedPlayers(actions: NightRecord['actions']): number[] {
  const result = new Set<number>();
  const magicSwap = getMagicSwap(actions);
  const add = (target: number | undefined, swapped = true) => {
    if (target === undefined) return;
    result.add(swapped ? applyMagicSwapTarget(target, magicSwap)! : target);
  };
  for (const action of actions) {
    if (action.roleId === 'witch') add(action.poisonTarget);
    add(action.spiritWolfPoisonTarget);
    add(action.mechWolfPoisonTarget);
    // 幸運兒毒藥不套用魔術師交換
    if (action.roleId === 'black_market') add(action.luckyPoisonTarget, false);
  }
  return [...result];
}
