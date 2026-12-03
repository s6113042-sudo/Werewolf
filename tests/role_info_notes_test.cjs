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
const { getRoleRuleGroups } = require('../src/utils/roleInfoNotes.ts');

const results = [];
function check(name, actual, expected) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  results.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} | actual=${JSON.stringify(actual)} expected=${JSON.stringify(expected)}`);
}

function summary(groups) {
  return groups.map(group => ({
    title: group.title,
    variants: group.variants.map(v => ({
      id: v.id,
      isDefault: v.isDefault,
      isSelected: v.isSelected,
    })),
  }));
}

check('villager has no rule groups', getRoleRuleGroups('villager', DEFAULT_RULE_OPTIONS, 'single', 'edge'), []);
check('werewolf has no rule groups', getRoleRuleGroups('werewolf', DEFAULT_RULE_OPTIONS, 'single', 'edge'), []);

const idiotEdge = getRoleRuleGroups('idiot', DEFAULT_RULE_OPTIONS, 'single', 'edge');
check('idiot on 屠邊 has two groups', idiotEdge.length, 2);
check('idiot vote group lists both variants', idiotEdge[0].variants.length, 2);
check(
  'idiot default vote is selected and tagged default',
  { selected: idiotEdge[0].variants.filter(v => v.isSelected).map(v => v.id), defaults: idiotEdge[0].variants.filter(v => v.isDefault).map(v => v.id) },
  { selected: ['false'], defaults: ['false'] },
);
check(
  'idiot chase-knife default is selected',
  { selected: idiotEdge[1].variants.filter(v => v.isSelected).map(v => v.id), defaults: idiotEdge[1].variants.filter(v => v.isDefault).map(v => v.id) },
  { selected: ['false'], defaults: ['false'] },
);

const idiotCity = getRoleRuleGroups('idiot', DEFAULT_RULE_OPTIONS, 'single', 'city');
check('idiot on 屠城 omits chase-knife group', idiotCity.map(g => g.title), ['翻牌後投票權']);

const idiotCustom = getRoleRuleGroups(
  'idiot',
  { ...DEFAULT_RULE_OPTIONS, idiotFlippedCanVote: true, idiotFlippedCountsAsGod: true },
  'single',
  'edge',
);
check(
  'idiot custom selection is not the default',
  {
    vote: idiotCustom[0].variants.map(v => ({ id: v.id, isSelected: v.isSelected, isDefault: v.isDefault })),
    chase: idiotCustom[1].variants.map(v => ({ id: v.id, isSelected: v.isSelected, isDefault: v.isDefault })),
  },
  {
    vote: [
      { id: 'false', isSelected: false, isDefault: true },
      { id: 'true', isSelected: true, isDefault: false },
    ],
    chase: [
      { id: 'false', isSelected: false, isDefault: true },
      { id: 'true', isSelected: true, isDefault: false },
    ],
  },
);

const bloodDefault = getRoleRuleGroups('blood_moon', DEFAULT_RULE_OPTIONS, 'single', 'edge');
check('blood moon has both variants', bloodDefault[0].variants.map(v => v.id), ['day_explode', 'night_delay']);
check(
  'blood moon default is official / selected',
  bloodDefault[0].variants.filter(v => v.isSelected || v.isDefault).map(v => ({ id: v.id, isSelected: v.isSelected, isDefault: v.isDefault })),
  [{ id: 'day_explode', isSelected: true, isDefault: true }],
);

const bloodCustom = getRoleRuleGroups('blood_moon', { ...DEFAULT_RULE_OPTIONS, bloodMoonMode: 'night_delay' }, 'single', 'edge');
check(
  'blood moon night_delay is selected, official stays default',
  bloodCustom[0].variants.map(v => ({ id: v.id, isSelected: v.isSelected, isDefault: v.isDefault })),
  [
    { id: 'day_explode', isSelected: false, isDefault: true },
    { id: 'night_delay', isSelected: true, isDefault: false },
  ],
);

const gargoyle = getRoleRuleGroups('gargoyle', DEFAULT_RULE_OPTIONS, 'single', 'edge');
check('gargoyle lists official and ambush', gargoyle[0].variants.map(v => v.id), ['official', 'ambush']);

const hunter = getRoleRuleGroups('witch_hunter', DEFAULT_RULE_OPTIONS, 'single', 'edge');
check('witch hunter default is night 1', hunter[0].variants.find(v => v.isSelected).id, 'false');

const hunterN2 = getRoleRuleGroups('witch_hunter', { ...DEFAULT_RULE_OPTIONS, witchHunterFromNight2: true }, 'single', 'edge');
check('witch hunter custom is night 2', hunterN2[0].variants.find(v => v.isSelected).id, 'true');
check('witch hunter default tag stays on night 1', hunterN2[0].variants.find(v => v.isDefault).id, 'false');

const dream = getRoleRuleGroups('dreamwalker', DEFAULT_RULE_OPTIONS, 'single', 'edge');
check('dreamwalker default seals skills', dream[0].variants.find(v => v.isSelected && v.isDefault).id, 'true');

const magic = getRoleRuleGroups('magician', { ...DEFAULT_RULE_OPTIONS, magicianSwapOncePerPlayer: false }, 'dual', 'edge');
check('magician unlimited is selected', magic[0].variants.find(v => v.isSelected).id, 'false');
check('magician once-per-player stays default', magic[0].variants.find(v => v.isDefault).id, 'true');

const failed = results.filter(v => !v).length;
console.log(`Summary: ${results.length - failed}/${results.length} passed`);
if (failed) process.exit(1);
