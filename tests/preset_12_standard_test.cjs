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

const {
  useGameStore,
  DEFAULT_SINGLE_CONFIG,
  DEFAULT_DUAL_CONFIG,
  PRESET_12_STANDARD,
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

const roleMap = (config) =>
  Object.fromEntries(config.selectedRoles.map((entry) => [entry.roleId, entry.count]));

const roleSum = (config) =>
  config.selectedRoles.reduce((sum, entry) => sum + entry.count, 0);

expectEqual('PRESET_12_STANDARD name', PRESET_12_STANDARD.name, '12 人預女獵白');
expectEqual('PRESET_12_STANDARD mode', PRESET_12_STANDARD.mode, 'single');
expectEqual('PRESET_12_STANDARD playerCount', PRESET_12_STANDARD.playerCount, 12);
expectEqual('PRESET_12_STANDARD selectedRoles sum to 12', roleSum(PRESET_12_STANDARD), 12);
expectEqual('PRESET_12_STANDARD exact role composition', roleMap(PRESET_12_STANDARD), {
  werewolf: 4,
  seer: 1,
  witch: 1,
  hunter: 1,
  idiot: 1,
  villager: 4,
});
expectEqual('PRESET_12_STANDARD singleWinRule', PRESET_12_STANDARD.singleWinRule, 'edge');
expectEqual(
  'PRESET_12_STANDARD sheriffExplosionRule',
  PRESET_12_STANDARD.sheriffExplosionRule,
  'double',
);
expectEqual('PRESET_12_STANDARD goldenBabyConfig', PRESET_12_STANDARD.goldenBabyConfig, {
  min: 0,
  max: 0,
});

expectEqual('DEFAULT_SINGLE_CONFIG name unchanged', DEFAULT_SINGLE_CONFIG.name, '單身分預設');
expectEqual('DEFAULT_SINGLE_CONFIG mode unchanged', DEFAULT_SINGLE_CONFIG.mode, 'single');
expectEqual('DEFAULT_SINGLE_CONFIG playerCount unchanged', DEFAULT_SINGLE_CONFIG.playerCount, 9);
expectEqual('DEFAULT_SINGLE_CONFIG roles unchanged', roleMap(DEFAULT_SINGLE_CONFIG), {
  werewolf: 3,
  seer: 1,
  witch: 1,
  hunter: 1,
  villager: 3,
});
expectEqual(
  'DEFAULT_SINGLE_CONFIG sheriffExplosionRule defaults to double',
  DEFAULT_SINGLE_CONFIG.sheriffExplosionRule,
  'double',
);

expectEqual('DEFAULT_DUAL_CONFIG name unchanged', DEFAULT_DUAL_CONFIG.name, '雙身分 9 人預設');
expectEqual('DEFAULT_DUAL_CONFIG playerCount unchanged', DEFAULT_DUAL_CONFIG.playerCount, 9);
expectEqual('DEFAULT_DUAL_CONFIG mode unchanged', DEFAULT_DUAL_CONFIG.mode, 'dual');

useGameStore.getState().applyConfig(PRESET_12_STANDARD);
const appliedState = useGameStore.getState();
expectEqual('applyConfig(PRESET_12_STANDARD) sets playerCount', appliedState.playerCount, 12);
expectEqual(
  'applyConfig(PRESET_12_STANDARD) sets sheriffExplosionRule',
  appliedState.sheriffExplosionRule,
  'double',
);
expectEqual(
  'applyConfig(PRESET_12_STANDARD) sets singleWinRule',
  appliedState.singleWinRule,
  'edge',
);
expectEqual(
  'applyConfig(PRESET_12_STANDARD) sets configName',
  appliedState.configName,
  '12 人預女獵白',
);

for (const test of tests) {
  console.log(
    `${test.pass ? 'PASS' : 'FAIL'} | ${test.name} | actual=${test.actual} expected=${test.expected}`,
  );
}

const passed = tests.filter((t) => t.pass).length;
console.log(`Summary: ${passed}/${tests.length} passed`);

if (tests.some((test) => !test.pass)) process.exit(1);
