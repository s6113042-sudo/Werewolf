import type { GameConfigSnapshot } from '../store/gameStore';
const board = (name: string, entries: Array<[string, number]>): GameConfigSnapshot => ({
  name, mode: 'single', playerCount: 12, selectedRoles: entries.map(([roleId, count]) => ({ roleId, count })),
  goldenBabyConfig: { min: 0, max: 0 }, singleWinRule: 'edge', sheriffExplosionRule: 'none',
});
export const SINGLE_BOARDS: GameConfigSnapshot[] = [
  board('吸血鬼太陽騎士', [['werewolf', 3], ['vampire', 1], ['seer', 1], ['witch', 1], ['executioner', 1], ['sun_knight', 1], ['villager', 4]]),
  board('愧疚小丑', [['werewolf', 3], ['guilt', 1], ['seer', 1], ['witch', 1], ['hunter', 1], ['clown', 1], ['villager', 4]]),
  board('漁人漁夫', [['fisher_heavy', 1], ['fisher_medium', 1], ['fisher_light', 1], ['fisher_healthy', 1], ['seer', 1], ['poisoner', 1], ['plague_doctor', 1], ['old_fisherman', 1], ['villager', 4]]),
];
