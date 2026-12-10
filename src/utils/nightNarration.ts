import { ROLES } from '../data/roles';

export type NarrationStage = 'wake' | 'action' | 'close';

export const STAGE_ORDER: NarrationStage[] = ['wake', 'action', 'close'];

export const STAGE_LABELS: Record<NarrationStage, string> = {
  wake: '睜眼',
  action: '行動',
  close: '閉眼',
};

export const NIGHT_START_LINE = '天黑請閉眼。';
export const NIGHT_END_LINE = '天亮了，請大家睜眼。';

export interface NarrationContext {
  isFirstStep?: boolean;
  /** 角色已死亡 / 被封印 / 不在場：仍要照常唸睜眼與閉眼，避免洩漏資訊 */
  skillUnavailable?: boolean;
  // 女巫
  wolfKillTarget?: number;
  saveUsed?: boolean;
  poisonUsed?: boolean;
  witchSelfSaveBlocked?: boolean;
  // 預言家
  seerTarget?: number;
  seerResult?: 'wolf' | 'good';
  // 石像鬼
  gargoyleMode?: 'official' | 'ambush';
  gargoyleTarget?: number;
  gargoyleRoleName?: string;
  // 通靈師
  mediumTarget?: number;
  mediumRoleName?: string;
  // 獵魔人 / 魔術師規則選項
  witchHunterBlocked?: boolean;
  magicianSwapOnce?: boolean;
  // 獵人 / 狼王
  deathAbilityStatuses?: { player: number; status: 'can_trigger' | 'poisoned' | 'sealed' }[];
  deathAbilityPending?: boolean;
  // 機械狼已學到獵人（死亡時才發動技能）
  mechWolfGun?: boolean;
  // 守墓人
  gravediggerInfo?: { player: number; isWolf: boolean } | null;
  hasLastExile?: boolean;
}

export interface NightNarration {
  roleName: string;
  stages: Record<NarrationStage, string[]>;
}

const NO_ACTION_LINE = '此身分沒有夜間行動，請稍作停頓，不要洩漏身分。';
const NOT_AVAILABLE_LINE = '（此角色目前無法行動，請照常停頓數秒，避免洩漏資訊。）';

function roleNameOf(roleId: string): string {
  return ROLES.find(r => r.id === roleId)?.name ?? roleId;
}

function actionLinesFor(roleId: string, name: string, ctx: NarrationContext): string[] {
  switch (roleId) {
    case 'werewolf':
      return ['請確認隊友。', '請選擇今晚要刀的玩家。'];
    case 'shapeshifter':
      return ['變形怪與狼人同時睜眼，請確認隊友。', '請共同選擇今晚要刀的玩家。'];
    case 'white_wolf':
      return ['請確認身分。白狼王只能在白天自爆，夜晚不可自爆。'];
    case 'wolf_king':
    case 'black_wolf_king':
    case 'hunter': {
      const verb = roleId === 'wolf_king' ? '帶人' : '開槍';
      if (ctx.deathAbilityPending) {
        return [`請先完成女巫回合，再告知${name}技能狀態。`];
      }
      const statuses = ctx.deathAbilityStatuses ?? [];
      if (statuses.length === 0) {
        return [`請看我的手勢：大拇指向上可以${verb}，向下不能${verb}。`];
      }
      return statuses.map(({ player, status }) => {
        if (status === 'can_trigger') return `${player}號：你的技能狀態是——可以${verb}。（大拇指向上）`;
        if (status === 'poisoned') return `${player}號：你的技能狀態是——不能${verb}（被毒殺）。（大拇指向下）`;
        return `${player}號：你的技能狀態是——今晚不能${verb}（被封印）。（大拇指向下）`;
      });
    }
    case 'witch': {
      const lines: string[] = [];
      lines.push(
        ctx.wolfKillTarget !== undefined
          ? `昨晚 ${ctx.wolfKillTarget} 號被殺。`
          : '昨晚是平安夜，沒有人被殺。',
      );
      if (ctx.saveUsed) lines.push('解藥已用完。');
      else if (ctx.witchSelfSaveBlocked) lines.push('被殺的人是你自己，不能使用解藥。');
      else if (ctx.wolfKillTarget !== undefined) lines.push('是否使用解藥？');
      if (ctx.poisonUsed) lines.push('毒藥已用完。');
      else lines.push('是否使用毒藥？要毒誰？');
      return lines;
    }
    case 'seer': {
      const lines = ['請選擇要查驗的玩家。'];
      if (ctx.seerTarget !== undefined && ctx.seerResult) {
        lines.push(`${ctx.seerTarget} 號，他的身分是——${ctx.seerResult === 'wolf' ? '狼人（大拇指向下）' : '好人（大拇指向上）'}。`);
      }
      return lines;
    }
    case 'guard':
      return ['請選擇今晚要守護的玩家。', '（可以守護自己，但不能連續兩晚守護同一人。）'];
    case 'dreamwalker':
      return ['請選擇今晚要攝夢的玩家。', '（不能選自己；連續兩晚選同一人，對方會死亡。）'];
    case 'magician':
      return [
        '請選擇兩名玩家交換號碼牌。',
        ctx.magicianSwapOnce === false
          ? '（今晚針對其中一人的技能，會作用到另一人身上。）'
          : '（每個號碼整局只能被交換一次。今晚針對其中一人的技能，會作用到另一人身上。）',
      ];
    case 'gargoyle': {
      if (ctx.gargoyleMode === 'ambush') {
        return ['請選擇要偷襲的玩家。', '（若對方是神職，對方死亡。）'];
      }
      const lines = ['請選擇要查驗的玩家。'];
      if (ctx.gargoyleTarget !== undefined) {
        lines.push(`${ctx.gargoyleTarget} 號，他的具體身分是——${ctx.gargoyleRoleName ?? '未知'}。`);
      }
      return lines;
    }
    case 'medium': {
      const lines = ['請選擇要查驗的玩家。', '（可以重複查驗同一人；結果是具體身分。）'];
      if (ctx.mediumTarget !== undefined) {
        lines.push(`${ctx.mediumTarget} 號，他的具體身分是——${ctx.mediumRoleName ?? '未知'}。`);
      }
      return lines;
    }
    case 'gravedigger': {
      if (ctx.hasLastExile === false) return ['昨天沒有人被放逐，沒有資訊可以公布。'];
      if (ctx.gravediggerInfo === null) return ['（上牌已死，不公布任何資訊。）'];
      if (ctx.gravediggerInfo) {
        return [
          `昨天被放逐的 ${ctx.gravediggerInfo.player} 號，是——${ctx.gravediggerInfo.isWolf ? '狼人（大拇指向下）' : '好人（大拇指向上）'}。`,
        ];
      }
      return ['昨天被放逐的玩家，是好人還是狼人？（大拇指向上為好人，向下為狼人）'];
    }
    case 'witch_hunter':
      return ctx.witchHunterBlocked
        ? ['第一晚不能狩獵，請稍作停頓。']
        : ['請選擇要狩獵的玩家。', '（不能選自己；對方是狼人則他死亡，否則獵魔人自己死亡。）'];
    case 'cupid':
      return ['請選擇兩名玩家成為戀人。', '戀人請互相確認身分。'];
    case 'thief':
      return ['請從這兩張牌中選一張。（有狼人牌必須選狼人。）'];
    case 'crow':
      return ['請選擇要環繞的玩家。', '（對方明天放逐投票時不能被投。）'];
    case 'nightmare':
      return ['請選擇要恐懼的玩家。', '（不能選自己，也不能連續兩晚恐懼同一人；也可以空過。被恐懼的神職今晚不能發動技能；被恐懼的狼人會讓今晚狼刀落空。）'];
    case 'wolf_elder':
      return ['請確認身分。第一晚與狼弟互相確認身分，之後與狼隊一起刀人。'];
    case 'wolf_younger':
      return ['狼兄還在時不參加狼隊討論與刀人；狼兄出局後的下一晚覺醒，可使用一次覺醒刀（可空過，空過後作廢）。'];
    case 'tengu':
      return ['請選擇今晚要擊殺的玩家，也可以不殺。'];
    case 'anubis':
      return ['請選擇兩名玩家放上天秤。', '（已上過天秤的玩家不能再選。）'];
    case 'fortune_teller':
      return ['是否發動「神算」？（整局一次）請選擇一名存活玩家（可選自己）；該玩家與其左右存活鄰座當晚將被鎖定，也可以不發動。'];
    case 'bear_tamer':
      return ['請確認身分。明天天亮時，我會宣布「熊叫了」或「熊沒有叫」。'];
    case 'blood_moon':
      return ['請確認身分。白天自爆後，當晚所有神職技能都會被封印。'];
    case 'sharpshooter':
      return ['你是否要發動技能？（一次性技能）'];
    case 'trickster':
      return ['請選擇兩名玩家交換號碼。每個號碼整局只能被你換一次；每晚都可以空過。交換只影響今天白天的放逐結果。'];
    case 'black_market':
      return ['整局一次，請選擇「查驗」「毒藥」「獵槍」其中一種，交給一名你以外的玩家；也可以先不送。如果你把禮物交給狼人，交易失敗，你會出局。'];
    case 'hidden_wolf':
      return ['（僅第一晚）請確認身分。我會告訴你狼隊的號碼，他們不會知道你是隱狼。你全程沒有刀。'];
    case 'mask':
      return ['（第二晚起）你可以詢問一名玩家是否在舞池，再選一名玩家給予面具；也可以都不做。首夜只需確認身分。'];
    case 'dancer':
      return ['（第二晚起）請選 3 名存活玩家進入舞池，可以包含自己；不能空舞，也不能選已進過舞池或已死亡的玩家。第一晚只需確認身分，不能跳舞。'];
    case 'spirit_wolf':
      return ['請選擇要模仿的出局玩家，或使用已模仿的技能。'];
    case 'mech_wolf':
      if (ctx.mechWolfGun) {
        return ['你學到的是獵人，夜間沒有動作。死亡時我會確認是否可以發動技能（被毒殺則不能發動）。'];
      }
      return ['若尚未學習，請選擇一名玩家學習，我會告訴你他的身分；若已學習，請使用學到的技能。'];
    case 'shaman':
      return ['請指定一名目標。'];
    case 'slave_trader':
      return ['請選擇要奴役的平民陣營玩家。'];
    case 'big_gray_wolf':
      return ['首夜請與小狼互相確認隊友。第二夜起，我會告訴你狼隊號碼，你是否要使用整局一次的追刀？'];
    case 'fire_wolf':
      return ['是否要發動技能，將一名神職燒成平民？（一次性技能）'];
    case 'blind_swordsman':
      return ['請選擇技能：依僧侶的投票擊殺，或自行擊殺。'];
    case 'mummy':
      return ['請選擇一種神職角色封印，他今晚不能施放技能。'];
    case 'evil_knight':
      return [
        '請確認身分與隊友。今晚請與狼隊共同選擇刀口；你不會被狼刀或毒藥殺死。',
        '（神職對你用技能會被反傷：該名玩家死亡。請看我的手勢確認今晚是否反傷。）',
      ];
    case 'wolf_beauty':
      return [
        '請選擇今晚要魅惑的玩家。',
        '（不能魅惑自己；不能連續兩晚魅惑同一人。你出局時，被魅惑者殉情。）',
      ];
    case 'explorer':
      return ['離你最近的狼人在順時針還是逆時針方向？（相同距離或沒有狼人則是「未知」）'];
    case 'bishop':
    case 'old_rogue':
    case 'frankenstein':
    case 'knight':
    case 'golden_baby':
    case 'wild_child':
    case 'monk':
      return [`請確認身分，不需要行動。`];
    case 'idiot':
    case 'villager':
      return [NO_ACTION_LINE];
    default: {
      const prompt = ROLES.find(r => r.id === roleId)?.actionPrompt;
      return [prompt && prompt.length > 0 ? prompt : NO_ACTION_LINE];
    }
  }
}

export function getNightNarration(roleId: string, ctx: NarrationContext = {}): NightNarration {
  const name = roleNameOf(roleId);
  const wake = [`${name}請睜眼。`];
  if (ctx.isFirstStep) wake.unshift(NIGHT_START_LINE);
  const action = ctx.skillUnavailable ? [NOT_AVAILABLE_LINE] : actionLinesFor(roleId, name, ctx);
  const close = [`${name}請閉眼。`];
  return { roleName: name, stages: { wake, action, close } };
}
