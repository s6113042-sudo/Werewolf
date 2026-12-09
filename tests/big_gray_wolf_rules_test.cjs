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
  DEFAULT_RULE_OPTIONS,
  normalizeRuleOptions,
  buildNightSummary,
  computeNightDeaths,
  getNightDeathCauseMap,
  getWolfNightParticipants,
  isBigGrayWolfPierceUsed,
  canBigGrayWolfPierce,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  tests.push({ name, pass: actualJson === expectedJson, actual: actualJson, expected: expectedJson });
}
const deaths = (actions, roleMembersMap) =>
  computeNightDeaths(actions, roleMembersMap, {}, [], undefined, null, 'single').sort((a, b) => a - b);

const role = ROLES.find(r => r.id === 'big_gray_wolf');
expectEqual('role is wolf team / wolf category with night action', [role?.team, role?.category, role?.hasNightAction], ['wolf', 'wolf', true]);
expectEqual('acts after werewolf, before witch',
  role.defaultOrder > ROLES.find(r => r.id === 'werewolf').defaultOrder && role.defaultOrder < ROLES.find(r => r.id === 'witch').defaultOrder, true);
expectEqual('order is unique among roles', ROLES.filter(r => r.defaultOrder === role.defaultOrder).length, 1);

// 規則選項：預設可自爆
expectEqual('default can self destruct', DEFAULT_RULE_OPTIONS.bigGrayWolfCanSelfDestruct, true);
expectEqual('normalize keeps false', normalizeRuleOptions({ bigGrayWolfCanSelfDestruct: false }).bigGrayWolfCanSelfDestruct, false);
expectEqual('normalize rejects non-boolean', normalizeRuleOptions({ bigGrayWolfCanSelfDestruct: 'no' }).bigGrayWolfCanSelfDestruct, true);

// 追刀：第二夜起、整局一次
expectEqual('cannot pierce on night 1', canBigGrayWolfPierce([], 1), false);
expectEqual('can pierce on night 2', canBigGrayWolfPierce([], 2), true);
const used = [{ nightNumber: 2, actions: [{ roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 }], summary: [] }];
expectEqual('used on night 2 → unavailable on night 3', [isBigGrayWolfPierceUsed(used, 3), canBigGrayWolfPierce(used, 3)], [true, false]);
expectEqual('current night does not count as used', isBigGrayWolfPierceUsed(used, 2), false);
const skipped = [{ nightNumber: 2, actions: [{ roleId: 'big_gray_wolf', members: [3] }], summary: [] }];
expectEqual('skipping does not use it up', canBigGrayWolfPierce(skipped, 3), true);

// 狼刀接手
expectEqual('excluded from wolf kill while small wolves alive',
  getWolfNightParticipants('single', { werewolf: [1, 2], big_gray_wolf: [3] }, {}, [], []), [1, 2]);
expectEqual('takes over wolf kill when all small wolves dead',
  getWolfNightParticipants('single', { werewolf: [1, 2], big_gray_wolf: [3] }, {}, [], [1, 2]), [3]);
expectEqual('dual: excluded while small wolf alive',
  getWolfNightParticipants('dual', { werewolf: [1], big_gray_wolf: [3] }, { 1: { upper: 'werewolf' }, 3: { upper: 'seer', lower: 'big_gray_wolf' } }, [], []), [1]);
// Leo 2026-12-10 確認：雙身分上牌還活著時，下牌是狼的玩家不能參與狼刀。
// 下牌大灰狼只有在上牌已死時才能接手。
expectEqual('dual: takes over when small wolf dead and upper card dead',
  getWolfNightParticipants('dual', { werewolf: [1], big_gray_wolf: [3] }, { 1: { upper: 'werewolf' }, 3: { upper: 'seer', lower: 'big_gray_wolf' } }, [3], [1]), [3]);
expectEqual('dual: lower big gray wolf cannot take over while upper card alive',
  getWolfNightParticipants('dual', { werewolf: [1], big_gray_wolf: [3] }, { 1: { upper: 'werewolf' }, 3: { upper: 'seer', lower: 'big_gray_wolf' } }, [], [1]), []);
expectEqual('official gargoyle + big gray wolf both wait for small wolves',
  getWolfNightParticipants('single', { werewolf: [1], gargoyle: [2], big_gray_wolf: [3] }, {}, [], [1], 'official'), [2, 3]);
expectEqual('official gargoyle alone with big gray wolf, werewolf alive → neither joins',
  getWolfNightParticipants('single', { werewolf: [1], gargoyle: [2], big_gray_wolf: [3] }, {}, [], [], 'official'), [1]);

const roles = { werewolf: [1], big_gray_wolf: [3], witch: [4], guard: [5], villager: [6, 7, 8] };
// 追刀結算
expectEqual('pierce kill kills target', deaths([
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
], roles), [6]);
expectEqual('guard blocks pierce kill', deaths([
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
  { roleId: 'guard', members: [5], protectTarget: 6 },
], roles), []);
expectEqual('antidote on the normal kill target does not save a different pierce target', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 7 },
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
  { roleId: 'witch', members: [4], saveTarget: 7 },
], roles), [6]);
expectEqual('same target: antidote can save both wolf kill and 追刀 (no 刀穿)', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 6 },
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
  { roleId: 'witch', members: [4], saveTarget: 6 },
], roles), []);
expectEqual('same target: guard can save both wolf kill and 追刀 (no 刀穿)', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 6 },
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
  { roleId: 'guard', members: [5], protectTarget: 6 },
], roles), []);
expectEqual('same target: guard + antidote still 奶穿', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 6 },
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
  { roleId: 'guard', members: [5], protectTarget: 6 },
  { roleId: 'witch', members: [4], saveTarget: 6 },
], roles), [6]);
const specialRoles = { ...roles, shaman: [9], tengu: [10], spirit_wolf: [11] };
expectEqual('same target: 薩滿刀 + 追刀, guard saves (no 刀穿)', deaths([
  { roleId: 'shaman', members: [9], shamanMode: 'knife', shamanTarget: 6 },
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
  { roleId: 'guard', members: [5], protectTarget: 6 },
], specialRoles), []);
expectEqual('same target: 天狗刀 + 追刀, antidote saves (no 刀穿)', deaths([
  { roleId: 'tengu', members: [10], tenguKillTargets: [6] },
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
  { roleId: 'witch', members: [4], saveTarget: 6 },
], specialRoles), []);
expectEqual('same target: 靈狼刀 + 追刀 unguarded kills once', deaths([
  { roleId: 'spirit_wolf', members: [11], spiritWolfKillTarget: 6 },
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
], specialRoles), [6]);
expectEqual('big gray wolf can be wolf-knifed', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 3 },
], roles), [3]);
expectEqual('pierce death cause label', getNightDeathCauseMap([[6]], [
  { roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 },
], roles)[6], '大灰狼追刀');
expectEqual('night summary shows pierce / skip',
  [
    buildNightSummary([{ roleId: 'big_gray_wolf', members: [3], bigGrayWolfKillTarget: 6 }], roles)[0].includes('追刀 6號'),
    buildNightSummary([{ roleId: 'big_gray_wolf', members: [3] }], roles)[0].includes('未追刀'),
  ], [true, true]);

let failed = 0;
for (const t of tests) {
  if (t.pass) console.log(`PASS | ${t.name} | actual=${t.actual} expected=${t.expected}`);
  else { failed += 1; console.error(`FAIL | ${t.name} | actual=${t.actual} expected=${t.expected}`); }
}
console.log(`Summary: ${tests.length - failed}/${tests.length} passed`);
if (failed > 0) process.exit(1);
