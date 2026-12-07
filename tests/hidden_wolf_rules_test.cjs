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
  computeWinResult,
  computeBearTamerResult,
  getWolfNightParticipants,
  isRoleWolfForCampCheck,
  NEVER_KILL_WOLF_IDS,
  NEVER_SELF_DESTRUCT_ROLE_IDS,
  canRoleSelfDestruct,
  buildNightSummary,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  tests.push({ name, pass: actualJson === expectedJson, actual: actualJson, expected: expectedJson });
}

const role = ROLES.find(r => r.id === 'hidden_wolf');
expectEqual('role is wolf team / wolf category with night action', [role?.team, role?.category, role?.hasNightAction], ['wolf', 'wolf', true]);
expectEqual('acts just before werewolf; shares its order only with mask (hidden wolf acts night 1 only, mask from night 2)',
  role.defaultOrder < ROLES.find(r => r.id === 'werewolf').defaultOrder &&
  ROLES.filter(r => r.defaultOrder === role.defaultOrder).map(r => r.id).join() === 'hidden_wolf,mask',
  true);
expectEqual('never-kill set contains hidden_wolf only for now', [...NEVER_KILL_WOLF_IDS], ['hidden_wolf']);

expectEqual('camp check: hidden_wolf is good; wild_child and werewolf are wolf; villager is good',
  ['hidden_wolf', 'wild_child', 'werewolf', 'villager', 'seer', undefined].map(isRoleWolfForCampCheck),
  [false, true, true, false, false, false]);

expectEqual('excluded from wolf kill while small wolves alive',
  getWolfNightParticipants('single', { werewolf: [1, 2], hidden_wolf: [3] }, {}, [], []), [1, 2]);
expectEqual('still excluded when all other wolves are dead (never takes the knife)',
  getWolfNightParticipants('single', { werewolf: [1, 2], hidden_wolf: [3] }, {}, [], [1, 2]), []);
expectEqual('does not block official gargoyle from taking over the knife',
  getWolfNightParticipants('single', { werewolf: [1], gargoyle: [2], hidden_wolf: [3] }, {}, [], [1], 'official'), [2]);
expectEqual('official gargoyle still waits if a killing wolf is alive',
  getWolfNightParticipants('single', { werewolf: [1], gargoyle: [2], hidden_wolf: [3] }, {}, [], [], 'official'), [1]);
expectEqual('dual: hidden_wolf card never joins wolf kill',
  getWolfNightParticipants('dual', { werewolf: [1], hidden_wolf: [3] }, { 1: { upper: 'werewolf' }, 3: { upper: 'seer', lower: 'hidden_wolf' } }, [], [1]), []);

const tamerRoles = { bear_tamer: [2], hidden_wolf: [3], villager: [1, 4] };
expectEqual('bear tamer silent when neighbor is 隱狼', computeBearTamerResult([2], tamerRoles, {}, [], [], 4), 'silent');
expectEqual('bear tamer growls when neighbor is werewolf', computeBearTamerResult([2], { bear_tamer: [2], werewolf: [3], villager: [1, 4] }, {}, [], [], 4), 'growl');
expectEqual('bear tamer growls when neighbor is wild_child', computeBearTamerResult([2], { bear_tamer: [2], wild_child: [3], villager: [1, 4] }, {}, [], [], 4), 'growl');

const winBase = {
  gameMode: 'single',
  singleWinRule: 'edge',
  selectedRoles: [
    { roleId: 'werewolf', count: 2 },
    { roleId: 'hidden_wolf', count: 1 },
    { roleId: 'seer', count: 1 },
    { roleId: 'villager', count: 2 },
  ],
  roleMembersMap: { werewolf: [1, 2], hidden_wolf: [3], seer: [4], villager: [5, 6] },
  upperDeadPlayers: [],
  playerCardMap: {},
  goldenBabyPlayers: [],
};
expectEqual('only 隱狼 left (gods and villagers alive) → village wins',
  computeWinResult({ ...winBase, deadPlayers: [1, 2] })?.winner, 'village');
expectEqual('隱狼 + a killing wolf still alive → no winner yet',
  computeWinResult({ ...winBase, deadPlayers: [1] }), null);
expectEqual('屠邊 already met (all gods dead) even if only 隱狼 left → wolves win',
  computeWinResult({ ...winBase, deadPlayers: [1, 2, 4] })?.winner, 'wolf');
expectEqual('屠城: all good dead, only 隱狼 left → wolves win',
  computeWinResult({ ...winBase, singleWinRule: 'city', deadPlayers: [1, 2, 4, 5, 6] })?.winner, 'wolf');
expectEqual('屠城: goods still alive, only 隱狼 left → village wins',
  computeWinResult({ ...winBase, singleWinRule: 'city', deadPlayers: [1, 2] })?.winner, 'village');

const dualWin = (extra) => computeWinResult({
  gameMode: 'dual',
  singleWinRule: 'edge',
  selectedRoles: [
    { roleId: 'werewolf', count: 1 },
    { roleId: 'hidden_wolf', count: 1 },
  ],
  roleMembersMap: {},
  deadPlayers: extra.deadPlayers ?? [],
  upperDeadPlayers: extra.upperDeadPlayers ?? [],
  playerCardMap: {
    1: { upper: 'werewolf', lower: 'villager' },
    3: { upper: 'seer', lower: 'hidden_wolf' },
  },
  goldenBabyPlayers: extra.goldenBabyPlayers ?? [],
});
expectEqual('dual: only hidden_wolf card left → village wins',
  dualWin({ deadPlayers: [1] })?.winner, 'village');
expectEqual('dual: werewolf still under hidden_wolf upper → continues',
  computeWinResult({
    gameMode: 'dual',
    singleWinRule: 'edge',
    selectedRoles: [{ roleId: 'werewolf', count: 1 }, { roleId: 'hidden_wolf', count: 1 }],
    roleMembersMap: {},
    deadPlayers: [],
    upperDeadPlayers: [],
    playerCardMap: { 3: { upper: 'hidden_wolf', lower: 'werewolf' } },
    goldenBabyPlayers: [],
  }), null);

expectEqual('night summary confirms identity, no kill',
  buildNightSummary([{ roleId: 'hidden_wolf', members: [3] }], { hidden_wolf: [3] })[0].includes('確認身分'), true);

expectEqual('hidden wolf is in the never-self-destruct set', NEVER_SELF_DESTRUCT_ROLE_IDS.has('hidden_wolf'), true);
expectEqual('hidden wolf cannot self-destruct, including sheriff explosion', canRoleSelfDestruct('hidden_wolf'), false);

let failed = 0;
for (const t of tests) {
  if (t.pass) console.log(`PASS | ${t.name} | actual=${t.actual} expected=${t.expected}`);
  else { failed += 1; console.error(`FAIL | ${t.name} | actual=${t.actual} expected=${t.expected}`); }
}
console.log(`Summary: ${tests.length - failed}/${tests.length} passed`);
if (failed > 0) process.exit(1);
