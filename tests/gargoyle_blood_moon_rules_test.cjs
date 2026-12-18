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
  DEFAULT_RULE_OPTIONS,
  buildNightSummary,
  computeNightDeaths,
  getDeathSkillTriggers,
  getNightDeathAbilityStatus,
  getWolfNightParticipants,
  mergePersistedGameState,
  useGameStore,
} = require('../src/store/gameStore.ts');

const tests = [];

function expectEqual(name, actual, expected) {
  const actualJson = JSON.stringify(actual, (key,value) => ['actorCards','phaseUpperDeadPlayers','processedPlayers'].includes(key) ? undefined : value);
  const expectedJson = JSON.stringify(expected);
  tests.push({
    name,
    pass: actualJson === expectedJson,
    actual: actualJson,
    expected: expectedJson,
  });
}

// ── A. 石像鬼 gargoyle ────────────────────────────────────────────────────────

expectEqual(
  'official gargoyle check never kills a god target',
  computeNightDeaths(
    [{ roleId: 'gargoyle', members: [4], gargoyleCheckTarget: 5, gargoyleCheckRole: 'seer' }],
    { gargoyle: [4], seer: [5] },
    {},
    [],
    undefined,
    null,
    'single',
    true,
    [],
    [],
    'official',
  ),
  [],
);

expectEqual(
  'official mode ignores legacy gargoyleTarget ambush death',
  computeNightDeaths(
    [{ roleId: 'gargoyle', members: [4], gargoyleTarget: 5 }],
    { gargoyle: [4], seer: [5] },
    {},
    [],
    undefined,
    null,
    'single',
    true,
    [],
    [],
    'official',
  ),
  [],
);

expectEqual(
  'ambush mode still kills a god target',
  computeNightDeaths(
    [{ roleId: 'gargoyle', members: [4], gargoyleTarget: 5 }],
    { gargoyle: [4], seer: [5] },
    {},
    [],
    undefined,
    null,
    'single',
    true,
    [],
    [],
    'ambush',
  ),
  [5],
);

expectEqual(
  'official mode excludes gargoyle from wolf night participants while another wolf is alive (single)',
  getWolfNightParticipants(
    'single',
    { werewolf: [1, 2], gargoyle: [4] },
    {},
    [],
    [1],
    'official',
  ),
  [2],
);

expectEqual(
  'official mode includes gargoyle in wolf night participants once all other wolves are dead (single)',
  getWolfNightParticipants(
    'single',
    { werewolf: [1, 2], gargoyle: [4] },
    {},
    [],
    [1, 2],
    'official',
  ),
  [4],
);

expectEqual(
  'official mode excludes gargoyle in dual mode while another wolf is alive and includes once dead',
  [
    getWolfNightParticipants(
      'dual',
      { werewolf: [1], gargoyle: [4] },
      { 1: { upper: 'werewolf', lower: 'villager' }, 4: { upper: 'gargoyle', lower: 'villager' } },
      [],
      [],
      'official',
    ),
    getWolfNightParticipants(
      'dual',
      { werewolf: [1], gargoyle: [4] },
      { 1: { upper: 'werewolf', lower: 'villager' }, 4: { upper: 'gargoyle', lower: 'villager' } },
      [1],
      [],
      'official',
    ),
  ],
  [[1], [4]],
);

expectEqual(
  'ambush mode always includes gargoyle in wolf night participants',
  getWolfNightParticipants(
    'single',
    { werewolf: [1, 2], gargoyle: [4] },
    {},
    [],
    [],
    'ambush',
  ),
  [1, 2, 4],
);

expectEqual(
  'official gargoyle summary logs check target and role name',
  buildNightSummary(
    [{ roleId: 'gargoyle', members: [4], gargoyleCheckTarget: 5, gargoyleCheckRole: 'seer' }],
    { gargoyle: [4], seer: [5] },
    {},
    [],
    undefined,
    null,
    'single',
    [],
    'official',
  ).filter(line => line.startsWith('🗿')),
  ['🗿 石像鬼（4號） → 查驗 5號 → 預言家'],
);

expectEqual(
  'ambush gargoyle summary keeps ambush wording',
  buildNightSummary(
    [{ roleId: 'gargoyle', members: [4], gargoyleTarget: 5 }],
    { gargoyle: [4], seer: [5] },
    {},
    [],
    undefined,
    null,
    'single',
    [],
    'ambush',
  ).filter(line => line.startsWith('🗿')),
  ['🗿 石像鬼（4號） → 偷襲 5號'],
);

// ── B. 血月使徒 blood_moon ────────────────────────────────────────────────────

expectEqual(
  'mergePersistedGameState without bloodMoonSealedNight defaults to null',
  mergePersistedGameState({}, useGameStore.getState()).bloodMoonSealedNight,
  null,
);

useGameStore.getState().startNewGame('single');
useGameStore.setState({
  currentNight: 1,
  roleMembersMap: { werewolf: [1], blood_moon: [2], seer: [3], witch: [4], guard: [5], hunter: [6], wolf_king: [7] },
  ruleOptions: { ...DEFAULT_RULE_OPTIONS, bloodMoonMode: 'day_explode' },
});
useGameStore.getState().endDay({
  dayKills: [2],
  deathCauses: { 2: '自爆' },
});
const stateAfterExplode = useGameStore.getState();

expectEqual(
  'blood moon day self-destruct sets bloodMoonSealedNight to coming night (2)',
  stateAfterExplode.bloodMoonSealedNight,
  2,
);

expectEqual(
  'blood moon day self-destruct appends seal log entry',
  stateAfterExplode.gameLog.some(entry => entry.text.includes('血月使徒自爆：今晚所有神職技能封印')),
  true,
);

// On sealed night 2: recordAction sanitizes seer, witch, guard
useGameStore.setState({ currentNight: 2, currentStep: 0, nightActions: [], saveUsed: false, poisonUsed: false, checkedPlayers: {} });
useGameStore.getState().recordAction({ roleId: 'seer', members: [3], checkTarget: 1, checkResult: 'wolf' });
useGameStore.setState({ currentStep: 1 });
useGameStore.getState().recordAction({ roleId: 'witch', members: [4], saveTarget: 3, poisonTarget: 1 });
useGameStore.setState({ currentStep: 2 });
useGameStore.getState().recordAction({ roleId: 'guard', members: [5], protectTarget: 3 });

const sealedNightState = useGameStore.getState();
expectEqual(
  'sealed night sanitizes seer, witch, and guard actions',
  sealedNightState.nightActions,
  [
    { roleId: 'seer', members: [3] },
    { roleId: 'witch', members: [4] },
    { roleId: 'guard', members: [5] },
  ],
);
expectEqual(
  'sealed night witch action does not consume saveUsed or poisonUsed',
  { saveUsed: sealedNightState.saveUsed, poisonUsed: sealedNightState.poisonUsed },
  { saveUsed: false, poisonUsed: false },
);
expectEqual(
  'sealed night seer action does not populate checkedPlayers',
  sealedNightState.checkedPlayers,
  {},
);

expectEqual(
  'hunter killed on sealed night has no death-skill trigger and status is sealed',
  {
    triggers: getDeathSkillTriggers([[6]], 'night', [{ roleId: 'werewolf', members: [1], killTarget: 6 }], { hunter: [6] }, {}, [], 'single', [], undefined, true, true),
    status: getNightDeathAbilityStatus(6, [{ roleId: 'werewolf', members: [1], killTarget: 6 }], { hunter: [6] }, {}, [], undefined, null, 'single', [], true, true),
  },
  { triggers: [], status: 'sealed' },
);

expectEqual(
  'wolf_king killed on sealed night can still trigger death skill',
  {
    triggers: getDeathSkillTriggers([[7]], 'night', [{ roleId: 'werewolf', members: [1], killTarget: 7 }], { wolf_king: [7] }, {}, [], 'single', [], undefined, true, true),
    status: getNightDeathAbilityStatus(7, [{ roleId: 'werewolf', members: [1], killTarget: 7 }], { wolf_king: [7] }, {}, [], undefined, null, 'single', [], true, true),
  },
  { triggers: [{ player: 7, roleId: 'wolf_king' }], status: 'can_trigger' },
);

// Next night (night 3) is NOT sealed
useGameStore.setState({ currentNight: 3, currentStep: 0, nightActions: [] });
useGameStore.getState().recordAction({ roleId: 'seer', members: [3], checkTarget: 1, checkResult: 'wolf' });
expectEqual(
  'night after sealed night is not sealed',
  useGameStore.getState().nightActions[0],
  { roleId: 'seer', members: [3], checkTarget: 1, checkResult: 'wolf', ownerCard: {roleId:'seer',player:3,slot:'single'} },
);

// Sheriff election self-explosion also sets bloodMoonSealedNight
useGameStore.getState().startNewGame('single');
useGameStore.setState({
  currentNight: 1,
  roleMembersMap: { blood_moon: [2] },
  ruleOptions: { ...DEFAULT_RULE_OPTIONS, bloodMoonMode: 'day_explode' },
});
useGameStore.getState().endDay({
  dayKills: [2],
  deathCauses: { 2: '警上自爆' },
});
expectEqual(
  'sheriff election self-explosion of blood_moon sets bloodMoonSealedNight',
  useGameStore.getState().bloodMoonSealedNight,
  2,
);

// night_delay mode does not set bloodMoonSealedNight on day self-destruct
useGameStore.getState().startNewGame('single');
useGameStore.setState({
  currentNight: 1,
  roleMembersMap: { blood_moon: [2] },
  ruleOptions: { ...DEFAULT_RULE_OPTIONS, bloodMoonMode: 'night_delay' },
});
useGameStore.getState().endDay({
  dayKills: [2],
  deathCauses: { 2: '自爆' },
});
expectEqual(
  'night_delay mode does not set bloodMoonSealedNight on day self-destruct',
  useGameStore.getState().bloodMoonSealedNight,
  null,
);

let failed = 0;
for (const t of tests) {
  if (t.pass) {
    console.log(`PASS | ${t.name} | actual=${t.actual} expected=${t.expected}`);
  } else {
    failed += 1;
    console.error(`FAIL | ${t.name} | actual=${t.actual} expected=${t.expected}`);
  }
}
console.log(`Summary: ${tests.length - failed}/${tests.length} passed`);
if (failed > 0) process.exit(1);
