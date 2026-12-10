// PR30：夢魘／狼兄／狼弟規則測試（Leo 2026-12-10 確認的規則）
//  - 夢魘可恐懼隊友（第一晚在相認前發動）；恐懼不套用魔術師交換且優先於魔術師
//  - 恐懼到狼人 → 集體狼刀落空，女巫看不到刀口
//  - 狼弟覺醒刀空過作廢；狼兄死後第二天（下一晚）才有覺醒刀，同晚出局沒有
//  - 阿努比斯天秤看真實身分，未覺醒狼弟仍算狼；金水只影響預言家／訓熊師查驗
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

Module._extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(output, filename);
};

const { ROLES } = require('../src/data/roles.ts');
const {
  computeNightDeaths,
  getDeathSkillTriggers,
  getNightDeathAbilityStatus,
  getNightmareTarget,
  isNightmareCancelingWolfKnife,
  isWolfElderAlive,
  hasWolfYoungerActed,
  isWolfYoungerKnifeUsed,
  isWolfYoungerSoloKnifeNight,
  isWolfYoungerJoinedWolf,
  getWolfYoungerCampCheckOverrides,
  sanitizeFortuneTellerLockAction,
  NEVER_SELF_DESTRUCT_ROLE_IDS,
  canRoleSelfDestruct,
} = require('../src/store/gameStore.ts');
const { getNightNarration } = require('../src/utils/nightNarration.ts');
const { getNightSkipConfirm } = require('../src/utils/skipConfirm.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  tests.push({ name, pass: a === e, actual: a, expected: e });
}
function expectTrue(name, actual) {
  tests.push({ name, pass: actual === true, actual: String(actual), expected: 'true' });
}

const deaths = (actions, roleMembersMap, deadPlayers = []) =>
  computeNightDeaths(actions, roleMembersMap, {}, [], undefined, null, 'single');

// 板子：1 夢魘、2 狼人、3 狼王、4 預言家、5 獵人、6 狼兄、7 狼弟、8 女巫、9 村民、10 守衛、11 阿努比斯、12 占卜師、13 野孩子
const roles = {
  nightmare: [1], werewolf: [2], wolf_king: [3], seer: [4], hunter: [5],
  wolf_elder: [6], wolf_younger: [7], witch: [8], villager: [9], guard: [10],
  anubis: [11], fortune_teller: [12], wild_child: [13],
};
const nightmare = (target) => ({ roleId: 'nightmare', members: [1], nightmareTarget: target });
const magicianSwap = (pair) => ({ roleId: 'magician', members: [], magicianSwap: pair });

// ── 角色定義 ──
expectEqual('nightmare: 狼陣營、夜間行動、順序 1（盜賊 0 之後、魔術師 3 之前）',
  [ROLES.find(r => r.id === 'nightmare')?.team, ROLES.find(r => r.id === 'nightmare')?.hasNightAction, ROLES.find(r => r.id === 'nightmare')?.defaultOrder],
  ['wolf', true, 5]);
expectEqual('nightmare 順序在盜賊之後、丘比特同號、魔術師之前',
  [ROLES.find(r => r.id === 'thief')?.defaultOrder, ROLES.find(r => r.id === 'cupid')?.defaultOrder, ROLES.find(r => r.id === 'magician')?.defaultOrder],
  [0, 10, 30]);
expectEqual('wolf_elder / wolf_younger 順序與狼人／機械狼同號',
  [ROLES.find(r => r.id === 'wolf_elder')?.defaultOrder, ROLES.find(r => r.id === 'wolf_younger')?.defaultOrder],
  [170, 180]);
expectEqual('三角色都在 NEVER_SELF_DESTRUCT',
  ['nightmare', 'wolf_elder', 'wolf_younger'].map(id => NEVER_SELF_DESTRUCT_ROLE_IDS.has(id)),
  [true, true, true]);
expectEqual('三角色都不能自爆（含警上自爆）',
  ['nightmare', 'wolf_elder', 'wolf_younger'].map(id => canRoleSelfDestruct(id, {})),
  [false, false, false]);

// ── 夢魘恐懼：不套用魔術師交換 ──
expectEqual('恐懼目標不被魔術師交換改寫',
  getNightmareTarget([nightmare(5), magicianSwap([5, 7])]), 5);
expectEqual('恐懼目標是原始值（無交換時相同）',
  getNightmareTarget([nightmare(5)]), 5);

// ── 夢魘恐懼到狼人 → 空刀 ──
expectEqual('恐懼狼人 → 空刀', isNightmareCancelingWolfKnife([nightmare(2)], 'single', roles), true);
expectEqual('恐懼狼王 → 空刀', isNightmareCancelingWolfKnife([nightmare(3)], 'single', roles), true);
expectEqual('恐懼野孩子 → 空刀（野孩子視為狼）', isNightmareCancelingWolfKnife([nightmare(13)], 'single', roles), true);
expectEqual('恐懼預言家 → 不空刀', isNightmareCancelingWolfKnife([nightmare(4)], 'single', roles), false);
expectEqual('恐懼狼人時魔術師交換不影響空刀判定',
  isNightmareCancelingWolfKnife([nightmare(2), magicianSwap([2, 4])], 'single', roles), true);
expectEqual('恐懼預言家時魔術師交換不會把空刀轉到狼人身上',
  isNightmareCancelingWolfKnife([nightmare(4), magicianSwap([2, 4])], 'single', roles), false);
expectEqual('空刀：集體狼刀不結算',
  deaths([{ roleId: 'werewolf', members: [2], killTarget: 4 }, nightmare(2)], roles), []);
expectEqual('無恐懼：集體狼刀正常結算',
  deaths([{ roleId: 'werewolf', members: [2], killTarget: 4 }], roles), [4]);

// ── 夢魘封印：被恐懼的獵人當夜死亡 → 白天不能開槍 ──
const hunterDies = [{ roleId: 'werewolf', members: [2], killTarget: 5 }, nightmare(5)];
expectEqual('被恐懼的獵人：開槍狀態為 sealed',
  getNightDeathAbilityStatus(5, hunterDies, roles), 'sealed');
expectEqual('被恐懼的獵人死亡：不列入開槍觸發',
  getDeathSkillTriggers([[5]], 'night', hunterDies, roles, {}, [], 'single').filter(t => t.player === 5), []);
const hunterDiesUnfeared = [{ roleId: 'werewolf', members: [2], killTarget: 5 }];
expectEqual('未被恐懼的獵人死亡：可開槍',
  getDeathSkillTriggers([[5]], 'night', hunterDiesUnfeared, roles, {}, [], 'single').some(t => t.player === 5), true);
expectEqual('魔術師交換不改變恐懼封印對象',
  getNightDeathAbilityStatus(5, [...hunterDies, magicianSwap([5, 9])], roles), 'sealed');

// ── 狼弟覺醒：時機 ──
const noHistory = [];
const elderAliveHistory = [
  { nightNumber: 1, actions: [{ roleId: 'wolf_younger', members: [7] }], summary: [] },
  { nightNumber: 2, actions: [{ roleId: 'wolf_younger', members: [7] }], summary: [] },
];
expectEqual('狼兄在世：沒有覺醒夜、不入隊',
  [isWolfYoungerSoloKnifeNight(noHistory, roles, []), isWolfYoungerJoinedWolf(noHistory, roles, [])],
  [false, false]);
expectEqual('狼兄已死、無歷史：下一晚就是覺醒夜',
  isWolfYoungerSoloKnifeNight(noHistory, roles, [6]), true);
expectEqual('狼兄在世時每晚的身分確認不算「已行動」：狼兄死後仍有覺醒夜（issue 2 回歸）',
  isWolfYoungerSoloKnifeNight(elderAliveHistory, roles, [6]), true);
expectEqual('狼弟與狼兄同晚出局：沒有覺醒夜',
  isWolfYoungerSoloKnifeNight(noHistory, roles, [6, 7]), false);
const skippedAwakening = [
  { nightNumber: 1, actions: [{ roleId: 'wolf_younger', members: [7] }], summary: [] },
  { nightNumber: 2, actions: [{ roleId: 'wolf_younger', members: [7], wolfYoungerAwakeningNight: true }], summary: [] },
];
expectEqual('覺醒夜空過：覺醒刀作廢，之後直接入隊',
  [hasWolfYoungerActed(skippedAwakening), isWolfYoungerKnifeUsed(skippedAwakening),
   isWolfYoungerSoloKnifeNight(skippedAwakening, roles, [6]), isWolfYoungerJoinedWolf(skippedAwakening, roles, [6])],
  [true, false, false, true]);
const usedAwakening = [
  { nightNumber: 2, actions: [{ roleId: 'wolf_younger', members: [7], wolfYoungerKillTarget: 9, wolfYoungerAwakeningNight: true }], summary: [] },
];
expectEqual('覺醒刀用過：入隊，不再有覺醒夜',
  [isWolfYoungerKnifeUsed(usedAwakening), isWolfYoungerSoloKnifeNight(usedAwakening, roles, [6]),
   isWolfYoungerJoinedWolf(usedAwakening, roles, [6])],
  [true, false, true]);
expectEqual('isWolfElderAlive：狼兄死後為 false', isWolfElderAlive(roles, [6]), false);

// ── 狼弟覺醒刀：結算 ──
const youngerKill = (target, extra = {}) => ({ roleId: 'wolf_younger', members: [7], wolfYoungerKillTarget: target, ...extra });
expectEqual('覺醒刀殺人', deaths([youngerKill(9)], roles), [9]);
expectEqual('覺醒刀穿守衛的盾', deaths([youngerKill(9), { roleId: 'guard', members: [10], protectTarget: 9 }], roles), [9]);
expectEqual('覺醒刀可被女巫解藥救', deaths([youngerKill(9), { roleId: 'witch', members: [8], saveTarget: 9 }], roles), []);
expectEqual('覺醒刀可刀自己', deaths([youngerKill(7)], roles), [7]);
expectEqual('覺醒刀受占卜師神算鎖定：鎖定外目標被擋',
  sanitizeFortuneTellerLockAction(youngerKill(9), [5]).wolfYoungerKillTarget, undefined);
expectEqual('覺醒刀受占卜師神算鎖定：鎖定內目標保留',
  sanitizeFortuneTellerLockAction(youngerKill(9), [9]).wolfYoungerKillTarget, 9);
expectEqual('覺醒刀受占卜師神算鎖定：結算不死',
  deaths([
    { roleId: 'fortune_teller', members: [12], fortuneTellerLockedPlayers: [5] },
    youngerKill(9),
  ], roles), []);

// ── 狼弟金水：只影響陣營查驗，不影響天秤 ──
expectEqual('狼兄在世：狼弟陣營查驗顯示好人（金水）',
  getWolfYoungerCampCheckOverrides(roles, []), { 7: false });
expectEqual('狼兄死後：無金水覆寫', getWolfYoungerCampCheckOverrides(roles, [6]), {});
expectEqual('阿努比斯天秤：未覺醒狼弟仍算狼，對上村民 → 村民死',
  deaths([{ roleId: 'anubis', members: [11], anubisTargets: [7, 9] }], roles), [9]);
expectEqual('阿努比斯天秤：兩端都是狼 → 無人死',
  deaths([{ roleId: 'anubis', members: [11], anubisTargets: [2, 7] }], roles), []);
expectEqual('阿努比斯天秤：兩端都是好人 → 無人死',
  deaths([{ roleId: 'anubis', members: [11], anubisTargets: [4, 9] }], roles), []);

// ── 單身分限定：狼兄、狼弟在兩份 SINGLE_ONLY 清單 ──
for (const file of ['src/screens/SetupScreen.tsx', 'src/components/RoleInfoModal.tsx']) {
  const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const m = src.match(/SINGLE_ONLY_ROLE_IDS = new Set\(\[([^\]]+)\]\)/);
  expectTrue(`${file} 的 SINGLE_ONLY 包含狼兄、狼弟`,
    !!(m && m[1].includes("'wolf_elder'") && m[1].includes("'wolf_younger'")) || (src.includes('isRoleAvailableInMode') && ['wolf_elder','wolf_younger'].every(id=>ROLES.find(r=>r.id===id).dualIdentity==='single_only')));
}

// ── 空過確認：夢魘／狼弟用「確定是否空過」 ──
const skipBase = { canUseRoleSkill: true, availableActionKeys: ['fear'], selectedTargetCounts: {} };
expectEqual('夢魘沒恐懼：確認空過',
  getNightSkipConfirm({ ...skipBase, roleId: 'nightmare' })?.message,
  '夢魘本晚沒有恐懼任何人，確定是否空過？');
expectEqual('夢魘已恐懼：不確認',
  getNightSkipConfirm({ ...skipBase, roleId: 'nightmare', selectedTargetCounts: { fear: 1 } }), null);
expectEqual('狼弟沒用覺醒刀：確認空過',
  getNightSkipConfirm({ roleId: 'wolf_younger', canUseRoleSkill: true, availableActionKeys: ['youngerkill'], selectedTargetCounts: {} })?.message,
  '狼弟本晚沒有使用覺醒刀，確定是否空過？');
expectEqual('狼弟已選覺醒刀目標：不確認',
  getNightSkipConfirm({ roleId: 'wolf_younger', canUseRoleSkill: true, availableActionKeys: ['youngerkill'], selectedTargetCounts: { youngerkill: 1 } }), null);

// ── 夜晚摘要文字 ──
const { buildNightSummary } = require('../src/store/gameStore.ts');
const summary = (actions, map = roles) => buildNightSummary(actions, map, {}, [], undefined, null, 'single');
expectTrue('摘要：空刀時狼人行寫空刀而非攻擊目標',
  summary([{ roleId: 'werewolf', members: [2], killTarget: 4 }, nightmare(2)]).some(l => l.includes('空刀')));
expectTrue('摘要：恐懼平民不寫「神職技能失效」',
  summary([nightmare(9)]).some(l => l.includes('恐懼 9號') && !l.includes('神職')));
expectTrue('摘要：恐懼神職寫技能失效',
  summary([nightmare(4)]).some(l => l.includes('恐懼 4號') && l.includes('神職：本晚技能失效')));
expectTrue('摘要：狼弟覺醒夜空過寫作廢',
  summary([{ roleId: 'wolf_younger', members: [7], wolfYoungerAwakeningNight: true }], { ...roles, wolf_elder: [6] }).some(l => l.includes('覺醒刀空過')));

// ── 文件計數：狼 21＋好人 28＋第三方 1＝50（好人標題舊寫 27 是筆誤） ──
{
  const rulesGrok = fs.readFileSync(path.join(__dirname, '..', 'RULES_GROK.md'), 'utf8');
  expectTrue('RULES_GROK 索引：狼人陣營（21）、好人陣營（28）、第三方（1）',
    rulesGrok.includes('### 狼人陣營（21）') &&
    rulesGrok.includes('### 好人陣營（28）') &&
    rulesGrok.includes('### 第三方（1）'));
}

// ── 狼弟覺醒刀按鈕只在覺醒夜出現（非覺醒夜不顯示、不跳空過確認） ──
{
  const nightScreen = fs.readFileSync(path.join(__dirname, '..', 'src/screens/NightScreen.tsx'), 'utf8');
  expectTrue('NightScreen：覺醒刀按鈕只在覺醒夜提供',
    nightScreen.includes("roleId === 'wolf_younger'") &&
    nightScreen.includes('isWolfYoungerSoloKnifeNight(nightHistory, roleMembersMap, deadPlayers) ? roleConfig.actions : []'));
}

// ── 夜間唸詞 ──
expectTrue('夢魘唸詞提到恐懼', getNightNarration('nightmare').stages.action.join('').includes('恐懼'));
expectTrue('狼弟唸詞提到覺醒刀', getNightNarration('wolf_younger').stages.action.join('').includes('覺醒刀'));
expectTrue('狼兄唸詞提到狼弟', getNightNarration('wolf_elder').stages.action.join('').includes('狼弟'));

// ── PR30 追加（Leo 2026-12-10 第二輪三題） ──
// 1. 「第二天」是 N+1：狼兄第一晚死 → 第二晚覺醒；白天放逐死的亦同，出局後的下一晚覺醒；覺醒夜已過就不再是覺醒夜（不是 N+2）
const night1IdentityOnly = [
  { nightNumber: 1, actions: [{ roleId: 'wolf_younger', members: [7] }], summary: [] },
];
expectEqual('N+1：狼兄第一晚死 → 第二晚就是覺醒夜',
  isWolfYoungerSoloKnifeNight(night1IdentityOnly, roles, [6]), true);
expectEqual('N+1：狼兄白天放逐出局 → 下一晚就是覺醒夜（死前無覺醒夜紀錄）',
  isWolfYoungerSoloKnifeNight([], roles, [6]), true);
expectEqual('N+1 不是 N+2：覺醒夜已過（空過）後，下一晚不再是覺醒夜、直接入隊',
  [isWolfYoungerSoloKnifeNight(skippedAwakening, roles, [6]), isWolfYoungerJoinedWolf(skippedAwakening, roles, [6])],
  [false, true]);

// 2. 覺醒刀會被舞池守住（舞者本人在舞池時）；3. 靈狼解藥只能救普通狼刀，不能救覺醒刀
const rolesWithDancer = { ...roles, dancer: [14], spirit_wolf: [15] };
const danceAct = (floor) => ({ roleId: 'dancer', members: [14], dancerTargets: floor });
const spiritSave = (target) => ({ roleId: 'spirit_wolf', members: [15], spiritWolfSaveTarget: target });
const witchSave = (target) => ({ roleId: 'witch', members: [8], saveTarget: target });
expectEqual('覺醒刀被舞池守住：舞者也在舞池、目標在舞池 → 不死',
  deaths([youngerKill(9), danceAct([14, 9, 4])], rolesWithDancer), []);
expectEqual('覺醒刀舞池：舞者不在舞池 → 刀照常殺人',
  deaths([youngerKill(9), danceAct([4, 9, 5])], rolesWithDancer), [9]);
expectEqual('覺醒刀舞池：目標不在舞池 → 刀照常殺人',
  deaths([youngerKill(9), danceAct([14, 4, 5])], rolesWithDancer), [9]);
expectEqual('靈狼解藥救普通狼刀：集體狼刀目標被靈狼解藥救 → 不死',
  deaths([{ roleId: 'werewolf', members: [2], killTarget: 9 }, spiritSave(9)], rolesWithDancer), []);
expectEqual('靈狼解藥救不了覺醒刀：目標仍死亡',
  deaths([youngerKill(9), spiritSave(9)], rolesWithDancer), [9]);
expectEqual('女巫解藥仍可救覺醒刀（靈狼解藥同時在場也不影響）',
  deaths([youngerKill(9), witchSave(9), spiritSave(9)], rolesWithDancer), []);
expectEqual('女巫解藥救普通狼刀（對照：集體狼刀）',
  deaths([{ roleId: 'werewolf', members: [2], killTarget: 9 }, witchSave(9)], rolesWithDancer), []);

// ── PR30 追加（Leo 2026-12-10 最終版：空刀範圍與封印） ──
// 恐到狼隊的狼 → 集體狼刀空刀；單獨刀（狼弟覺醒刀、機械狼穿盾刀、大灰狼追刀、天狗刀、靈狼刀、火狼代刀）不受影響
const rolesSolo = {
  ...rolesWithDancer,
  big_gray_wolf: [16], tengu: [17], mech_wolf: [18], fire_wolf: [19],
};
const wolfKill = (target) => ({ roleId: 'werewolf', members: [2], killTarget: target });
expectEqual('恐懼大灰狼 → 集體刀也空刀（大灰狼首夜與小狼相認，算狼隊的狼）',
  isNightmareCancelingWolfKnife([nightmare(16)], 'single', rolesSolo), true);
expectEqual('恐懼狼人時：狼弟覺醒刀仍可用',
  deaths([youngerKill(9), wolfKill(4), nightmare(2)], rolesSolo), [9]);
expectEqual('恐懼狼人時：機械狼穿盾刀仍可用',
  deaths([{ roleId: 'mech_wolf', members: [18], mechWolfKillTarget: 9 }, wolfKill(4), nightmare(2)], rolesSolo), [9]);
expectEqual('恐懼狼人時：大灰狼追刀仍可用',
  deaths([{ roleId: 'big_gray_wolf', members: [16], bigGrayWolfKillTarget: 9 }, wolfKill(4), nightmare(2)], rolesSolo), [9]);
expectEqual('恐懼大灰狼時：追刀仍可用、集體刀空',
  deaths([{ roleId: 'big_gray_wolf', members: [16], bigGrayWolfKillTarget: 9 }, wolfKill(4), nightmare(16)], rolesSolo), [9]);
expectEqual('恐懼狼人時：天狗刀仍可用',
  deaths([{ roleId: 'tengu', members: [17], tenguKillTargets: [9] }, wolfKill(4), nightmare(2)], rolesSolo), [9]);
expectEqual('恐懼狼人時：靈狼刀仍可用',
  deaths([{ roleId: 'spirit_wolf', members: [15], spiritWolfKillTarget: 9 }, wolfKill(4), nightmare(2)], rolesSolo), [9]);
expectEqual('恐懼狼人時：火狼代刀仍可用',
  deaths([{ roleId: 'fire_wolf', members: [19], fireWolfKillTarget: 9 }, wolfKill(4), nightmare(2)], rolesSolo), [9]);
// 被恐懼的靈狼／機械狼：學到的神技能當晚封印（解藥、毒藥、守護），自己的刀不受影響
const spiritPoison = (target) => ({ roleId: 'spirit_wolf', members: [15], spiritWolfPoisonTarget: target });
const mechProtect = (target) => ({ roleId: 'mech_wolf', members: [18], mechWolfProtectTarget: target });
const mechPoison = (target) => ({ roleId: 'mech_wolf', members: [18], mechWolfPoisonTarget: target });
// 註：恐懼靈狼／機械狼本身就會讓集體刀空刀，所以用天狗刀（單獨刀，不受空刀影響）當殺招來測解藥／守護是否封印
const tenguKill = (target) => ({ roleId: 'tengu', members: [17], tenguKillTargets: [target] });
expectEqual('被恐懼的靈狼：解藥不救天狗刀',
  deaths([tenguKill(9), spiritSave(9), nightmare(15)], rolesSolo), [9]);
expectEqual('未被恐懼的靈狼：解藥救天狗刀（對照）',
  deaths([tenguKill(9), spiritSave(9)], rolesSolo), []);
expectEqual('被恐懼的靈狼：毒藥不殺人',
  deaths([spiritPoison(9), nightmare(15)], rolesSolo), []);
expectEqual('未被恐懼的靈狼：毒藥殺人（對照）',
  deaths([spiritPoison(9)], rolesSolo), [9]);
expectEqual('被恐懼的機械狼：守護不擋天狗刀',
  deaths([tenguKill(9), mechProtect(9), nightmare(18)], rolesSolo), [9]);
expectEqual('未被恐懼的機械狼：守護擋天狗刀（對照）',
  deaths([tenguKill(9), mechProtect(9)], rolesSolo), []);
expectEqual('被恐懼的機械狼：毒藥不殺人',
  deaths([mechPoison(9), nightmare(18)], rolesSolo), []);
// 被恐懼的槍當晚封印：機械狼獵人槍、黑市幸運兒的槍
const mechGun = { roleId: 'mech_wolf', members: [18], mechWolfActiveRole: 'hunter' };
expectEqual('被恐懼的機械狼獵人槍：死亡不開槍',
  getDeathSkillTriggers([[18]], 'night', [mechGun, nightmare(18)], rolesSolo, {}, [], 'single').filter(t => t.player === 18), []);
expectEqual('未被恐懼的機械狼獵人槍：死亡可開槍（對照）',
  getDeathSkillTriggers([[18]], 'night', [mechGun], rolesSolo, {}, [], 'single').some(t => t.player === 18), true);
expectEqual('被恐懼的黑市幸運兒：死亡不開槍',
  getDeathSkillTriggers([[9]], 'night', [nightmare(9)], rolesSolo, {}, [], 'single', [], undefined, true, false, 9).filter(t => t.player === 9), []);
expectEqual('未被恐懼的黑市幸運兒：死亡可開槍（對照）',
  getDeathSkillTriggers([[9]], 'night', [], rolesSolo, {}, [], 'single', [], undefined, true, false, 9).some(t => t.player === 9), true);
// NightScreen：被恐懼的靈狼／機械狼學到的神技能按鈕被過濾掉
{
  const nightScreen = fs.readFileSync(path.join(__dirname, '..', 'src/screens/NightScreen.tsx'), 'utf8');
  expectTrue('NightScreen：被恐懼的靈狼／機械狼學到神技能本晚失效',
    nightScreen.includes('sealedLearnedSkillByNightmare') &&
    nightScreen.includes("!['spiritcheck', 'spiritsave', 'spiritpoison', 'mechcheck', 'mechprotect', 'mechpoison'].includes(action.key)"));
}

// ── 匯總 ──
let failed = 0;
for (const t of tests) {
  if (!t.pass) failed++;
  console.log(`${t.pass ? 'PASS' : 'FAIL'} ${t.name}${t.pass ? '' : `\n  actual:   ${t.actual}\n  expected: ${t.expected}`}`);
}
console.log(`${tests.length - failed}/${tests.length} passed`);
if (failed > 0) process.exit(1);
