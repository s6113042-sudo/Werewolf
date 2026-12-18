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
  computeNightDeaths,
  getNightDeathCauseMap,
  getWolfNightParticipants,
  computeWinResult,
  buildNightSummary,
  getMaskPreviousTargets,
  sanitizeMaskAction,
  getDanceFloor,
  getDanceFloorCamps,
  resolveDanceFloorDeaths,
  isRoleWolfForCampCheck,
  getMechWolfSkillForRole,
  canRoleSelfDestruct,
  NEVER_SELF_DESTRUCT_ROLE_IDS,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  tests.push({ name, pass: a === e, actual: a, expected: e });
}
const sorted = list => [...list].sort((a, b) => a - b);

// ── role definition ──
const mask = ROLES.find(r => r.id === 'mask');
expectEqual('mask: 假面 / wolf team / wolf category / night action',
  [mask?.name, mask?.team, mask?.category, mask?.hasNightAction], ['假面', 'wolf', 'wolf', true]);
expectEqual('mask acts before the werewolf pack', mask.defaultOrder < ROLES.find(r => r.id === 'werewolf').defaultOrder, true);
expectEqual('mask emoji is not used by any other role',
  ROLES.filter(r => r.emoji === mask.emoji).map(r => r.id), ['mask']);
expectEqual('66 visible roles, unique ids', [ROLES.filter(r=>!r.hiddenFromSetup).length, new Set(ROLES.filter(r=>!r.hiddenFromSetup).map(r => r.id)).size], [66, 66]);
expectEqual('seer-style camp check: mask shows as wolf (face mask does not change checks)', isRoleWolfForCampCheck('mask'), true);
expectEqual('mech wolf learning mask → pierce kill (generic wolf)', getMechWolfSkillForRole('mask'), 'pierce_kill');

// ── dance floor camp hook ──
const roleOf = { 1: 'werewolf', 2: 'villager', 3: 'seer', 4: 'hidden_wolf', 5: 'wild_child', 6: 'mask', 7: 'villager' };
const getRoleId = p => roleOf[p];
expectEqual('getDanceFloor: 3 distinct dancerTargets only',
  [getDanceFloor([{ roleId: 'dancer', members: [9], dancerTargets: [1, 2, 3] }]),
   getDanceFloor([{ roleId: 'dancer', members: [9], dancerTargets: [1, 2] }]),
   getDanceFloor([{ roleId: 'dancer', members: [9], dancerTargets: [1, 1, 2] }]),
   getDanceFloor([])],
  [[1, 2, 3], [], [], []]);
expectEqual('camps without mask: wolf-team = wolf (incl. hidden wolf / mask role), others good (wild child good)',
  getDanceFloorCamps([1, 4, 5, 6, 2], getRoleId),
  { 1: 'wolf', 4: 'wolf', 5: 'good', 6: 'wolf', 2: 'good' });
expectEqual('mask flips a good player to wolf', getDanceFloorCamps([1, 2, 3], getRoleId, 2)[2], 'wolf');
expectEqual('mask flips a wolf player to good', getDanceFloorCamps([1, 2, 3], getRoleId, 1)[1], 'good');
expectEqual('mask target outside the floor changes nothing',
  getDanceFloorCamps([1, 2, 3], getRoleId, 7), getDanceFloorCamps([1, 2, 3], getRoleId));
expectEqual('floor: 1 wolf + 2 good → wolf dies', resolveDanceFloorDeaths([1, 2, 3], getRoleId), [1]);
expectEqual('floor: 2 wolf + 1 good → good dies', resolveDanceFloorDeaths([1, 4, 2], getRoleId), [2]);
expectEqual('floor: all good → nobody dies', resolveDanceFloorDeaths([2, 3, 7], getRoleId), []);
expectEqual('floor: all wolf → nobody dies', resolveDanceFloorDeaths([1, 4, 6], getRoleId), []);
expectEqual('mask on the lone wolf: wolf→good, all good → nobody dies', resolveDanceFloorDeaths([1, 2, 3], getRoleId, 1), []);
expectEqual('mask on a good player: [wolf, good→wolf, good] → good dies', resolveDanceFloorDeaths([1, 2, 3], getRoleId, 2), [3]);
expectEqual('mask on a good player in [wolf, wolf, good] → all wolf, nobody dies', resolveDanceFloorDeaths([1, 4, 2], getRoleId, 2), []);

// ── computeNightDeaths with a dance floor ──
const roles = { werewolf: [1], villager: [2, 7], seer: [3], hidden_wolf: [4], mask: [6], witch: [8], guard: [10], dancer: [9], frankenstein: [11], dreamwalker: [12], spirit_wolf: [13] };
const dancer = floor => ({ roleId: 'dancer', members: [9], dancerTargets: floor });
const maskAct = (extra = {}) => ({ roleId: 'mask', members: [6], ...extra });
const deathsOf = (actions, map = roles) => sorted(computeNightDeaths(actions, map, {}, [], undefined, null, 'single'));
expectEqual('dance floor [wolf, good, good] → wolf 1 dies', deathsOf([dancer([1, 2, 3])]), [1]);
expectEqual('mask on 2 (in floor) → good 3 dies instead of wolf 1', deathsOf([dancer([1, 2, 3]), maskAct({ maskTarget: 2 })]), [3]);
expectEqual('mask on 7 (not in floor) → no effect', deathsOf([dancer([1, 2, 3]), maskAct({ maskTarget: 7 })]), [1]);
expectEqual('mask on the wolf in floor → all good, nobody dies', deathsOf([dancer([1, 2, 3]), maskAct({ maskTarget: 1 })]), []);
expectEqual('mask with empty (空過) action → normal dance result', deathsOf([dancer([1, 2, 3]), maskAct()]), [1]);
expectEqual('mask without a dancer is inert', deathsOf([maskAct({ maskTarget: 2 })]), []);
expectEqual('guard / witch antidote cannot save dance deaths',
  deathsOf([dancer([1, 2, 3]), { roleId: 'guard', members: [10], protectTarget: 1 }, { roleId: 'witch', members: [8], saveTarget: 1 }]), [1]);
expectEqual('dreamwalker protection still blocks dance death',
  deathsOf([dancer([1, 2, 3]), { roleId: 'dreamwalker', members: [12], dreamwalkerTarget: 1 }]), []);
expectEqual('dreamwalker-protected player still counts in the dance camp (2 wolves + 1 good → the good dies)',
  deathsOf([dancer([1, 4, 2]), { roleId: 'dreamwalker', members: [12], dreamwalkerTarget: 4 }]), [2]);
expectEqual('frankenstein as the lone wolf on the floor is immune to the dance',
  deathsOf([dancer([11, 2, 3])]), []);
expectEqual('dance cause label only on real losers',
  getNightDeathCauseMap([[1]], [dancer([1, 2, 3])], roles, {}, [], null, 'single'), { 1: '舞池陣營判定' });

// ── poison: only the witch's poison is ignored by the mask ──
const witchPoison = target => ({ roleId: 'witch', members: [8], poisonTarget: target });
expectEqual('witch poison on mask → mask survives', deathsOf([witchPoison(6)]), []);
expectEqual('witch poison on a normal wolf still kills', deathsOf([witchPoison(1)]), [1]);
expectEqual('spirit wolf poison on mask still kills',
  deathsOf([{ roleId: 'spirit_wolf', members: [13], spiritWolfPoisonTarget: 6 }]), [6]);
expectEqual('mech wolf poison on mask still kills',
  deathsOf([{ roleId: 'mech_wolf', members: [14], mechWolfPoisonTarget: 6 }], { ...roles, mech_wolf: [14] }), [6]);
expectEqual('witch poison + another poison source on mask → still dies from the other source',
  deathsOf([witchPoison(6), { roleId: 'spirit_wolf', members: [13], spiritWolfPoisonTarget: 6 }]), [6]);
expectEqual('wolf knife on mask still kills (immunity is poison-only)',
  deathsOf([{ roleId: 'werewolf', members: [1], killTarget: 6 }]), [6]);

// ── wolf kill takeover ──
expectEqual('mask stays out of the wolf pack while another knife-wolf lives',
  getWolfNightParticipants('single', { werewolf: [1], mask: [6] }, {}, [], []), [1]);
expectEqual('mask takes over the knife when the other wolves are dead',
  getWolfNightParticipants('single', { werewolf: [1], mask: [6] }, {}, [], [1]), [6]);
expectEqual('hidden wolf does not stop mask from taking over',
  getWolfNightParticipants('single', { werewolf: [1], hidden_wolf: [4], mask: [6] }, {}, [], [1]), [6]);
expectEqual('dead mask does not join', getWolfNightParticipants('single', { werewolf: [1], mask: [6] }, {}, [], [1, 6]), []);

// ── win condition: mask is a normal (knife-capable) wolf, villagers vs wolves ──
const winArgs = (dead) => ({
  gameMode: 'single', singleWinRule: 'edge',
  selectedRoles: [{ roleId: 'mask', count: 1 }, { roleId: 'villager', count: 2 }, { roleId: 'seer', count: 1 }],
  roleMembersMap: { mask: [1], villager: [2, 3], seer: [4] },
  deadPlayers: dead, upperDeadPlayers: [], playerCardMap: {}, goldenBabyPlayers: [],
});
expectEqual('mask alive → no winner yet', computeWinResult(winArgs([])), null);
expectEqual('mask dead → good wins', computeWinResult(winArgs([1]))?.winner, 'village');

// ── no-repeat rule ──
const history = [
  { nightNumber: 2, actions: [maskAct({ maskCheckTarget: 3, maskCheckInPool: true, maskTarget: 7 })], summary: [] },
];
expectEqual('previous targets read from the immediately previous night',
  getMaskPreviousTargets(history, 3), { checkTarget: 3, maskTarget: 7 });
expectEqual('two nights ago does not count', getMaskPreviousTargets(history, 4), {});
expectEqual('same check target on consecutive nights is dropped (with its pool flag)',
  sanitizeMaskAction(maskAct({ maskCheckTarget: 3, maskCheckInPool: true, maskTarget: 2 }), history, 3),
  { roleId: 'mask', members: [6], maskTarget: 2 });
expectEqual('same mask target on consecutive nights is dropped',
  sanitizeMaskAction(maskAct({ maskCheckTarget: 2, maskTarget: 7 }), history, 3),
  { roleId: 'mask', members: [6], maskCheckTarget: 2 });
expectEqual('swapping check/mask targets across nights is fine',
  sanitizeMaskAction(maskAct({ maskCheckTarget: 7, maskTarget: 3 }), history, 3),
  { roleId: 'mask', members: [6], maskCheckTarget: 7, maskTarget: 3 });
expectEqual('giving the mask to yourself is allowed, and so is repeating it after a gap',
  sanitizeMaskAction(maskAct({ maskTarget: 6 }), [], 3), { roleId: 'mask', members: [6], maskTarget: 6 });
expectEqual('non-mask actions untouched', sanitizeMaskAction({ roleId: 'seer', members: [4], maskTarget: 3 }, history, 3),
  { roleId: 'seer', members: [4], maskTarget: 3 });

useGameStore.setState({
  gameMode: 'single', currentNight: 3, currentStep: 0, nightActions: [], nightHistory: history,
  roleMembersMap: { mask: [6] }, playerCardMap: {}, upperDeadPlayers: [], deadPlayers: [],
});
useGameStore.getState().recordAction(maskAct({ maskCheckTarget: 3, maskCheckInPool: true, maskTarget: 2 }));
expectEqual('recordAction applies the no-repeat sanitizer',
  useGameStore.getState().nightActions[0] && {roleId:useGameStore.getState().nightActions[0].roleId,members:useGameStore.getState().nightActions[0].members,maskTarget:useGameStore.getState().nightActions[0].maskTarget}, { roleId: 'mask', members: [6], maskTarget: 2 });

// ── summary: flip shown whenever the masked player is on the floor ──
const sum = buildNightSummary([dancer([1, 2, 3]), maskAct({ maskCheckTarget: 7, maskCheckInPool: false, maskTarget: 2 })], roles);
const maskLine = sum.find(line => line.includes('假面'));
expectEqual('summary: masked player on floor (check target is a different player) → flip',
  [maskLine.includes('詢問 7號：不在舞池'), maskLine.includes('給 2號 面具（在舞池，陣營判定翻轉）')], [true, true]);
const sum2 = buildNightSummary([dancer([1, 2, 3]), maskAct({ maskTarget: 7 })], roles);
expectEqual('summary: masked player off the floor → no effect',
  sum2.find(line => line.includes('假面')).includes('不在舞池，無效果'), true);
expectEqual('summary: empty mask action', buildNightSummary([maskAct()], roles).some(line => line.includes('假面') && line.includes('未行動')), true);

// ── 自爆：隱狼、機械狼、假面、夢魘、狼兄、狼弟、狼美人、惡靈騎士、黑狼王完全不能自爆（含警上自爆）──
expectEqual('never-self-destruct set is hidden wolf, mech wolf, mask, nightmare, wolf elder, wolf younger, wolf beauty, evil knight, black wolf king',
  [...NEVER_SELF_DESTRUCT_ROLE_IDS].sort(), ['hidden_wolf', 'mask', 'mech_wolf', 'nightmare', 'wolf_elder', 'wolf_younger', 'wolf_beauty', 'evil_knight', 'black_wolf_king'].sort());
for (const roleId of ['hidden_wolf', 'mech_wolf', 'mask', 'nightmare', 'wolf_elder', 'wolf_younger', 'wolf_beauty', 'evil_knight', 'black_wolf_king']) {
  expectEqual(`${roleId} cannot self-destruct (day or sheriff explosion)`, canRoleSelfDestruct(roleId), false);
  expectEqual(`${roleId} still cannot self-destruct if gray-wolf option is on`, canRoleSelfDestruct(roleId, { bigGrayWolfCanSelfDestruct: true }), false);
}
expectEqual('werewolf can self-destruct (including sheriff explosion)', canRoleSelfDestruct('werewolf'), true);
expectEqual('white wolf can self-destruct', canRoleSelfDestruct('white_wolf'), true);
expectEqual('old rogue can self-destruct in the day', canRoleSelfDestruct('old_rogue'), true);
expectEqual('old rogue is not a wolf, so sheriff explosion candidate lists must exclude them separately',
  ROLES.find(r => r.id === 'old_rogue').team, 'village');
expectEqual('villager cannot self-destruct', canRoleSelfDestruct('villager'), false);
expectEqual('missing role cannot self-destruct', canRoleSelfDestruct(undefined), false);
expectEqual('big gray wolf can self-destruct by default', canRoleSelfDestruct('big_gray_wolf', { bigGrayWolfCanSelfDestruct: true }), true);
expectEqual('big gray wolf cannot self-destruct when the option is off (day and sheriff explosion)',
  canRoleSelfDestruct('big_gray_wolf', { bigGrayWolfCanSelfDestruct: false }), false);

let failed = 0;
for (const t of tests) {
  if (!t.pass) failed++;
  console.log(`${t.pass ? 'PASS' : 'FAIL'} | ${t.name}${t.pass ? '' : ` | actual=${t.actual} expected=${t.expected}`}`);
}
console.log(`Summary: ${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
