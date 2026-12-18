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
  computeNightDeaths,
  getNightDeathCauseMap,
  computeWinResult,
  shouldIgnoreWolfBeautyMartyrEdgeWin,
  hasWolfBeautyMartyrGoodDeath,
  getMechWolfSkillForRole,
  canRoleSelfDestruct,
  getWolfNightParticipants,
  isRoleWolfForCampCheck,
  sanitizeWolfBeautyAction,
  getLastWolfBeautyCharmTarget,
  WOLF_BEAUTY_MARTYR_CAUSE,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  tests.push({ name, pass: actualJson === expectedJson, actual: actualJson, expected: expectedJson });
}
const deaths = (actions, roleMembersMap, gameMode = 'single', playerCardMap = {}, upperDeadPlayers = []) =>
  computeNightDeaths(actions, roleMembersMap, playerCardMap, upperDeadPlayers, undefined, null, gameMode).sort((a, b) => a - b);

// players: 1 werewolf, 2 wolf beauty, 3 villager (charmed), 4 villager, 5 witch, 6 hunter
const roles = {
  werewolf: [1], wolf_beauty: [2], villager: [3, 4], witch: [5], hunter: [6],
};
const charm = target => ({ roleId: 'wolf_beauty', members: [2], wolfBeautyTarget: target });

// ── role definition ──
const role = ROLES.find(r => r.id === 'wolf_beauty');
expectEqual('wolf_beauty exists: 狼美人 / wolf team / wolf category / night action',
  [role?.name, role?.team, role?.category, role?.hasNightAction], ['狼美人', 'wolf', 'wolf', true]);
expectEqual('wolf_beauty defaultOrder is 205', role.defaultOrder, 205);
expectEqual('wolf_beauty acts after big gray wolf and witch',
  role.defaultOrder > ROLES.find(r => r.id === 'big_gray_wolf').defaultOrder &&
  role.defaultOrder > ROLES.find(r => r.id === 'witch').defaultOrder, true);
expectEqual('66 visible roles total', ROLES.filter(r => !r.hiddenFromSetup).length, 66);

// ── martyr: wolf beauty out → charmed player dies ──
expectEqual('wolf beauty knifed → charmed player dies with her', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 2 },
  charm(3),
], roles), [2, 3]);
expectEqual('martyr death cause label',
  getNightDeathCauseMap([[2, 3]], [
    { roleId: 'werewolf', members: [1], killTarget: 2 },
    charm(3),
  ], roles)[3], WOLF_BEAUTY_MARTYR_CAUSE);
expectEqual('wolf beauty alive → charmed player does not die', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 4 },
  charm(3),
], roles), [4]);
expectEqual('no charm → nobody martyr-dies', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 2 },
], roles), [2]);

// ── martyr counts as 確定死亡 for sharpshooter ──
// 神射手被魅惑、狼美人出局 → 神射手殉情死，仍可開槍（Leo 2026-12-10 確認）。
const sharpshooterRoles = { werewolf: [1], wolf_beauty: [2], sharpshooter: [3], villager: [4] };
expectEqual('sharpshooter charmed, wolf beauty out → sharpshooter martyr-dies and still shoots', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 2 },
  charm(3),
  { roleId: 'sharpshooter', members: [3], sharpshooterDeclared: true, sharpshooterTarget: 4 },
], sharpshooterRoles), [2, 3, 4]);

// ── cannot charm the same player two nights in a row ──
const history = [{ nightNumber: 1, actions: [charm(3)] }];
expectEqual('charming the same player as last night is sanitized away',
  sanitizeWolfBeautyAction(charm(3), history, 2)?.wolfBeautyTarget, undefined);
expectEqual('charming a different player is kept',
  sanitizeWolfBeautyAction(charm(4), history, 2)?.wolfBeautyTarget, 4);
expectEqual('last night charm target is read from history',
  getLastWolfBeautyCharmTarget(history, 2), 3);

// ── dual identity: the wolf-beauty card itself dying triggers martyr ──
// 上牌死了才能玩下牌；不要要求兩張牌都死（Leo 2026-12-10 確認）。
// 此局 2 號上牌（平民）已死，本輪玩的是下牌狼美人；他今晚被刀死 → 狼美人牌出局 → 殉情。
const dualCards = { 2: { upper: 'villager', lower: 'wolf_beauty' } };
const dualRoles = { werewolf: [1], villager: [2], wolf_beauty: [2] };
expectEqual('dual: lower card is wolf beauty and the player dies → charmed player martyr-dies',
  deaths([
    { roleId: 'werewolf', members: [1], killTarget: 2 },
    charm(3),
  ], dualRoles, 'dual', dualCards, [2]), [2, 3]);

// ── last-wolf martyr edge win ──
// 狼美人是場上唯一一狼、因殉情帶走最後一名平民達成屠邊：選項開 → 狼勝；選項關 → 忽略這次殉情屠邊，判好人勝。
const edgeRoles = [
  { roleId: 'wolf_beauty', count: 1 },
  { roleId: 'villager', count: 1 },
];
const edgeMap = { wolf_beauty: [2], villager: [3] };
const edgeBase = {
  gameMode: 'single', singleWinRule: 'edge', selectedRoles: edgeRoles,
  roleMembersMap: edgeMap, deadPlayers: [2, 3], upperDeadPlayers: [],
  playerCardMap: {}, goldenBabyPlayers: [], fireWolfBurnedPlayers: [],
  resolutionPhase: 'day', idiotFlippedPlayers: [], idiotFlippedCountsAsGod: false,
};
expectEqual('last wolf out with martyr → wolf wins when the edge option is on',
  computeWinResult({ ...edgeBase, ignoreMartyrEdgeWin: false, martyrEdgeWin: true }).winner, 'wolf');
expectEqual('last wolf out with martyr → edge ignored when the option is off',
  computeWinResult({ ...edgeBase, ignoreMartyrEdgeWin: true, martyrEdgeWin: false }).winner, 'village');
expectEqual('last wolf out but no martyr death → village wins even with the option on',
  computeWinResult({ ...edgeBase, deadPlayers: [2], ignoreMartyrEdgeWin: false, martyrEdgeWin: false }).winner, 'village');
expectEqual('shouldIgnore helper: option on → do not ignore',
  shouldIgnoreWolfBeautyMartyrEdgeWin(true, { 3: '狼美人殉情' }, 'single', edgeMap, {}, []), false);
expectEqual('shouldIgnore helper: option off + martyr of a good player → ignore',
  shouldIgnoreWolfBeautyMartyrEdgeWin(false, { 3: '狼美人殉情' }, 'single', edgeMap, {}, []), true);
expectEqual('hasWolfBeautyMartyrGoodDeath: martyr of a good player → true',
  hasWolfBeautyMartyrGoodDeath({ 3: '狼美人殉情' }, 'single', edgeMap, {}, []), true);
expectEqual('hasWolfBeautyMartyrGoodDeath: no martyr cause → false',
  hasWolfBeautyMartyrGoodDeath({ 3: '狼刀' }, 'single', edgeMap, {}, []), false);

// ── mech wolf learning wolf beauty: pierce kill only, no charm ──
expectEqual('mech wolf learning wolf beauty → pierce_kill only', getMechWolfSkillForRole('wolf_beauty'), 'pierce_kill');

// ── cannot self-destruct; joins the wolf kill ──
expectEqual('wolf beauty cannot self-destruct', canRoleSelfDestruct('wolf_beauty'), false);
expectEqual('wolf beauty joins the wolf night kill', getWolfNightParticipants(
  'single', { werewolf: [1], wolf_beauty: [2] },
).includes(2), true);
expectEqual('wolf beauty counts as wolf for camp checks', isRoleWolfForCampCheck('wolf_beauty'), true);

let failed = 0;
for (const t of tests) {
  if (t.pass) console.log(`PASS | ${t.name} | actual=${t.actual} expected=${t.expected}`);
  else { failed += 1; console.error(`FAIL | ${t.name} | actual=${t.actual} expected=${t.expected}`); }
}
console.log(`Summary: ${tests.length - failed}/${tests.length} passed`);
if (failed > 0) process.exit(1);
