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
  useGameStore,
  getMagicSwap,
  getTricksterExileSwap,
  resolveTricksterExile,
  getTricksterSwappedPlayers,
  getMagicianSwappedPlayers,
  didTricksterSkipPreviousNight,
  areSwapRolesCancelled,
  sanitizeTricksterAction,
  getWolfNightParticipants,
  isRoleWolfForCampCheck,
  NEVER_KILL_WOLF_IDS,
  buildNightSummary,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  tests.push({ name, pass: a === e, actual: a, expected: e });
}
const order = id => ROLES.find(r => r.id === id).defaultOrder;

// ── role definition ──
const role = ROLES.find(r => r.id === 'trickster');
expectEqual('trickster exists: wolf team / wolf category / night action',
  [role?.name, role?.team, role?.category, role?.hasNightAction], ['詭術師', 'wolf', 'wolf', true]);
expectEqual('trickster is right after magician', order('trickster'), order('magician') + 1);
expectEqual('trickster before dreamwalker/shaman', order('trickster') < order('dreamwalker') && order('trickster') < order('shaman'), true);
expectEqual('trickster not in never-kill set', NEVER_KILL_WOLF_IDS.has('trickster'), false);

// ── integer night order ──
expectEqual('all defaultOrder are integers', ROLES.every(r => Number.isInteger(r.defaultOrder)), true);
const nightRoles = ROLES.filter(r => r.hasNightAction && r.defaultOrder !== 999);
const groups = [];
for (const r of [...nightRoles].sort((a, b) => a.defaultOrder - b.defaultOrder)) {
  const g = groups.find(x => x.order === r.defaultOrder);
  if (g) g.ids.push(r.id); else groups.push({ order: r.defaultOrder, ids: [r.id] });
}
expectEqual('order groups are consecutive integers starting at 0',
  groups.map(g => g.order), groups.map((_, i) => i));
expectEqual('relative order kept (old ties kept)',
  groups.map(g => g.ids.slice().sort().join('+')),
  ['thief', 'cupid', 'golden_baby+mummy', 'magician', 'trickster', 'dreamwalker+shaman', 'guard', 'blood_moon',
   'crow', 'shapeshifter', 'anubis', 'white_wolf', 'tengu', 'gargoyle', 'frankenstein', 'fire_wolf+spirit_wolf',
   'hidden_wolf', 'werewolf', 'mech_wolf', 'big_gray_wolf', 'witch', 'wild_child', 'gravedigger', 'bear_tamer',
   'medium+seer', 'slave_trader', 'witch_hunter', 'monk', 'blind_swordsman', 'explorer', 'sharpshooter',
   'wolf_king', 'hunter']);

// ── wolf kill participation ──
const participants = getWolfNightParticipants(
  'single',
  { werewolf: [1], trickster: [2], hidden_wolf: [3] },
);
expectEqual('trickster joins the wolf team kill', participants.includes(2), true);
expectEqual('trickster counts as wolf for camp checks',
  isRoleWolfForCampCheck('trickster', [], 0), true);

// ── swap cancellation with magician ──
const mag = (pair) => ({ roleId: 'magician', members: [], magicianSwap: pair });
const tri = (pair) => ({ roleId: 'trickster', members: [], tricksterSwap: pair });
expectEqual('same pair (reversed) cancels both', areSwapRolesCancelled([mag([1, 2]), tri([2, 1])]), true);
expectEqual('same pair: magician swap void', getMagicSwap([mag([1, 2]), tri([2, 1])]), undefined);
expectEqual('same pair: trickster exile swap void', getTricksterExileSwap([mag([1, 2]), tri([2, 1])]), undefined);
expectEqual('overlapping but different pairs: both valid',
  [getMagicSwap([mag([1, 2]), tri([2, 3])]), getTricksterExileSwap([mag([1, 2]), tri([2, 3])])],
  [[1, 2], [2, 3]]);

// ── exile resolution ──
expectEqual('voted 1 → actual exile 2', resolveTricksterExile(1, [tri([1, 2])]), 2);
expectEqual('voted 2 → actual exile 1', resolveTricksterExile(2, [tri([1, 2])]), 1);
expectEqual('voted 3 unaffected', resolveTricksterExile(3, [tri([1, 2])]), 3);
expectEqual('cancelled → voted stays', resolveTricksterExile(1, [mag([1, 2]), tri([1, 2])]), 1);

// ── once-per-player list ──
const history = [
  { nightNumber: 1, actions: [tri([1, 2])], summary: [] },
  { nightNumber: 2, actions: [mag([3, 4]), tri([3, 4])], summary: [] }, // cancelled
  { nightNumber: 3, actions: [tri()], summary: [] },                     // skip
];
expectEqual('trickster locked list excludes cancelled swap', getTricksterSwappedPlayers(history, 4), [1, 2]);
expectEqual('magician locked list excludes cancelled swap', getMagicianSwappedPlayers(history, 4), []);
expectEqual('previous night skipped → must swap', didTricksterSkipPreviousNight(history, 4), true);
expectEqual('previous night swapped → may skip', didTricksterSkipPreviousNight(history, 2), false);
expectEqual('previous night cancelled is NOT a voluntary skip', didTricksterSkipPreviousNight(history, 3), false);
const forcedHistory = [
  { nightNumber: 1, actions: [{ roleId: 'trickster', members: [], tricksterForcedSkip: true }], summary: [] },
];
expectEqual('previous night forced skip is NOT a voluntary skip', didTricksterSkipPreviousNight(forcedHistory, 2), false);
expectEqual('no previous night → may skip', didTricksterSkipPreviousNight(history, 1), false);
expectEqual('sanitize removes reused number',
  sanitizeTricksterAction(tri([2, 5]), history, 4).tricksterSwap, undefined);
expectEqual('sanitize keeps fresh swap',
  sanitizeTricksterAction(tri([5, 6]), history, 4).tricksterSwap, [5, 6]);

// ── summary ──
const summary = buildNightSummary([tri([1, 2])], {}, {});
expectEqual('night summary shows trickster swap',
  summary.some(line => line.includes('詭術師') && line.includes('交換 1號 ↔ 2號')), true);

// ── endDay: voted vs actual exile, 守墓人 record ──
const baseState = {
  gameMode: 'single',
  currentNight: 2,
  nightHistory: [],
  roleMembersMap: { trickster: [6], villager: [1, 2, 3], seer: [4], werewolf: [5] },
  playerCardMap: {},
  upperDeadPlayers: [],
  deadPlayers: [],
  cupidLovers: null,
  selectedRoles: [
    { roleId: 'trickster', count: 1 },
    { roleId: 'villager', count: 3 },
    { roleId: 'seer', count: 1 },
    { roleId: 'werewolf', count: 1 },
  ],
};
useGameStore.setState({ ...baseState, nightActions: [tri([1, 2])] });
useGameStore.getState().endDay({ exiledPlayer: 1, nightChainDeaths: [] });
let s = useGameStore.getState();
expectEqual('endDay: voted 1 → actual 2 dies, 1 stays alive',
  [s.deadPlayers.includes(2), s.deadPlayers.includes(1)], [true, false]);
expectEqual('endDay: gravedigger record uses actual exile 2',
  [s.lastDayExileInfo?.player, s.lastDayExiledRoleId], [2, 'villager']);

useGameStore.setState({ ...baseState, nightActions: [mag([1, 2]), tri([1, 2])] });
useGameStore.getState().endDay({ exiledPlayer: 1, nightChainDeaths: [] });
s = useGameStore.getState();
expectEqual('endDay: cancelled swap → voted 1 dies',
  [s.deadPlayers.includes(1), s.deadPlayers.includes(2)], [true, false]);
expectEqual('endDay: cancelled swap → gravedigger record 1', s.lastDayExileInfo?.player, 1);

let failed = 0;
for (const t of tests) {
  if (!t.pass) failed++;
  console.log(`${t.pass ? 'PASS' : 'FAIL'} ${t.name}${t.pass ? '' : `\n  actual:   ${t.actual}\n  expected: ${t.expected}`}`);
}
console.log(`${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
