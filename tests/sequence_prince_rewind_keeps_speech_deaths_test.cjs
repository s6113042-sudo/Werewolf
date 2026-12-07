/**
 * 定序王子翻牌重投保留發言階段死亡測試。
 */
const fs = require('fs');
const path = require('path');

const dayScreenSrc = fs.readFileSync(path.join(__dirname, '../src/screens/DayScreen.tsx'), 'utf8');

const tests = [];
function expectEqual(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  tests.push({ name, pass: a === e, actual: a, expected: e });
}
function expectTrue(name, actual) { expectEqual(name, Boolean(actual), true); }
function expectFalse(name, actual) { expectEqual(name, Boolean(actual), false); }

const rewindMatch = /const handleSequencePrinceRewind = \(\) => \{[\s\S]*?\n  \};/.exec(dayScreenSrc);
const rewindFn = rewindMatch ? rewindMatch[0] : '';

expectTrue('找到 handleSequencePrinceRewind 函式', rewindFn.length > 0);
expectFalse('重投不再無條件呼叫 setDayDeathRounds([])', rewindFn.includes('setDayDeathRounds([])'));
expectFalse('重投不再無條件呼叫 setDayDeathCauses({})', rewindFn.includes('setDayDeathCauses({})'));
expectFalse('重投不再無條件呼叫 setVoteDeathRoundStart(0)', rewindFn.includes('setVoteDeathRoundStart(0)'));
expectFalse('重投不再無條件呼叫 setHandledDayDeathSkills([])', rewindFn.includes('setHandledDayDeathSkills([])'));

expectTrue(
  '重投使用 voteDeathRoundStart 切片保留投票前的 rounds',
  rewindFn.includes('dayDeathRounds.slice(0, voteDeathRoundStart)') &&
  rewindFn.includes('setDayDeathRounds(keptRounds)') &&
  rewindFn.includes('setVoteDeathRoundStart(keptRounds.length)'),
);

expectTrue(
  '重投只保留 keptRounds.flat() 內玩家的死因與已處理死亡技能',
  rewindFn.includes('keptRounds.flat()') &&
  /setDayDeathCauses\([\s\S]*dayDeathCauses/.test(rewindFn) &&
  /setHandledDayDeathSkills\([\s\S]*handledDayDeathSkills\.filter/.test(rewindFn),
);

expectTrue(
  '重投仍保留其餘清除項目（放逐結果、血月延後死亡、黑市槍、主教暫存、clearSpeechPhaseState）',
  rewindFn.includes('setExiledPlayer(null)') &&
  rewindFn.includes('setBloodMoonDeathsAnnounced(false)') &&
  rewindFn.includes('setBmHunterTarget(null)') &&
  rewindFn.includes('setBishopResolved(false)') &&
  rewindFn.includes('clearSpeechPhaseState()'),
);

expectTrue(
  'dayChainDeaths 來自 dayDeathRounds，保留的發言階段死亡不會因 clearSpeechPhaseState 漏掉',
  dayScreenSrc.includes('const dayChainDeaths = [...new Set(dayDeathRounds.flat())];'),
);

const failed = tests.filter(t => !t.pass);
const passed = tests.filter(t => t.pass);
console.log(`定序王子重投保留發言死亡測試：${passed.length} 通過，${failed.length} 失敗，共 ${tests.length} 項\n`);
for (const t of tests) {
  const mark = t.pass ? 'PASS' : 'FAIL';
  console.log(`${mark}  ${t.name}`);
  if (!t.pass) {
    console.log(`      actual:   ${t.actual}`);
    console.log(`      expected: ${t.expected}`);
  }
}
if (failed.length) process.exitCode = 1;
