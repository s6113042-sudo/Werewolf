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
const store = require('../src/store/gameStore.ts');
const { getNightSkipConfirm, getSequencePrinceSkipConfirm } = require('../src/utils/skipConfirm.ts');
const {
  getGuardedPlayers,
  getPoisonedPlayers,
  getPlayerStatusMarkers,
} = require('../src/utils/playerStatusMarkers.ts');

const {
  useGameStore,
  DEFAULT_SINGLE_CONFIG,
  DEFAULT_DUAL_CONFIG,
  PRESET_12_STANDARD,
  defaultBadgeEnabledForPlayerCount,
  shouldShowSheriffStepForState,
  mergePersistedGameState,
} = store;

// ── 警徽預設 ──
assert.strictEqual(defaultBadgeEnabledForPlayerCount(9), false, '9 players → no badge by default');
assert.strictEqual(defaultBadgeEnabledForPlayerCount(10), true, '10 players → badge by default');
assert.strictEqual(DEFAULT_SINGLE_CONFIG.badgeEnabled, false, 'single 9-player preset has no badge');
assert.strictEqual(DEFAULT_DUAL_CONFIG.badgeEnabled, false, 'dual 9-player preset has no badge');
assert.strictEqual(PRESET_12_STANDARD.badgeEnabled, true, '12-player preset has badge');
assert.strictEqual(DEFAULT_SINGLE_CONFIG.sheriffExplosionRule, 'double', 'single preset explosion rule is double');
assert.strictEqual(DEFAULT_DUAL_CONFIG.sheriffExplosionRule, 'double', 'dual preset explosion rule is double');

useGameStore.getState().startNewGame('single');
assert.strictEqual(useGameStore.getState().badgeEnabled, false, 'new single game (9) starts without badge');
assert.strictEqual(useGameStore.getState().sheriffExplosionRule, 'double', 'new game explosion rule double');

useGameStore.getState().setPlayerCount(12);
assert.strictEqual(useGameStore.getState().badgeEnabled, true, 'raising to 12 auto-enables badge');
useGameStore.getState().setPlayerCount(8);
assert.strictEqual(useGameStore.getState().badgeEnabled, false, 'lowering to 8 auto-disables badge');

useGameStore.getState().setBadgeEnabled(true);
useGameStore.getState().setPlayerCount(12);
useGameStore.getState().setPlayerCount(7);
assert.strictEqual(useGameStore.getState().badgeEnabled, true, 'manual badge choice is kept when player count changes');

useGameStore.getState().applyConfig(PRESET_12_STANDARD);
assert.strictEqual(useGameStore.getState().badgeEnabled, true, 'apply 12 preset → badge');
assert.strictEqual(useGameStore.getState().badgeEnabledManual, false, 'apply config resets manual flag');
useGameStore.getState().applyConfig(DEFAULT_DUAL_CONFIG);
assert.strictEqual(useGameStore.getState().badgeEnabled, false, 'apply dual 9 preset → no badge');

// 舊存檔沒有 badgeEnabled → 當作有警徽
const legacy = mergePersistedGameState({ playerCount: 9 }, { ...useGameStore.getState(), badgeEnabled: false });
assert.strictEqual(legacy.badgeEnabled, true, 'legacy persisted game keeps badge');
const saved = mergePersistedGameState({ badgeEnabled: false, dayUiStep: 3 }, useGameStore.getState());
assert.strictEqual(saved.badgeEnabled, false);
assert.strictEqual(saved.dayUiStep, 3, 'day step survives persistence merge');

// ── 沒有警徽 → 不出現警長步驟 ──
assert.strictEqual(shouldShowSheriffStepForState(1, false, null, 'double', 0, false), true, 'day 1 with badge shows election');
assert.strictEqual(shouldShowSheriffStepForState(1, false, null, 'double', 0, false, false), false, 'day 1 without badge skips election');
assert.strictEqual(shouldShowSheriffStepForState(3, true, 2, 'double', 0, false, false), false, 'sheriff died without badge → no badge step');
assert.strictEqual(shouldShowSheriffStepForState(2, false, null, 'double', 1, false, false), false, 'double-explosion re-election skipped without badge');

// ── 白天步驟自動存檔 ──
useGameStore.getState().setDayUiStep(2);
assert.strictEqual(useGameStore.getState().dayUiStep, 2);
useGameStore.getState().resetGameProgress();
assert.strictEqual(useGameStore.getState().dayUiStep, -1, 'reset clears stored day step');

// ── 定序王子白天暫存狀態也會自動存檔 ──
useGameStore.getState().setDayUiPrince({ extraSpeech: true, skippedThisVote: false, voteRound: 2 });
assert.deepStrictEqual(useGameStore.getState().dayUiPrince, { extraSpeech: true, skippedThisVote: false, voteRound: 2 });
const savedPrince = mergePersistedGameState({ dayUiStep: 3, dayUiPrince: { skippedThisVote: true, voteRound: 2 } }, useGameStore.getState());
assert.deepStrictEqual(savedPrince.dayUiPrince, { extraSpeech: false, skippedThisVote: true, voteRound: 2 }, 'prince state survives merge');
assert.strictEqual(mergePersistedGameState({ playerCount: 9 }, { ...useGameStore.getState(), dayUiPrince: null }).dayUiPrince, null, 'legacy save → no prince state');
useGameStore.getState().resetGameProgress();
assert.strictEqual(useGameStore.getState().dayUiPrince, null, 'reset clears prince state');

// ── 空過確認 ──
const base = { canUseRoleSkill: true, availableActionKeys: [], selectedTargetCounts: {} };
assert.ok(getNightSkipConfirm({ ...base, roleId: 'werewolf', availableActionKeys: ['kill'] }), 'wolf no kill → confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'werewolf', availableActionKeys: ['kill'], selectedTargetCounts: { kill: 1 } }), null, 'wolf killed → no confirm');
assert.ok(getNightSkipConfirm({ ...base, roleId: 'guard', availableActionKeys: ['protect'] }), 'guard no protect → confirm');
assert.ok(getNightSkipConfirm({ ...base, roleId: 'witch', witch: { choice: null, canSave: true, canPoison: true } }), 'witch nothing → confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'witch', witch: { choice: 'save', canSave: true, canPoison: true } }), null, 'witch saved → no confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'witch', witch: { choice: null, canSave: false, canPoison: false } }), null, 'witch no potions → no confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'guard', canUseRoleSkill: false, availableActionKeys: ['protect'] }), null, 'dead/sealed role → no confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'tengu', availableActionKeys: [] }), null, 'tengu cannot kill tonight → no confirm');
assert.ok(getNightSkipConfirm({ ...base, roleId: 'black_market', blackMarket: { canGive: true, giftChosen: false, luckySkill: null } }), 'merchant not giving → confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'black_market', blackMarket: { canGive: true, giftChosen: true, giftTarget: 3, luckySkill: null } }), null, 'merchant gave → no confirm');
assert.ok(getNightSkipConfirm({ ...base, roleId: 'black_market', blackMarket: { canGive: false, giftChosen: false, luckySkill: 'check' } }), 'lucky check skipped → confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'bear_tamer' }), null, 'no-action role → no confirm');
// 占卜師／假面／定序王子
assert.ok(getNightSkipConfirm({ ...base, roleId: 'fortune_teller', availableActionKeys: ['fortunelock'] }), 'fortune teller no lock → confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'fortune_teller', availableActionKeys: ['fortunelock'], selectedTargetCounts: { fortunelock: 1 } }), null, 'fortune teller locked → no confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'fortune_teller', availableActionKeys: [] }), null, 'fortune teller used up → no confirm');
assert.ok(getNightSkipConfirm({ ...base, roleId: 'mask', availableActionKeys: ['maskcheck', 'maskgive'], selectedTargetCounts: { maskcheck: 1 } }).message.includes('給面具'), 'mask no mask → confirm');
assert.ok(getNightSkipConfirm({ ...base, roleId: 'mask', availableActionKeys: ['maskcheck', 'maskgive'], selectedTargetCounts: { maskgive: 1 } }).message.includes('查驗'), 'mask no check → confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'mask', availableActionKeys: ['maskcheck', 'maskgive'], selectedTargetCounts: { maskcheck: 1, maskgive: 1 } }), null, 'mask did both → no confirm');
assert.strictEqual(getNightSkipConfirm({ ...base, roleId: 'mask', availableActionKeys: [] }), null, 'mask night 1 → no confirm');
assert.ok(getSequencePrinceSkipConfirm(4).message.includes('4號'), 'prince skip confirm');

// ── 狀態標記 ──
const actions = [
  { roleId: 'guard', members: [2], protectTarget: 5 },
  { roleId: 'witch', members: [3], poisonTarget: 6 },
];
assert.deepStrictEqual(getGuardedPlayers(actions), [5]);
assert.deepStrictEqual(getPoisonedPlayers(actions), [6]);
const markers = getPlayerStatusMarkers({
  player: 5,
  isDead: false,
  lastNightActions: actions,
  guardedPlayers: [5],
  poisonedPlayers: [6],
  blackMarket: { luckyPlayer: 5, gift: 'gun', failed: false },
  cannotShoot: false,
  lostVote: false,
  idiotFlipped: false,
}).map(m => m.key);
assert.deepStrictEqual(markers, ['guarded', 'lucky']);
const deadMarkers = getPlayerStatusMarkers({
  player: 6,
  isDead: true,
  lastNightActions: actions,
  guardedPlayers: [5],
  poisonedPlayers: [6],
  cannotShoot: true,
  lostVote: false,
  idiotFlipped: false,
}).map(m => m.key);
assert.deepStrictEqual(deadMarkers, ['dead', 'poisoned', 'no_gun']);

console.log('four_features_test: all passed');
