/**
 * 空過確認：主持人讓某個角色「不使用／空過」技能時，先跳出確認視窗。
 * 若這個角色本來就不能使用技能（已死亡、被封印、沒有可用目標），就不需要確認。
 */

export interface NightSkipInput {
  roleId: string;
  /** 角色本人存活且可行動（未被封印、未被燒成民） */
  canUseRoleSkill: boolean;
  /** 本晚這個角色畫面上可選的行動按鈕 key */
  availableActionKeys: string[];
  /** 各行動按鈕已選的目標數 */
  selectedTargetCounts: Record<string, number>;
  /** 盲人武士：選了「依僧侶票擊殺」 */
  blindSwordsmanMonkStrike?: boolean;
  witch?: { choice: 'save' | 'poison' | null; canSave: boolean; canPoison: boolean };
  seerCheckTarget?: number;
  /** 血月使徒舊版延後公布 */
  bloodMoon?: { nightDelayMode: boolean; activated: boolean };
  sharpshooterDeclared?: boolean;
  thiefChosen?: boolean;
  mummySelected?: boolean;
  blackMarket?: {
    canGive: boolean;
    giftChosen: boolean;
    giftTarget?: number;
    luckySkill: 'check' | 'poison' | null;
    luckyTarget?: number;
  };
}

export interface SkipConfirm {
  title: string;
  message: string;
}

const ROLE_NAMES: Record<string, string> = {
  werewolf: '狼人',
  guard: '守衛',
  witch: '女巫',
  seer: '預言家',
  medium: '通靈師',
  dreamwalker: '攝夢人',
  crow: '烏鴉',
  cupid: '丘比特',
  magician: '魔術師',
  trickster: '詭術師',
  witch_hunter: '獵魔人',
  gargoyle: '石像鬼',
  anubis: '阿努比斯',
  tengu: '天狗',
  spirit_wolf: '靈狼',
  mech_wolf: '機械狼',
  shaman: '薩滿',
  slave_trader: '奴隸販子',
  big_gray_wolf: '大灰狼',
  fire_wolf: '火狼',
  blind_swordsman: '盲人武士',
  blood_moon: '血月使徒',
  sharpshooter: '神射手',
  thief: '盜賊',
  mummy: '木乃伊',
  black_market: '黑市商人',
  fortune_teller: '占卜師',
  mask: '假面',
  nightmare: '夢魘',
  wolf_elder: '狼兄',
  wolf_younger: '狼弟',
  wolf_beauty: '狼美人',
  evil_knight: '惡靈騎士',
  black_wolf_king: '黑狼王',
};

export function nightRoleName(roleId: string): string {
  return ROLE_NAMES[roleId] ?? '此角色';
}

function confirm(message: string): SkipConfirm {
  return { title: '確認空過？', message };
}

/** 回傳需要確認的內容；不需要確認時回傳 null。 */
export function getNightSkipConfirm(input: NightSkipInput): SkipConfirm | null {
  const name = nightRoleName(input.roleId);
  const hasTarget = (key: string) => (input.selectedTargetCounts[key] ?? 0) > 0;

  if (input.roleId === 'black_market') {
    const bm = input.blackMarket;
    if (!bm) return null;
    const skippedParts: string[] = [];
    if (bm.canGive && !(bm.giftChosen && bm.giftTarget !== undefined)) skippedParts.push('送出禮物');
    if (bm.luckySkill !== null && bm.luckyTarget === undefined) {
      skippedParts.push(bm.luckySkill === 'check' ? '幸運兒查驗' : '幸運兒毒藥');
    }
    if (skippedParts.length === 0) return null;
    return confirm(`黑市商人本晚沒有${skippedParts.join('、')}，確定要空過嗎？`);
  }

  if (!input.canUseRoleSkill) return null;

  switch (input.roleId) {
    case 'witch': {
      const w = input.witch;
      if (!w) return null;
      if (w.choice === 'save' || (w.choice === 'poison')) return null;
      if (!w.canSave && !w.canPoison) return null;
      return confirm('女巫本晚沒有使用解藥或毒藥，確定要空過嗎？');
    }
    case 'seer':
      return input.seerCheckTarget === undefined ? confirm('預言家本晚沒有查驗，確定要空過嗎？') : null;
    case 'blood_moon':
      if (!input.bloodMoon?.nightDelayMode) return null;
      return input.bloodMoon.activated ? null : confirm('血月使徒本晚沒有發動技能，確定要空過嗎？');
    case 'sharpshooter':
      return input.sharpshooterDeclared ? null : confirm('神射手本晚沒有宣告發動技能，確定要空過嗎？');
    case 'thief':
      return input.thiefChosen ? null : confirm('盜賊沒有選擇角色牌，確定要跳過嗎？');
    case 'nightmare':
      return hasTarget('fear') ? null : confirm('夢魘本晚沒有恐懼任何人，確定是否空過？');
    case 'wolf_younger':
      return hasTarget('youngerkill') ? null : confirm('狼弟本晚沒有使用覺醒刀，確定是否空過？');
    case 'mummy':
      return input.mummySelected ? null : confirm('木乃伊沒有選擇要封印的神職，確定要空過嗎？');
    case 'wolf_beauty':
      if (!input.availableActionKeys.includes('charm')) return null;
      return hasTarget('charm') ? null : confirm('狼美人本晚沒有魅惑任何人，確定要空過嗎？');
    default:
      break;
  }

  if (input.availableActionKeys.length === 0) return null;

  // 假面：查驗與給面具是兩個獨立行動，任一個沒做都要確認。
  if (input.roleId === 'mask') {
    const skippedParts: string[] = [];
    if (input.availableActionKeys.includes('maskcheck') && !hasTarget('maskcheck')) skippedParts.push('查驗');
    if (input.availableActionKeys.includes('maskgive') && !hasTarget('maskgive')) skippedParts.push('給面具');
    if (skippedParts.length === 0) return null;
    return confirm(`假面本晚沒有${skippedParts.join('、')}，確定要空過嗎？`);
  }
  if (input.roleId === 'fortune_teller') {
    return hasTarget('fortunelock') ? null : confirm('占卜師本晚沒有發動神算鎖定，確定要空過嗎？');
  }
  const used = input.availableActionKeys.some(hasTarget) ||
    (input.roleId === 'blind_swordsman' && input.blindSwordsmanMonkStrike === true);
  if (used) return null;

  if (input.roleId === 'werewolf') return confirm('狼人今晚沒有刀人（空刀），確定要空過嗎？');
  if (input.roleId === 'guard') return confirm('守衛本晚沒有守護任何人，確定要空過嗎？');
  return confirm(`${name}本晚沒有使用技能，確定要空過嗎？`);
}

/** 白天：死亡技能（獵人開槍／狼王帶人等）沒有選目標就繼續。 */
export function getDayDeathSkillSkipConfirm(action: '開槍' | '帶人', actorLabel: string): SkipConfirm {
  return confirm(`${actorLabel}沒有選擇${action}目標，確定要放棄${action}嗎？`);
}

/** 白天：定序王子按「不發動」。技能保留到之後的白天，但本次投票結果會直接確定。 */
export function getSequencePrinceSkipConfirm(player: number): SkipConfirm {
  return {
    title: '確認不發動？',
    message: `${player}號定序王子這次不翻牌，本次投票結果會直接確定（技能保留到之後的白天）。確定不發動嗎？`,
  };
}
