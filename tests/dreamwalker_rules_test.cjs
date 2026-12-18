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
  computeNightDeaths,
  getEffectiveDreamwalkerTarget,
  isDreamwalkerSelfTarget,
  resolveAutomaticDeathRounds,
  resolveDreamwalkerCarryDeaths,
  sanitizeDreamwalkerAction,
  useGameStore,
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

const dreamProtectsSix = { roleId: 'dreamwalker', members: [2], dreamwalkerTarget: 6 };

expectEqual(
  'dreamwalker dies at night and carries current protected target',
  computeNightDeaths(
    [dreamProtectsSix, { roleId: 'werewolf', members: [1, 3, 4], killTarget: 2 }],
    { dreamwalker: [2] },
  ),
  [2, 6],
);

expectEqual(
  'protected target survives while dreamwalker lives',
  computeNightDeaths(
    [dreamProtectsSix, { roleId: 'werewolf', members: [1, 3, 4], killTarget: 6 }],
    { dreamwalker: [2] },
  ),
  [],
);

expectEqual(
  'consecutive protection kills same effective target',
  computeNightDeaths([dreamProtectsSix], { dreamwalker: [2] }, {}, [], 6),
  [6],
);

const previousSwappedTarget = getEffectiveDreamwalkerTarget([
  { roleId: 'magician', members: [9], magicianSwap: [1, 6] },
  { roleId: 'dreamwalker', members: [2], dreamwalkerTarget: 1 },
]);
expectEqual(
  'consecutive protection compares previous magician-swapped target',
  computeNightDeaths([dreamProtectsSix], { dreamwalker: [2] }, {}, [], previousSwappedTarget),
  [6],
);

const swappedDreamActions = [
  { roleId: 'magician', members: [9], magicianSwap: [6, 8] },
  dreamProtectsSix,
];

expectEqual(
  'magician changes effective dreamwalker target',
  getEffectiveDreamwalkerTarget(swappedDreamActions),
  8,
);

expectEqual(
  'dead dreamwalker carries magician-swapped target',
  computeNightDeaths(
    [...swappedDreamActions, { roleId: 'werewolf', members: [1, 3, 4], killTarget: 2 }],
    { dreamwalker: [2] },
  ),
  [2, 8],
);

expectEqual(
  'lover chain that kills dreamwalker also triggers carry death',
  computeNightDeaths(
    [dreamProtectsSix, { roleId: 'werewolf', members: [3], killTarget: 1 }],
    { dreamwalker: [2] },
    {},
    [],
    undefined,
    [1, 2],
    'single',
  ),
  [1, 2, 6],
);

expectEqual(
  'night hunter shot on dreamwalker resolves carry death before voting',
  resolveDreamwalkerCarryDeaths(
    [2],
    [dreamProtectsSix],
    { dreamwalker: [2] },
  ),
  [2, 6],
);

function setDayScenario() {
  useGameStore.getState().startNewGame('single');
  useGameStore.setState({
    nightActions: [dreamProtectsSix],
    nightHistory: [{
      nightNumber: 1,
      actions: [dreamProtectsSix],
      summary: [],
    }],
    roleMembersMap: { dreamwalker: [2] },
    playerCardMap: {},
    deadPlayers: [],
    upperDeadPlayers: [],
  });
}

setDayScenario();
useGameStore.getState().endDay({ exiledPlayer: 2 });
expectEqual(
  'day exile of dreamwalker leaves current protected target alive',
  useGameStore.getState().deadPlayers,
  [2],
);

setDayScenario();
useGameStore.getState().endDay({ dayKills: [2] });
expectEqual(
  'day ability kill of dreamwalker leaves current protected target alive',
  useGameStore.getState().deadPlayers,
  [2],
);

expectEqual(
  'isDreamwalkerSelfTarget detects self target',
  isDreamwalkerSelfTarget([2], 2),
  true,
);

expectEqual(
  'isDreamwalkerSelfTarget allows non-self target',
  isDreamwalkerSelfTarget([2], 6),
  false,
);

expectEqual(
  'sanitizeDreamwalkerAction drops self target',
  sanitizeDreamwalkerAction({ roleId: 'dreamwalker', members: [2], dreamwalkerTarget: 2 }).dreamwalkerTarget,
  undefined,
);

useGameStore.getState().startNewGame('single');
useGameStore.setState({ currentStep: 0 });
useGameStore.getState().recordAction({ roleId: 'dreamwalker', members: [2], dreamwalkerTarget: 2 });
expectEqual(
  'recordAction rejects dreamwalker self target in single mode',
  useGameStore.getState().nightActions[0]?.dreamwalkerTarget,
  undefined,
);

useGameStore.getState().recordAction({ roleId: 'dreamwalker', members: [2], dreamwalkerTarget: 6 });
expectEqual(
  'recordAction keeps dreamwalker non-self target in single mode',
  useGameStore.getState().nightActions[0]?.dreamwalkerTarget,
  6,
);

useGameStore.getState().startNewGame('dual');
useGameStore.setState({ currentStep: 0 });
useGameStore.getState().recordAction({ roleId: 'dreamwalker', members: [3], dreamwalkerTarget: 3 });
expectEqual(
  'recordAction rejects dreamwalker self target in dual mode',
  useGameStore.getState().nightActions[0]?.dreamwalkerTarget,
  undefined,
);

useGameStore.getState().recordAction({ roleId: 'dreamwalker', members: [3], dreamwalkerTarget: 7 });
expectEqual(
  'recordAction keeps dreamwalker non-self target in dual mode',
  useGameStore.getState().nightActions[0]?.dreamwalkerTarget,
  7,
);

// Leo 2026-12-10 確認：攝夢人保護惡靈騎士 → 反傷先觸發、攝夢人先死（死訊照常公布），
// 但他對惡靈騎士的保護那晚仍然生效，不會因為攝夢人死了就取消，也不會連帶殺死惡靈騎士。
const dreamProtectsEvilKnight = {
  roleId: 'dreamwalker', members: [2], dreamwalkerTarget: 5,
  evilKnightReflected: true, evilKnightReflectTarget: 2,
};
const evilKnightRoles = { dreamwalker: [2], evil_knight: [5], werewolf: [1, 3, 4], witch: [6] };

expectEqual(
  'dreamwalker protecting evil knight dies by reflect, evil knight stays protected from wolf knife and poison',
  computeNightDeaths(
    [
      dreamProtectsEvilKnight,
      { roleId: 'werewolf', members: [1, 3, 4], killTarget: 5 },
      { roleId: 'witch', members: [6], poisonTarget: 5 },
    ],
    evilKnightRoles,
  ),
  [2],
);

expectEqual(
  'dreamwalker reflect death is still announced when it is the only night death',
  resolveAutomaticDeathRounds(
    computeNightDeaths(
      [dreamProtectsEvilKnight, { roleId: 'werewolf', members: [1, 3, 4], killTarget: 5 }],
      evilKnightRoles,
      {},
      [],
      undefined,
      null,
      'single',
      false,
    ),
    'night',
    [dreamProtectsEvilKnight, { roleId: 'werewolf', members: [1, 3, 4], killTarget: 5 }],
    evilKnightRoles,
    {},
    [],
    [],
    undefined,
    null,
    'single',
  ),
  [[2]],
);

for (const test of tests) {
  console.log(
    `${test.pass ? 'PASS' : 'FAIL'} | ${test.name} | actual=${test.actual} expected=${test.expected}`,
  );
}

if (tests.some(test => !test.pass)) process.exit(1);
