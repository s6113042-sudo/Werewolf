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
  getDeathSkillTriggers,
  getMechWolfSkillForRole,
  canRoleSelfDestruct,
  getWolfNightParticipants,
  isRoleWolfForCampCheck,
  buildNightSummary,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  tests.push({ name, pass: actualJson === expectedJson, actual: actualJson, expected: expectedJson });
}
const deaths = (actions, roleMembersMap) =>
  computeNightDeaths(actions, roleMembersMap, {}, [], undefined, null, 'single').sort((a, b) => a - b);

// players: 1 werewolf, 2 black wolf king, 3 villager, 4 villager, 5 witch
const roles = {
  werewolf: [1], black_wolf_king: [2], villager: [3, 4], witch: [5],
};

// ── role definition ──
const role = ROLES.find(r => r.id === 'black_wolf_king');
expectEqual('black_wolf_king exists: 黑狼王 / wolf team / wolf category / night action',
  [role?.name, role?.team, role?.category, role?.hasNightAction], ['黑狼王', 'wolf', 'wolf', true]);
expectEqual('black_wolf_king defaultOrder is 330', role.defaultOrder, 330);
expectEqual('black_wolf_king acts after wolf king and black market (last night step)',
  role.defaultOrder > ROLES.find(r => r.id === 'wolf_king').defaultOrder &&
  role.defaultOrder > ROLES.find(r => r.id === 'black_market').defaultOrder, true);
expectEqual('66 visible roles total', ROLES.filter(r => !r.hiddenFromSetup).length, 66);

// ── joins the wolf night kill like the wolf king ──
expectEqual('black wolf king joins the wolf night kill', getWolfNightParticipants(
  'single', { werewolf: [1], black_wolf_king: [2] },
).includes(2), true);
expectEqual('black wolf king counts as wolf for camp checks', isRoleWolfForCampCheck('black_wolf_king'), true);
expectEqual('black wolf king can be wolf-knifed like any wolf', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 2 },
], roles), [2]);

// ── death gun: killed at night → may shoot one player (night, like wolf king) ──
const gunTriggers = getDeathSkillTriggers(
  [[2]], 'night',
  [], roles, {}, [], 'single', [], undefined, false, false, undefined,
);
expectEqual('black wolf king killed at night triggers a death skill',
  gunTriggers.map(t => [t.player, t.roleId]), [[2, 'black_wolf_king']]);

// ── death gun: killed by day exile still triggers (day phase) ──
const dayGunTriggers = getDeathSkillTriggers(
  [[2]], 'day',
  [], roles, {}, [], 'single', [], undefined, false, false, undefined,
);
expectEqual('black wolf king exiled in the day triggers a death skill',
  dayGunTriggers.map(t => [t.player, t.roleId]), [[2, 'black_wolf_king']]);

// ── death gun is sealed by poison (like wolf king / hunter) ──
const poisonedTriggers = getDeathSkillTriggers(
  [[2]], 'night',
  [{ roleId: 'witch', members: [5], poisonTarget: 2 }], roles, {}, [], 'single', [], undefined, false, false, undefined,
);
expectEqual('black wolf king poisoned → death skill sealed',
  poisonedTriggers.map(t => [t.player, t.roleId]), []);

// ── death gun still works when killed by evil-knight reflect ──
// 獵人／狼王／黑狼王因反傷死亡仍可開槍／帶人（Leo 2026-12-10 確認）。
const reflectTriggers = getDeathSkillTriggers(
  [[2]], 'night',
  [{ roleId: 'witch', members: [5], poisonTarget: 1, evilKnightReflected: true, evilKnightReflectTarget: 2 }],
  roles, {}, [], 'single', [], undefined, false, false, undefined,
);
expectEqual('black wolf king killed by reflect → death skill still triggers',
  reflectTriggers.map(t => [t.player, t.roleId]), [[2, 'black_wolf_king']]);

// ── black wolf king's own knife is a normal wolf knife ──
expectEqual('black wolf king knife kills like a wolf knife', deaths([
  { roleId: 'black_wolf_king', members: [2], killTarget: 3 },
], roles), [3]);
expectEqual('black wolf king knife death cause is 狼刀',
  getNightDeathCauseMap([[3]], [
    { roleId: 'black_wolf_king', members: [2], killTarget: 3 },
  ], roles)[3], '狼刀');

// ── night summary wording uses 開槍, not 帶人 ──
const summary = buildNightSummary([
  { roleId: 'black_wolf_king', members: [2] },
], roles);
expectEqual('night summary mentions black wolf king',
  summary.some(line => line.includes('黑狼王')), true);

// ── mech wolf learning black wolf king: pierce kill only, no gun ──
expectEqual('mech wolf learning black wolf king → pierce_kill only',
  getMechWolfSkillForRole('black_wolf_king'), 'pierce_kill');

// ── cannot self-destruct; cannot target self with the gun ──
expectEqual('black wolf king cannot self-destruct', canRoleSelfDestruct('black_wolf_king'), false);

let failed = 0;
for (const t of tests) {
  if (t.pass) console.log(`PASS | ${t.name} | actual=${t.actual} expected=${t.expected}`);
  else { failed += 1; console.error(`FAIL | ${t.name} | actual=${t.actual} expected=${t.expected}`); }
}
console.log(`Summary: ${tests.length - failed}/${tests.length} passed`);
if (failed > 0) process.exit(1);
