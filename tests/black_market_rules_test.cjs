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
  getBlackMarketState,
  getLuckyNightSkill,
  getBlackMarketGunHolder,
  isBlackMarketTradeFailed,
  buildNightSummary,
} = require('../src/store/gameStore.ts');

const tests = [];
function expectEqual(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  tests.push({ name, pass: a === e, actual: a, expected: e });
}

// ── role data ──
const role = ROLES.find(r => r.id === 'black_market');
const hunter = ROLES.find(r => r.id === 'hunter');
expectEqual('black_market exists', Boolean(role), true);
expectEqual('village team / god category / night action', [role.team, role.category, role.hasNightAction], ['village', 'god', true]);
expectEqual('defaultOrder 32 same as hunter', role.defaultOrder, ROLES.find(r=>r.id==='hunter').defaultOrder);
expectEqual('listed before hunter in ROLES', ROLES.indexOf(role) < ROLES.indexOf(hunter), true);
expectEqual('63 visible roles after integration', ROLES.filter(r=>!r.hiddenFromSetup).length, 63);


// players: 1 merchant, 2 good, 3 wolf, 4 hidden wolf, 5 wild child
const roles = { black_market: [1], villager: [2], werewolf: [3], hidden_wolf: [4], wild_child: [5], hunter: [6] };
const gift = (night, target, g, failed, extra = {}) => ({
  nightNumber: night,
  actions: [{ roleId: 'black_market', members: [1], blackMarketGift: g, blackMarketTarget: target, blackMarketTradeFailed: failed, ...extra }],
  summary: [],
});

// ── trade failure judgement ──
expectEqual('give to good → success', isBlackMarketTradeFailed(2, 'single', roles), false);
expectEqual('give to wolf → failed', isBlackMarketTradeFailed(3, 'single', roles), true);
expectEqual('give to hidden wolf → failed (hidden wolf is wolf)', isBlackMarketTradeFailed(4, 'single', roles), true);
expectEqual('give to wild child → success (wild child is good)', isBlackMarketTradeFailed(5, 'single', roles), false);
// dual: upper good, lower wolf
const dualCards = { 7: { upper: 'villager', lower: 'werewolf' }, 8: { upper: 'werewolf', lower: 'villager' } };
expectEqual('dual: upper good alive → success', isBlackMarketTradeFailed(7, 'dual', {}, dualCards, []), false);
expectEqual('dual: upper dead, lower wolf → failed', isBlackMarketTradeFailed(7, 'dual', {}, dualCards, [7]), true);
expectEqual('dual: upper wolf alive → failed', isBlackMarketTradeFailed(8, 'dual', {}, dualCards, []), true);

// ── magician swap redirects gift ──
const swapHistory = [{
  nightNumber: 1,
  actions: [
    { roleId: 'magician', members: [9], magicianSwap: [2, 3] },
    { roleId: 'black_market', members: [1], blackMarketGift: 'gun', blackMarketTarget: 2, blackMarketTradeFailed: true },
  ],
  summary: [],
}];
expectEqual('magician swap does not move gift', getBlackMarketState(swapHistory, 1, true).luckyPlayer, 2);

// ── state / lucky skill timing ──
const h1 = [gift(1, 2, 'check', false)];
expectEqual('gift recorded night 1', getBlackMarketState(h1, 2, false).giftNight, 1);
expectEqual('check usable from next night', getLuckyNightSkill(getBlackMarketState(h1, 2, false), 2, []), 'check');
expectEqual('check not usable same night (view before tonight is empty)', getLuckyNightSkill(getBlackMarketState(h1, 1, false), 1, []), null);
expectEqual('check still usable later nights', getLuckyNightSkill(getBlackMarketState(h1, 5, false), 5, []), 'check');
expectEqual('lucky dead → no skill', getLuckyNightSkill(getBlackMarketState(h1, 2, false), 2, [2]), null);

const hp = [gift(1, 2, 'poison', false)];
expectEqual('poison usable next night', getLuckyNightSkill(getBlackMarketState(hp, 2, false), 2, []), 'poison');
const hpUsed = [gift(1, 2, 'poison', false), gift(2, undefined, undefined, undefined, { luckyPoisonTarget: 3 })];
expectEqual('poison once: used night 2 → night 3 unavailable', getLuckyNightSkill(getBlackMarketState(hpUsed, 3, false), 3, []), null);

const hg = [gift(1, 2, 'gun', false)];
expectEqual('gun: no lucky night skill', getLuckyNightSkill(getBlackMarketState(hg, 2, false), 2, []), null);
expectEqual('gun holder same day (include current night)', getBlackMarketGunHolder(hg, 1), 2);
const hf = [gift(1, 3, 'gun', true)];
expectEqual('failed trade: no gun holder', getBlackMarketGunHolder(hf, 1), undefined);
expectEqual('failed trade: failed merchants', getBlackMarketState(hf, 1, true).failedMerchants, [1]);

// ── night deaths ──
const failedActions = [{ roleId: 'black_market', members: [1], blackMarketGift: 'check', blackMarketTarget: 3, blackMarketTradeFailed: true }];
expectEqual('failed trade → merchant dies', computeNightDeaths(failedActions, roles).sort(), [1]);
const failedGuarded = [...failedActions, { roleId: 'guard', members: [8], protectTarget: 1 }, { roleId: 'witch', members: [9], saveTarget: 1 }];
expectEqual('failed trade: guard/antidote do not save', computeNightDeaths(failedGuarded, roles).includes(1), true);
const failedDream = [...failedActions, { roleId: 'dreamwalker', members: [8], dreamwalkerTarget: 1 }];
expectEqual('failed trade: dreamwalker does not protect merchant', computeNightDeaths(failedDream, roles).includes(1), true);
const okActions = [{ roleId: 'black_market', members: [1], blackMarketGift: 'check', blackMarketTarget: 2, blackMarketTradeFailed: false }];
expectEqual('successful trade → merchant alive', computeNightDeaths(okActions, roles), []);
const causes = getNightDeathCauseMap([[1]], failedActions, roles);
expectEqual('cause text', causes[1], '黑市商人交易失敗');

const luckyPoison = [{ roleId: 'black_market', members: [], luckyPoisonTarget: 3 }];
expectEqual('lucky poison kills', computeNightDeaths(luckyPoison, roles), [3]);
const luckyPoisonWitchHunter = [{ roleId: 'black_market', members: [], luckyPoisonTarget: 4 }];
expectEqual('lucky poison: witch hunter immune', computeNightDeaths(luckyPoisonWitchHunter, { ...roles, witch_hunter: [4], hidden_wolf: [] }), []);

const failedFrank = [...failedActions];
expectEqual(
  'failed trade: frankenstein still immune',
  computeNightDeaths(failedFrank, { ...roles, black_market: [], frankenstein: [1] }).includes(1),
  false,
);

const luckyPoisonBlocked = [
  { roleId: 'black_market', members: [1], luckyPoisonTarget: 6, luckyPoisonUser: 2 },
  { roleId: 'mech_wolf', members: [6], mechWolfProtectTarget: 6, mechWolfReflectPoison: false, mechWolfActiveRole: 'guard' },
];
expectEqual(
  'lucky poison blocked by mech guard (no reflect)',
  computeNightDeaths(luckyPoisonBlocked, { ...roles, mech_wolf: [6] }),
  [],
);

const luckyPoisonReflect = [
  { roleId: 'black_market', members: [1], luckyPoisonTarget: 6, luckyPoisonUser: 2 },
  { roleId: 'mech_wolf', members: [6], mechWolfProtectTarget: 6, mechWolfReflectPoison: true, mechWolfActiveRole: 'guard' },
];
expectEqual(
  'lucky poison reflected to lucky player',
  computeNightDeaths(luckyPoisonReflect, { ...roles, mech_wolf: [6] }).sort(),
  [2],
);
const reflectCauses = getNightDeathCauseMap([[2]], luckyPoisonReflect, { ...roles, mech_wolf: [6] });
expectEqual('reflect cause text', reflectCauses[2], '機械狼（守衛）反彈毒藥');

// ── death skill: lucky gun ──
const nightGun = getDeathSkillTriggers([[2]], 'night', [], roles, {}, [], 'single', [], undefined, true, false, 2);
expectEqual('lucky gun: night death → can shoot', nightGun.map(t => [t.player, t.roleId, t.viaBlackMarket === true]), [[2, 'hunter', true]]);
const nightGunPoisoned = getDeathSkillTriggers([[2]], 'night', [{ roleId: 'witch', members: [9], poisonTarget: 2 }], roles, {}, [], 'single', [], undefined, true, false, 2);
expectEqual('lucky gun: poisoned → cannot shoot', nightGunPoisoned, []);
const nightGunLuckyPoisoned = getDeathSkillTriggers([[2]], 'night', [{ roleId: 'black_market', members: [], luckyPoisonTarget: 2 }], roles, {}, [], 'single', [], undefined, true, false, 2);
expectEqual('lucky gun: poisoned by lucky poison → cannot shoot', nightGunLuckyPoisoned, []);
const dayGun = getDeathSkillTriggers([[2]], 'day', [], roles, {}, [], 'single', [], undefined, true, false, 2);
expectEqual('lucky gun: day exile → can shoot', dayGun.length, 1);
const noHolder = getDeathSkillTriggers([[2]], 'day', [], roles, {}, [], 'single');
expectEqual('no gun holder → no trigger', noHolder, []);

// ── summary ──
const summary = buildNightSummary(failedActions, roles, {}, [], undefined, null, 'single');
expectEqual('summary mentions failed trade', summary.some(l => l.includes('交易失敗')), true);

let failed = 0;
for (const t of tests) {
  if (t.pass) console.log('PASS', t.name);
  else { failed++; console.log('FAIL', t.name, '\n  actual:  ', t.actual, '\n  expected:', t.expected); }
}
console.log(`${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
