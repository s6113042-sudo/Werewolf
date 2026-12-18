export type Team = 'wolf' | 'village' | 'neutral';
export type RoleCategory = 'wolf' | 'villager' | 'god' | 'conditional';

export const ROLE_CATEGORY_LABELS: Record<RoleCategory, string> = { conditional: '依對局而定',
  wolf: '狼人',
  villager: '平民',
  god: '神職',
};

export type SkillPhase = 'day' | 'night';
export type SkillReport = 'immediate' | 'day_resolution' | 'night_resolution';
export type SkillDamage = 'wolf_knife' | 'skill_knife' | 'other' | 'none';
export type SkillField =
  | 'killTarget' | 'checkTarget' | 'protectTarget' | 'saveTarget' | 'poisonTarget'
  | 'linkTargets' | 'dreamwalkerTarget' | 'surroundTarget' | 'bloodMoonActivated'
  | 'gargoyleTarget' | 'anubisTargets' | 'witchHunterTarget' | 'tenguKillTargets'
  | 'magicianSwap' | 'sharpshooterDeclared' | 'sharpshooterTarget' | 'thiefRole' | 'thiefUnusedRole'
  | 'spiritWolfMimicTarget' | 'spiritWolfKillTarget' | 'spiritWolfCheckTarget'
  | 'spiritWolfSaveTarget' | 'spiritWolfPoisonTarget' | 'shamanTarget' | 'slaveTarget'
  | 'fireWolfTarget' | 'blindSwordsmanTarget' | 'mummySealedRole'
  | 'sunTarget' | 'vampireTargets' | 'guiltMarkTarget' | 'guiltKillTargets'
  | 'blackMarketTarget' | 'luckyCheckTarget' | 'luckyPoisonTarget'
  | 'tricksterSwap' | 'mediumCheckTarget' | 'bigGrayWolfKillTarget' | 'mechWolfLearnTarget' | 'mechWolfCheckTarget' | 'mechWolfProtectTarget' | 'mechWolfPoisonTarget' | 'mechWolfKillTarget'
  | 'nightmareTarget' | 'wolfYoungerKillTarget' | 'fortuneTellerTarget' | 'dancerTargets' | 'maskCheckTarget' | 'maskTarget'
  | 'circusTargets' | 'fisherTarget' | 'healTarget' | 'toxicTarget' | 'wolfBeautyCharmTarget';
export type SkillResourceFlag = 'saveUsed' | 'poisonUsed' | 'sharpshooterUsed' | 'knightUsed'
  | 'fireWolfUsed' | 'spiritWolfSaveUsed' | 'spiritWolfPoisonUsed';
export type SkillInput =
  | { type: 'players'; min: number; max: number }
  | { type: 'decision' }
  | { type: 'roles'; count: number }
  | { type: 'role_kind' }
  | { type: 'fixed_player' }
  | { type: 'none' };

export interface SkillDefinition {
  id: string;
  name: string;
  activation: 'active' | 'passive';
  phases: SkillPhase[];
  trigger: 'manual' | 'death' | 'automatic';
  execution?: 'immediate' | 'night_settlement' | 'death';
  resolutionPriority?: number;
  deathTiming?: 'before_win' | 'after_win';
  input: SkillInput;
  report: SkillReport[];
  damageType: SkillDamage;
  usage: { scope: 'game' | 'night' | 'continuous'; limit: number | null; consume: 'activation' | 'automatic'; stateFlag?: SkillResourceFlag; consumeAt?: 'action' | 'day_commit' };
  canSkip: boolean;
  targets: { life: 'living' | 'dead' | 'any' | 'none'; selectable: 'players' | 'other_players' | 'none'; repeat: 'allowed' | 'not_consecutive' | 'once_per_card' | 'once_per_role_kind' | 'not_applicable' };
  binding?: SkillField;
  extraBindings?: SkillField[];
  activationField?: SkillField;
  when?: { field: 'shamanMode' | 'blindSwordsmanMode'; equals: string };
  condition?: 'joining_night' | 'mimic' | 'mimicked_wolf' | 'mimicked_seer' | 'mimicked_witch' | 'death_confirmed' | 'monk_vote';
  shared?: 'wolf_team';
  /** 只有通用夜間選人按鈕需要此欄；女巫等仍使用既有專用介面。 */
  nightControl?: { key: string; label: string; color: string };
}

export interface SkillGroup {
  id: string;
  skillIds: string[];
  maxPerNight: number;
}

function playerSkill(id: string, name: string, binding: SkillField | undefined, options: Partial<SkillDefinition> = {}): SkillDefinition {
  return {
    id, name, activation: 'active', phases: ['night'], trigger: 'manual',
    input: { type: 'players', min: 1, max: 1 }, report: ['night_resolution'], damageType: 'none',
    usage: { scope: 'night', limit: 1, consume: 'activation' }, canSkip: true,
    targets: { life: 'living', selectable: 'players', repeat: 'allowed' },
    binding, ...options,
  };
}

function passiveSkill(id: string, name: string, options: Partial<SkillDefinition> = {}): SkillDefinition {
  return {
    id, name, activation: 'passive', phases: ['night'], trigger: 'automatic',
    input: { type: 'none' }, report: ['night_resolution'], damageType: 'none',
    usage: { scope: 'continuous', limit: null, consume: 'automatic' }, canSkip: false,
    targets: { life: 'none', selectable: 'none', repeat: 'not_applicable' },
    ...options,
  };
}

const ONCE: SkillDefinition['usage'] = { scope: 'game', limit: 1, consume: 'activation' };
const OTHER_LIVING: SkillDefinition['targets'] = { life: 'living', selectable: 'other_players', repeat: 'allowed' };
export const SHARED_WOLF_KNIFE = playerSkill('shared_wolf_knife', '一般狼刀', 'killTarget', {
  shared: 'wolf_team', damageType: 'wolf_knife',
  nightControl: { key: 'kill', label: '🔪 刀人', color: '#e94560' },
});

export type RoleTeam = Team | 'conditional';
export type SideCategory = 'wolf' | 'god' | 'villager' | 'conditional';
export type SeerResult = 'wolf' | 'good' | 'conditional';
export type SelfDestructRule = 'none' | 'ends_day' | 'continues_day';
export type WolfMeeting = 'meets' | 'known_to_wolves' | 'separate' | 'none';
export type NightStep = 'every_night' | 'first_night_single' | 'none';
export type VictoryAffiliation = 'village' | 'wolf' | 'special';
export type DualIdentity = 'none' | 'upper_only' | 'lower_only' | 'single_only';

export interface IdentityConfirmationSchedule {
  maxTimes: number | null;
  firstNight?: number;
  everyNights?: number;
}

export interface IdentityConfirmationDefinition {
  sharedKey?: string;
  id: string;
  title: string;
  /** null means no game-wide limit; each requirement can run at most once per night. */
  schedule: IdentityConfirmationSchedule;
  /** Mode-specific schedules replace the default schedule in that mode. */
  scheduleByMode?: Partial<Record<'single' | 'dual', IdentityConfirmationSchedule>>;
  steps: Array<{
    id: string;
    prompt: string;
    kind: 'role_positions' | 'acknowledge';
    roleIds?: string[];
    categories?: Array<'god' | 'wolf'>;
  }>;
}

export interface RoleDefinition {
  copiedFrom?: string;
  hiddenFromSetup?: boolean;
  id: string;
  /** Optional pre-skill identity confirmation; existing roles do not require it. */
  identityConfirmations?: IdentityConfirmationDefinition[];
  name: string;
  emoji: string;
  defaultOrder: number;
  actionPrompt: string;
  description: string;
  /** 陣營；conditional 需依對局中的實際角色判定。 */
  team: RoleTeam;
  initialTeam?: Team;
  /** 神民／屠邊分類，不等同查驗結果。 */
  sideCategory: SideCategory;
  seerResult: SeerResult;
  selfDestruct: SelfDestructRule;
  wolfMeeting: WolfMeeting;
  /** 不見面角色轉為見面、取得共同狼刀的條件。 */
  wolfMeetingTransition?: 'all_teammates_dead' | 'after_skill';
  /** first_night_single：單身分僅首夜，雙身分每晚保留步驟。 */
  nightStep: NightStep;
  /** special 僅記錄歸屬，尚未定義獨立勝利條件。 */
  victoryAffiliation: VictoryAffiliation;
  dualIdentity: DualIdentity;
  /** 金寶寶為額外標記，不能當成一般神職或另一張角色牌計數。 */
  isExtraOption: boolean;
  skills: SkillDefinition[];
  skillGroups?: SkillGroup[];
}

export const ROLES: RoleDefinition[] = [
  {
    id: 'nightmare',
    name: '夢魘',
    emoji: '😱',
    defaultOrder: 1,
    actionPrompt: '夢魘請睜眼（盜賊之後行動）。選擇一名玩家進行恐懼（不能選自己、不能連續兩晚恐懼同一人、可以空過）。被恐懼的神職當晚不能發動技能；被恐懼的獵人若當夜死亡，白天不能開槍；被恐懼的靈狼／機械狼，學到的神技能當晚失效；被恐懼的若是狼人，當晚集體狼刀空刀（女巫看不到集體刀口），但有額外技能的狼自己的刀仍可用。恐懼完成後，夢魘與狼隊一起選狼刀目標（於狼人回合一併刀人）。',
    description: '狼人陣營。盜賊之後單獨睜眼恐懼一名玩家（不可選自己、不可連續兩晚同一人、可空過）：被恐懼的神職當晚技能失效、被恐懼的獵人當夜死亡不能開槍、被恐懼的靈狼／機械狼學到的神技能當晚失效、被恐懼的是狼人則當晚集體狼刀空刀（但狼弟覺醒刀、機械狼穿盾刀、大灰狼追刀、天狗刀、靈狼刀、火狼代刀等單獨刀仍可用）。入狼隊與狼隊一起刀人；不能自爆、不能自刀，且不能成為狼刀目標。',
    team: 'wolf',
    sideCategory: 'wolf', seerResult: 'wolf',
    selfDestruct: 'none', wolfMeeting: 'meets', nightStep: 'every_night', victoryAffiliation: 'wolf',
    dualIdentity: 'none', isExtraOption: false, skills: [playerSkill('nightmare.fear','恐懼','nightmareTarget',{targets:{...OTHER_LIVING,repeat:'not_consecutive'},nightControl:{key:'fear',label:'😱 恐懼',color:'#673ab7'}}),SHARED_WOLF_KNIFE],
  },
  {
    id: 'thief',
    name: '盜賊',
    emoji: '🃏',
    defaultOrder: 0,
    actionPrompt: '盜賊請睜眼，從兩張候選角色牌中選一張（有狼人必選狼人）。主持人登記被選擇與未被選擇的角色，選擇後當晚立即以新角色行動。',
    description: '上卡專屬。首夜從兩張候選牌選一張，主持人登記選擇與未選擇的角色；有狼人必選狼人，當晚以新角色生效。',
    team: 'conditional',
    initialTeam: 'village', // 換牌前沿用原有初始狀態，換牌後依實際角色。
    sideCategory: 'conditional',
    seerResult: 'conditional',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'first_night_single',
    victoryAffiliation: 'special',
    dualIdentity: 'upper_only',
    isExtraOption: false,
    skills: [
      playerSkill('thief.choose', '選擇候選牌', 'thiefRole', { input: { type: 'roles', count: 2 }, extraBindings: ['thiefUnusedRole'], report: ['immediate'], usage: ONCE, canSkip: false, targets: { life: 'none', selectable: 'none', repeat: 'not_applicable' } }),
    ],
  },
  {
    id: 'cupid',
    name: '丘比特',
    emoji: '💘',
    defaultOrder: 1,
    actionPrompt: '請選擇兩名玩家建立戀人關係（僅第一晚使用）',
    description: '第一晚連結兩名玩家為戀人，戀人同生共死',
    team: 'neutral',
    sideCategory: 'conditional',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'special',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('cupid.link', '連結戀人', 'linkTargets', { input: { type: 'players', min: 2, max: 2 }, report: ['immediate'], damageType: 'none', usage: ONCE, canSkip: false, targets: OTHER_LIVING, nightControl: { key: 'link', label: '💘 連結戀人（選2人）', color: '#ff9800' } }),
      passiveSkill('cupid.chain', '戀人殉情', { phases: ['day', 'night'], trigger: 'death', report: ['night_resolution', 'day_resolution'], damageType: 'skill_knife' }),
    ],
  },
  {
    id: 'gravedigger',
    name: '守墓人',
    emoji: '🪦',
    defaultOrder: 18,
    actionPrompt: '守墓人請睜眼。主持人告知前一天被票逐者在本晚的活躍牌陣營；若該玩家已完全出局則不公布資訊。守墓人閉眼。',
    description: '神職。每晚得知前一天被票逐者目前活躍牌的陣營；若該玩家已完全出局則不收到資訊。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('gravedigger.info', '放逐資訊', { report: ['immediate'] }),
    ],
  },
  {
    id: 'magician',
    name: '魔術師',
    emoji: '🪄',
    defaultOrder: 3,
    actionPrompt: '魔術師請睜眼，選擇場上兩名玩家設為 A 和 B（例如：5號和7號）。本夜所有針對 A 號玩家發動的技能效果改為作用於 B 號玩家，反之亦然。自己曾交換過的身分牌不可再選。魔術師閉眼。',
    description: '神職。每晚選擇兩名玩家（如5號和7號）互換為技能目標；當夜所有針對A號的技能改為影響B號，反之亦然。不可再次選擇自己已交換過的身分牌。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('magician.swap', '互換目標', 'magicianSwap', { input: { type: 'players', min: 2, max: 2 }, targets: { life: 'living', selectable: 'players', repeat: 'once_per_card' }, nightControl: { key: 'swap', label: '🎩 互換目標（選2人）', color: '#9c27b0' } }),
    ],
  },
  {
    id: 'dreamwalker',
    name: '攝夢人',
    emoji: '💤',
    defaultOrder: 4,
    actionPrompt: '攝夢人請睜眼，選擇一名玩家進入夢遊狀態（免疫當晚死亡；技能與標記仍正常生效）',
    description: '每晚選擇一名其他玩家夢遊，使其免疫當晚死亡（非免疫技能）；攝夢人僅夜間死亡時帶走當晚目標，白天死亡不連帶目標。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('dreamwalker.protect', '攝夢', 'dreamwalkerTarget', { canSkip: false, targets: OTHER_LIVING, nightControl: { key: 'dreamprotect', label: '💤 保護', color: '#2196f3' } }),
      passiveSkill('dreamwalker.repeat', '連續攝夢死亡', { damageType: 'skill_knife' }),
      passiveSkill('dreamwalker.chain', '夜間死亡連帶', { trigger: 'death', damageType: 'skill_knife' }),
    ],
  },
  {
    id: 'guard',
    name: '守衛',
    emoji: '🛡️',
    defaultOrder: 5,
    actionPrompt: '請選擇今晚要守護的玩家（可守護自己，不可連續守護同一人）',
    description: '每晚守護一名玩家，被守護者當晚免疫狼人攻擊',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('guard.protect', '守護', 'protectTarget', { targets: { life: 'living', selectable: 'players', repeat: 'not_consecutive' }, nightControl: { key: 'protect', label: '🛡️ 守護', color: '#2196f3' } }),
    ],
  },
  {
    id: 'bear_tamer',
    name: '訓熊師',
    emoji: '🐻',
    defaultOrder: 19,
    actionPrompt: '訓熊師請睜眼。主持人確認訓熊師左右兩側最近的存活玩家（全死則順延，1號與最大號相連成圓）的當前角色是否為狼人陣營（野孩子預言家查驗顯示為狼，訓熊師同樣視為狼）。若有 → 記錄「熊叫了」；若無 → 記錄「熊沒有叫」。（若血月已發動，延後至放逐階段後再宣布。）訓熊師閉眼。',
    description: '神職。每晚確認左右最近存活鄰座的當前角色是否為狼人陣營（野孩子計為狼），次日公布熊叫或沒叫。玩家號碼成圓形，死亡玩家順延。血月發動時延後宣布。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'first_night_single',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('bear_tamer.info', '熊叫資訊'),
    ],
  },
  {
    id: 'blood_moon',
    name: '血月使徒',
    emoji: '🌑',
    defaultOrder: 6,
    actionPrompt: '血月使徒請睜眼，是否發動技能？（發動後隔日清晨公布平安夜；若有訓熊師一併公布熊沒有叫。真實夜晚資訊與夜晚死亡延後至放逐後結算，白天資訊與死亡照常處理。）',
    description: '每晚可發動技能。發動後隔日清晨公開平安夜，並在有訓熊師時公開熊沒有叫；真實夜晚資訊與夜晚死亡延後至放逐後結算，白天資訊與死亡不受影響。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('blood_moon.delay', '血月', 'bloodMoonActivated', { input: { type: 'decision' }, targets: { life: 'none', selectable: 'none', repeat: 'not_applicable' } }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'crow',
    name: '烏鴉',
    emoji: '🐦‍⬛',
    defaultOrder: 7,
    actionPrompt: '烏鴉請睜眼，選擇要環繞的玩家（次日放逐階段該玩家無法被投票）',
    description: '每晚環繞一名玩家，被環繞者次日放逐階段無法被投票',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('crow.surround', '環繞', 'surroundTarget', { targets: OTHER_LIVING, nightControl: { key: 'surround', label: '🐦‍⬛ 環繞（次日不可被投票）', color: '#607d8b' } }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'mask',
    name: '假面',
    emoji: '👹',
    defaultOrder: 16,
    actionPrompt: '假面請睜眼（單獨行動，不入狼隊；第二晚起才有技能）。你可以詢問一名玩家是否在舞池，再選擇一名玩家給予面具（可空過、可給自己）。不能連續兩晚查驗同一人，也不能連續兩晚給同一人面具。',
    description: '狼人陣營（僅單身分）。第二晚起，在舞者之後、狼隊之前單獨睜眼：可詢問一名玩家是否在舞池，再給一名玩家面具（兩者可不同人、可空過、面具可給自己；不能連續兩晚查驗或給面具同一人）。面具只翻轉目標在舞池裡的陣營判定；同一人收到多個面具時，兩個抵銷，奇數個翻轉、偶數個維持原陣營；只對當晚各舞池有效，不改變預言家、通靈師等夜晚查驗結果。不入狼隊、不可自爆；其他能刀的狼人死光後接手狼刀。免疫女巫毒藥。',
    team: 'wolf',
    sideCategory: 'wolf', seerResult: 'wolf',
    selfDestruct: 'none', wolfMeeting: 'separate', nightStep: 'every_night', victoryAffiliation: 'wolf',
    dualIdentity: 'single_only', isExtraOption: false, skills: [playerSkill('mask.check','詢問舞池','maskCheckTarget',{targets:{...OTHER_LIVING,repeat:'not_consecutive'},report:['immediate'],nightControl:{key:'maskcheck',label:'🔍 詢問是否在舞池',color:'#9c27b0'}}),playerSkill('mask.give','給予面具','maskTarget',{targets:{life:'living',selectable:'players',repeat:'not_consecutive'},nightControl:{key:'maskgive',label:'👹 給予面具',color:'#e94560'}})],
  },
  {
    id: 'wolf_elder',
    name: '狼兄',
    emoji: '🐺',
    defaultOrder: 17,
    actionPrompt: '狼兄請睜眼。第一晚與狼弟互相確認身分（不可討論）；之後入狼隊，與狼兄以外能刀的狼人一起確認狼刀目標。狼兄可自刀、不能自爆。',
    description: '狼人陣營。與狼弟共同出現（僅單身分，不分組配對）。第一晚與狼弟互認，之後入狼隊與狼隊一起刀人；可自刀、不能自爆；預言家查驗顯示狼人。',
    team: 'wolf',
    sideCategory: 'wolf', seerResult: 'wolf',
    selfDestruct: 'none', wolfMeeting: 'meets', nightStep: 'every_night', victoryAffiliation: 'wolf',
    dualIdentity: 'single_only', isExtraOption: false, skills: [SHARED_WOLF_KNIFE],
  },
  {
    id: 'wolf_younger',
    name: '狼弟',
    emoji: '🐺',
    defaultOrder: 18,
    actionPrompt: '狼弟請睜眼。尚無狼兄死亡時不參加狼隊討論與集體刀；任一狼兄確認出局後的下一晚，所有存活狼弟覺醒，獲得一次單獨的覺醒刀（可空過，女巫本人的解藥可救、但會穿守衛的盾；舞池守得住覺醒刀），之後的夜晚入隊與狼隊一起刀人。',
    description: '狼人陣營。與狼兄共同出現（僅單身分，不分組配對）。尚無狼兄死亡時不參與狼刀；任一狼兄死亡後的下一晚，所有存活狼弟覺醒，獲得一次單獨覺醒刀（可空過；解藥可救、穿守衛盾），之後入隊與狼隊一起刀人；可自刀、不能自爆。第一名狼兄死亡前陣營查驗顯示好人，覺醒後顯示狼人（騎士、獵魔人、守墓人仍依真實身分視為狼人）。',
    team: 'wolf',
    sideCategory: 'wolf', seerResult: 'conditional',
    selfDestruct: 'none', wolfMeeting: 'separate', nightStep: 'every_night', victoryAffiliation: 'wolf',
    dualIdentity: 'single_only', isExtraOption: false, skills: [playerSkill('wolf_younger.awaken','覺醒刀','wolfYoungerKillTarget',{usage:ONCE,damageType:'wolf_knife',nightControl:{key:'youngerkill',label:'🐺 覺醒刀',color:'#e94560'}})],
  },
  {
    id: 'werewolf',
    name: '狼人',
    emoji: '🐺',
    defaultOrder: 15,
    actionPrompt: '請狼人睜眼，共同選擇今晚要殺害的玩家',
    description: '每晚共同選擇一名玩家殺害',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'evil_knight',
    name: '惡靈騎士',
    emoji: '💀',
    defaultOrder: 17,
    actionPrompt: '惡靈騎士隨狼隊睜眼、共同選出今晚狼刀目標即可；沒有其他主動技能輪。你今晚不會被狼刀或毒藥殺死。若有好人對你用技能，我會用手勢告知是否反傷。',
    description: '入狼隊並參與狼刀。夜間不會被狼刀或毒藥殺死（毒藥被浪費）。神職對他使用技能時（女巫毒藥、預言家／通靈師查驗、守衛守護、獵魔人狩獵、奴隸販子奴役、靈狼／機械狼學到的神職技能）會被反傷死亡，反傷在同一晚結算；守衛守護他不會壓住反傷。黑市商人送禮不觸發（但仍算交易失敗）。反傷被擋下（攝夢／科學怪人）也算已發動。同一晚多人觸發時只反傷夜晚順序較早的一人。預設反傷整局一次。不能自刀、不能自爆。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'none',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('evil_knight.reflect', '惡靈反傷', { report: ['night_resolution'] }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'shapeshifter',
    name: '變形怪',
    emoji: '👾',
    defaultOrder: 8,
    actionPrompt: '變形怪下牌正式啟用後，與狼人同時睜眼，共同參與今晚刀人決策。',
    description: '狼人陣營。強制放第二張（下牌）；上牌死亡且完成身分切換後才啟用，之後與狼人一同睜眼並參與共同狼刀。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'lower_only',
    isExtraOption: false,
    skills: [
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'wolf_beauty',
    name: '狼美人',
    emoji: '💋',
    defaultOrder: 21,
    actionPrompt: '狼美人已隨狼隊選完今晚刀口。現在單獨睜眼，請選擇今晚要魅惑的玩家（不能選自己，也不能連續兩晚魅惑同一人）。你出局時，被魅惑的玩家會殉情，而且殉情時不能發動技能。',
    description: '入狼隊並參與狼刀。自己出局時，被魅惑的玩家殉情死亡（守衛的盾與女巫解藥都擋不住），殉情者不能發動任何死亡技能。可自刀、不能自爆；不能魅惑自己，也不能連續兩晚魅惑同一人。被女巫毒殺時魅惑仍然生效；被騎士決鬥出局時不觸發殉情。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'none',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('wolf_beauty.charm', '魅惑', 'wolfBeautyCharmTarget', { targets: { ...OTHER_LIVING, repeat: 'not_consecutive' }, nightControl: { key: 'charm', label: '💋 魅惑', color: '#e91e63' } }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'wolf_king',
    name: '狼王',
    emoji: '👑',
    defaultOrder: 34,
    actionPrompt: '主持人確認狼王死亡時是否可發動技能，告知狼王結果',
    description: '死亡時可帶走一名玩家；被女巫毒死則無法發動',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('wolf_king.death', '死亡觸發', { phases: ['day', 'night'], trigger: 'death', report: ['night_resolution', 'day_resolution'] }),
      playerSkill('wolf_king.carry', '狼王帶人', undefined, { phases: ['day', 'night'], trigger: 'death', report: ['night_resolution', 'day_resolution'], damageType: 'skill_knife', usage: ONCE, targets: OTHER_LIVING }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'black_wolf_king',
    name: '黑狼王',
    emoji: '🖤',
    defaultOrder: 33,
    actionPrompt: '黑狼王已隨狼隊選完今晚刀口。此輪確認「死亡時是否可開槍」的狀態，並告知黑狼王。開槍不能選自己；被女巫毒死不能開槍；因攝夢人死亡預設不能開槍；因狼美人殉情死亡不能開槍。',
    description: '入狼隊並參與狼刀。死亡時可開槍帶走一名玩家（技能比照獵人：被女巫毒死不能開槍、因攝夢人死亡預設不能開槍、因狼美人殉情死亡不能開槍）；開槍不能選自己。可以自刀、不能自爆。與狼王是兩張獨立角色。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'none',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('black_wolf_king.death', '死亡觸發', { phases: ['day', 'night'], trigger: 'death', report: ['night_resolution', 'day_resolution'] }),
      playerSkill('black_wolf_king.shoot', '黑狼王開槍', undefined, { phases: ['day', 'night'], trigger: 'death', report: ['night_resolution', 'day_resolution'], damageType: 'skill_knife', usage: ONCE, targets: OTHER_LIVING }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'white_wolf',
    name: '白狼王',
    emoji: '🤍',
    defaultOrder: 10,
    actionPrompt: '白狼王請睜眼確認身分。白狼王只能在白天自爆帶人，夜晚不可自爆。',
    description: '白天可自爆並帶走一名玩家；帶走造成的死亡會繼續結算後續死訊',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('white_wolf.carry', '自爆帶人', undefined, { phases: ['day'], report: ['day_resolution'], damageType: 'skill_knife', usage: ONCE, targets: OTHER_LIVING }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'tengu',
    name: '天狗',
    emoji: '🐺',
    defaultOrder: 11,
    actionPrompt: '天狗請睜眼。所有狼隊友死亡後加入狼隊，於狼人回合使用一般狼刀；加入當晚可在此額外擊殺一人，僅限當晚。',
    description: '原本不見面；所有狼隊友死亡後加入狼隊並取得一般狼刀。加入當晚額外一刀，之後不再有額外刀；出局後投票結果不公開。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'separate',
    wolfMeetingTransition: 'all_teammates_dead',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('tengu.extra_knife', '加入當晚額外刀', 'tenguKillTargets', { condition: 'joining_night', damageType: 'wolf_knife', usage: ONCE, nightControl: { key: 'kill', label: '⚡ 額外擊殺（1人）', color: '#e94560' } }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'gargoyle',
    name: '石像鬼',
    emoji: '🗿',
    defaultOrder: 12,
    actionPrompt: '石像鬼請睜眼，是否偷襲神職玩家？（偷中神職則對方死亡）',
    description: '每晚可偷襲一名玩家，若對方為神職則該玩家死亡',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('gargoyle.ambush', '偷襲神職', 'gargoyleTarget', { damageType: 'skill_knife', nightControl: { key: 'ambush', label: '🗿 偷襲神職', color: '#795548' } }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'fortune_teller',
    name: '占卜師',
    emoji: '🔭',
    defaultOrder: 10,
    actionPrompt: '占卜師請睜眼，是否發動「神算」？（整局一次）選擇一名存活玩家（可選自己），該玩家與其左右存活鄰座當晚被鎖定，狼人陣營當晚的殺人只能對鎖定的玩家。可以不發動。',
    description: '單身分限定。神職。整局一次，夜晚可選擇一名存活玩家（可選自己），該玩家與其左右存活鄰座當晚被「鎖定」，狼人陣營當晚的刀（狼刀、追刀、天狗刀等）只能對鎖定圈內的玩家生效；薩滿刀與阿努比斯天秤不受限（不提供任何查驗情報）。',
    team: 'village',
    sideCategory: 'god', seerResult: 'good',
    selfDestruct: 'none', wolfMeeting: 'none', nightStep: 'every_night', victoryAffiliation: 'village',
    dualIdentity: 'single_only', isExtraOption: false, skills: [playerSkill('fortune_teller.lock','神算','fortuneTellerTarget',{usage:ONCE,nightControl:{key:'fortunelock',label:'🔭 神算',color:'#00acc1'}})],
  },
  {
    id: 'anubis',
    name: '阿努比斯',
    emoji: '⚖️',
    defaultOrder: 9,
    actionPrompt: '阿努比斯請睜眼，選擇兩名玩家放上天秤（一端狼人/野孩子一端好人則好人死亡；已上過天平的玩家不可再選）',
    description: '狼人陣營。每晚選擇兩名玩家放上天秤，若一端為狼人（含野孩子）一端為好人則好人死亡；已上過天平者不可再選',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'separate',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('anubis.scale', '天秤', 'anubisTargets', { input: { type: 'players', min: 2, max: 2 }, damageType: 'skill_knife', targets: { life: 'living', selectable: 'players', repeat: 'once_per_card' }, nightControl: { key: 'scale', label: '⚖️ 天秤（選2人）', color: '#ff9800' } }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'seer',
    name: '預言家',
    emoji: '🔮',
    defaultOrder: 20,
    actionPrompt: '請選擇一名玩家查驗其陣營身份',
    description: '每晚查驗一名玩家，得知其是否為狼人陣營',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('seer.check', '查驗', 'checkTarget', { report: ['immediate'] }),
    ],
  },
  {
    id: 'witch_hunter',
    name: '獵魔人',
    emoji: '🗡️',
    defaultOrder: 25,
    actionPrompt: '獵魔人請睜眼，選擇要狩獵的玩家（狼人則狼人死亡，否則獵魔人自己死亡）',
    description: '每晚狩獵一名玩家，對方為狼人則死亡，否則獵魔人自己死亡',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('witch_hunter.hunt', '狩獵', 'witchHunterTarget', { damageType: 'skill_knife', nightControl: { key: 'hunt', label: '🗡️ 狩獵', color: '#4caf50' } }),
    ],
  },
  {
    id: 'witch',
    name: '女巫',
    emoji: '🧙',
    defaultOrder: 16,
    actionPrompt: '女巫請睜眼，主持人公布今晚死者，是否使用藥水？',
    description: '擁有一瓶解藥和一瓶毒藥，各只能使用一次',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('witch.save', '解藥', 'saveTarget', { input: { type: 'fixed_player' }, report: ['immediate', 'night_resolution'], usage: { ...ONCE, stateFlag: 'saveUsed' }, targets: OTHER_LIVING }),
      playerSkill('witch.poison', '毒藥', 'poisonTarget', { damageType: 'skill_knife', usage: { ...ONCE, stateFlag: 'poisonUsed' }, targets: OTHER_LIVING }),
    ],
    skillGroups: [{ id: 'witch.potions', skillIds: ['witch.save', 'witch.poison'], maxPerNight: 1 }],
  },
  {
    id: 'sharpshooter',
    name: '神射手',
    emoji: '🎯',
    defaultOrder: 33,
    actionPrompt: '神射手請睜眼，是否發動技能？（發動後若今晚確定死亡，可得知場上所有預言家查驗為狼人陣營的玩家位置，並擊殺一人。技能一次性。）神射手閉眼。',
    description: '神職。強制放第二張（下牌）。每晚可選擇發動技能（一次性）；確定死亡時可得知所有預言家驗狼玩家位置並擊殺任意一人。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'lower_only',
    isExtraOption: false,
    skills: [
      playerSkill('sharpshooter.shoot', '神射手射擊', 'sharpshooterTarget', { activationField: 'sharpshooterDeclared', condition: 'death_confirmed', report: ['immediate', 'night_resolution'], damageType: 'skill_knife', usage: { ...ONCE, stateFlag: 'sharpshooterUsed', consumeAt: 'day_commit' }, targets: OTHER_LIVING }),
    ],
  },
  {
    id: 'hunter',
    name: '獵人',
    emoji: '🏹',
    defaultOrder: 35,
    actionPrompt: '主持人確認今晚獵人是否可開槍，告知獵人結果',
    description: '死亡時可開槍帶走一名玩家；被女巫毒死則無法開槍',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('hunter.death', '死亡觸發', { phases: ['day', 'night'], trigger: 'death', report: ['night_resolution', 'day_resolution'] }),
      playerSkill('hunter.shoot', '獵人開槍', undefined, { phases: ['day', 'night'], trigger: 'death', report: ['night_resolution', 'day_resolution'], damageType: 'skill_knife', usage: ONCE, targets: OTHER_LIVING }),
    ],
  },
  {
    id: 'bishop',
    name: '主教',
    emoji: '✝️',
    defaultOrder: 999,
    actionPrompt: '主教請睜眼確認身份。閉眼。',
    description: '死亡時查驗一名角色並公布身份，被查驗者繼承此技能',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'first_night_single',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('bishop.death', '死亡傳承觸發', { phases: ['day', 'night'], trigger: 'death', report: ['night_resolution', 'day_resolution'] }),
      playerSkill('bishop.transfer', '查驗與傳承', undefined, { phases: ['day', 'night'], trigger: 'death', report: ['night_resolution', 'day_resolution'], usage: { scope: 'continuous', limit: null, consume: 'activation' }, canSkip: false, targets: OTHER_LIVING }),
    ],
  },
  {
    id: 'old_rogue',
    name: '老流氓',
    emoji: '🎭',
    defaultOrder: 999,
    actionPrompt: '老流氓請睜眼確認身份。閉眼。',
    description: '可在競選警長及投票以外的階段自爆並發表遺言',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'continues_day',
    wolfMeeting: 'none',
    nightStep: 'first_night_single',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('old_rogue.explode', '自爆遺言', undefined, { phases: ['day'], input: { type: 'decision' }, report: ['day_resolution'], damageType: 'skill_knife', usage: ONCE, targets: { life: 'none', selectable: 'none', repeat: 'not_applicable' } }),
    ],
  },
  {
    id: 'frankenstein',
    name: '科學怪人',
    emoji: '🧟',
    defaultOrder: 13,
    actionPrompt: '科學怪人請睜眼，主持人確認其身分。科學怪人閉眼。（免疫夜間所有傷害；加票功能暫不實作）',
    description: '狼人陣營。每晚睜眼確認身分；免疫夜間所有傷害；加票功能暫不實作。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'meets',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('frankenstein.immunity', '夜間免疫'),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'idiot',
    name: '白痴',
    emoji: '😶',
    defaultOrder: 999,
    actionPrompt: '白痴請睜眼確認身份。閉眼。',
    description: '被投票出局時翻牌存活，不失去投票權；再次被票逐則死亡',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'first_night_single',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('idiot.flip', '放逐翻牌', { phases: ['day'], trigger: 'death', report: ['day_resolution'], usage: { scope: 'game', limit: 1, consume: 'automatic' } }),
    ],
  },
  {
    id: 'wild_child',
    name: '野孩子',
    emoji: '😈',
    defaultOrder: 17,
    actionPrompt: '主持人確認野孩子是誰（預言家查驗顯示狼人陣營）',
    description: '外觀為平民；預言家查驗結果為狼人陣營',
    team: 'village',
    sideCategory: 'villager',
    seerResult: 'wolf',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'first_night_single',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('wild_child.check', '查驗為狼', { phases: ['day', 'night'], report: ['immediate'] }),
    ],
  },
  {
    id: 'golden_baby',
    name: '金寶寶',
    emoji: '👶',
    defaultOrder: 2,
    actionPrompt: '金寶寶請睜眼確認身份。閉眼。',
    description: '兩張身分牌皆為平民或野孩子時觸發；狼人勝利條件為殺死所有金寶寶',
    team: 'village',
    sideCategory: 'villager',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'special',
    dualIdentity: 'none',
    isExtraOption: true,
    skills: [
      passiveSkill('golden_baby.mark', '金寶寶標記', { phases: ['day', 'night'], report: ['night_resolution', 'day_resolution'] }),
    ],
  },
  {
    id: 'knight',
    name: '騎士',
    emoji: '⚔️',
    defaultOrder: 999,
    actionPrompt: '騎士請睜眼確認身份。閉眼。',
    description: '神職。白天非上警或投票階段，可翻牌發動一次決鬥：對方為狼隊 → 對方死亡並直接進入夜晚；對方為好人 → 騎士死亡，遊戲繼續。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'first_night_single',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('knight.duel', '決鬥', undefined, { phases: ['day'], report: ['day_resolution'], damageType: 'skill_knife', usage: { ...ONCE, stateFlag: 'knightUsed' }, targets: OTHER_LIVING }),
    ],
  },
  {
    id: 'sequence_prince',
    name: '定序王子',
    emoji: '🤴',
    // 白天技能，與白痴／騎士／主教同屬 999「白天行動確認輪」，不影響夜晚順序。
    defaultOrder: 999,
    actionPrompt: '定序王子請睜眼確認身分。閉眼。（白天技能：每個白天的第一次放逐投票結束後、確定結果前，可翻開角色牌讓時間回到這次投票前並重新投票；整局只能發動一次，不發動則保留到之後的白天。）',
    description: '神職。場上有定序王子時，放逐投票後、確定結果前，先檢查並給他發動機會：可翻開角色牌發動技能，讓時間回到這次投票前並重新投票；重投前定序王子可額外發言一次，額外發言期間只有定序王子多講一次（不是整輪重來），狼隊與老流氓不可自爆、騎士不能使用技能。整局只能發動一次，而且必須翻牌。平票後的第二輪投票與警長投票不能發動；流票可以發動（同屬第一輪）。不發動就保留到之後的白天，不算用掉技能。被放逐的王子自己也能發動（此時遊戲還沒結束），翻開角色牌只代表身分、不代表死亡，不會觸發死亡技能；若為警長仍保留警徽（不移交、不撕毀）。單身分、雙身分都可用。',
    team: 'village',
    sideCategory: 'god', seerResult: 'good',
    selfDestruct: 'none', wolfMeeting: 'none', nightStep: 'every_night', victoryAffiliation: 'village',
    dualIdentity: 'none', isExtraOption: false, skills: [playerSkill('sequence_prince.rewind','重新投票',undefined,{phases:['day'],input:{type:'decision'},usage:ONCE,report:['day_resolution'],targets:{life:'none',selectable:'none',repeat:'not_applicable'}})],
  },
  {
    id: 'spirit_wolf',
    name: '靈狼',
    emoji: '👻',
    defaultOrder: 14,
    actionPrompt: '靈狼選擇已出局者模仿，不可學習自爆出局的狼人。下一晚起使用模仿能力；所有狼隊友死亡後加入狼隊並取得一般狼刀。',
    description: '單身分限定。不可模仿自爆出局的狼人；模仿狼人於自身回合擊殺。原本不見面，所有狼隊友死亡後加入狼隊，取得一般狼刀。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'separate',
    wolfMeetingTransition: 'all_teammates_dead',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'single_only',
    isExtraOption: false,
    skills: [
      playerSkill('spirit_wolf.mimic', '模仿出局者', 'spiritWolfMimicTarget', { condition: 'mimic', report: ['immediate'], usage: ONCE, targets: { life: 'dead', selectable: 'players', repeat: 'not_applicable' }, nightControl: { key: 'mimic', label: '👻 模仿出局者', color: '#e94560' } }),
      playerSkill('spirit_wolf.knife', '模仿狼刀', 'spiritWolfKillTarget', { condition: 'mimicked_wolf', damageType: 'other', nightControl: { key: 'spiritkill', label: '🔪 靈狼刀', color: '#e94560' } }),
      playerSkill('spirit_wolf.check', '模仿查驗', 'spiritWolfCheckTarget', { condition: 'mimicked_seer', report: ['immediate'], nightControl: { key: 'spiritcheck', label: '🔮 模仿查驗', color: '#9c27b0' } }),
      playerSkill('spirit_wolf.save', '模仿解藥', 'spiritWolfSaveTarget', { condition: 'mimicked_witch', usage: { ...ONCE, stateFlag: 'spiritWolfSaveUsed' }, nightControl: { key: 'spiritsave', label: '💊 靈狼解藥', color: '#4caf50' } }),
      playerSkill('spirit_wolf.poison', '模仿毒藥', 'spiritWolfPoisonTarget', { condition: 'mimicked_witch', damageType: 'skill_knife', usage: { ...ONCE, stateFlag: 'spiritWolfPoisonUsed' }, nightControl: { key: 'spiritpoison', label: '☠️ 靈狼毒藥', color: '#f44336' } }),
      SHARED_WOLF_KNIFE,
    ],
    skillGroups: [{ id: 'spirit_wolf.choice', skillIds: ['spirit_wolf.mimic', 'spirit_wolf.knife', 'spirit_wolf.check', 'spirit_wolf.save', 'spirit_wolf.poison'], maxPerNight: 1 }],
  },
  {
    id: 'shaman',
    name: '薩滿',
    emoji: '🪬',
    defaultOrder: 4,
    actionPrompt: '薩滿指定一名目標；依白天放逐真實身分決定今晚為薩滿刀或薩滿盾。',
    description: '單身分限定。白天放逐狼人則成為薩滿刀；放逐好人則成為薩滿盾；無放逐則無效。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'single_only',
    isExtraOption: false,
    skills: [
      playerSkill('shaman.knife', '薩滿刀', 'shamanTarget', { when: { field: 'shamanMode', equals: 'knife' }, damageType: 'wolf_knife', nightControl: { key: 'shaman', label: '🪬 指定目標', color: '#4caf50' } }),
      playerSkill('shaman.shield', '薩滿盾', 'shamanTarget', { when: { field: 'shamanMode', equals: 'shield' }, nightControl: { key: 'shaman', label: '🪬 指定目標', color: '#4caf50' } }),
    ],
  },
  {
    id: 'slave_trader',
    name: '奴隸販子',
    emoji: '⛓️',
    defaultOrder: 21,
    actionPrompt: '奴隸販子每晚可奴役一名平民陣營角色。',
    description: '單身分限定。夜晚奴隸販子死亡時，由最早成為奴隸且仍存活的玩家替死。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'single_only',
    isExtraOption: false,
    skills: [
      playerSkill('slave_trader.enslave', '奴役', 'slaveTarget', { targets: OTHER_LIVING, nightControl: { key: 'enslave', label: '⛓️ 奴役', color: '#ff9800' } }),
      passiveSkill('slave_trader.substitute', '奴隸替死', { trigger: 'death', damageType: 'other' }),
    ],
  },
  {
    id: 'fire_wolf',
    name: '火狼',
    emoji: '🔥',
    defaultOrder: 14,
    actionPrompt: '火狼可選擇一名玩家發動一次技能，將神職燒成平民。',
    description: '一次技能將神職的當前活躍牌燒成平民；非神職不受影響。發動技能後由不見面轉為見面，取得一般狼刀。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'separate',
    wolfMeetingTransition: 'after_skill',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('fire_wolf.burn', '燒成平民', 'fireWolfTarget', { report: ['immediate'], usage: { ...ONCE, stateFlag: 'fireWolfUsed' }, nightControl: { key: 'burn', label: '🔥 燒成平民', color: '#e94560' } }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'blind_swordsman',
    name: '盲人武士',
    emoji: '🗡️',
    defaultOrder: 30,
    actionPrompt: '盲人武士選擇技能：依僧侶投票擊殺，或在僧侶不在場時自行擊殺。',
    description: '技能一依僧侶白天投票目標擊殺；技能二在無僧侶在場時可擊殺一名玩家，若僧侶在場則自殺。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('blind_swordsman.monk', '依僧侶票擊殺', 'blindSwordsmanTarget', { input: { type: 'fixed_player' }, when: { field: 'blindSwordsmanMode', equals: 'monk_vote' }, condition: 'monk_vote', damageType: 'skill_knife', nightControl: { key: 'monkstrike', label: '🙏 依僧侶票擊殺', color: '#ff9800' } }),
      playerSkill('blind_swordsman.sword', '自行擊殺', 'blindSwordsmanTarget', { when: { field: 'blindSwordsmanMode', equals: 'kill' }, damageType: 'skill_knife', nightControl: { key: 'swordkill', label: '🗡️ 自行擊殺', color: '#f44336' } }),
    ],
    skillGroups: [{ id: 'blind_swordsman.choice', skillIds: ['blind_swordsman.monk', 'blind_swordsman.sword'], maxPerNight: 1 }],
  },
  {
    id: 'monk',
    name: '僧侶',
    emoji: '🙏',
    defaultOrder: 29,
    actionPrompt: '僧侶夜晚睜眼，白天投票時可記錄僧侶投票目標。',
    description: '僧侶本身無夜晚技能；盲人武士技能一會依僧侶當天投票目標結算。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [],
  },
  {
    id: 'explorer',
    name: '探險家',
    emoji: '🧭',
    defaultOrder: 31,
    actionPrompt: '探險家得知最近狼人位於順時針、逆時針或未知。',
    description: '每天晚上得知離自己最近的狼在順時針或逆時針；距離相同或沒有狼時得到未知。',
    team: 'village',
    sideCategory: 'god',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'every_night',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      passiveSkill('explorer.info', '最近狼資訊', { report: ['immediate'] }),
    ],
  },
  {
    id: 'mummy',
    name: '木乃伊',
    emoji: '🧻',
    defaultOrder: 2,
    actionPrompt: '木乃伊每晚選擇一種神職角色封印，該角色今晚不能施放技能。',
    description: '選擇尚未選過且夜晚排序在自己之後的神職種類，使其技能僅當晚失效。永久保留已選種類紀錄，同一種類不可再選。',
    team: 'wolf',
    sideCategory: 'wolf',
    seerResult: 'wolf',
    selfDestruct: 'ends_day',
    wolfMeeting: 'separate',
    nightStep: 'every_night',
    victoryAffiliation: 'wolf',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [
      playerSkill('mummy.seal', '封印種類', 'mummySealedRole', { input: { type: 'role_kind' }, report: ['immediate'], targets: { life: 'none', selectable: 'none', repeat: 'once_per_role_kind' } }),
      SHARED_WOLF_KNIFE,
    ],
  },
  {
    id: 'dancer',
    name: '舞者',
    emoji: '💃',
    // 規則文件沒有給舞者明確的夜間順序數字。取 2（必須小於假面的 16，舞池要先於假面）：
    //   - 與金寶寶／木乃伊同為 2，且在 ROLES 陣列中排在木乃伊之後 → 可被木乃伊封印
    //   - 早於魔術師（3）→ 魔術師的「目標互換」不影響舞池成員（舞池目標不套用 magicSwap）
    defaultOrder: 2,
    actionPrompt: '舞者請睜眼（第一晚只確認身分；第二晚起才跳舞）。必須選 3 名存活玩家進入舞池（可包含自己；不能選已死亡或整局已進過舞池的玩家）。',
    description: '神職（僅單身分）。第二晚起每晚必須讓 3 名存活玩家進舞池（不能空舞、不能只選 1–2 人）；舞池內陣營不同時，人數較少的陣營全部死亡（守衛與解藥救不了；仍受攝夢／科學怪人免疫，但被攝夢保護的人仍計入舞池人數），三人同陣營則無人死。每名玩家整局只能進一次舞池；場上符合條件的存活玩家不足 3 人時，該晚由 App 直接跳過。只有舞者本人也在舞池的那一晚，舞池三人免疫狼刀（只擋狼刀，不擋舞池判定造成的死亡）；舞者本人免疫女巫毒藥（其他來源的毒藥不在此免疫範圍）。',
    team: 'village',
    sideCategory: 'god', seerResult: 'good',
    selfDestruct: 'none', wolfMeeting: 'none', nightStep: 'every_night', victoryAffiliation: 'village',
    dualIdentity: 'single_only', isExtraOption: false, skills: [playerSkill('dancer.dance','舞池','dancerTargets',{canSkip:false,input:{type:'players',min:3,max:3},targets:{life:'living',selectable:'players',repeat:'once_per_card'},damageType:'skill_knife',nightControl:{key:'dance',label:'💃 舞池（必選3人）',color:'#ffc107'}})],
  },
  {
    id: 'villager',
    name: '村民',
    emoji: '👨‍🌾',
    defaultOrder: 999,
    actionPrompt: '',
    description: '沒有特殊能力的好人',
    team: 'village',
    sideCategory: 'villager',
    seerResult: 'good',
    selfDestruct: 'none',
    wolfMeeting: 'none',
    nightStep: 'none',
    victoryAffiliation: 'village',
    dualIdentity: 'none',
    isExtraOption: false,
    skills: [],
  },
];


const precheck = (id: string, categories: Array<'god' | 'wolf'>, dualEvery = false): IdentityConfirmationDefinition[] => [{
  id, ...(id === 'replacement_identity' ? { sharedKey: id } : {}), title: '提前確認身分（不發動技能）', schedule: { maxTimes: 1 },
  ...(dualEvery ? { scheduleByMode: { dual: { maxTimes: null } } } : {}),
  steps: [{ id: 'wake', kind: 'role_positions', prompt: '分別叫醒並確認身分', categories }],
}];
function newRole(id: string, name: string, team: Team, order: number, description: string, skills: SkillDefinition[]): RoleDefinition {
  return { id, name, team, defaultOrder: order, description, actionPrompt: description, emoji: team === 'wolf' ? '🐺' : '✨',
    sideCategory: team === 'wolf' ? 'wolf' : 'god', seerResult: team === 'wolf' ? 'wolf' : 'good',
    selfDestruct: 'none', wolfMeeting: team === 'wolf' ? 'separate' : 'none', nightStep: 'every_night',
    victoryAffiliation: team === 'wolf' ? 'wolf' : 'village', dualIdentity: 'single_only', isExtraOption: false, skills };
}
const control = (key: string, label: string) => ({ key, label, color: '#e94560' });
ROLES.push({
    id: 'trickster',
    name: '詭術師',
    emoji: '🃏',
    defaultOrder: 4,
        actionPrompt: '詭術師請睜眼，選擇兩名玩家交換號碼（每個號碼整局只能被換一次；可以空過）。交換只影響當天白天的放逐結果。',
        description: '狼人陣營。入狼隊，可自爆。緊接在魔術師之後行動：每晚可交換兩名玩家的號碼，每個號碼整局只能被詭術師換一次（與魔術師同一晚交換同一對而失效時，這兩個號碼仍算已換過）。每晚都可以空過。交換只影響當天白天投票放逐：若 A、B 被交換且 A 被投票，實際被放逐的是 B。與魔術師同一晚交換完全相同的兩人時，兩邊交換都失效。',
    team: 'wolf',
    sideCategory: 'wolf',seerResult:'wolf',selfDestruct:'ends_day',wolfMeeting:'meets',nightStep:'every_night',victoryAffiliation:'wolf',dualIdentity:'none',isExtraOption:false,skills:[playerSkill('trickster.swap','交換號碼','tricksterSwap',{input:{type:'players',min:2,max:2},nightControl:{key:'trickswap',label:'交換號碼（選2人）',color:'#9c27b0'}}), SHARED_WOLF_KNIFE]});
ROLES.push({
    id: 'hidden_wolf',
    name: '隱狼',
    emoji: '🫥',
    defaultOrder: 16,
        actionPrompt: '隱狼請睜眼（僅第一晚，單獨確認，不與狼隊見面、全程沒有刀）。開局起即可得知狼隊號碼，狼隊不會知道你是隱狼。',
        description: '獨狼，不入狼隊刀人，全程沒有刀，不能自爆。開局起知道狼隊友號碼，狼隊友不知道隱狼是誰。預言家查驗顯示好人；鄰座的訓熊師不會因此叫。若場上只剩隱狼（沒有其他能刀的狼人），狼人陣營失敗、好人獲勝。屠邊時仍算狼人。',
    team: 'wolf',
    sideCategory: 'wolf',seerResult:'good',selfDestruct:'none',wolfMeeting:'separate',nightStep:'first_night_single',victoryAffiliation:'wolf',dualIdentity:'none',isExtraOption:false,skills:[]});
ROLES.push({
    id: 'mech_wolf',
    name: '機械狼',
    emoji: '🤖',
    defaultOrder: 18,
        actionPrompt: '機械狼請睜眼（單獨行動，不與狼隊見面）。整局限一次，可選擇一名其他存活玩家學習並得知其身分，學到的技能下一晚起生效。',
        description: '單身分限定。不與狼隊見面、不能自爆；整局限一次，任一夜可學習一名其他存活玩家並得知其身分，技能下一晚起生效（預言家：查陣營；通靈師：查具體身分；女巫：一瓶毒藥；獵人：死亡時帶人；守衛：每晚守護、擋狼刀並擋毒或反彈毒；狼人陣營：一次穿盾刀；其他：無技能）。普通狼人全部出局後接手狼刀。',
    team: 'wolf',
    sideCategory: 'wolf',seerResult:'wolf',selfDestruct:'none',wolfMeeting:'separate',nightStep:'every_night',victoryAffiliation:'wolf',dualIdentity:'single_only',isExtraOption:false,skills:[playerSkill('mech_wolf.learn','學習','mechWolfLearnTarget',{usage:ONCE,targets:OTHER_LIVING,nightControl:{key:'mechlearn',label:'學習身分',color:'#e94560'}}),playerSkill('mech_wolf.check','查驗','mechWolfCheckTarget',{targets:OTHER_LIVING,nightControl:{key:'mechcheck',label:'機械查驗',color:'#9c27b0'}}),playerSkill('mech_wolf.protect','守護','mechWolfProtectTarget',{targets:{life:'living',selectable:'players',repeat:'not_consecutive'},nightControl:{key:'mechprotect',label:'機械守護',color:'#2196f3'}}),playerSkill('mech_wolf.poison','毒藥','mechWolfPoisonTarget',{usage:ONCE,damageType:'skill_knife',nightControl:{key:'mechpoison',label:'機械毒藥',color:'#e94560'}}),playerSkill('mech_wolf.knife','穿盾刀','mechWolfKillTarget',{usage:ONCE,damageType:'wolf_knife',nightControl:{key:'mechkill',label:'穿盾刀',color:'#e94560'}})],wolfMeetingTransition:'all_teammates_dead'});
ROLES.push({
    id: 'big_gray_wolf',
    name: '大灰狼',
    emoji: '🐺',
    defaultOrder: 19,
        actionPrompt: '大灰狼請睜眼（單獨行動）。首夜與小狼互相確認；第二夜起可使用整局一次的追刀。',
        description: '獨狼，不入狼隊刀人。首夜與小狼互認後閉眼；之後單獨睜眼並得知狼隊號碼。第二夜起整局限一次追刀，女巫看不到刀口（守衛可守）。其他狼人全部出局後，改為加入狼隊刀人。預設可自爆（可在進階規則改為不能自爆）。',
    team: 'wolf',
    sideCategory: 'wolf',seerResult:'wolf',selfDestruct:'ends_day',wolfMeeting:'separate',nightStep:'every_night',victoryAffiliation:'wolf',dualIdentity:'none',isExtraOption:false,skills:[playerSkill('big_gray_wolf.knife','追刀','bigGrayWolfKillTarget',{damageType:'wolf_knife',usage:ONCE,nightControl:{key:'graykill',label:'追刀',color:'#e94560'}})],wolfMeetingTransition:'all_teammates_dead'});
ROLES.push({
    id: 'medium',
    name: '通靈師',
    emoji: '🪞',
    defaultOrder: 24,
        actionPrompt: '通靈師請睜眼，選擇一名其他玩家查驗其具體身分（可以重複查驗同一人）',
        description: '神職。每晚查驗一名其他玩家的具體身分（不是只查陣營），可以重複查驗同一人。野孩子顯示為「野孩子」；雙身分顯示當前活躍角色牌。',
    team: 'village',
    sideCategory: 'god',seerResult:'good',selfDestruct:'none',wolfMeeting:'none',nightStep:'every_night',victoryAffiliation:'village',dualIdentity:'none',isExtraOption:false,skills:[playerSkill('medium.check','查驗具體身分','mediumCheckTarget',{targets:OTHER_LIVING,nightControl:{key:'mediumcheck',label:'查驗具體身分',color:'#7e57c2'}})]});
ROLES.push({
    id: 'black_market',
    name: '黑市商人',
    emoji: '💰',
    defaultOrder: 32,
        actionPrompt: '黑市商人請睜眼，整局一次，選擇「查驗」「毒藥」「獵槍」其中一種交給一名玩家（不能給自己，可以先不送）。',
        description: '神職。整局一次，在夜晚把「查驗」「毒藥」「獵槍」三選一交給一名玩家（幸運兒）。不能給自己；還沒送出前，每晚都可以先不送。查驗和毒藥要到下一晚才能用，也可以空過；獵槍當天白天就可以用，拿到獵槍的玩家被毒殺不能開槍。若把禮物交給狼人，交易失敗，對方拿不到技能，黑市商人出局，這筆死訊在公布警長結果之後才公布。',
    team: 'village',
    sideCategory: 'god',seerResult:'good',selfDestruct:'none',wolfMeeting:'none',nightStep:'every_night',victoryAffiliation:'village',dualIdentity:'none',isExtraOption:false,skills:[playerSkill('black_market.gift','送禮','blackMarketTarget',{usage:ONCE,targets:OTHER_LIVING}),playerSkill('black_market.check','幸運兒查驗','luckyCheckTarget',{}),playerSkill('black_market.poison','幸運兒毒藥','luckyPoisonTarget',{damageType:'skill_knife',usage:ONCE})]});

ROLES.push(
  { ...newRole('vampire', '吸血鬼', 'wolf', 5, '每晚入夜重設渴血，可吸血一次；吸到未虛弱神職重置本晚次數。虛弱目標再次被吸血產生致死效果；其他目標永久虛弱。最後一次吸血決定狀態：正常時夜間不死；渴血時狼刀、毒藥、查驗、照耀會致死，狼刀同吃解藥可存活。照耀先後死亡時點待確認。', [
    playerSkill('vampire.bite', '吸血', 'vampireTargets', { input: { type: 'players', min: 1, max: 100 }, damageType: 'skill_knife', report: ['immediate'], nightControl: control('bite', '吸血') }),
  ]), identityConfirmations: precheck('vampire_identity', ['god', 'wolf']) },
  newRole('sun_knight', '太陽騎士', 'village', 4, '每晚可照耀一名存活玩家（可自己），已照耀者整局不可再選。耀斑永久；當晚狼隊主動技能不能指定照耀者，按交換後實際目標判定。存活狼全有耀斑則自己死亡；存活非狼全有耀斑則好人特殊勝利，死亡後效果保留。', [
    playerSkill('sun_knight.shine', '照耀', 'sunTarget', { report: ['immediate'], targets: { life: 'living', selectable: 'players', repeat: 'once_per_card' }, nightControl: control('shine', '照耀') }),
    passiveSkill('sun_knight.flare', '耀斑條件'),
  ]),
  { ...newRole('guilt', '愧疚', 'wolf', 17, '每晚二選一：標記一名尚未被標記的無辜之人，或以技能刀處決指定者中壓力至少二層者。僅成功放逐該標記者的投票者加一壓力；標記永久。', [
    playerSkill('guilt.mark', '無辜之人', 'guiltMarkTarget', { nightControl: control('mark', '標記無辜之人') }),
    playerSkill('guilt.execute', '壓力處決', 'guiltKillTargets', { input: { type: 'players', min: 1, max: 100 }, damageType: 'skill_knife', nightControl: control('execute', '壓力處決') }),
    SHARED_WOLF_KNIFE,
  ]), wolfMeeting: 'meets', selfDestruct: 'ends_day', skillGroups: [{ id: 'guilt.choice', skillIds: ['guilt.mark', 'guilt.execute'], maxPerNight: 1 }] },
  newRole('clown', '小丑', 'village', 6, '每晚選0至3名存活玩家入團（可自己、可連選），每人壓力減一最低零，優先於愧疚處決。狼隊得知名單，有人入團只能刀其中；無人則自由刀。入團者過半為狼人，自己受技能傷害死亡。', [
    playerSkill('clown.circus', '馬戲團', 'circusTargets', { input: { type: 'players', min: 0, max: 3 }, report: ['immediate'], nightControl: control('circus', '馬戲團（0～3人）') }),
    passiveSkill('clown.backlash', '馬戲團反噬', { damageType: 'skill_knife' }),
  ]),
  newRole('poisoner', '毒師', 'village', 12, '整局一瓶毒藥，與女巫毒藥相同，立即致死效果於夜間結算處理。', [
    playerSkill('poisoner.poison', '毒藥', 'toxicTarget', { usage: ONCE, damageType: 'skill_knife', nightControl: control('toxic', '使用毒藥') }),
  ]),
  newRole('plague_doctor', '疫醫', 'village', 13, '每晚可治療一名存活玩家0.5血，可自救，不可連續治療同一人；狼刀、治療、死亡依序結算，最多1血。', [
    playerSkill('plague_doctor.heal', '治療', 'healTarget', { targets: { life: 'living', selectable: 'players', repeat: 'not_consecutive' }, nightControl: control('heal', '治療0.5血') }),
  ]),
  { ...newRole('executioner', '劊子手', 'village', 999, '每次放逐公布票型後，可將場上所有玩家的票改投自己指定的目標。投票結果頁須提醒主持人確認是否發動。', [playerSkill('executioner.redirect', '強制改票', undefined, { phases: ['day'], input: { type: 'players', min: 1, max: 1 }, report: ['day_resolution'] })]), nightStep: 'none' },
  newRole('old_fisherman', '老漁夫', 'village', 8, '漁民轉化後、死亡判定前，偵測最近存活漁人方向；死亡座位不計距離。順時針、逆時針或等距；沒有存活漁人回報等距。', [passiveSkill('old_fisherman.info', '最近漁人方向', { report: ['immediate'] })]),
);
export const FISH_ROLES = ['fisher_heavy', 'fisher_medium', 'fisher_light', 'fisher_healthy'];
for (const [index, name] of ['重度變異的漁民', '中度變異的漁民', '輕度變異的漁民', '健康的漁民'].entries()) {
  ROLES.push({ ...newRole(FISH_ROLES[index], name, 'wolf', 9 + index / 10, '未轉化漁民先共同討論；第' + (index + 1) + '晚固定轉化，死亡不跳順位。轉化永久，當晚起獨立半刀，不見面且不知道彼此目標；血量跨天累積，0血亦死亡。', [
    playerSkill(FISH_ROLES[index] + '.knife', '漁人半刀', 'fisherTarget', { damageType: 'wolf_knife', nightControl: control('fish', '漁人半刀（0.5）') }),
  ]), selfDestruct: 'ends_day' });
}
ROLES.push({ ...newRole('nurarihyon', '滑瓢鬼', 'wolf', -1, '開局隨機取代不同神職牌並移除滑瓢鬼本牌，每張增加一張配置牌。被取代神職保留技能，但陣營、查驗與屠邊皆狼，默認見面；取代永久綁定牌，雙身分僅生效牌適用。', []),
  dualIdentity: 'none', wolfMeeting: 'meets', selfDestruct: 'ends_day', identityConfirmations: precheck('replacement_identity', ['god'], true) });
// Each replacement is a real card identity, retaining the original ability definition.
for (const god of ROLES.filter(role => role.sideCategory === 'god')) {
  ROLES.push({ ...god, id: 'nurarihyon_' + god.id, copiedFrom: god.id, hiddenFromSetup: true,
    name: god.name + '（滑瓢鬼）', team: 'wolf', sideCategory: 'wolf', seerResult: 'wolf',
    wolfMeeting: 'meets', selfDestruct: 'ends_day', victoryAffiliation: 'wolf',
    skills: [...god.skills, SHARED_WOLF_KNIFE], identityConfirmations: precheck('replacement_identity', ['god'], true),
  });
}
export const roleMechanic = (id: string | undefined): string | undefined => getRole(id)?.copiedFrom ?? id;
export const isNewRole = (id: string) => ['vampire', 'sun_knight', 'guilt', 'clown', 'poisoner', 'plague_doctor', 'old_fisherman', 'executioner', 'nurarihyon', ...FISH_ROLES].includes(id) || !!getRole(id)?.copiedFrom;

// Compatibility views derive from the canonical common fields.
for (const role of ROLES) {
  Object.defineProperties(role, { category: { get: () => role.sideCategory === 'conditional' ? 'god' : role.sideCategory }, hasNightAction: { get: () => role.nightStep !== 'none' } });
  const legacyOrder: Record<string, number> = {"thief":0,"nightmare":5,"dancer":25,"mask":165,"wolf_elder":170,"evil_knight":172,"wolf_younger":180,"wolf_beauty":205,"fortune_teller":95,"sequence_prince":9990,"cupid":10,"gravedigger":220,"magician":30,"trickster":40,"dreamwalker":50,"guard":60,"bear_tamer":230,"blood_moon":70,"crow":80,"hidden_wolf":160,"werewolf":170,"mech_wolf":180,"shapeshifter":90,"big_gray_wolf":190,"wolf_king":310,"black_wolf_king":330,"white_wolf":110,"tengu":120,"gargoyle":130,"anubis":100,"seer":240,"medium":240,"witch_hunter":260,"witch":200,"sharpshooter":300,"black_market":320,"hunter":320,"bishop":9990,"old_rogue":9990,"frankenstein":140,"idiot":9990,"wild_child":210,"golden_baby":20,"knight":9990,"spirit_wolf":150,"shaman":50,"slave_trader":250,"fire_wolf":150,"blind_swordsman":280,"monk":270,"explorer":290,"mummy":20,"villager":9990,"sun_knight":35,"vampire":145,"clown":65,"guilt":175,"fisher_heavy":181,"fisher_medium":182,"fisher_light":183,"fisher_healthy":184,"old_fisherman":185,"plague_doctor":191,"poisoner":255};
  if (legacyOrder[roleMechanic(role.id)!] !== undefined) role.defaultOrder = legacyOrder[roleMechanic(role.id)!];
}
ROLES.sort((a,b) => a.defaultOrder - b.defaultOrder || Number(b.id === 'black_market') - Number(a.id === 'black_market'));
// Execution order is separate from when information is reported to players.
for (const role of ROLES) for (const skill of role.skills) {
  const beforeWin = ['dreamwalker.chain', 'cupid.chain', 'slave_trader.substitute', 'idiot.flip'].includes(skill.id);
  const death = beforeWin || skill.trigger === 'death' || skill.condition === 'death_confirmed';
  skill.execution = death ? 'death' : !skill.phases.includes('night') || ['thief.choose', 'fire_wolf.burn', 'mummy.seal', 'magician.swap', 'seer.check', 'spirit_wolf.check'].includes(skill.id)
    ? 'immediate' : 'night_settlement';
  skill.resolutionPriority = skill.binding === 'magicianSwap' ? 10
    : skill.id === 'frankenstein.immunity' ? 20
    : ['protectTarget', 'dreamwalkerTarget', 'saveTarget', 'spiritWolfSaveTarget'].includes(skill.binding ?? '') ? 20
    : skill.damageType !== 'none' ? 30 : 40;
  if (death) skill.deathTiming = beforeWin ? 'before_win' : 'after_win';
}

export function getRole(roleId: string | undefined): RoleDefinition | undefined {
  return ROLES.find(role => role.id === roleId);
}

export function getRoleSkills(roleId: string | undefined): SkillDefinition[] {
  return getRole(roleId)?.skills ?? [];
}

export function getNightTaskSpecifications(roleId: string, action: SkillActionValues, hasActors: boolean) {
  return hasActors ? getRoleSkills(roleId)
    .filter(skill => skill.execution === 'night_settlement' && (isSkillSelected(skill, action) || (skill.activation === 'passive' && skill.trigger === 'automatic')))
    .map(skill => ({ skillId: skill.id, priority: skill.resolutionPriority ?? 40 })) : [];
}

export function getRoleSkill(roleId: string | undefined, skillId: string): SkillDefinition | undefined {
  return getRoleSkills(roleId).find(skill => skill.id === skillId);
}

export function getDeathActionSkill(roleId: string | undefined): SkillDefinition | undefined {
  return getRoleSkills(roleId).find(skill => skill.activation === 'active' && skill.trigger === 'death');
}

export function canSkillTriggerAt(roleId: string, skillId: string, phase: SkillPhase): boolean {
  return getRoleSkill(roleId, skillId)?.phases.includes(phase) === true;
}

export function getSkillDamageLabel(roleId: string, skill: SkillDefinition): string {
  return skill.shared ? '狼刀' : `${getRole(roleId)?.name ?? ''}${skill.name}`;
}

export function getSkillReportLabel(skill: SkillDefinition): string {
  const labels: Record<SkillReport, string> = { immediate: '當下', night_resolution: '夜晚結算', day_resolution: '白天結算' };
  return skill.report.map(report => labels[report]).join('／');
}

export type SkillActionValues = Partial<Record<SkillField | 'shamanMode' | 'blindSwordsmanMode', unknown>>;

export function getSkillValue(skill: SkillDefinition, action: SkillActionValues): unknown {
  if (!skill.binding) return undefined;
  if (skill.extraBindings) return [skill.binding, ...skill.extraBindings].map(field => action[field]);
  return action[skill.binding];
}

function isEmptySkillValue(value: unknown): boolean {
  return value === undefined || value === null || value === false ||
    (Array.isArray(value) && (value.length === 0 || value.every(item => item === undefined || item === null)));
}

export function isSkillSelected(skill: SkillDefinition, action: SkillActionValues): boolean {
  if (skill.when && action[skill.when.field] !== skill.when.equals) return false;
  if (skill.activationField) return action[skill.activationField] === true;
  return !isEmptySkillValue(getSkillValue(skill, action));
}

export interface SkillInputContext {
  actors?: number[];
  deadPlayers?: number[];
  playerCount?: number;
  previousTargets?: number[];
  lockedTargets?: number[];
  activated?: boolean;
  usedCount?: number;
  usedFlags?: Partial<Record<SkillResourceFlag, boolean>>;
  lockedRoleKinds?: string[];
}

export function isSkillSpent(skill: SkillDefinition, context: SkillInputContext): boolean {
  return (skill.usage.stateFlag !== undefined && context.usedFlags?.[skill.usage.stateFlag] === true) ||
    (skill.usage.limit !== null && (context.usedCount ?? 0) >= skill.usage.limit);
}

export function getSkillTargetError(skill: SkillDefinition, player: number, context: SkillInputContext = {}): string | null {
  if (!Number.isInteger(player) || player < 1 || (context.playerCount !== undefined && player > context.playerCount)) return '目標玩家不存在';
  if (skill.targets.selectable === 'none') return '此技能不選擇玩家';
  if (skill.targets.selectable === 'other_players' && context.actors?.includes(player)) return '此技能只能選擇其他玩家';
  if (context.deadPlayers) {
    if (skill.targets.life === 'living' && context.deadPlayers.includes(player)) return '只能選擇存活玩家';
    if (skill.targets.life === 'dead' && !context.deadPlayers.includes(player)) return '只能選擇已出局玩家';
  }
  if (skill.targets.repeat === 'not_consecutive' && context.previousTargets?.includes(player)) return '不可連續選擇同一玩家';
  if (context.lockedTargets?.includes(player)) return '此目標已使用過，不能再次選擇';
  return null;
}

export function getSkillInputError(skill: SkillDefinition, value: unknown, context: SkillInputContext = {}): string | null {
  const empty = isEmptySkillValue(value);
  if (empty && skill.canSkip && !context.activated) return null;
  if (skill.input.type === 'none') return null;
  if (isSkillSpent(skill, context)) return `${skill.name}使用次數已耗盡`;
  if (skill.input.type === 'players' || skill.input.type === 'fixed_player') {
    const players = Array.isArray(value) ? value : empty ? [] : [value];
    const min = skill.input.type === 'players' ? skill.input.min : 1;
    const max = skill.input.type === 'players' ? skill.input.max : 1;
    if (players.length < min || players.length > max || new Set(players).size !== players.length) return `${skill.name}須選擇${min === max ? min : `${min}～${max}`}名不同玩家`;
    for (const player of players) {
      if (typeof player !== 'number') return '目標玩家格式不正確';
      const error = getSkillTargetError(skill, player, context);
      if (error) return error;
    }
  } else if (skill.input.type === 'roles') {
    if (!Array.isArray(value) || value.length !== skill.input.count || !value.every(id => typeof id === 'string' && getRole(id) && !getRole(id)?.isExtraOption)) return `${skill.name}須登記${skill.input.count}張有效角色牌`;
  } else if (skill.input.type === 'role_kind') {
    if (typeof value !== 'string' || !isGodRoleId(value)) return '請選擇有效神職種類';
    if (skill.targets.repeat === 'once_per_role_kind' && context.lockedRoleKinds?.includes(value)) return '此角色種類已選過';
  } else if (skill.input.type === 'decision' && typeof value !== 'boolean') return '請選擇是否發動';
  return null;
}

export function getSkillGroupError(roleId: string, action: SkillActionValues, earlierActions: SkillActionValues[] = []): string | null {
  for (const group of getRole(roleId)?.skillGroups ?? []) {
    const selected = [action, ...earlierActions].flatMap(values => getRoleSkills(roleId).filter(skill => group.skillIds.includes(skill.id) && isSkillSelected(skill, values)));
    if (selected.length > group.maxPerNight) return `${selected.map(skill => skill.name).join('、')}每晚最多發動${group.maxPerNight}個`;
  }
  return null;
}

export interface NightSkillAvailability {
  night: number;
  mimic?: { roleId: string; availableNight: number } | null;
  usedFlags?: Partial<Record<SkillResourceFlag, boolean>>;
}

export function isNightSkillAvailable(skill: SkillDefinition, state: NightSkillAvailability): boolean {
  if (isSkillSpent(skill, { usedFlags: state.usedFlags })) return false;
  if (skill.condition === 'mimic') return !state.mimic;
  if (skill.condition?.startsWith('mimicked_')) {
    if (!state.mimic || state.night < state.mimic.availableNight) return false;
    if (skill.condition === 'mimicked_wolf') return getRoleTeam(state.mimic.roleId) === 'wolf';
    if (skill.condition === 'mimicked_seer') return state.mimic.roleId === 'seer';
    return state.mimic.roleId === 'witch';
  }
  return true;
}

export function getNightControls(roleId: string, state: NightSkillAvailability) {
  const controls = new Map<string, { key: string; label: string; color: string; maxTargets: number; skill: SkillDefinition }>();
  for (const skill of getRoleSkills(roleId)) {
    if (!skill.phases.includes('night') || !skill.nightControl || !isNightSkillAvailable(skill, state)) continue;
    if (skill.shared && roleId !== 'werewolf') continue;
    const control = skill.nightControl;
    if (!controls.has(control.key)) controls.set(control.key, { ...control, maxTargets: skill.input.type === 'players' ? skill.input.max : 0, skill });
  }
  return [...controls.values()];
}

export function getExclusiveNightControlKeys(roleId: string, key: string): string[] {
  const skills = getRoleSkills(roleId);
  const chosen = skills.find(skill => skill.nightControl?.key === key);
  const group = getRole(roleId)?.skillGroups?.find(group => chosen && group.skillIds.includes(chosen.id) && group.maxPerNight === 1);
  return group ? skills.filter(skill => group.skillIds.includes(skill.id) && skill.nightControl).map(skill => skill.nightControl!.key) : [key];
}

export function getNightSkillActionValues(roleId: string, targets: Record<string, number[]>): Record<string, number | number[] | undefined> {
  const values: Record<string, number | number[] | undefined> = {};
  for (const skill of getRoleSkills(roleId)) {
    if (!skill.binding || !skill.nightControl || (skill.shared && roleId !== 'werewolf')) continue;
    const selected = targets[skill.nightControl.key] ?? [];
    values[skill.binding] = skill.input.type === 'players' && skill.input.max > 1 ? selected : selected[0];
  }
  return values;
}

// 呼叫端先依活躍牌、盜賊換牌及火狼轉化取得實際 roleId。
export function getRoleTeam(roleId: string | undefined): Team | undefined {
  const role = getRole(roleId);
  return role?.team === 'conditional' ? role.initialTeam : role?.team;
}

export function isWolfCheckRole(roleId: string | undefined): boolean {
  return getRole(roleId)?.seerResult === 'wolf';
}

export function canRoleSelfDestruct(roleId: string | undefined, options?: {bigGrayWolfCanSelfDestruct?: boolean}): boolean {
  if (['nightmare','wolf_elder','wolf_younger','hidden_wolf','mech_wolf','mask','evil_knight','wolf_beauty','black_wolf_king'].includes(roleId ?? '')) return false;
  if (roleId === 'big_gray_wolf' && options?.bigGrayWolfCanSelfDestruct === false) return false;
  const role = getRole(roleId);
  if (role?.team === 'wolf') return role.wolfMeeting === 'meets' || FISH_ROLES.includes(roleId ?? '');
  return (role?.selfDestruct ?? 'none') !== 'none';
}

export function selfDestructEndsDay(roleId: string | undefined): boolean {
  return getRole(roleId)?.selfDestruct === 'ends_day';
}

export function isGodRoleId(roleId: string | undefined): boolean {
  return getRole(roleId)?.sideCategory === 'god';
}

export function isVillagerLikeRoleId(roleId: string | undefined): boolean {
  const role = getRole(roleId);
  return role?.sideCategory === 'villager' && !role.isExtraOption;
}

export function isRoleAvailableInMode(roleId: string, mode: 'single' | 'dual'): boolean {
  const role = getRole(roleId);
  return role !== undefined && (mode === 'single' || role.dualIdentity !== 'single_only');
}

export function getForcedCardSlot(roleId: string): 'upper' | 'lower' | undefined {
  const condition = getRole(roleId)?.dualIdentity;
  return condition === 'upper_only' ? 'upper' : condition === 'lower_only' ? 'lower' : undefined;
}

export function hasNightStep(roleId: string): boolean {
  const role = getRole(roleId);
  return role !== undefined && role.nightStep !== 'none';
}

export function participatesInWolfMeeting(roleId: string | undefined): boolean {
  return getRole(roleId)?.wolfMeeting === 'meets';
}

export function shouldSkipNightConfirmation(roleId: string, night: number, mode: 'single' | 'dual'): boolean {
  return mode === 'single' && night > 1 && getRole(roleId)?.nightStep === 'first_night_single';
}
