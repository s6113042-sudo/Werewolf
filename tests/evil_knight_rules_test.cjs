const fs = require('fs');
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
  getNightDeathCauseMap,
  resolveAutomaticDeathRounds,
  isEvilKnightReflectConsumed,
  getMechWolfSkillForRole,
  canRoleSelfDestruct,
  NEVER_KILL_WOLF_IDS,
  getWolfNightParticipants,
  isRoleWolfForCampCheck,
  EVIL_KNIGHT_REFLECT_CAUSE,
  isWolfTeamEvilKnightReflectExempt,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  tests.push({ name, pass: actualJson === expectedJson, actual: actualJson, expected: expectedJson });
}
const deaths = (actions, roleMembersMap, slaves = []) =>
  computeNightDeaths(actions, roleMembersMap, {}, [], undefined, null, 'single', true, slaves).sort((a, b) => a - b);

// players: 1 werewolf, 2 evil knight, 3 villager, 4 witch, 5 guard, 6 dreamwalker,
// 7 slave trader, 8 villager (slave), 9 sharpshooter, 10 mech wolf, 11 hunter
const roles = {
  werewolf: [1], evil_knight: [2], villager: [3, 8], witch: [4], guard: [5],
  dreamwalker: [6], slave_trader: [7], sharpshooter: [9], mech_wolf: [10], hunter: [11],
};

// ── role definition ──
const role = ROLES.find(r => r.id === 'evil_knight');
expectEqual('evil_knight exists: 惡靈騎士 / wolf team / wolf category / night action',
  [role?.name, role?.team, role?.category, role?.hasNightAction], ['惡靈騎士', 'wolf', 'wolf', true]);
expectEqual('evil_knight defaultOrder is 172 (just after werewolf 170)', role.defaultOrder, 172);
expectEqual('evil_knight acts with the wolf team (meets)',
  role.wolfMeeting, 'meets');
expectEqual('66 visible roles total', ROLES.filter(r => !r.hiddenFromSetup).length, 66);

// ── night immunity: wolf knife and poison cannot kill him ──
expectEqual('wolf knife on evil knight kills nobody', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 2 },
], roles), []);
expectEqual('witch poison on evil knight kills nobody (poison wasted)', deaths([
  { roleId: 'witch', members: [4], poisonTarget: 2 },
], roles), []);
expectEqual('wolf knife on a villager still works', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 3 },
], roles), [3]);

// ── reflect: witch poison triggers reflect, witch dies ──
const reflectAction = { roleId: 'witch', members: [4], poisonTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 4 };
expectEqual('witch poisons evil knight + reflect marked → witch dies', deaths([reflectAction], roles), [4]);
expectEqual('reflect death cause label', getNightDeathCauseMap([[4]], [reflectAction], roles)[4], EVIL_KNIGHT_REFLECT_CAUSE);
expectEqual('reflect cause is 惡靈騎士反傷', EVIL_KNIGHT_REFLECT_CAUSE, '惡靈騎士反傷');

// ── reflect is not suppressed by guard ──
// 守衛守護惡靈騎士不會壓住反傷（Leo 2026-12-10 確認）：女巫照樣被反傷。
expectEqual('guard protects evil knight → reflect still kills the witch', deaths([
  { roleId: 'guard', members: [5], protectTarget: 2 },
  reflectAction,
], roles), [4]);

// ── reflect blocked by dreamwalker still counts as consumed ──
expectEqual('dreamwalker protects the reflect target → reflect target survives', deaths([
  { roleId: 'dreamwalker', members: [6], dreamwalkerTarget: 4 },
  reflectAction,
], roles), []);
const ctx = {
  gameMode: 'single', roleMembersMap: roles, playerCardMap: {},
  upperDeadPlayers: [], deadPlayers: [], fireWolfBurnRecords: [], gargoyleMode: 'ambush',
};
const historyWithReflect = [{ nightNumber: 1, actions: [reflectAction] }];
expectEqual('reflect blocked by dreamwalker still counts as consumed',
  isEvilKnightReflectConsumed(historyWithReflect, 2, ctx), true);
expectEqual('no reflect history → not consumed',
  isEvilKnightReflectConsumed([], 2, ctx), false);
expectEqual('unlimited option → never consumed',
  isEvilKnightReflectConsumed(historyWithReflect, 2, { ...ctx, evilKnightReflectUnlimited: true }), false);
expectEqual('reflect recorded on a later night does not count yet',
  isEvilKnightReflectConsumed([{ nightNumber: 2, actions: [reflectAction] }], 2, ctx), false);

// ── reflect cause ignores magic swap (raw target, never swapped) ──
const swapReflect = [
  { roleId: 'magician', members: [3], magicianSwap: [4, 5] },
  { roleId: 'witch', members: [4], poisonTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 4 },
];
const swapCauses = getNightDeathCauseMap([[4]], swapReflect, roles);
expectEqual('reflect cause stays on the raw target despite magician swap', swapCauses[4], '惡靈騎士反傷');
expectEqual('reflect cause is not moved to the swapped player', swapCauses[5], undefined);

// ── slave trader enslaves evil knight: reflect kills the trader, substitution saves him ──
// Leo 2026-12-10 確認：替死會救這次反傷死亡，最終死最早的奴隸；反傷次數照樣消耗。
const enslaveReflect = { roleId: 'slave_trader', members: [7], slaveTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 7 };
expectEqual('slave trader enslaves evil knight, no living slave → trader dies by reflect',
  deaths([enslaveReflect], roles), [7]);
expectEqual('slave trader enslaves evil knight, earliest living slave dies instead',
  deaths([enslaveReflect], roles, [8]), [8]);

// ── sharpshooter killed by reflect still shoots (reflect counts as 確定死亡) ──
expectEqual('sharpshooter dies by reflect → his declared shot still kills', deaths([
  { roleId: 'witch', members: [4], poisonTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 9 },
  { roleId: 'sharpshooter', members: [9], sharpshooterDeclared: true, sharpshooterTarget: 3 },
], roles), [3, 9]);

// ── sharpshooter kill can kill evil knight ──
expectEqual('sharpshooter dies by wolf knife → his shot kills the evil knight', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 9 },
  { roleId: 'sharpshooter', members: [9], sharpshooterDeclared: true, sharpshooterTarget: 2 },
], roles), [2, 9]);

// ── mech wolf learning evil knight: pierce kill only, no reflect ──
expectEqual('mech wolf learning evil knight → pierce_kill only', getMechWolfSkillForRole('evil_knight'), 'pierce_kill');

// ── cannot self-destruct; joins the wolf kill; can be a knife target (but immune) ──
expectEqual('evil knight cannot self-destruct', canRoleSelfDestruct('evil_knight'), false);
expectEqual('evil knight is not in the never-kill set (he can be knifed, he just does not die)',
  NEVER_KILL_WOLF_IDS.has('evil_knight'), false);
expectEqual('evil knight joins the wolf night kill', getWolfNightParticipants(
  'single', { werewolf: [1], evil_knight: [2] },
).includes(2), true);
expectEqual('evil knight counts as wolf for camp checks', isRoleWolfForCampCheck('evil_knight'), true);

// ── reflect as the only night death is still announced ──
// 狼刀被守衛擋下、只有女巫毒惡靈騎士觸發反傷：DayScreen 的死訊展開
// （computeNightDeaths(includeAutomaticEffects=false) → resolveAutomaticDeathRounds）
// 不能因為首輪沒有直接死訊就漏掉反傷死亡。
const reflectOnlyActions = [
  { roleId: 'werewolf', members: [1], killTarget: 3 },
  { roleId: 'guard', members: [5], protectTarget: 3 },
  { roleId: 'witch', members: [4], poisonTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 4 },
];
expectEqual('reflect is the only night death → it is still announced',
  resolveAutomaticDeathRounds(
    computeNightDeaths(reflectOnlyActions, roles, {}, [], undefined, null, 'single', false),
    'night', reflectOnlyActions, roles, {}, [], [], undefined, null, 'single',
  ),
  [[4]]);


// ── wolf-team roles never trigger reflect (Leo: 狼隊的角色不會反傷，反之神會) ──
// 靈狼模仿女巫／預言家、機械狼學神職技能，都屬狼隊；即使舊紀錄殘留反傷標記也不結算。
const wolfTeamRoles = { ...roles, spirit_wolf: [12] };
expectEqual('spirit wolf is exempt from reflect (wolf team)', isWolfTeamEvilKnightReflectExempt('spirit_wolf'), true);
expectEqual('mech wolf is exempt from reflect (wolf team)', isWolfTeamEvilKnightReflectExempt('mech_wolf'), true);
expectEqual('witch (god) is not exempt from reflect', isWolfTeamEvilKnightReflectExempt('witch'), false);
expectEqual('spirit wolf checks evil knight with stale reflect mark → spirit wolf does not die', deaths([
  { roleId: 'spirit_wolf', members: [12], spiritWolfCheckTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 12 },
], wolfTeamRoles), []);
expectEqual('spirit wolf poisons evil knight with stale reflect mark → nobody dies (poison wasted)', deaths([
  { roleId: 'spirit_wolf', members: [12], spiritWolfPoisonTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 12 },
], wolfTeamRoles), []);
expectEqual('mech wolf checks evil knight with stale reflect mark → mech wolf does not die', deaths([
  { roleId: 'mech_wolf', members: [10], mechWolfCheckTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 10 },
], roles), []);
expectEqual('mech wolf poisons evil knight with stale reflect mark → nobody dies (poison wasted)', deaths([
  { roleId: 'mech_wolf', members: [10], mechWolfPoisonTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 10 },
], roles), []);
expectEqual('spirit/mech wolf reflect marks do not consume the reflect quota',
  isEvilKnightReflectConsumed([{ nightNumber: 1, actions: [
    { roleId: 'spirit_wolf', members: [12], spiritWolfCheckTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 12 },
    { roleId: 'mech_wolf', members: [10], mechWolfPoisonTarget: 2, evilKnightReflected: true, evilKnightReflectTarget: 10 },
  ] }], 2, { ...ctx, roleMembersMap: wolfTeamRoles }), false);
expectEqual('witch reflect still kills the witch when spirit wolf also acted', deaths([
  { roleId: 'spirit_wolf', members: [12], spiritWolfCheckTarget: 2 },
  reflectAction,
], wolfTeamRoles), [4]);
const nightScreenSource = fs.readFileSync(require('path').join(__dirname, '../src/screens/NightScreen.tsx'), 'utf8');
const spiritStart = nightScreenSource.indexOf("case 'spirit_wolf':");
const mechStart = nightScreenSource.indexOf("case 'mech_wolf'", spiritStart);
const mechEnd = nightScreenSource.indexOf('break;', nightScreenSource.indexOf("action.mechWolfKillTarget", mechStart));
expectEqual('NightScreen spirit wolf step does not mark reflect', nightScreenSource.slice(spiritStart, mechStart).includes('markEvilKnightReflect'), false);
expectEqual('NightScreen mech wolf step does not mark reflect', nightScreenSource.slice(mechStart, mechEnd).includes('markEvilKnightReflect'), false);
expectEqual('NightScreen still marks reflect for the witch', nightScreenSource.includes('markEvilKnightReflect(action, poisonTarget, action.members[0])'), true);

let failed = 0;
for (const t of tests) {
  if (t.pass) console.log(`PASS | ${t.name} | actual=${t.actual} expected=${t.expected}`);
  else { failed += 1; console.error(`FAIL | ${t.name} | actual=${t.actual} expected=${t.expected}`); }
}
console.log(`Summary: ${tests.length - failed}/${tests.length} passed`);
if (failed > 0) process.exit(1);
