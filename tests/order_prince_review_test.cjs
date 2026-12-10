/**
 * 定序王子 r2 審查測試（本機 scratch worktree，不推送）。
 * 對照 Leo 的規格與 r1 留下的 7 項問題；main 為 V0.1.020（46 角色 + 王子 = 47）。
 */
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

Module._extensions['.ts'] = (mod, filename) => {
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText, filename);
};
Module._extensions['.tsx'] = Module._extensions['.ts'];

const { ROLES } = require('../src/data/roles.ts');
const {
  useGameStore,
  getMechWolfSkillForRole,
  computeWinResult,
  DEFAULT_SINGLE_CONFIG,
  canRoleSelfDestruct,
} = require('../src/store/gameStore.ts');

const dayScreenSrc = fs.readFileSync(path.join(__dirname, '../src/screens/DayScreen.tsx'), 'utf8');
const storeSrc = fs.readFileSync(path.join(__dirname, '../src/store/gameStore.ts'), 'utf8');
const readmeSrc = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
const rulesGrokSrc = fs.readFileSync(path.join(__dirname, '../RULES_GROK.md'), 'utf8');
const rulesSrc = fs.readFileSync(path.join(__dirname, '../RULES.md'), 'utf8');

const tests = [];
function expectEqual(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  tests.push({ name, pass: a === e, actual: a, expected: e });
}
function expectTrue(name, actual) { expectEqual(name, Boolean(actual), true); }
function expectFalse(name, actual) { expectEqual(name, Boolean(actual), false); }

function findSequencePrincePlayer(playerNums, {
  deadPlayers = [],
  announcedNightChainDeaths = [],
  isDualMode = false,
  upperDeadPlayers = [],
  dayChainDeaths = [],
  voteDeathRounds = [],
  getActiveDayRole,
}) {
  return playerNums.find(p => {
    if (deadPlayers.includes(p)) return false;
    const votePhaseDeaths = voteDeathRounds.flat();
    if (dayChainDeaths.includes(p) && !votePhaseDeaths.includes(p)) return false;
    if (announcedNightChainDeaths.includes(p) && !(isDualMode && !upperDeadPlayers.includes(p))) {
      return false;
    }
    return getActiveDayRole(p) === 'sequence_prince';
  });
}

function implCanUse({
  step,
  sequencePrinceUsed,
  sequencePrinceSkippedThisVote,
  isFirstExileVote,
  sequencePrincePlayer,
}) {
  return (
    step === 4 &&
    !sequencePrinceUsed &&
    !sequencePrinceSkippedThisVote &&
    isFirstExileVote &&
    sequencePrincePlayer !== undefined
  );
}

function canUseAt(overrides = {}) {
  const playerNums = [1, 2, 3, 4, 5, 6];
  const roles = { 1: 'sequence_prince', 2: 'werewolf', 3: 'villager', 4: 'seer', 5: 'witch', 6: 'hunter' };
  const sequencePrincePlayer = findSequencePrincePlayer(playerNums, {
    deadPlayers: overrides.deadPlayers ?? [],
    announcedNightChainDeaths: overrides.announcedNightChainDeaths ?? [],
    isDualMode: overrides.isDualMode ?? false,
    upperDeadPlayers: overrides.upperDeadPlayers ?? [],
    dayChainDeaths: overrides.dayChainDeaths ?? [],
    voteDeathRounds: overrides.voteDeathRounds ?? [],
    getActiveDayRole: p => roles[p],
  });
  return implCanUse({
    step: overrides.step ?? 4,
    sequencePrinceUsed: overrides.sequencePrinceUsed ?? false,
    sequencePrinceSkippedThisVote: overrides.sequencePrinceSkippedThisVote ?? false,
    isFirstExileVote: overrides.isFirstExileVote ?? true,
    sequencePrincePlayer,
  });
}

function implCanSelfDestruct(n, { sequencePrinceExtraSpeech, getActiveDayRole, ruleOptions = {} }) {
  const role = getActiveDayRole(n);
  if (sequencePrinceExtraSpeech && canRoleSelfDestruct(role, ruleOptions)) return false;
  return canRoleSelfDestruct(role, ruleOptions);
}

function extractFn(src, name) {
  const start = src.indexOf(`const ${name} =`);
  if (start < 0) return '';
  const rest = src.slice(start);
  const next = rest.search(/\n  const [A-Za-z]/);
  return next > 0 ? rest.slice(0, next) : rest.slice(0, 5000);
}

function srcWithoutComments(src) {
  return src.replace(/\/\/[^\n]*/g, '');
}

// =============================================================================
// 1. 角色定義
// =============================================================================
const prince = ROLES.find(r => r.id === 'sequence_prince');
expectTrue('角色存在 sequence_prince', Boolean(prince));
expectEqual('陣營為好人、分類為神職', { team: prince?.team, category: prince?.category }, { team: 'village', category: 'god' });
expectEqual('夜晚順序 999', prince?.defaultOrder, 999);
expectEqual('hasNightAction true / actionType none', {
  hasNightAction: prince?.hasNightAction,
  actionType: prince?.actionType,
}, { hasNightAction: true, actionType: 'none' });
expectTrue('說明含翻牌、整局一次、平票第二輪與警長投票不能發動、保留警徽、單雙身分',
  prince?.description.includes('整局只能發動一次') &&
  prince?.description.includes('必須翻牌') &&
  prince?.description.includes('平票後的第二輪') &&
  prince?.description.includes('警長投票不能發動') &&
  prince?.description.includes('保留警徽') &&
  prince?.description.includes('單身分、雙身分都可用'));
expectFalse('說明未標「僅單身分」', prince?.description.includes('僅單身分'));

const knight = ROLES.find(r => r.id === 'knight');
const spirit = ROLES.find(r => r.id === 'spirit_wolf');
expectTrue('插在騎士之後、靈狼之前',
  ROLES.indexOf(prince) === ROLES.indexOf(knight) + 1 &&
  ROLES.indexOf(prince) === ROLES.indexOf(spirit) - 1);
expectEqual('機械狼學到定序王子沒有技能', getMechWolfSkillForRole('sequence_prince'), 'none');
expectEqual('加入定序王子後角色數為 53、id 不重複', [ROLES.length, new Set(ROLES.map(r => r.id)).size], [53, 53]);

{
  const fortune = ROLES.find(r => r.id === 'fortune_teller');
  const dancer = ROLES.find(r => r.id === 'dancer');
  const mask = ROLES.find(r => r.id === 'mask');
  expectTrue('與占卜師、舞者、假面同時存在且 id 不衝突', Boolean(fortune && dancer && mask && prince));
  expectTrue('夜晚順序不與占卜師(10)、舞者(2)、假面(16)衝突',
    prince?.defaultOrder === 999 && fortune?.defaultOrder === 10 && dancer?.defaultOrder === 2 && mask?.defaultOrder === 16);
}

{
  const result = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles: [
      { roleId: 'werewolf', count: 1 },
      { roleId: 'sequence_prince', count: 1 },
      { roleId: 'villager', count: 1 },
    ],
    roleMembersMap: { werewolf: [1], sequence_prince: [2], villager: [3] },
    deadPlayers: [1],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
    fireWolfBurnedPlayers: [],
    resolutionPhase: 'day',
    idiotFlippedPlayers: [],
    idiotFlippedCountsAsGod: false,
  });
  expectTrue('屠邊時定序王子計入神職', Boolean(result && result.winner === 'village'));
}

// =============================================================================
// 2. Store
// =============================================================================
useGameStore.getState().startNewGame('single');
expectFalse('新局預設 sequencePrinceUsed 為 false', useGameStore.getState().sequencePrinceUsed);
expectEqual('新局預設 sequencePrinceFlippedPlayers 為空', useGameStore.getState().sequencePrinceFlippedPlayers, []);
expectTrue('setters 存在', typeof useGameStore.getState().setSequencePrinceUsed === 'function' && typeof useGameStore.getState().setSequencePrinceFlippedPlayers === 'function');
useGameStore.getState().setSequencePrinceUsed(true);
expectTrue('setter 可把 sequencePrinceUsed 設為 true', useGameStore.getState().sequencePrinceUsed);
useGameStore.getState().setSequencePrinceFlippedPlayers([2, 2]);
expectEqual('翻牌名單會去重', useGameStore.getState().sequencePrinceFlippedPlayers, [2]);
useGameStore.getState().resetGameProgress();
expectFalse('resetGameProgress 會清掉 sequencePrinceUsed', useGameStore.getState().sequencePrinceUsed);
expectEqual('resetGameProgress 會清掉 flipped', useGameStore.getState().sequencePrinceFlippedPlayers, []);
useGameStore.getState().setSequencePrinceUsed(true);
useGameStore.getState().setSequencePrinceFlippedPlayers([2]);
useGameStore.getState().applyConfig({
  name: '審查用', mode: 'single', playerCount: 9,
  selectedRoles: DEFAULT_SINGLE_CONFIG.selectedRoles,
  goldenBabyConfig: { min: 0, max: 0 }, singleWinRule: 'edge',
});
expectFalse('applyConfig 會清掉 sequencePrinceUsed', useGameStore.getState().sequencePrinceUsed);
expectEqual('applyConfig 會清掉 flipped', useGameStore.getState().sequencePrinceFlippedPlayers, []);
useGameStore.getState().startNewGame('single');
useGameStore.getState().setSequencePrinceUsed(true);
useGameStore.getState().setSequencePrinceFlippedPlayers([2]);
useGameStore.getState().captureDayStepSnapshot(4);
useGameStore.getState().setSequencePrinceUsed(false);
useGameStore.getState().setSequencePrinceFlippedPlayers([]);
useGameStore.getState().restoreDayStepSnapshot(4);
expectTrue('Undo 會還原 sequencePrinceUsed', useGameStore.getState().sequencePrinceUsed);
expectEqual('Undo 會還原 flipped', useGameStore.getState().sequencePrinceFlippedPlayers, [2]);
const sheriffBefore = 3;
useGameStore.setState({ sheriffPlayer: sheriffBefore });
useGameStore.getState().setSequencePrinceUsed(true);
expectEqual('setSequencePrinceUsed 不改 sheriffPlayer', useGameStore.getState().sheriffPlayer, sheriffBefore);
useGameStore.getState().setSequencePrinceUsed(true);
useGameStore.getState().setSequencePrinceFlippedPlayers([2]);
useGameStore.getState().startNewGame('single');
expectFalse('startNewGame 會重設 sequencePrinceUsed', useGameStore.getState().sequencePrinceUsed);
expectEqual('startNewGame 會重設 flipped', useGameStore.getState().sequencePrinceFlippedPlayers, []);
{
  const startIdx = storeSrc.indexOf('startNewGame: (mode)');
  const startBlock = storeSrc.slice(startIdx, storeSrc.indexOf('setSheriff:', startIdx));
  expectTrue('startNewGame 函式本身有重設 used 與 flipped',
    startBlock.includes('sequencePrinceUsed: false') && startBlock.includes('sequencePrinceFlippedPlayers: []'));
}

// =============================================================================
// 3. 發動時機
// =============================================================================
expectFalse('step 0 不能發動', canUseAt({ step: 0 }));
expectFalse('step 1 不能發動', canUseAt({ step: 1 }));
expectFalse('step 2 不能發動', canUseAt({ step: 2 }));
expectFalse('step 3 不能發動', canUseAt({ step: 3 }));
expectTrue('step 4 第一次投票、王子仍活可發動', canUseAt({ step: 4 }));
expectFalse('已用過不能再發動', canUseAt({ sequencePrinceUsed: true }));
expectTrue('即使已有勝負預覽，條件本身仍可發動（不以 displayedWinResult 為條件）', canUseAt({ step: 4 }));
expectFalse('夜晚已死亡不能發動', canUseAt({ deadPlayers: [1] }));
expectFalse('夜晚連鎖死亡不能發動', canUseAt({ announcedNightChainDeaths: [1] }));
expectTrue('自己被第一次放逐後仍可發動（本次票逐死亡在 voteDeathRounds）',
  canUseAt({ step: 4, dayChainDeaths: [1], voteDeathRounds: [[1]] }));
expectFalse('白天發言階段已死去的王子不能發動（在 dayChainDeaths、不在 voteDeathRounds）',
  canUseAt({ step: 4, dayChainDeaths: [1], voteDeathRounds: [] }));
expectTrue('流票（第一輪）可發動', canUseAt({ step: 4, isFirstExileVote: true }));
expectFalse('平票第二輪不能發動', canUseAt({ step: 4, isFirstExileVote: false }));
expectFalse('本次已按不發動後不能再跳出確認', canUseAt({ sequencePrinceSkippedThisVote: true }));

// =============================================================================
// 4. 額外發言
// =============================================================================
const rolesByPlayer = { 1: 'sequence_prince', 2: 'werewolf', 3: 'white_wolf', 4: 'old_rogue', 5: 'villager', 6: 'wolf_king' };
const getRole = p => rolesByPlayer[p];
expectFalse('額外發言期間普通狼人不可自爆', implCanSelfDestruct(2, { sequencePrinceExtraSpeech: true, getActiveDayRole: getRole }));
expectFalse('額外發言期間白狼王不可自爆', implCanSelfDestruct(3, { sequencePrinceExtraSpeech: true, getActiveDayRole: getRole }));
expectFalse('額外發言期間狼王不可自爆', implCanSelfDestruct(6, { sequencePrinceExtraSpeech: true, getActiveDayRole: getRole }));
expectFalse('額外發言期間老流氓不可自爆', implCanSelfDestruct(4, { sequencePrinceExtraSpeech: true, getActiveDayRole: getRole }));
expectTrue('非額外發言期間普通狼人可自爆', implCanSelfDestruct(2, { sequencePrinceExtraSpeech: false, getActiveDayRole: getRole }));
expectTrue('非額外發言期間老流氓可自爆', implCanSelfDestruct(4, { sequencePrinceExtraSpeech: false, getActiveDayRole: getRole }));
expectTrue('額外發言期間擋住騎士技能',
  /knightActivePlayer = \(knightInGame && !knightUsed && !knightDuelResolved && !sequencePrinceExtraSpeech\)/.test(dayScreenSrc));
expectTrue('額外發言期間只有王子能發言',
  dayScreenSrc.includes('sequencePrinceExtraSpeaker === undefined || p === sequencePrinceExtraSpeaker'));
expectTrue('額外發言 banner 寫明不是整輪重來', dayScreenSrc.includes('只有定序王子多講一次（不是整輪重來）'));

// =============================================================================
// 5. 白天流程原始碼
// =============================================================================
expectTrue('放逐結果頁有定序王子技能提示（含流票與被放逐標題）',
  dayScreenSrc.includes("'定序王子技能'") &&
  dayScreenSrc.includes('流票（第一輪）：定序王子可發動技能') &&
  dayScreenSrc.includes('定序王子被放逐'));
expectTrue('重投函式會回到 step 2 並開啟額外發言旗標',
  dayScreenSrc.includes('setSequencePrinceExtraSpeech(true)') &&
  /handleSequencePrinceRewind[\s\S]*?setStep\(2\);/.test(dayScreenSrc));

const rewindFn = /handleSequencePrinceRewind[\s\S]*?setStep\(2\);/.exec(dayScreenSrc)?.[0] ?? '';
expectTrue('重投不會呼叫 setSheriff／setSheriffExplosionState',
  rewindFn.length > 0 && !rewindFn.includes('setSheriff(') && !rewindFn.includes('setSheriffExplosionState('));
expectTrue('重投會清掉血月延後與黑市／血月槍狀態',
  rewindFn.includes('setBmHunterTarget') && rewindFn.includes('setBloodMoonDeathsAnnounced') &&
  rewindFn.includes('setBmWolfKingResolved') && rewindFn.includes('setResultDayDeathsAnnounced'));
expectTrue('重投會呼叫 clearSpeechPhaseState', rewindFn.includes('clearSpeechPhaseState()'));
expectTrue('resultFlowComplete 加入 !canUseSequencePrince',
  /resultFlowComplete\s*=\s*[\s\S]*!canUseSequencePrince/.test(dayScreenSrc));
expectTrue('有獨立的不發動按鈕',
  dayScreenSrc.includes('不發動（技能保留到之後的白天）') && dayScreenSrc.includes('handleSequencePrinceSkip'));
expectTrue('canAdvance 在確認期間先鎖住（在 displayedWinResult 之前）',
  /if \(canUseSequencePrince\) return false;[\s\S]*if \(displayedWinResult\) return true;/.test(dayScreenSrc));
expectTrue('進入投票時會結束額外發言旗標',
  dayScreenSrc.includes('if (sequencePrinceExtraSpeech) setSequencePrinceExtraSpeech(false)'));
expectTrue('玩家格有已翻牌標記 🤴', dayScreenSrc.includes("isSequencePrinceFlipped ? '🤴' : ''"));
expectTrue('有 voteRound／isFirstExileVote，且 canUse 含 isFirstExileVote',
  dayScreenSrc.includes('const [voteRound, setVoteRound] = useState(1)') &&
  dayScreenSrc.includes('const isFirstExileVote = voteRound === 1') &&
  /canUseSequencePrince =\s*[\s\S]*isFirstExileVote/.test(dayScreenSrc));

// =============================================================================
// 6. r1 留下的 7 項問題（通過 = 已修）
// =============================================================================
const skipFn = extractFn(dayScreenSrc, 'handleSequencePrinceSkip');
expectTrue(
  '【r1-1】按不發動會結束確認狀態（setSequencePrinceSkippedThisVote(true)），且不把 sequencePrinceUsed 設為 true',
  skipFn.includes('setSequencePrinceSkippedThisVote(true)') &&
  !skipFn.includes('setSequencePrinceUsed(true)') &&
  /canUseSequencePrince =\s*[\s\S]*!sequencePrinceSkippedThisVote/.test(dayScreenSrc),
);

expectTrue(
  '【r1-2a】canUse 不以 displayedWinResult 為條件，勝負預覽在王子決定前不做',
  !/canUseSequencePrince =\s*[\s\S]*!displayedWinResult/.test(extractFn(dayScreenSrc, 'canUseSequencePrince')) &&
  /previewWinResult = dayDeathChainComplete && !canUseSequencePrince/.test(dayScreenSrc) &&
  dayScreenSrc.includes('displayedWinResult && !canUseSequencePrince'),
);

{
  const resultFnStart = dayScreenSrc.indexOf('if (pendingDayDeathSkill) return renderDayDeathSkill(true);');
  const deathAnnounce = dayScreenSrc.indexOf('needsResultDayDeathAnnouncement && !resultDayDeathsAnnounced', resultFnStart);
  const badgeBlock = dayScreenSrc.indexOf('needsVoteBadge', resultFnStart);
  const bloodMoonBlock = dayScreenSrc.indexOf('delayedDeathAnnouncementRequired && !bloodMoonDeathsAnnounced', resultFnStart);
  const princeBlock = dayScreenSrc.indexOf('if (canUseSequencePrince)', resultFnStart);
  expectTrue(
    '【r1-2b】確認頁在票逐死訊公布、警徽、血月延後死訊、放逐後獵人／狼王開槍之前（先決定，才結算放逐）',
    princeBlock > -1 &&
    deathAnnounce > -1 &&
    badgeBlock > -1 &&
    bloodMoonBlock > -1 &&
    princeBlock < deathAnnounce &&
    princeBlock < badgeBlock &&
    princeBlock < bloodMoonBlock,
  );
  const hunterExile = dayScreenSrc.indexOf("!exileAbilityResolved && (exileAbility === 'hunter' || exileAbility === 'wolfking')", resultFnStart);
  expectTrue(
    '【r1-2c】確認頁在放逐後開槍之前，且不擋住「不發動之後」的放逐後開槍（skip 會 applyExileVoteDeath）',
    hunterExile > -1 &&
    princeBlock < hunterExile &&
    skipFn.includes('applyExileVoteDeath()') &&
    dayScreenSrc.indexOf('appendDayDeathRounds', dayScreenSrc.indexOf('const applyExileVoteDeath =')) > -1,
  );
}

expectTrue(
  '【r1-3】查找王子排除發言階段死亡，但不排除本次票逐死亡',
  (() => {
    const block = dayScreenSrc.slice(
      dayScreenSrc.indexOf('const sequencePrincePlayer = playerNums.find'),
      dayScreenSrc.indexOf('const sequencePrinceFlipped'),
    );
    return block.includes('votePhaseDeaths') &&
      block.includes('dayChainDeaths.includes(p) && !votePhaseDeaths.includes(p)') &&
      !/resolvedDayDeaths\.includes\(p\)/.test(block);
  })(),
);

expectTrue(
  '【r1-4】重投會清掉主教票逐結果階段暫存',
  rewindFn.includes('setBishopTriggerStep') && rewindFn.includes('setBishopRevealTarget') && rewindFn.includes('setBishopResolved(false)'),
);

expectFalse(
  '【r1-5】確認頁標題使用繁體「遊戲尚未結束」，沒有簡體「游戏尚未结束」',
  dayScreenSrc.includes('游戏尚未结束'),
);
expectTrue(
  '【r1-5b】確認頁標題為「定序王子被放逐：遊戲尚未結束，他自己仍可翻牌重投」',
  dayScreenSrc.includes('定序王子被放逐：遊戲尚未結束，他自己仍可翻牌重投'),
);

{
  const srcNoComments = srcWithoutComments(dayScreenSrc);
  const voteRoundSets = [...srcNoComments.matchAll(/setVoteRound\(([^)]+)\)/g)].map(m => m[1].trim());
  expectTrue(
    '【r1-6】程式實際會呼叫 setVoteRound(2)（enterPkVoteRound），不是只有註解',
    voteRoundSets.includes('2') && dayScreenSrc.includes('const enterPkVoteRound') &&
    dayScreenSrc.includes('平票：進入第二輪（PK）投票'),
  );
}

{
  const leftover46 = [];
  const files = {
    'tests/black_market_rules_test.cjs': fs.readFileSync(path.join(__dirname, 'black_market_rules_test.cjs'), 'utf8'),
    'tests/fortune_teller_rules_test.cjs': fs.readFileSync(path.join(__dirname, 'fortune_teller_rules_test.cjs'), 'utf8'),
    'tests/fortune_teller_mask_dancer_test.cjs': fs.readFileSync(path.join(__dirname, 'fortune_teller_mask_dancer_test.cjs'), 'utf8'),
    'tests/mask_rules_test.cjs': fs.readFileSync(path.join(__dirname, 'mask_rules_test.cjs'), 'utf8'),
  };
  for (const [name, src] of Object.entries(files)) {
    if (/ROLES\.length, 46/.test(src) || /ROLES\.length, 47/.test(src) || /ROLES\.length, 50/.test(src) || /\[46, 46\]/.test(src) || /\[47, 47\]/.test(src) || /\[50, 50\]/.test(src) || src.includes('46 roles') || src.includes('47 roles') || src.includes('50 roles')) leftover46.push(name);
  }
  expectEqual('【r1-7a】四個角色數測試都已改為 53，沒有留下 46／47／50', leftover46, []);
  expectTrue('【r1-7b】README 角色數與好人陣營、999 列、結構註解都是 53／28／含定序王子',
    readmeSrc.includes('以下 53 個角色') &&
    readmeSrc.includes('角色定義（53 種）') &&
    readmeSrc.includes('**好人陣營（28）**') &&
    readmeSrc.includes('騎士、定序王子'));
  expectTrue('【r1-7c】RULES_GROK 為 53 個角色、神職 26、規劃中已移除定序王子、條目已標為加入 App',
    rulesGrokSrc.includes('共 53 個角色') &&
    rulesGrokSrc.includes('**神職**（26）') &&
    !rulesGrokSrc.includes('定序王子。其中狼兄') &&
    !rulesGrokSrc.includes('### 定序王子 sequence_prince（規劃中，App 尚未加入）') &&
    rulesGrokSrc.includes('### 定序王子 sequence_prince') &&
    rulesGrokSrc.includes('騎士、定序王子（白天行動）'));
  expectFalse('【r1-7d】RULES.md 未被修改（不含定序王子實作文句）',
    rulesSrc.includes('sequence_prince') || rulesSrc.includes('定序王子被放逐：遊戲尚未結束'));
}

// =============================================================================
// 7. 可能的新問題／迴歸
// =============================================================================
{
  const clearBlock = extractFn(dayScreenSrc, 'clearDayStepState');
  const ge2 = clearBlock.slice(clearBlock.indexOf('if (fromStep >= 2)'));
  expectTrue(
    'clearDayStepState(fromStep>=2) 應清掉額外發言旗標，否則從額外發言按返回會清不掉、無法離開',
    ge2.includes('setSequencePrinceExtraSpeech(false)'),
  );
}

{
  const handleNext = dayScreenSrc.slice(dayScreenSrc.indexOf('const handleNext = () => {'), dayScreenSrc.indexOf('const canAdvance = (): boolean =>'));
  const step2to3 = handleNext.slice(handleNext.indexOf('if (step === 2)'), handleNext.indexOf('if (step === 3)'));
  // 若從 PK 投票頁返回發言再按下一步，這裡無條件 setVoteRound(1) 會把 PK 輪洗回第一輪
  const alwaysReset = /setVoteRound\(1\)/.test(step2to3) && !/voteRound === 2/.test(step2to3);
  expectFalse(
    '從發言進入投票時不應無條件把 voteRound 重設為 1（若已在 PK 輪再返回發言，會讓王子又能發動）',
    alwaysReset,
  );
}

expectFalse(
  '角色說明應使用繁體「也能發動」，不應出現簡體「也能发动」',
  (prince?.description ?? '').includes('也能发动'),
);

expectFalse('DayScreen 註解／文案不應夾雜簡體「胜负」', dayScreenSrc.includes('胜负'));

expectTrue('RULES.md 內容未被改動（與套用前雜湊由審查者另外核對；此處確認沒寫入新條目）',
  !rulesSrc.includes('enterPkVoteRound') && !rulesSrc.includes('sequencePrinceSkippedThisVote'));

// =============================================================================
// 8. 先決定、才判定／結算放逐（V0.1.021 流程調整）
// =============================================================================
{
  const handleNextFn = dayScreenSrc.slice(
    dayScreenSrc.indexOf('const handleNext = () => {'),
    dayScreenSrc.indexOf('const canAdvance = (): boolean =>'),
  );
  const step3Block = handleNextFn.slice(
    handleNextFn.indexOf('if (step === 3)'),
    handleNextFn.indexOf('// Step 4 → end day'),
  );
  const step4Head = handleNextFn.slice(
    handleNextFn.indexOf('// Step 4 → end day'),
    handleNextFn.indexOf('needsResultDayDeathAnnouncement && !resultDayDeathsAnnounced'),
  );

  expectTrue(
    '從 step 3 進 step 4 時，若這輪王子還能決定（isSequencePrinceEligibleThisVote），跳過 applyExileVoteDeath／appendDayDeathRounds',
    step3Block.includes('!isSequencePrinceEligibleThisVote') &&
    step3Block.includes('applyExileVoteDeath()') &&
    !step3Block.includes('appendDayDeathRounds('),
  );

  expectTrue(
    'handleNext 在 step 4 開頭若 canUseSequencePrince 應直接 return，避免誤把死訊標成已公布',
    step4Head.includes('if (canUseSequencePrince) return;'),
  );

  expectTrue(
    '翻牌重投本身不呼叫 applyExileVoteDeath／appendDayDeathRounds，只有 skip 才套用放逐死亡',
    !rewindFn.includes('applyExileVoteDeath') &&
    !rewindFn.includes('appendDayDeathRounds') &&
    skipFn.includes('applyExileVoteDeath()'),
  );

  const idiotEffectStart = dayScreenSrc.indexOf('// 白痴第一次被票逐自動翻牌存活');
  const idiotEffectBlock = dayScreenSrc.slice(idiotEffectStart, dayScreenSrc.indexOf('// 血月延後死亡仍屬夜晚死亡', idiotEffectStart));
  expectTrue(
    '白痴自動翻牌 useEffect 有 canUseSequencePrince 守衛，且依賴陣列含 canUseSequencePrince',
    /if\s*\([^)]*canUseSequencePrince[^)]*\)\s*return;/.test(idiotEffectBlock) &&
    /\[[^\]]*canUseSequencePrince[^\]]*\]/.test(idiotEffectBlock),
  );
}

// =============================================================================
const failed = tests.filter(t => !t.pass);
const passed = tests.filter(t => t.pass);
console.log(`定序王子 r2 審查測試：${passed.length} 通過，${failed.length} 失敗，共 ${tests.length} 項\n`);
for (const t of tests) {
  const mark = t.pass ? 'PASS' : 'FAIL';
  console.log(`${mark}  ${t.name}`);
  if (!t.pass) {
    console.log(`      actual:   ${t.actual}`);
    console.log(`      expected: ${t.expected}`);
  }
}
if (failed.length) process.exitCode = 1;
