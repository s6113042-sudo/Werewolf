import { RuleOptions, GameMode, SingleWinRule, DEFAULT_RULE_OPTIONS } from '../store/gameStore';

export interface RoleRuleVariant {
  id: string;
  label: string;
  explanation: string;
  isDefault: boolean;
  isSelected: boolean;
}

export interface RoleRuleGroup {
  title: string;
  variants: RoleRuleVariant[];
}

function variants<T>(
  selected: T,
  defaultValue: T,
  items: Array<{ value: T; label: string; explanation: string }>,
): RoleRuleVariant[] {
  return items.map(item => ({
    id: String(item.value),
    label: item.label,
    explanation: item.explanation,
    isDefault: item.value === defaultValue,
    isSelected: item.value === selected,
  }));
}

export function getRoleRuleGroups(
  roleId: string,
  ruleOptions: RuleOptions,
  gameMode: GameMode,
  singleWinRule: SingleWinRule,
): RoleRuleGroup[] {
  const groups: RoleRuleGroup[] = [];

  if (roleId === 'idiot') {
    groups.push({
      title: '翻牌後投票權',
      variants: variants(ruleOptions.idiotFlippedCanVote, DEFAULT_RULE_OPTIONS.idiotFlippedCanVote, [
        {
          value: false,
          label: '不能投票',
          explanation: '被票出翻牌後失去投票權，但仍留在場上。',
        },
        {
          value: true,
          label: '保留投票權',
          explanation: '被票出翻牌後仍可投票。',
        },
      ]),
    });
    if (gameMode === 'single' && singleWinRule === 'edge') {
      groups.push({
        title: '屠邊時翻牌白痴是否算神職（追刀）',
        variants: variants(ruleOptions.idiotFlippedCountsAsGod, DEFAULT_RULE_OPTIONS.idiotFlippedCountsAsGod, [
          {
            value: false,
            label: '不算存活神職',
            explanation: '屠邊判定時，已翻牌的白痴不計為還活著的神職。',
          },
          {
            value: true,
            label: '仍算存活神職',
            explanation: '屠邊判定時，已翻牌的白痴仍計為還活著的神職。',
          },
        ]),
      });
    }
  }

  if (roleId === 'gargoyle') {
    groups.push({
      title: '石像鬼技能',
      variants: variants(ruleOptions.gargoyleMode, DEFAULT_RULE_OPTIONS.gargoyleMode, [
        {
          value: 'official',
          label: '官方：查驗具體身分',
          explanation: '每晚查驗一名其他玩家的具體身分，待其他狼人全數出局後才加入狼刀。',
        },
        {
          value: 'ambush',
          label: '偷襲：打中神職即死亡',
          explanation: '舊版規則：夜間偷襲，若目標是神職則該玩家死亡。',
        },
      ]),
    });
  }

  if (roleId === 'blood_moon') {
    groups.push({
      title: '血月使徒發動方式',
      variants: variants(ruleOptions.bloodMoonMode, DEFAULT_RULE_OPTIONS.bloodMoonMode, [
        {
          value: 'day_explode',
          label: '官方：白天自爆後入夜封印神職',
          explanation: '白天自爆後，當晚所有神職夜間與死亡技能都會被封印。',
        },
        {
          value: 'night_delay',
          label: '夜晚發動，延後公布死訊',
          explanation: '舊版規則：夜晚發動技能，死訊延後公布，看起來會像平安夜。',
        },
      ]),
    });
  }

  if (roleId === 'witch_hunter') {
    groups.push({
      title: '獵魔人何時能狩獵',
      variants: variants(ruleOptions.witchHunterFromNight2, DEFAULT_RULE_OPTIONS.witchHunterFromNight2, [
        {
          value: false,
          label: '第一晚就能狩獵',
          explanation: '第一晚起就可以選擇一名玩家狩獵（不能選自己）。',
        },
        {
          value: true,
          label: '第二晚起才能狩獵',
          explanation: '第一晚不能狩獵，從第二晚開始才能發動。',
        },
      ]),
    });
  }

  if (roleId === 'dreamwalker') {
    groups.push({
      title: '因攝夢死亡能否發動技能',
      variants: variants(ruleOptions.dreamwalkerDeathSealsSkills, DEFAULT_RULE_OPTIONS.dreamwalkerDeathSealsSkills, [
        {
          value: true,
          label: '不能發動死亡技能',
          explanation: '因攝夢死亡的神職／狼王，不能再發動死亡技能。',
        },
        {
          value: false,
          label: '仍可發動死亡技能',
          explanation: '因攝夢死亡的神職／狼王，仍可發動死亡技能。',
        },
      ]),
    });
  }

  if (roleId === 'magician') {
    groups.push({
      title: '魔術師交換次數',
      variants: variants(ruleOptions.magicianSwapOncePerPlayer, DEFAULT_RULE_OPTIONS.magicianSwapOncePerPlayer, [
        {
          value: true,
          label: '每個號碼整局只能被換一次',
          explanation: '同一個玩家號碼，整局最多只能被魔術師換過一次。',
        },
        {
          value: false,
          label: '不限次數',
          explanation: '同一個玩家號碼可以被重複交換。',
        },
      ]),
    });
  }

  return groups;
}
