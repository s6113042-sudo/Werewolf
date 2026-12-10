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
  useGameStore,
  computeNightDeaths,
  getNightDeathCauseMap,
  buildNightSummary,
  getDanceFloor,
  getDanceFloorCamps,
  resolveDanceFloorDeaths,
  isDanceWolfKnifeImmune,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  tests.push({ name, pass: a === e, actual: a, expected: e });
}
const sorted = list => [...list].sort((a, b) => a - b);

// ── role definition ──
const dancer = ROLES.find(r => r.id === 'dancer');
expectEqual('dancer: 舞者 / village team / god category / night action',
  [dancer?.name, dancer?.team, dancer?.category, dancer?.hasNightAction], ['舞者', 'village', 'god', true]);
expectEqual('dancer acts early: order below 16 (before mask) and before the werewolf pack',
  [dancer.defaultOrder < ROLES.find(r=>r.id==='mask').defaultOrder, dancer.defaultOrder < ROLES.find(r => r.id === 'werewolf').defaultOrder], [true, true]);
expectEqual('dancer emoji is unique', ROLES.filter(r => !r.hiddenFromSetup && r.emoji === dancer.emoji).map(r => r.id), ['dancer']);
expectEqual('role ids are unique', ROLES.length, new Set(ROLES.map(r => r.id)).size);
expectEqual('dancer is listed right after mummy (same order group, sealable by the mummy)',
  ROLES.indexOf(dancer) > ROLES.findIndex(r=>r.id==='mummy') && dancer.defaultOrder < ROLES.find(r=>r.id==='magician').defaultOrder, true);

// ── NightScreen：隱狼第二晚起自動跳過；舞者第一晚叫起來確認身分，不能進舞池 ──
const nightScreen = fs.readFileSync(path.join(__dirname, '../src/screens/NightScreen.tsx'), 'utf8');
expectEqual('NightScreen: hidden wolf is skipped from night 2 onward',
  /roleId === 'hidden_wolf' && currentNight > 1/.test(nightScreen), true);
const autoSkipAssign = (nightScreen.split('const autoSkip')[1] || '').split(';')[0];
expectEqual('NightScreen: dancer is NOT auto-skipped on night 1',
  autoSkipAssign.includes('dancer'), false);
expectEqual('NightScreen: auto-skip is only hidden wolf from night 2',
  autoSkipAssign.includes("roleId === 'hidden_wolf' && currentNight > 1") && !autoSkipAssign.includes('dancer'), true);
expectEqual('NightScreen: dancer night 1 only blocks the skill (cannot enter the dance floor)',
  /dancerNight1Blocked = roleId === 'dancer' && currentNight <= 1/.test(nightScreen), true);
expectEqual('NightScreen: night 1 blocked roles include dancer (actions emptied like mask)',
  nightScreen.includes('maskNight1Blocked || dancerNight1Blocked'), true);
expectEqual('NightScreen: handleNext does not record a dance floor on night 1',
  nightScreen.includes("const targets = dancerNight1Blocked ? [] : (actionTargets['dance'] ?? [])"), true);
expectEqual('NightScreen: old hidden-wolf-only skip line is gone',
  nightScreen.includes("if (roleId !== 'hidden_wolf' || currentNight <= 1) return;"), false);

// ── shared dance-floor helpers (same names / signatures as the mask branch) ──
const roleOf = { 1: 'werewolf', 2: 'villager', 3: 'seer', 4: 'hidden_wolf', 5: 'wild_child', 6: 'dancer', 7: 'villager' };
const getRoleId = p => roleOf[p];
expectEqual('getDanceFloor: dancerTargets must be 3 distinct seats',
  [getDanceFloor([{ roleId: 'dancer', members: [6], dancerTargets: [1, 2, 3] }]),
   getDanceFloor([{ roleId: 'dancer', members: [6], dancerTargets: [1, 2] }]),
   getDanceFloor([{ roleId: 'dancer', members: [6], dancerTargets: [1, 1, 2] }]),
   getDanceFloor([])],
  [[1, 2, 3], [], [], []]);
expectEqual('wild child counts as GOOD on the dance floor (even though the seer sees a wolf)',
  getDanceFloorCamps([5, 1, 2], getRoleId), { 5: 'good', 1: 'wolf', 2: 'good' });
expectEqual('floor [wolf, wild child, good] → the lone wolf dies', resolveDanceFloorDeaths([1, 5, 2], getRoleId), [1]);
expectEqual('floor [hidden wolf, wolf, wild child] → wild child (good) dies', resolveDanceFloorDeaths([4, 1, 5], getRoleId), [5]);
expectEqual('1 wolf + 2 good → wolf dies (explicit)', resolveDanceFloorDeaths([1, 2, 3], getRoleId), [1]);
expectEqual('3 good → nobody dies', resolveDanceFloorDeaths([2, 3, 7], getRoleId), []);
expectEqual('dancer (good) + wolf + good → wolf dies', resolveDanceFloorDeaths([6, 1, 2], getRoleId), [1]);

// ── computeNightDeaths ──
const roles = {
  dancer: [6], werewolf: [1], villager: [2, 7], seer: [3], hidden_wolf: [4], wild_child: [5],
  witch: [8], guard: [9], dreamwalker: [10], frankenstein: [11], spirit_wolf: [12], magician: [13],
};
const danceAct = (floor, members = [6]) => ({ roleId: 'dancer', members, dancerTargets: floor });
const deathsOf = (actions, map = roles) => sorted(computeNightDeaths(actions, map, {}, [], undefined, null, 'single'));

// Item 4 (real assertion): [wolf, good, good] — the wolf really dies, nobody else.
expectEqual('1 wolf + 2 good: ONLY the wolf (1) dies', deathsOf([danceAct([1, 2, 3])]), [1]);
expectEqual('2 wolves + 1 good: the good player dies', deathsOf([danceAct([1, 4, 2])]), [2]);
expectEqual('wild child on the floor counts good: [wolf, wild child, villager] → wolf dies', deathsOf([danceAct([1, 5, 2])]), [1]);
expectEqual('all same camp → nobody dies', deathsOf([danceAct([2, 3, 7])]), []);
expectEqual('fewer than 3 floor members → no dance', deathsOf([danceAct([1, 2])]), []);
expectEqual('guard + witch antidote cannot save dance deaths',
  deathsOf([danceAct([1, 2, 3]), { roleId: 'guard', members: [9], protectTarget: 1 }, { roleId: 'witch', members: [8], saveTarget: 1 }]), [1]);
expectEqual('frankenstein on the floor is immune to the dance death',
  deathsOf([danceAct([11, 2, 3])], roles).includes(11), false);

// 攝夢人保護的人仍計入舞池人數
expectEqual('dreamwalker-protected GOOD player still counts in the tally: [wolf, protected good, good] → wolf dies',
  deathsOf([danceAct([1, 2, 3]), { roleId: 'dreamwalker', members: [10], dreamwalkerTarget: 2 }]), [1]);
expectEqual('tally counts the protected player (not 1v1 tie): protected 2 + 3 vs wolf 1 → wolf still dies',
  deathsOf([danceAct([1, 2, 3]), { roleId: 'dreamwalker', members: [10], dreamwalkerTarget: 3 }]), [1]);
expectEqual('dreamwalker protects the would-be dance loser → that player survives',
  deathsOf([danceAct([1, 2, 3]), { roleId: 'dreamwalker', members: [10], dreamwalkerTarget: 1 }]), []);
expectEqual('protected player is still counted: [wolf, wolf(protected), good] → good dies, protected wolf survives',
  deathsOf([danceAct([1, 4, 2]), { roleId: 'dreamwalker', members: [10], dreamwalkerTarget: 4 }]), [2]);

// 舞者本人在舞池 → 舞池三人免疫狼刀（只擋狼刀）
const knife = target => ({ roleId: 'werewolf', members: [1], killTarget: target });
expectEqual('dancer in the floor: floor member survives the wolf knife',
  deathsOf([danceAct([6, 2, 7]), knife(2)]), []);
expectEqual('dancer NOT in the floor: no knife immunity',
  deathsOf([danceAct([2, 3, 7]), knife(2)]), [2]);
expectEqual('dancer in the floor: knife on someone outside the floor still kills',
  deathsOf([danceAct([6, 2, 7]), knife(3)]), [3]);
expectEqual('knife immunity does not stop other knives (spirit wolf knife)',
  deathsOf([danceAct([6, 2, 7]), { roleId: 'spirit_wolf', members: [12], spiritWolfKillTarget: 2 }]), [2]);
expectEqual('knife immunity does not stop the dance death itself: [dancer, wolf, good] with a knife on the dancer → wolf dies, dancer lives',
  deathsOf([danceAct([6, 1, 2]), knife(6)]), [1]);
// 原 Qwen 問題 5：守衛＋解藥同時作用時，被免疫的狼刀不應把人判死
expectEqual('immune target + guard + antidote → survives (no "antidote becomes poison")',
  deathsOf([danceAct([6, 2, 7]), knife(2), { roleId: 'guard', members: [9], protectTarget: 2 }, { roleId: 'witch', members: [8], saveTarget: 2 }]), []);
expectEqual('control: same guard + antidote on a non-immune target still dies (rule unchanged)',
  deathsOf([danceAct([6, 7, 3]), knife(2), { roleId: 'guard', members: [9], protectTarget: 2 }, { roleId: 'witch', members: [8], saveTarget: 2 }]), [2]);
expectEqual('isDanceWolfKnifeImmune helper',
  [isDanceWolfKnifeImmune(2, [6, 2, 7], getRoleId), isDanceWolfKnifeImmune(2, [2, 3, 7], getRoleId), isDanceWolfKnifeImmune(1, [6, 2, 7], getRoleId)],
  [true, false, false]);

// 女巫毒藥：舞者本人免疫；其他毒不免疫；魔術師互換後仍正確（不可套用兩次互換）
const witchPoison = target => ({ roleId: 'witch', members: [8], poisonTarget: target });
const swap = (a, b) => ({ roleId: 'magician', members: [13], magicianSwap: [a, b] });
expectEqual('witch poison on the dancer → dancer survives', deathsOf([witchPoison(6)]), []);
expectEqual('witch poison on a normal player still kills', deathsOf([witchPoison(2)]), [2]);
expectEqual('witch poison does not make the other floor members immune',
  deathsOf([danceAct([6, 2, 7]), witchPoison(2)]), [2]);
expectEqual('spirit wolf poison on the dancer still kills',
  deathsOf([{ roleId: 'spirit_wolf', members: [12], spiritWolfPoisonTarget: 6 }]), [6]);
expectEqual('mech wolf poison on the dancer still kills',
  deathsOf([{ roleId: 'mech_wolf', members: [14], mechWolfPoisonTarget: 6 }], { ...roles, mech_wolf: [14] }), [6]);
expectEqual('lucky (black market) poison on the dancer still kills',
  deathsOf([{ roleId: 'black_market', members: [], luckyPoisonTarget: 6 }]), [6]);
expectEqual('witch + spirit wolf both poison the dancer → still dies from the non-witch poison',
  deathsOf([witchPoison(6), { roleId: 'spirit_wolf', members: [12], spiritWolfPoisonTarget: 6 }]), [6]);
expectEqual('swap: witch aims at villager 2, magician swaps 2<->6 → poison lands on the dancer → immune (nobody dies)',
  deathsOf([witchPoison(2), swap(2, 6)]), []);
expectEqual('swap: witch aims at the dancer 6, magician swaps 2<->6 → poison lands on villager 2 → villager dies',
  deathsOf([witchPoison(6), swap(2, 6)]), [2]);
expectEqual('swap not involving the dancer: poison on the dancer still ignored',
  deathsOf([witchPoison(6), swap(2, 3)]), []);

// 死因
const act1 = [danceAct([1, 2, 3])];
expectEqual('cause map: only the real loser is labelled 舞池陣營判定',
  getNightDeathCauseMap([[1]], act1, roles, {}, [], null, 'single'), { 1: '舞池陣營判定' });
const actKnifeMajority = [danceAct([6, 1, 2]), knife(2)];
expectEqual('cause map: knife-immune majority member is not blamed (only the dance loser)',
  getNightDeathCauseMap([deathsOf(actKnifeMajority)], actKnifeMajority, roles, {}, [], null, 'single'), { 1: '舞池陣營判定' });

// ── summary ──
const sumSelf = buildNightSummary([danceAct([6, 2, 7])], roles).find(l => l.includes('舞者'));
expectEqual('summary: dancer on the floor mentions knife immunity', sumSelf.includes('舞者本人也在舞池'), true);
const sumOut = buildNightSummary([danceAct([2, 3, 7])], roles).find(l => l.includes('舞者'));
expectEqual('summary: dancer not on the floor → no immunity note', sumOut.includes('舞者本人也在舞池'), false);
const sumMulti = buildNightSummary([danceAct([2, 3, 7], [6, 8])], roles).find(l => l.includes('舞者'));
expectEqual('summary: multiple members, none on the floor (includes(...members) bug) → no immunity note', sumMulti.includes('舞者本人也在舞池'), false);
expectEqual('summary: skipped dance', buildNightSummary([{ roleId: 'dancer', members: [6] }], roles).some(l => l.includes('舞者') && l.includes('未跳舞')), true);
const sumImmune = buildNightSummary([danceAct([6, 2, 7]), knife(2), { roleId: 'guard', members: [9], protectTarget: 2 }, { roleId: 'witch', members: [8], saveTarget: 2 }], roles);
expectEqual('summary: no misleading "antidote becomes poison" line for a knife-immune target',
  sumImmune.some(l => l.includes('解藥視為毒藥')), false);

// ── store: used-players list, new game reset, undo ──
useGameStore.setState({
  gameMode: 'single', currentNight: 2, currentStep: 0, nightActions: [], nightHistory: [],
  roleMembersMap: { dancer: [6] }, playerCardMap: {}, upperDeadPlayers: [], deadPlayers: [], dancerUsedPlayers: [],
});
useGameStore.getState().recordAction(danceAct([1, 2, 3]));
expectEqual('recordAction remembers the floor in dancerUsedPlayers', sorted(useGameStore.getState().dancerUsedPlayers), [1, 2, 3]);
useGameStore.getState().recordAction({ roleId: 'dancer', members: [6], dancerTargets: [4, 5] });
expectEqual('an incomplete floor (2 players) is not remembered', sorted(useGameStore.getState().dancerUsedPlayers), [1, 2, 3]);
useGameStore.getState().startNewGame('single');
expectEqual('startNewGame clears dancerUsedPlayers', useGameStore.getState().dancerUsedPlayers, []);
useGameStore.setState({ dancerUsedPlayers: [1, 2, 3] });
useGameStore.getState().resetGameProgress();
expectEqual('resetGameProgress clears dancerUsedPlayers', useGameStore.getState().dancerUsedPlayers, []);
useGameStore.setState({ dancerUsedPlayers: [1, 2, 3] });
useGameStore.getState().applyConfig({
  name: 'x', mode: 'single', playerCount: 9, selectedRoles: [{ roleId: 'villager', count: 9 }],
  goldenBabyConfig: { min: 0, max: 0 }, singleWinRule: 'edge', sheriffExplosionRule: 'none', ruleOptions: {},
});
expectEqual('applyConfig clears dancerUsedPlayers', useGameStore.getState().dancerUsedPlayers, []);

let failed = 0;
for (const t of tests) {
  if (!t.pass) failed++;
  console.log(`${t.pass ? 'PASS' : 'FAIL'} | ${t.name}${t.pass ? '' : ` | actual=${t.actual} expected=${t.expected}`}`);
}
console.log(`Summary: ${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
