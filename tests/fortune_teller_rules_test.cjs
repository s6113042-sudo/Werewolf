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
  computeFortuneTellerLock,
  getFortuneTellerLockedPlayers,
  isFortuneTellerUsed,
  canFortuneTellerUse,
  isFortuneTellerLockTargetAllowed,
  sanitizeFortuneTellerLockAction,
  sanitizeBloodMoonSealedAction,
  getMechWolfSkillForRole,
  computeNightDeaths,
  buildNightSummary,
} = require('../src/store/gameStore.ts');
const { getNightNarration } = require('../src/utils/nightNarration.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  tests.push({ name, pass: a === e, actual: a, expected: e });
}

// ── role definition ──
const role = ROLES.find(r => r.id === 'fortune_teller');
const anubis = ROLES.find(r => r.id === 'anubis');
expectEqual('fortune_teller exists: village / god / order 10 / hasNightAction',
  [role?.name, role?.team, role?.category, role?.defaultOrder, role?.hasNightAction],
  ['占卜師', 'village', 'god', 95, true]);
expectEqual('fortune_teller appears before anubis in ROLES',
  ROLES.indexOf(role) < ROLES.indexOf(anubis), true);
expectEqual('64 visible roles total', ROLES.filter(r=>!r.hiddenFromSetup).length, 64);
expectEqual('all defaultOrder are integers', ROLES.every(r => Number.isInteger(r.defaultOrder)), true);

// ── computeFortuneTellerLock ──
expectEqual('lock center 5 in 9 players -> [4,5,6]',
  computeFortuneTellerLock(5, [], 9), [4, 5, 6]);
expectEqual('lock center 1 wraps left to max -> [1,2,9]',
  computeFortuneTellerLock(1, [], 9), [1, 2, 9]);
expectEqual('lock center 9 wraps right to 1 -> [1,8,9]',
  computeFortuneTellerLock(9, [], 9), [1, 8, 9]);
expectEqual('lock skips dead neighbors',
  computeFortuneTellerLock(5, [4, 6, 7], 9), [3, 5, 8]);
expectEqual('lock with 2 alive players deduplicates',
  computeFortuneTellerLock(1, [2, 3, 4, 5], 6), [1, 6]);
expectEqual('lock with 1 alive player returns [center]',
  computeFortuneTellerLock(3, [1, 2, 4, 5, 6], 6), [3]);
expectEqual('lock with dead center excludes dead center',
  computeFortuneTellerLock(3, [3], 6), [2, 4]);

// ── helper & once-per-game ──
const ftAction = (center, dead = [], total = 9) => ({
  roleId: 'fortune_teller',
  members: [1],
  fortuneTellerTarget: center,
  fortuneTellerLockedPlayers: computeFortuneTellerLock(center, dead, total),
});
const ftSkip = () => ({ roleId: 'fortune_teller', members: [1] });

expectEqual('getFortuneTellerLockedPlayers extracts lock circle',
  getFortuneTellerLockedPlayers([ftAction(5)]), [4, 5, 6]);
expectEqual('getFortuneTellerLockedPlayers returns undefined when skipped',
  getFortuneTellerLockedPlayers([ftSkip()]), undefined);

const historyWithSkip = [{ nightNumber: 1, actions: [ftSkip()], summary: [] }];
expectEqual('skip does not consume fortune teller skill',
  [isFortuneTellerUsed(historyWithSkip, 2), canFortuneTellerUse(historyWithSkip, 2)], [false, true]);

const historyWithUse = [{ nightNumber: 2, actions: [ftAction(5)], summary: [] }];
expectEqual('used only checks nightNumber < currentNight',
  [isFortuneTellerUsed(historyWithUse, 2), canFortuneTellerUse(historyWithUse, 2)], [false, true]);
expectEqual('used on later night returns true / cannot use',
  [isFortuneTellerUsed(historyWithUse, 3), canFortuneTellerUse(historyWithUse, 3)], [true, false]);
expectEqual('canFortuneTellerUse is true on night 1',
  canFortuneTellerUse([], 1), true);

expectEqual('isFortuneTellerLockTargetAllowed without lock -> true',
  isFortuneTellerLockTargetAllowed([ftSkip()], 8), true);
expectEqual('isFortuneTellerLockTargetAllowed inside/outside lock',
  [isFortuneTellerLockTargetAllowed([ftAction(5)], 4), isFortuneTellerLockTargetAllowed([ftAction(5)], 8)],
  [true, false]);

// ── computeNightDeaths restrictions ──
const lock5 = ftAction(5); // [4, 5, 6]
const rolesMap = {
  fortune_teller: [1],
  villager: [2, 3, 4, 5, 6, 7],
  werewolf: [8],
  seer: [9],
};

expectEqual('wolf kill inside lock -> dies',
  computeNightDeaths([lock5, { roleId: 'werewolf', members: [8], killTarget: 4 }], rolesMap), [4]);
expectEqual('wolf kill outside lock -> blocked',
  computeNightDeaths([lock5, { roleId: 'werewolf', members: [8], killTarget: 2 }], rolesMap), []);
expectEqual('empty wolf kill allowed even with lock',
  computeNightDeaths([lock5, { roleId: 'werewolf', members: [8] }], rolesMap), []);

expectEqual('big_gray_wolf pierce outside/inside lock',
  [
    computeNightDeaths([lock5, { roleId: 'big_gray_wolf', members: [8], bigGrayWolfKillTarget: 2 }], rolesMap),
    computeNightDeaths([lock5, { roleId: 'big_gray_wolf', members: [8], bigGrayWolfKillTarget: 6 }], rolesMap),
  ],
  [[], [6]]);

expectEqual('tengu kill outside/inside lock',
  [
    computeNightDeaths([lock5, { roleId: 'tengu', members: [8], tenguKillTargets: [2] }], rolesMap),
    computeNightDeaths([lock5, { roleId: 'tengu', members: [8], tenguKillTargets: [5] }], rolesMap),
  ],
  [[], [5]]);

expectEqual('shaman knife is NOT restricted by lock',
  [
    computeNightDeaths([lock5, { roleId: 'shaman', members: [8], shamanMode: 'knife', shamanTarget: 3 }], rolesMap),
    computeNightDeaths([lock5, { roleId: 'shaman', members: [8], shamanMode: 'knife', shamanTarget: 4 }], rolesMap),
  ],
  [[3], [4]]);

expectEqual('spirit_wolf kill outside/inside lock',
  [
    computeNightDeaths([lock5, { roleId: 'spirit_wolf', members: [8], spiritWolfKillTarget: 2 }], rolesMap),
    computeNightDeaths([lock5, { roleId: 'spirit_wolf', members: [8], spiritWolfKillTarget: 6 }], rolesMap),
  ],
  [[], [6]]);

expectEqual('fire_wolf kill outside/inside lock',
  [
    computeNightDeaths([lock5, { roleId: 'fire_wolf', members: [8], fireWolfKillTarget: 3 }], rolesMap),
    computeNightDeaths([lock5, { roleId: 'fire_wolf', members: [8], fireWolfKillTarget: 5 }], rolesMap),
  ],
  [[], [5]]);

expectEqual('mech_wolf pierce kill outside/inside lock',
  [
    computeNightDeaths([lock5, { roleId: 'mech_wolf', members: [8], mechWolfKillTarget: 2 }], rolesMap),
    computeNightDeaths([lock5, { roleId: 'mech_wolf', members: [8], mechWolfKillTarget: 4 }], rolesMap),
  ],
  [[], [4]]);

expectEqual('gargoyle ambush outside/inside lock (seer=9 outside, ft=1 outside; test ft=5 lock=[4,5,6] with seer=4)',
  [
    computeNightDeaths([lock5, { roleId: 'gargoyle', members: [8], gargoyleTarget: 9 }], rolesMap, {}, [], undefined, null, 'single', true, [], [], 'ambush'),
    computeNightDeaths([lock5, { roleId: 'gargoyle', members: [8], gargoyleTarget: 4 }], { ...rolesMap, seer: [4], villager: [2, 3, 5, 6, 7, 9] }, {}, [], undefined, null, 'single', true, [], [], 'ambush'),
  ],
  [[], [4]]);

expectEqual('anubis balance death is NOT restricted by lock',
  [
    computeNightDeaths([lock5, { roleId: 'anubis', members: [8], anubisTargets: [8, 2] }], rolesMap),
    computeNightDeaths([lock5, { roleId: 'anubis', members: [8], anubisTargets: [8, 5] }], rolesMap),
  ],
  [[2], [5]]);

expectEqual('witch poison and witch_hunter NOT restricted by lock',
  computeNightDeaths([
    lock5,
    { roleId: 'witch', members: [9], poisonTarget: 2 },
    { roleId: 'witch_hunter', members: [3], witchHunterTarget: 8 },
  ], { ...rolesMap, witch: [9], witch_hunter: [3], villager: [2, 4, 5, 6, 7] }),
  [2, 8]);

// ── magician swap interaction ──
const magSwap4to2 = { roleId: 'magician', members: [7], magicianSwap: [4, 2] };
expectEqual('magician swap: wolf picks 4 (in lock) swapped to 2 (outside) -> 2 dies',
  computeNightDeaths([lock5, magSwap4to2, { roleId: 'werewolf', members: [8], killTarget: 4 }], rolesMap),
  [2]);
expectEqual('magician swap: wolf picks 2 (outside lock) swapped to 4 (inside) -> blocked',
  computeNightDeaths([lock5, magSwap4to2, { roleId: 'werewolf', members: [8], killTarget: 2 }], rolesMap),
  []);

// ── blood moon seal ──
const sealedFt = sanitizeBloodMoonSealedAction(ftAction(5), true);
expectEqual('blood moon seal clears fortuneTellerTarget and fortuneTellerLockedPlayers',
  [sealedFt.fortuneTellerTarget, sealedFt.fortuneTellerLockedPlayers], [undefined, undefined]);
expectEqual('blood moon sealed fortune teller does not restrict wolf kill',
  computeNightDeaths([sealedFt, { roleId: 'werewolf', members: [8], killTarget: 2 }], rolesMap),
  [2]);

// ── sanitizeFortuneTellerLockAction ──
expectEqual('sanitizeFortuneTellerLockAction clears out-of-lock killTarget',
  sanitizeFortuneTellerLockAction({ roleId: 'werewolf', members: [8], killTarget: 2 }, [4, 5, 6]).killTarget,
  undefined);
expectEqual('sanitizeFortuneTellerLockAction keeps in-lock killTarget',
  sanitizeFortuneTellerLockAction({ roleId: 'werewolf', members: [8], killTarget: 5 }, [4, 5, 6]).killTarget,
  5);

// ── mech wolf & single-only & summary & narration ──
expectEqual('mech_wolf learning fortune_teller gets none',
  getMechWolfSkillForRole('fortune_teller'), 'none');

const setupSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'SetupScreen.tsx'), 'utf8');
const modalSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'RoleInfoModal.tsx'), 'utf8');
expectEqual('SetupScreen SINGLE_ONLY_ROLE_IDS includes fortune_teller',
  ROLES.find(r=>r.id==='fortune_teller').dualIdentity === 'single_only' && setupSrc.includes('isRoleAvailableInMode'), true);
expectEqual('RoleInfoModal uses isRoleAvailableInMode for fortune_teller',
  ROLES.find(r=>r.id==='fortune_teller').dualIdentity === 'single_only' && modalSrc.includes('isRoleAvailableInMode'), true);

const summaryLocked = buildNightSummary([ftAction(5)], rolesMap, {});
const summarySkipped = buildNightSummary([ftSkip()], rolesMap, {});
expectEqual('buildNightSummary shows locked players',
  summaryLocked.some(line => line.includes('占卜師') && line.includes('鎖定 4號、5號、6號')), true);
expectEqual('buildNightSummary shows skipped',
  summarySkipped.some(line => line.includes('占卜師') && line.includes('未發動')), true);

const narration = getNightNarration('fortune_teller');
expectEqual('nightNarration has wake/action/close for fortune_teller',
  [narration.stages.wake[0], narration.stages.action.length > 0, narration.stages.close[0]],
  ['占卜師請睜眼。', true, '占卜師請閉眼。']);


// ── store: recordAction clears out-of-lock wolf kill (also when wolves acted before the lock) ──
{
  const ftRecord = { roleId: 'fortune_teller', members: [5], fortuneTellerTarget: 5, fortuneTellerLockedPlayers: [4, 5, 6] };
  const base = {
    gameMode: 'single', currentNight: 1, nightHistory: [], playerCount: 9,
    roleMembersMap: { fortune_teller: [5], werewolf: [1] }, playerCardMap: {},
    upperDeadPlayers: [], deadPlayers: [], cupidLovers: null,
    ruleOptions: { ...useGameStore.getState().ruleOptions }, bloodMoonSealedNight: null,
  };
  // wolves (step 0) recorded first with an outside target, then fortune teller (step 1)
  useGameStore.setState({ ...base, currentStep: 1, nightActions: [{ roleId: 'werewolf', members: [1], killTarget: 9 }] });
  useGameStore.getState().recordAction(ftRecord);
  let acts = useGameStore.getState().nightActions;
  expectEqual('recordAction: earlier wolf kill outside new lock is cleared',
    acts.find(a => a.roleId === 'werewolf')?.killTarget, undefined);
  // fortune teller first, then wolves pick inside / outside
  useGameStore.setState({ ...base, currentStep: 1, nightActions: [ftRecord] });
  useGameStore.getState().recordAction({ roleId: 'werewolf', members: [1], killTarget: 6 });
  expectEqual('recordAction: wolf kill inside lock is kept',
    useGameStore.getState().nightActions[1]?.killTarget, 6);
  useGameStore.setState({ ...base, currentStep: 1, nightActions: [ftRecord] });
  useGameStore.getState().recordAction({ roleId: 'werewolf', members: [1], killTarget: 2 });
  expectEqual('recordAction: wolf kill outside lock is cleared',
    useGameStore.getState().nightActions[1]?.killTarget, undefined);
}

let failed = 0;
for (const t of tests) {
  if (!t.pass) failed++;
  console.log(`${t.pass ? 'PASS' : 'FAIL'} ${t.name}${t.pass ? '' : `\n  actual:   ${t.actual}\n  expected: ${t.expected}`}`);
}
console.log(`${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
