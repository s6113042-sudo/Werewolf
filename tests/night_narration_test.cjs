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

const assert = require('assert');
const { ROLES } = require('../src/data/roles.ts');
const {
  getNightNarration,
  NIGHT_START_LINE,
  NIGHT_END_LINE,
  STAGE_LABELS,
  STAGE_ORDER,
} = require('../src/utils/nightNarration.ts');

const tests = [];
const t = (name, fn) => tests.push({ name, fn });
const all = n => [...n.stages.wake, ...n.stages.action, ...n.stages.close].join('|');

t('stage labels', () => {
  assert.deepStrictEqual(STAGE_ORDER, ['wake', 'action', 'close']);
  assert.deepStrictEqual(STAGE_LABELS, { wake: '睜眼', action: '行動', close: '閉眼' });
});

t('default wake/close lines come from the role name', () => {
  const n = getNightNarration('seer');
  assert.deepStrictEqual(n.stages.wake, ['預言家請睜眼。']);
  assert.deepStrictEqual(n.stages.close, ['預言家請閉眼。']);
});

t('first step prepends the night opening line', () => {
  const n = getNightNarration('guard', { isFirstStep: true });
  assert.deepStrictEqual(n.stages.wake, [NIGHT_START_LINE, '守衛請睜眼。']);
  assert.ok(NIGHT_END_LINE.includes('天亮了'));
});

t('werewolf action lines', () => {
  const a = all(getNightNarration('werewolf'));
  assert.ok(a.includes('請確認隊友'));
  assert.ok(a.includes('請選擇今晚要刀的玩家'));
});

t('witch lines reflect kill target and used potions', () => {
  const a = getNightNarration('witch', { wolfKillTarget: 5, saveUsed: false, poisonUsed: false }).stages.action.join('|');
  assert.ok(a.includes('昨晚 5 號被殺'));
  assert.ok(a.includes('是否使用解藥'));
  assert.ok(a.includes('是否使用毒藥'));
  const b = getNightNarration('witch', { wolfKillTarget: 5, saveUsed: true, poisonUsed: true }).stages.action.join('|');
  assert.ok(b.includes('解藥已用完') && b.includes('毒藥已用完'));
  assert.ok(!b.includes('是否使用'));
  const c = getNightNarration('witch', { wolfKillTarget: 3, witchSelfSaveBlocked: true }).stages.action.join('|');
  assert.ok(c.includes('不能使用解藥'));
  const d = getNightNarration('witch', {}).stages.action.join('|');
  assert.ok(d.includes('平安夜'));
});

t('seer prompt then result', () => {
  assert.deepStrictEqual(getNightNarration('seer').stages.action, ['請選擇要查驗的玩家。']);
  const r = getNightNarration('seer', { seerTarget: 7, seerResult: 'wolf' }).stages.action;
  assert.strictEqual(r.length, 2);
  assert.ok(r[1].includes('7 號') && r[1].includes('狼人'));
  const g = getNightNarration('seer', { seerTarget: 2, seerResult: 'good' }).stages.action;
  assert.ok(g[1].includes('好人'));
});

t('gargoyle follows rule mode', () => {
  const off = getNightNarration('gargoyle', { gargoyleMode: 'official', gargoyleTarget: 4, gargoyleRoleName: '女巫' }).stages.action.join('|');
  assert.ok(off.includes('查驗') && off.includes('具體身分') && off.includes('女巫'));
  const amb = getNightNarration('gargoyle', { gargoyleMode: 'ambush' }).stages.action.join('|');
  assert.ok(amb.includes('偷襲') && !amb.includes('具體身分'));
});

t('hunter and wolf king death-ability statuses', () => {
  const h = getNightNarration('hunter', { deathAbilityStatuses: [{ player: 3, status: 'can_trigger' }] }).stages.action.join('|');
  assert.ok(h.includes('3號') && h.includes('可以開槍'));
  const hp = getNightNarration('hunter', { deathAbilityStatuses: [{ player: 3, status: 'poisoned' }] }).stages.action.join('|');
  assert.ok(hp.includes('不能開槍'));
  const w = getNightNarration('wolf_king', { deathAbilityStatuses: [{ player: 9, status: 'sealed' }] }).stages.action.join('|');
  assert.ok(w.includes('9號') && w.includes('不能帶人'));
  const pend = getNightNarration('hunter', { deathAbilityPending: true }).stages.action.join('|');
  assert.ok(pend.includes('女巫'));
});

t('medium checks exact role and allows repeats', () => {
  const prompt = getNightNarration('medium').stages.action.join('|');
  assert.ok(prompt.includes('請選擇要查驗的玩家'));
  assert.ok(prompt.includes('可以重複查驗同一人'));
  const r = getNightNarration('medium', { mediumTarget: 3, mediumRoleName: '野孩子' }).stages.action.join('|');
  assert.ok(r.includes('3 號') && r.includes('野孩子') && r.includes('具體身分'));
});

t('role specific rule hints', () => {

  assert.ok(all(getNightNarration('dreamwalker')).includes('不能選自己'));
  assert.ok(getNightNarration('magician', { magicianSwapOnce: true }).stages.action.join('|').includes('只能被交換一次'));
  assert.ok(!getNightNarration('magician', { magicianSwapOnce: false }).stages.action.join('|').includes('只能被交換一次'));
  assert.ok(getNightNarration('witch_hunter', { witchHunterBlocked: true }).stages.action.join('|').includes('不能狩獵'));
  assert.ok(getNightNarration('witch_hunter').stages.action.join('|').includes('請選擇要狩獵'));
  assert.ok(getNightNarration('gravedigger', { gravediggerInfo: { player: 6, isWolf: true } }).stages.action.join('|').includes('6 號'));
  assert.ok(getNightNarration('gravedigger', { hasLastExile: false }).stages.action.join('|').includes('沒有人被放逐'));
});

t('roles with no night action stay quiet', () => {
  for (const id of ['villager', 'idiot']) {
    assert.ok(getNightNarration(id).stages.action[0].includes('沒有夜間行動'));
  }
});

t('unavailable skill keeps wake/close but mutes the action', () => {
  const n = getNightNarration('seer', { skillUnavailable: true });
  assert.deepStrictEqual(n.stages.wake, ['預言家請睜眼。']);
  assert.strictEqual(n.stages.action.length, 1);
  assert.ok(n.stages.action[0].includes('無法行動'));
});

t('unknown role falls back to generic lines', () => {
  const n = getNightNarration('no_such_role');
  assert.deepStrictEqual(n.stages.wake, ['no_such_role請睜眼。']);
  assert.ok(n.stages.action[0].length > 0);
});

t('every role has non-empty wake/action/close lines', () => {
  for (const role of ROLES) {
    const n = getNightNarration(role.id);
    for (const stage of STAGE_ORDER) {
      assert.ok(n.stages[stage].length > 0, `${role.id}:${stage}`);
      assert.ok(n.stages[stage].every(l => l.trim().length > 0), `${role.id}:${stage}`);
    }
    assert.ok(n.stages.wake[0].startsWith(role.name), role.id);
  }
});

let failed = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '\n', e.message); }
}
console.log(`${tests.length - failed}/${tests.length} passed`);
if (failed) process.exit(1);
