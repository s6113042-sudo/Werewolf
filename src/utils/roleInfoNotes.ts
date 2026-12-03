import { RuleOptions, GameMode, SingleWinRule } from '../store/gameStore';

export function getRoleOptionNotes(
  roleId: string,
  ruleOptions: RuleOptions,
  gameMode: GameMode,
  singleWinRule: SingleWinRule,
): string[] {
  const notes: string[] = [];

  if (roleId === 'idiot') {
    notes.push(
      ruleOptions.idiotFlippedCanVote
        ? '目前規則：翻牌後保留投票權。'
        : '目前規則：翻牌後不能投票（預設）。',
    );
    if (gameMode === 'single' && singleWinRule === 'edge') {
      notes.push(
        ruleOptions.idiotFlippedCountsAsGod
          ? '目前規則：屠邊時翻牌白痴仍算存活神職（追刀）。'
          : '目前規則：屠邊時翻牌白痴不算存活神職（預設）。',
      );
    }
  }

  if (roleId === 'gargoyle') {
    notes.push(
      ruleOptions.gargoyleMode === 'ambush'
        ? '目前規則：偷襲，打中神職即死亡。'
        : '目前規則：官方，每晚查驗具體身分（預設）。',
    );
  }

  if (roleId === 'blood_moon') {
    notes.push(
      ruleOptions.bloodMoonMode === 'night_delay'
        ? '目前規則：夜晚發動，延後公布死訊。'
        : '目前規則：官方，白天自爆後入夜封印神職（預設）。',
    );
  }

  if (roleId === 'witch_hunter') {
    notes.push(
      ruleOptions.witchHunterFromNight2
        ? '目前規則：第二晚起才能狩獵。'
        : '目前規則：第一晚就能狩獵（預設）。',
    );
  }

  if (roleId === 'dreamwalker') {
    notes.push(
      ruleOptions.dreamwalkerDeathSealsSkills
        ? '目前規則：因攝夢死亡的神職／狼王不能發動死亡技能（預設）。'
        : '目前規則：因攝夢死亡的神職／狼王仍可發動死亡技能。',
    );
  }

  if (roleId === 'magician') {
    notes.push(
      ruleOptions.magicianSwapOncePerPlayer
        ? '目前規則：每個號碼整局只能被換一次（預設）。'
        : '目前規則：號碼被換的次數不限。',
    );
  }

  return notes;
}
