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
  DEFAULT_DUAL_CONFIG,
  DEFAULT_RULE_OPTIONS,
  DEFAULT_SINGLE_CONFIG,
  PRESET_12_STANDARD,
  computeWinResult,
  getDeathSkillTriggers,
  getGravediggerSingleInfo,
  getMagicianSwappedPlayers,
  getNightDeathAbilityStatus,
  mergePersistedGameState,
  normalizeRuleOptions,
  sanitizeMagicianAction,
  sanitizeWitchHunterAction,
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

// 1. normalizeRuleOptions, presets, mergePersistedGameState, applyConfig
expectEqual(
  'normalizeRuleOptions(undefined) returns DEFAULT_RULE_OPTIONS',
  normalizeRuleOptions(undefined),
  DEFAULT_RULE_OPTIONS,
);

expectEqual(
  'normalizeRuleOptions fills missing fields with defaults',
  normalizeRuleOptions({ idiotFlippedCanVote: true, gargoyleMode: 'invalid', witchHunterFromNight2: true }),
  {
    ...DEFAULT_RULE_OPTIONS,
    idiotFlippedCanVote: true,
    witchHunterFromNight2: true,
  },
);

expectEqual(
  'DEFAULT_SINGLE_CONFIG carries DEFAULT_RULE_OPTIONS',
  DEFAULT_SINGLE_CONFIG.ruleOptions,
  DEFAULT_RULE_OPTIONS,
);
expectEqual(
  'PRESET_12_STANDARD carries DEFAULT_RULE_OPTIONS',
  PRESET_12_STANDARD.ruleOptions,
  DEFAULT_RULE_OPTIONS,
);
expectEqual(
  'DEFAULT_DUAL_CONFIG carries DEFAULT_RULE_OPTIONS',
  DEFAULT_DUAL_CONFIG.ruleOptions,
  DEFAULT_RULE_OPTIONS,
);

{
  const currentState = useGameStore.getState();
  const merged = mergePersistedGameState({ currentNight: 3 }, currentState);
  expectEqual(
    'mergePersistedGameState without ruleOptions yields defaults',
    merged.ruleOptions,
    DEFAULT_RULE_OPTIONS,
  );
}

{
  useGameStore.getState().startNewGame('single');
  useGameStore.getState().setRuleOption('idiotFlippedCanVote', true);
  useGameStore.getState().applyConfig({
    name: '舊配置',
    mode: 'single',
    playerCount: 9,
    selectedRoles: DEFAULT_SINGLE_CONFIG.selectedRoles,
    goldenBabyConfig: { min: 0, max: 0 },
    singleWinRule: 'edge',
  });
  expectEqual(
    'applyConfig of old config without ruleOptions resets to defaults',
    useGameStore.getState().ruleOptions,
    DEFAULT_RULE_OPTIONS,
  );
}

// 2. Role category
{
  const validCategories = new Set(['wolf', 'villager', 'god']);
  expectEqual(
    'every ROLES entry has a valid category',
    ROLES.every(r => validCategories.has(r.category)),
    true,
  );
  const byId = id => ROLES.find(r => r.id === id)?.category;
  expectEqual('villager category is villager', byId('villager'), 'villager');
  expectEqual('wild_child category is villager', byId('wild_child'), 'villager');
  expectEqual('golden_baby category is villager', byId('golden_baby'), 'villager');
  expectEqual('idiot category is god', byId('idiot'), 'god');
  expectEqual('seer category is god', byId('seer'), 'god');
  expectEqual('medium category is god', byId('medium'), 'god');
  expectEqual('cupid category is god', byId('cupid'), 'god');
  expectEqual('werewolf category is wolf', byId('werewolf'), 'wolf');
  expectEqual('wolf_king category is wolf', byId('wolf_king'), 'wolf');
}

// 3. computeWinResult edge + 追刀
{
  const base12Roles = PRESET_12_STANDARD.selectedRoles;
  const base12Map = {
    werewolf: [1, 2, 3, 4],
    seer: [5],
    witch: [6],
    hunter: [7],
    idiot: [8],
    villager: [9, 10, 11, 12],
  };
  expectEqual(
    '12-player edge: seer/witch/hunter dead and idiot flipped alive -> wolves win by default',
    computeWinResult({
      gameMode: 'single',
      singleWinRule: 'edge',
      selectedRoles: base12Roles,
      roleMembersMap: base12Map,
      deadPlayers: [5, 6, 7],
      upperDeadPlayers: [],
      playerCardMap: {},
      goldenBabyPlayers: [],
      idiotFlippedPlayers: [8],
      idiotFlippedCountsAsGod: false,
    }),
    { winner: 'wolf', reason: '所有神職玩家死亡' },
  );

  expectEqual(
    '12-player edge: with idiotFlippedCountsAsGod true -> no winner yet',
    computeWinResult({
      gameMode: 'single',
      singleWinRule: 'edge',
      selectedRoles: base12Roles,
      roleMembersMap: base12Map,
      deadPlayers: [5, 6, 7],
      upperDeadPlayers: [],
      playerCardMap: {},
      goldenBabyPlayers: [],
      idiotFlippedPlayers: [8],
      idiotFlippedCountsAsGod: true,
    }),
    null,
  );

  expectEqual(
    '12-player city: flipped alive idiot still keeps good players alive',
    computeWinResult({
      gameMode: 'single',
      singleWinRule: 'city',
      selectedRoles: base12Roles,
      roleMembersMap: base12Map,
      deadPlayers: [5, 6, 7, 9, 10, 11, 12],
      upperDeadPlayers: [],
      playerCardMap: {},
      goldenBabyPlayers: [],
      idiotFlippedPlayers: [8],
      idiotFlippedCountsAsGod: false,
    }),
    null,
  );
}

// 4. Idiot flip lostVotePlayers via endDay
{
  useGameStore.getState().startNewGame('single');
  useGameStore.getState().applyConfig(PRESET_12_STANDARD);
  useGameStore.setState({
    roleMembersMap: {
      werewolf: [1, 2, 3, 4],
      seer: [5],
      witch: [6],
      hunter: [7],
      idiot: [8],
      villager: [9, 10, 11, 12],
    },
  });
  useGameStore.getState().endDay({ exiledPlayer: 8, isIdiotFlip: true, nightChainDeaths: [] });
  expectEqual(
    'idiot flip adds to lostVotePlayers by default',
    useGameStore.getState().lostVotePlayers,
    [8],
  );

  useGameStore.getState().startNewGame('single');
  useGameStore.getState().applyConfig(PRESET_12_STANDARD);
  useGameStore.getState().setRuleOption('idiotFlippedCanVote', true);
  useGameStore.setState({
    roleMembersMap: {
      werewolf: [1, 2, 3, 4],
      seer: [5],
      witch: [6],
      hunter: [7],
      idiot: [8],
      villager: [9, 10, 11, 12],
    },
  });
  useGameStore.getState().endDay({ exiledPlayer: 8, isIdiotFlip: true, nightChainDeaths: [] });
  expectEqual(
    'idiot flip does not add to lostVotePlayers when idiotFlippedCanVote is true',
    useGameStore.getState().lostVotePlayers,
    [],
  );
}

// 5. Gravedigger single helper
{
  expectEqual(
    'gravedigger single: no exile -> null',
    getGravediggerSingleInfo(null, null, {}),
    null,
  );
  expectEqual(
    'gravedigger single: exiled wolf -> isWolf true',
    getGravediggerSingleInfo({ player: 2, upperWasAlive: true }, 'werewolf', { werewolf: [2] }),
    { player: 2, isWolf: true },
  );
  expectEqual(
    'gravedigger single: exiled villager -> isWolf false',
    getGravediggerSingleInfo({ player: 9, upperWasAlive: true }, 'villager', { villager: [9] }),
    { player: 9, isWolf: false },
  );
}

// 6. Witch hunter sanitize
{
  expectEqual(
    'witch_hunter self target is sanitized',
    sanitizeWitchHunterAction({ roleId: 'witch_hunter', members: [5], witchHunterTarget: 5 }, 2, false),
    { roleId: 'witch_hunter', members: [5] },
  );
  expectEqual(
    'witch_hunter night-1 target allowed when witchHunterFromNight2 is false',
    sanitizeWitchHunterAction({ roleId: 'witch_hunter', members: [5], witchHunterTarget: 1 }, 1, false),
    { roleId: 'witch_hunter', members: [5], witchHunterTarget: 1 },
  );
  expectEqual(
    'witch_hunter night-1 target sanitized when witchHunterFromNight2 is true',
    sanitizeWitchHunterAction({ roleId: 'witch_hunter', members: [5], witchHunterTarget: 1 }, 1, true),
    { roleId: 'witch_hunter', members: [5] },
  );
  expectEqual(
    'witch_hunter night-2 target allowed when witchHunterFromNight2 is true',
    sanitizeWitchHunterAction({ roleId: 'witch_hunter', members: [5], witchHunterTarget: 1 }, 2, true),
    { roleId: 'witch_hunter', members: [5], witchHunterTarget: 1 },
  );
}

// 7. Dreamwalker death seal
{
  const actions = [{ roleId: 'dreamwalker', members: [2], dreamwalkerTarget: 7 }];
  const roleMembersMap = { dreamwalker: [2], hunter: [7] };
  expectEqual(
    'hunter dying by consecutive dream cannot shoot by default',
    getDeathSkillTriggers([[7]], 'night', actions, roleMembersMap, {}, [], 'single', [], 7, true),
    [],
  );
  expectEqual(
    'hunter dying by consecutive dream status is sealed by default',
    getNightDeathAbilityStatus(7, actions, roleMembersMap, {}, [], 7, null, 'single', [], true),
    'sealed',
  );
  expectEqual(
    'hunter dying by consecutive dream can shoot when dreamwalkerDeathSealsSkills is false',
    getDeathSkillTriggers([[7]], 'night', actions, roleMembersMap, {}, [], 'single', [], 7, false),
    [{ player: 7, roleId: 'hunter' }],
  );
  expectEqual(
    'hunter dying by consecutive dream status is can_trigger when dreamwalkerDeathSealsSkills is false',
    getNightDeathAbilityStatus(7, actions, roleMembersMap, {}, [], 7, null, 'single', [], false),
    'can_trigger',
  );
}

// 8. Magician swap once per player
{
  const history = [
    { nightNumber: 1, actions: [{ roleId: 'magician', members: [9], magicianSwap: [1, 5] }], summary: [] },
  ];
  expectEqual(
    'getMagicianSwappedPlayers extracts swapped numbers from night 1',
    getMagicianSwappedPlayers(history, 2),
    [1, 5],
  );
  expectEqual(
    'magician cannot swap already-swapped number on night 2 by default',
    sanitizeMagicianAction({ roleId: 'magician', members: [9], magicianSwap: [5, 8] }, history, true, 2),
    { roleId: 'magician', members: [9] },
  );
  expectEqual(
    'magician can swap fresh numbers on night 2 by default',
    sanitizeMagicianAction({ roleId: 'magician', members: [9], magicianSwap: [2, 8] }, history, true, 2),
    { roleId: 'magician', members: [9], magicianSwap: [2, 8] },
  );
  expectEqual(
    'magician can swap already-swapped number when magicianSwapOncePerPlayer is false',
    sanitizeMagicianAction({ roleId: 'magician', members: [9], magicianSwap: [5, 8] }, history, false, 2),
    { roleId: 'magician', members: [9], magicianSwap: [5, 8] },
  );
}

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
