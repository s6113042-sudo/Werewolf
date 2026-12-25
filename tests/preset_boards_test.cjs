require('./load-typescript.cjs');
const fs = require('fs');
const path = require('path');
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { SINGLE_BOARDS } = require('../src/data/boards.ts');
const { configurationError } = require('../src/game/newRoles.ts');
const {
  useGameStore,
  defaultBadgeEnabledForPlayerCount,
} = require('../src/store/gameStore.ts');

const roleMap = (config) =>
  Object.fromEntries(config.selectedRoles.map((entry) => [entry.roleId, entry.count]));

const roleSum = (config) =>
  config.selectedRoles.reduce((sum, entry) => sum + entry.count, 0);

beforeEach(() => {
  useGameStore.getState().resetGameProgress();
});

test('SINGLE_BOARDS has 5 presets in the expected order', () => {
  assert.equal(SINGLE_BOARDS.length, 5);
  assert.deepEqual(
    SINGLE_BOARDS.map((b) => b.name),
    ['大灰狼占卜師', '狼兄狼弟', '吸血鬼太陽騎士', '愧疚小丑', '漁人漁夫'],
  );
});

test('大灰狼占卜師 preset configuration and applyConfig state', () => {
  const board = SINGLE_BOARDS[0];
  assert.equal(board.name, '大灰狼占卜師');
  assert.equal(board.mode, 'single');
  assert.equal(board.playerCount, 12);
  assert.equal(roleSum(board), 12);
  assert.deepEqual(roleMap(board), {
    werewolf: 3,
    big_gray_wolf: 1,
    seer: 1,
    witch: 1,
    hunter: 1,
    fortune_teller: 1,
    villager: 4,
  });
  assert.equal(board.singleWinRule, 'edge');
  assert.equal(board.sheriffExplosionRule, 'double');
  assert.equal(board.badgeEnabled, true);
  assert.equal(configurationError(board.selectedRoles, board.playerCount, 'single'), null);

  useGameStore.getState().applyConfig(board);
  const state = useGameStore.getState();
  assert.equal(state.gameMode, 'single');
  assert.equal(state.playerCount, 12);
  assert.equal(state.singleWinRule, 'edge');
  assert.equal(state.sheriffExplosionRule, 'double');
  assert.equal(state.badgeEnabled, true);
  assert.equal(state.configName, '大灰狼占卜師');
  assert.deepEqual(
    Object.fromEntries(state.selectedRoles.map((entry) => [entry.roleId, entry.count])),
    roleMap(board),
  );
});

test('狼兄狼弟 preset configuration and applyConfig state', () => {
  const board = SINGLE_BOARDS[1];
  assert.equal(board.name, '狼兄狼弟');
  assert.equal(board.mode, 'single');
  assert.equal(board.playerCount, 12);
  assert.equal(roleSum(board), 12);
  assert.deepEqual(roleMap(board), {
    werewolf: 2,
    wolf_elder: 1,
    wolf_younger: 1,
    seer: 1,
    witch: 1,
    black_market: 1,
    hunter: 1,
    villager: 4,
  });
  assert.equal(board.singleWinRule, 'edge');
  assert.equal(board.sheriffExplosionRule, 'none');
  assert.equal(board.badgeEnabled, undefined);
  assert.equal(defaultBadgeEnabledForPlayerCount(board.playerCount), true);
  assert.equal(configurationError(board.selectedRoles, board.playerCount, 'single'), null);

  useGameStore.getState().applyConfig(board);
  const state = useGameStore.getState();
  assert.equal(state.gameMode, 'single');
  assert.equal(state.playerCount, 12);
  assert.equal(state.singleWinRule, 'edge');
  assert.equal(state.sheriffExplosionRule, 'none');
  assert.equal(state.badgeEnabled, true);
  assert.equal(state.configName, '狼兄狼弟');
  assert.deepEqual(
    Object.fromEntries(state.selectedRoles.map((entry) => [entry.roleId, entry.count])),
    roleMap(board),
  );
});

test('ConfigScreen.tsx renders SINGLE_BOARDS only in single mode without PRESET_12_BIG_GRAY_WOLF', () => {
  const configScreenSource = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'screens', 'ConfigScreen.tsx'),
    'utf8',
  );
  assert.equal(configScreenSource.includes('PRESET_12_BIG_GRAY_WOLF'), false);
  assert.equal(
    configScreenSource.includes("gameMode === 'single' && SINGLE_BOARDS.map("),
    true,
  );
});
