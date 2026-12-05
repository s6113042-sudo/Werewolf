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
  applyMagicSwapTarget,
  buildNightSummary,
  computeNightDeaths,
  getActiveRoleAtPhaseStart,
  getExactCheckDisplayedRole,
} = require('../src/store/gameStore.ts');

const tests = [];

function expectEqual(name, actual, expected) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  tests.push({
    name,
    pass: actualJson === expectedJson,
    actual: actualJson,
    expected: expectedJson,
  });
}

const medium = ROLES.find(r => r.id === 'medium');
const seer = ROLES.find(r => r.id === 'seer');

expectEqual('medium exists', Boolean(medium), true);
expectEqual('medium name is 通靈師', medium.name, '通靈師');
expectEqual('medium is village god', { team: medium.team, category: medium.category }, { team: 'village', category: 'god' });
expectEqual('medium defaultOrder matches seer', medium.defaultOrder, ROLES.find(r=>r.id==='seer').defaultOrder);
expectEqual('seer order remains stable in integrated schedule', seer.defaultOrder, 240);
expectEqual('medium comes after seer in ROLES when orders tie', ROLES.findIndex(r => r.id === 'medium') > ROLES.findIndex(r => r.id === 'seer'), true);

expectEqual(
  'wild_child exact role stays 野孩子, not wolf',
  getActiveRoleAtPhaseStart(3, 'single', { medium: [1], wild_child: [3] }, {}, [], []),
  'wild_child',
);

expectEqual(
  'thief after swap shows the new role',
  getActiveRoleAtPhaseStart(2, 'single', { medium: [1], witch: [2] }, {}, [], []),
  'witch',
);

expectEqual(
  'dual mode shows the living upper card',
  getActiveRoleAtPhaseStart(5, 'dual', {}, { 5: { upper: 'hunter', lower: 'villager' } }, [], []),
  'hunter',
);

expectEqual(
  'dual mode shows the lower card after the upper card dies',
  getActiveRoleAtPhaseStart(5, 'dual', {}, { 5: { upper: 'hunter', lower: 'werewolf' } }, [5], []),
  'werewolf',
);

expectEqual(
  'fire-wolf burned god is shown as villager',
  getActiveRoleAtPhaseStart(
    4,
    'single',
    { medium: [1], seer: [4] },
    {},
    [],
    [{ player: 4, slot: 'single', originalRoleId: 'seer', night: 1, step: 0 }],
  ),
  'villager',
);

expectEqual(
  'medium check never causes a night death',
  computeNightDeaths(
    [{ roleId: 'medium', members: [1], mediumCheckTarget: 5, mediumCheckRole: 'werewolf' }],
    { medium: [1], werewolf: [5] },
    {},
    [],
    undefined,
    null,
    'single',
    true,
    [],
    [],
  ),
  [],
);

expectEqual(
  'summary logs exact role name, including 野孩子',
  buildNightSummary(
    [{ roleId: 'medium', members: [1], mediumCheckTarget: 3, mediumCheckRole: 'wild_child' }],
    { medium: [1], wild_child: [3] },
    {},
    [],
    undefined,
    null,
    'single',
    [],
  ).filter(line => line.includes('通靈師')),
  ['🪞 通靈師（1號） → 查驗 3號 → 野孩子'],
);

expectEqual(
  'summary can log the same player again on a later check (repeats allowed)',
  buildNightSummary(
    [{ roleId: 'medium', members: [1], mediumCheckTarget: 3, mediumCheckRole: 'wild_child' }],
    { medium: [1], wild_child: [3] },
    {},
    [],
    undefined,
    null,
    'single',
    [],
  ).filter(line => line.includes('通靈師')),
  ['🪞 通靈師（1號） → 查驗 3號 → 野孩子'],
);

expectEqual(
  'summary says 未查驗 when the host skips',
  buildNightSummary(
    [{ roleId: 'medium', members: [1] }],
    { medium: [1] },
    {},
    [],
    undefined,
    null,
    'single',
    [],
  ).filter(line => line.includes('通靈師')),
  ['🪞 通靈師（1號） → 未查驗'],
);


const learnedGuardHistory = [{
  nightNumber: 1,
  actions: [{ roleId: 'mech_wolf', members: [3], mechWolfLearnTarget: 5, mechWolfLearnRole: 'guard' }],
  summary: [],
}];
const mechRoles = { medium: [1], mech_wolf: [3], guard: [5] };

expectEqual(
  'medium exact check before mech wolf learns shows 機械狼',
  getExactCheckDisplayedRole(3, 'mech_wolf', [], 2, 'single', mechRoles),
  'mech_wolf',
);
expectEqual(
  'medium exact check on the learn night still shows 機械狼',
  getExactCheckDisplayedRole(3, 'mech_wolf', learnedGuardHistory, 1, 'single', mechRoles),
  'mech_wolf',
);
expectEqual(
  'medium exact check after learning is active shows learned role',
  getExactCheckDisplayedRole(3, 'mech_wolf', learnedGuardHistory, 2, 'single', mechRoles),
  'guard',
);

expectEqual(
  'medium summary before learning logs 機械狼',
  buildNightSummary(
    [{ roleId: 'medium', members: [1], mediumCheckTarget: 3, mediumCheckRole: getExactCheckDisplayedRole(3, 'mech_wolf', [], 2, 'single', mechRoles) }],
    mechRoles,
    {},
    [],
    undefined,
    null,
    'single',
    [],
  ).filter(line => line.includes('通靈師')),
  ['🪞 通靈師（1號） → 查驗 3號 → 機械狼'],
);
expectEqual(
  'medium summary after learning is active logs learned role',
  buildNightSummary(
    [{ roleId: 'medium', members: [1], mediumCheckTarget: 3, mediumCheckRole: getExactCheckDisplayedRole(3, 'mech_wolf', learnedGuardHistory, 2, 'single', mechRoles) }],
    mechRoles,
    {},
    [],
    undefined,
    null,
    'single',
    [],
  ).filter(line => line.includes('通靈師')),
  ['🪞 通靈師（1號） → 查驗 3號 → 守衛'],
);

expectEqual('magician swap redirects 1 to 2', applyMagicSwapTarget(1, [1, 2]), 2);
expectEqual('magician swap leaves other numbers alone', applyMagicSwapTarget(3, [1, 2]), 3);

let failed = 0;
for (const test of tests) {
  if (test.pass) {
    console.log('PASS', test.name);
  } else {
    failed += 1;
    console.log('FAIL', test.name, '\n  actual  ', test.actual, '\n  expected', test.expected);
  }
}
console.log(`${tests.length - failed}/${tests.length} passed`);
if (failed) process.exit(1);
