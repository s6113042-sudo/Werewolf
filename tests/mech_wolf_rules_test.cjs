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
  DEFAULT_RULE_OPTIONS,
  normalizeRuleOptions,
  buildNightSummary,
  computeNightDeaths,
  getDeathSkillTriggers,
  getNightDeathCauseMap,
  getMechWolfSkillForRole,
  getMechWolfState,
  getMechWolfDisguisedRole,
  getWolfNightParticipants,
  getExactCheckDisplayedRole,
  getMechWolfLabel,
  getMechWolfCampCheckOverrides,
  computeBearTamerResult,
  NEVER_SELF_DESTRUCT_ROLE_IDS,
  canRoleSelfDestruct,
} = require('../src/store/gameStore.ts');
const { getNightNarration } = require('../src/utils/nightNarration.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  tests.push({ name, pass: actualJson === expectedJson, actual: actualJson, expected: expectedJson });
}

const deaths = (actions, roleMembersMap) =>
  computeNightDeaths(actions, roleMembersMap, {}, [], undefined, null, 'single').sort((a, b) => a - b);

// ── 角色定義 ──
const mech = ROLES.find(r => r.id === 'mech_wolf');
expectEqual('mech_wolf role exists as wolf team / wolf category', [mech?.team, mech?.category, mech?.hasNightAction], ['wolf', 'wolf', true]);
expectEqual('mech_wolf acts after werewolf and before witch',
  mech.defaultOrder > ROLES.find(r => r.id === 'werewolf').defaultOrder &&
  mech.defaultOrder < ROLES.find(r => r.id === 'witch').defaultOrder,
  true);

// ── 規則選項 ──
expectEqual('default mech guard poison mode is block', DEFAULT_RULE_OPTIONS.mechWolfGuardPoisonMode, 'block');
expectEqual('normalize keeps reflect', normalizeRuleOptions({ mechWolfGuardPoisonMode: 'reflect' }).mechWolfGuardPoisonMode, 'reflect');
expectEqual('normalize rejects invalid value', normalizeRuleOptions({ mechWolfGuardPoisonMode: 'x' }).mechWolfGuardPoisonMode, 'block');

// ── 技能對照 ──
expectEqual('skill mapping', ['seer', 'medium', 'witch', 'hunter', 'guard', 'werewolf', 'gargoyle', 'villager', 'idiot', 'hidden_wolf', undefined].map(getMechWolfSkillForRole),
  ['check_camp', 'check_exact', 'poison', 'gun', 'protect', 'pierce_kill', 'pierce_kill', 'none', 'none', 'none', 'none']);

// ── 具體身分查驗（石像鬼／靈狼／通靈師）看到機械狼 ──
const exact = (history, night, target, roles) => getExactCheckDisplayedRole(target, Object.entries(roles).find(([, m]) => m.includes(target))?.[0], history, night, 'single', roles);
const learnedGuardHistory = [{ nightNumber: 1, actions: [{ roleId: 'mech_wolf', members: [3], mechWolfLearnTarget: 5, mechWolfLearnRole: 'guard' }], summary: [] }];
expectEqual('exact check before learning shows 機械狼', exact([], 2, 3, { mech_wolf: [3], guard: [5] }), 'mech_wolf');
expectEqual('exact check on learn night itself still shows 機械狼', exact(learnedGuardHistory, 1, 3, { mech_wolf: [3], guard: [5] }), 'mech_wolf');
expectEqual('exact check after learning active shows learned role', exact(learnedGuardHistory, 2, 3, { mech_wolf: [3], guard: [5] }), 'guard');
expectEqual('exact check of non-mech player unchanged', exact(learnedGuardHistory, 2, 5, { mech_wolf: [3], guard: [5] }), 'guard');

// ── 學習狀態：學習當晚不生效，下一晚起生效；整局只學一次 ──
const history = [
  { nightNumber: 1, actions: [{ roleId: 'mech_wolf', members: [3] }], summary: [] },
  { nightNumber: 2, actions: [{ roleId: 'mech_wolf', members: [3], mechWolfLearnTarget: 5, mechWolfLearnRole: 'guard' }], summary: [] },
  { nightNumber: 3, actions: [{ roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'guard', mechWolfProtectTarget: 7, mechWolfLearnTarget: 6, mechWolfLearnRole: 'seer' }], summary: [] },
];
expectEqual('not learned before learn night', getMechWolfState(history, 2).learnNight, undefined);
const n3 = getMechWolfState(history, 3);
expectEqual('learned on night 2 → active on night 3', [n3.learnNight, n3.activeRole, n3.skill], [2, 'guard', 'protect']);
const n4 = getMechWolfState(history, 4);
expectEqual('only first learn counts; last protect target tracked', [n4.learnedRole, n4.skill, n4.lastProtectTarget], ['guard', 'protect', 7]);
expectEqual('disguised role before / after learning', [getMechWolfDisguisedRole(getMechWolfState(history, 2)), getMechWolfDisguisedRole(n4)], ['mech_wolf', 'guard']);
const usedHistory = [
  { nightNumber: 1, actions: [{ roleId: 'mech_wolf', members: [3], mechWolfLearnTarget: 1, mechWolfLearnRole: 'werewolf' }], summary: [] },
  { nightNumber: 2, actions: [{ roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'werewolf', mechWolfKillTarget: 6 }], summary: [] },
];
expectEqual('pierce kill once per game', getMechWolfState(usedHistory, 3).pierceUsed, true);

// ── 狼隊刀人：其他狼人活著時機械狼不參與；全死後接手 ──
expectEqual('mech wolf excluded from wolf kill while werewolf alive',
  getWolfNightParticipants('single', { werewolf: [1, 2], mech_wolf: [3] }, {}, [], []), [1, 2]);
expectEqual('mech wolf takes over wolf kill when all normal wolves dead',
  getWolfNightParticipants('single', { werewolf: [1, 2], mech_wolf: [3] }, {}, [], [1, 2]), [3]);
expectEqual('official gargoyle and mech wolf both join after normal wolves dead',
  getWolfNightParticipants('single', { werewolf: [1], gargoyle: [2], mech_wolf: [3] }, {}, [], [1], 'official'), [2, 3]);
expectEqual('ambush gargoyle counts as normal wolf, mech still excluded',
  getWolfNightParticipants('single', { werewolf: [1], gargoyle: [2], mech_wolf: [3] }, {}, [], [1], 'ambush'), [2]);

const roles = { werewolf: [1], mech_wolf: [3], witch: [4], guard: [5], villager: [6, 7, 8] };

// ── 機械守護 ──
expectEqual('mech protect blocks wolf kill', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 6 },
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'guard', mechWolfProtectTarget: 6 },
], roles), []);
expectEqual('mech protect + antidote on same target → dies', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 6 },
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'guard', mechWolfProtectTarget: 6 },
  { roleId: 'witch', members: [4], saveTarget: 6 },
], roles), [6]);
expectEqual('mech protect blocks witch poison (block mode)', deaths([
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'guard', mechWolfProtectTarget: 6, mechWolfReflectPoison: false },
  { roleId: 'witch', members: [4], poisonTarget: 6 },
], roles), []);
expectEqual('mech protect reflects witch poison (reflect mode) → witch dies', deaths([
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'guard', mechWolfProtectTarget: 6, mechWolfReflectPoison: true },
  { roleId: 'witch', members: [4], poisonTarget: 6 },
], roles), [4]);
expectEqual('reflected poison recorded as death cause', getNightDeathCauseMap([[4]], [
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'guard', mechWolfProtectTarget: 6, mechWolfReflectPoison: true },
  { roleId: 'witch', members: [4], poisonTarget: 6 },
], roles)[4], '機械狼（守衛）反彈毒藥');

// ── 穿盾刀 ──
expectEqual('pierce kill ignores guard', deaths([
  { roleId: 'guard', members: [5], protectTarget: 6 },
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'werewolf', mechWolfKillTarget: 6 },
], roles), [6]);
expectEqual('pierce kill cannot be saved by antidote', deaths([
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'werewolf', mechWolfKillTarget: 6 },
  { roleId: 'witch', members: [4], saveTarget: 6 },
], roles), [6]);
expectEqual('normal wolf kill is still blocked by guard', deaths([
  { roleId: 'werewolf', members: [1], killTarget: 6 },
  { roleId: 'guard', members: [5], protectTarget: 6 },
], roles), []);
expectEqual('pierce kill blocked by dreamwalker passive shield', deaths([
  { roleId: 'dreamwalker', members: [7], dreamwalkerTarget: 6 },
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'werewolf', mechWolfKillTarget: 6 },
], { ...roles, dreamwalker: [7], villager: [6, 8] }), []);

// ── 毒藥 ──
expectEqual('mech poison kills target', deaths([
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'witch', mechWolfPoisonTarget: 7 },
], roles), [7]);
expectEqual('mech poisoned hunter cannot shoot', getDeathSkillTriggers([[7]], 'night', [
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'witch', mechWolfPoisonTarget: 7 },
], { ...roles, hunter: [7], villager: [6, 8] }), []);

// ── 學獵人：死亡時帶人（沿用狼王流程） ──
expectEqual('mech wolf with gun triggers wolf_king style shot on night death', getDeathSkillTriggers([[3]], 'night', [
  { roleId: 'werewolf', members: [1], killTarget: 3 },
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'hunter' },
], roles), [{ player: 3, roleId: 'wolf_king', viaMechWolf: true }]);
expectEqual('mech wolf without gun has no death skill', getDeathSkillTriggers([[3]], 'night', [
  { roleId: 'werewolf', members: [1], killTarget: 3 },
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'villager' },
], roles), []);
expectEqual('poisoned mech wolf with gun cannot shoot', getDeathSkillTriggers([[3]], 'night', [
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'hunter' },
  { roleId: 'witch', members: [4], poisonTarget: 3 },
], roles), []);

// ── 顯示名稱：機械狼（學到的角色） ──
expectEqual('label with / without learned role', [getMechWolfLabel('hunter'), getMechWolfLabel(undefined)], ['機械狼（獵人）', '機械狼']);
expectEqual('poison cause shows learned role', getNightDeathCauseMap([[7]], [
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'witch', mechWolfPoisonTarget: 7 },
], roles)[7], '機械狼（女巫）毒藥');
expectEqual('pierce cause shows learned role', getNightDeathCauseMap([[6]], [
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'werewolf', mechWolfKillTarget: 6 },
], roles)[6], '機械狼（狼人）穿盾刀');
expectEqual('night summary shows 機械狼（學到角色） for skill use', buildNightSummary([
  { roleId: 'mech_wolf', members: [3], mechWolfActiveRole: 'guard', mechWolfProtectTarget: 6 },
], roles)[0].includes('機械狼（守衛）'), true);

// ── 預言家／訓熊師查驗機械狼：學習生效後顯示所學身分的陣營 ──
const learnedHunter = [{ nightNumber: 1, actions: [{ roleId: 'mech_wolf', members: [3], mechWolfLearnTarget: 5, mechWolfLearnRole: 'hunter' }], summary: [] }];
const learnedWolf = [{ nightNumber: 1, actions: [{ roleId: 'mech_wolf', members: [3], mechWolfLearnTarget: 1, mechWolfLearnRole: 'werewolf' }], summary: [] }];
expectEqual('before learning: no override (wolf camp as usual)', getMechWolfCampCheckOverrides([], 2, { mech_wolf: [3] }), {});
expectEqual('learn night itself: not yet active → no override', getMechWolfCampCheckOverrides(learnedHunter, 1, { mech_wolf: [3] }), {});
expectEqual('learned hunter, next night → good camp', getMechWolfCampCheckOverrides(learnedHunter, 2, { mech_wolf: [3] }), { 3: false });
expectEqual('learned wolf, next night → wolf camp', getMechWolfCampCheckOverrides(learnedWolf, 2, { mech_wolf: [3] }), { 3: true });
const tamerRoles = { bear_tamer: [2], mech_wolf: [3], villager: [1, 4] };
expectEqual('bear tamer growls at unlearned mech wolf', computeBearTamerResult([2], tamerRoles, {}, [], [], 4), 'growl');
expectEqual('bear tamer silent when neighbor mech wolf learned hunter', computeBearTamerResult([2], tamerRoles, {}, [], [], 4, undefined, { 3: false }), 'silent');
expectEqual('bear tamer growls when mech wolf learned wolf', computeBearTamerResult([2], tamerRoles, {}, [], [], 4, undefined, { 3: true }), 'growl');

// ── 口白：機械狼學到獵人 ──
const mechNarr = getNightNarration('mech_wolf', { mechWolfGun: true }).stages.action.join('');
expectEqual('mech narration with gun mentions skill activation', mechNarr.includes('發動技能') && !mechNarr.includes('帶人') && !mechNarr.includes('開槍'), true);

// ── 夜晚紀錄 ──
expectEqual('night summary shows learning', buildNightSummary([
  { roleId: 'mech_wolf', members: [3], mechWolfLearnTarget: 5, mechWolfLearnRole: 'guard' },
], roles).some(line => line.includes('學習 5號') && line.includes('守衛')), true);

expectEqual('mech wolf is in the never-self-destruct set', NEVER_SELF_DESTRUCT_ROLE_IDS.has('mech_wolf'), true);
expectEqual('mech wolf cannot self-destruct, including sheriff explosion', canRoleSelfDestruct('mech_wolf'), false);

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
