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
  getWolfNightParticipants,
  isFortuneTellerLockTargetAllowed,
  sanitizeFortuneTellerLockAction,
  computeFortuneTellerLock,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  tests.push({ name, pass: a === e, actual: a, expected: e });
}

// ── 角色數量與夜晚順序 ──
const order = id => ROLES.find(r => r.id === id).defaultOrder;
expectEqual('64 visible roles total', ROLES.filter(r=>!r.hiddenFromSetup).length, 64);
expectEqual('fortune_teller 10 / dancer 2 / mask 16',
  [order('fortune_teller'), order('dancer'), order('mask')], [95, 25, 165]);
expectEqual('dancer acts before fortune_teller, fortune_teller before mask',
  order('dancer') < order('fortune_teller') && order('fortune_teller') < order('mask'), true);
expectEqual('fortune_teller / dancer are god, mask is wolf',
  ['fortune_teller', 'dancer', 'mask'].map(id => ROLES.find(r => r.id === id).category), ['god', 'god', 'wolf']);

// ── 假面接手狼刀要受占卜師鎖定限制 ──
const lock5 = { roleId: 'fortune_teller', members: [1], fortuneTellerTarget: 5, fortuneTellerLockedPlayers: computeFortuneTellerLock(5, [], 9) };
const rolesMap = { fortune_teller: [1], villager: [2, 3, 4, 5, 6, 7], mask: [8], seer: [9] };
expectEqual('mask is the only wolf left -> joins wolf kill',
  getWolfNightParticipants('single', { werewolf: [7], mask: [8] }, {}, [], [7]), [8]);
expectEqual('mask takeover kill inside lock -> dies',
  computeNightDeaths([lock5, { roleId: 'werewolf', members: [8], killTarget: 4 }], rolesMap), [4]);
expectEqual('mask takeover kill outside lock -> blocked',
  computeNightDeaths([lock5, { roleId: 'werewolf', members: [8], killTarget: 2 }], rolesMap), []);
expectEqual('mask takeover may skip the kill',
  computeNightDeaths([lock5, { roleId: 'werewolf', members: [8] }], rolesMap), []);
expectEqual('lock check helper: inside / outside',
  [isFortuneTellerLockTargetAllowed([lock5], 6), isFortuneTellerLockTargetAllowed([lock5], 2)], [true, false]);
expectEqual('mask recorded after lock: outside takeover target is cleared',
  sanitizeFortuneTellerLockAction({ roleId: 'werewolf', members: [8], killTarget: 2 }, lock5.fortuneTellerLockedPlayers).killTarget, undefined);

// ── 舞者舞池死亡不受占卜師鎖定限制（同時對照同晚鎖定圈外狼刀無效） ──
const dancerRolesMap = { fortune_teller: [1], villager: [2, 4, 5, 6, 7], dancer: [3], mask: [8], seer: [9] };
expectEqual('dance floor death outside fortune teller lock still kills while outside wolf kill is blocked',
  computeNightDeaths([
    lock5,
    { roleId: 'werewolf', members: [8], killTarget: 7 },
    { roleId: 'dancer', members: [3], dancerTargets: [8, 2, 9] },
  ], dancerRolesMap), [8]);

let failed = 0;
for (const t of tests) {
  if (!t.pass) failed++;
  console.log(`${t.pass ? 'PASS' : 'FAIL'} ${t.name}${t.pass ? '' : `\n  actual:   ${t.actual}\n  expected: ${t.expected}`}`);
}
console.log(`${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
