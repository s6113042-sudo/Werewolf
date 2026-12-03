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

const { DEFAULT_RULE_OPTIONS } = require('../src/store/gameStore.ts');
const { getRoleOptionNotes } = require('../src/utils/roleInfoNotes.ts');

const results = [];
function check(name, actual, expected) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  results.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} | actual=${JSON.stringify(actual)} expected=${JSON.stringify(expected)}`);
}

check(
  'villager has no optional-rule notes',
  getRoleOptionNotes('villager', DEFAULT_RULE_OPTIONS, 'single', 'edge'),
  [],
);

check(
  'werewolf has no optional-rule notes',
  getRoleOptionNotes('werewolf', DEFAULT_RULE_OPTIONS, 'single', 'edge'),
  [],
);

const idiotEdge = getRoleOptionNotes('idiot', DEFAULT_RULE_OPTIONS, 'single', 'edge');
check('idiot on 屠邊 has two default notes', idiotEdge.length, 2);
check(
  'idiot default vote note',
  idiotEdge[0],
  '目前規則：翻牌後不能投票（預設）。',
);
check(
  'idiot default chase-knife note',
  idiotEdge[1],
  '目前規則：屠邊時翻牌白痴不算存活神職（預設）。',
);

const idiotCity = getRoleOptionNotes('idiot', DEFAULT_RULE_OPTIONS, 'single', 'city');
check('idiot on 屠城 omits chase-knife note', idiotCity.length, 1);

const idiotVote = getRoleOptionNotes(
  'idiot',
  { ...DEFAULT_RULE_OPTIONS, idiotFlippedCanVote: true, idiotFlippedCountsAsGod: true },
  'single',
  'edge',
);
check(
  'idiot custom notes',
  idiotVote,
  [
    '目前規則：翻牌後保留投票權。',
    '目前規則：屠邊時翻牌白痴仍算存活神職（追刀）。',
  ],
);

check(
  'blood moon default note',
  getRoleOptionNotes('blood_moon', DEFAULT_RULE_OPTIONS, 'single', 'edge'),
  ['目前規則：官方，白天自爆後入夜封印神職（預設）。'],
);

check(
  'blood moon night_delay note',
  getRoleOptionNotes('blood_moon', { ...DEFAULT_RULE_OPTIONS, bloodMoonMode: 'night_delay' }, 'single', 'edge'),
  ['目前規則：夜晚發動，延後公布死訊。'],
);

check(
  'gargoyle official note',
  getRoleOptionNotes('gargoyle', DEFAULT_RULE_OPTIONS, 'single', 'edge'),
  ['目前規則：官方，每晚查驗具體身分（預設）。'],
);

check(
  'witch hunter default note',
  getRoleOptionNotes('witch_hunter', DEFAULT_RULE_OPTIONS, 'single', 'edge'),
  ['目前規則：第一晚就能狩獵（預設）。'],
);

check(
  'dreamwalker default note',
  getRoleOptionNotes('dreamwalker', DEFAULT_RULE_OPTIONS, 'single', 'edge'),
  ['目前規則：因攝夢死亡的神職／狼王不能發動死亡技能（預設）。'],
);

check(
  'magician default note',
  getRoleOptionNotes('magician', DEFAULT_RULE_OPTIONS, 'single', 'edge'),
  ['目前規則：每個號碼整局只能被換一次（預設）。'],
);

check(
  'magician unlimited note',
  getRoleOptionNotes('magician', { ...DEFAULT_RULE_OPTIONS, magicianSwapOncePerPlayer: false }, 'dual', 'edge'),
  ['目前規則：號碼被換的次數不限。'],
);

const failed = results.filter(v => !v).length;
console.log(`Summary: ${results.length - failed}/${results.length} passed`);
if (failed) process.exit(1);
