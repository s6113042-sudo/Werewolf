const assert = require('assert');
const fs = require('fs');
const Module = require('module');
const ts = require('typescript');

Module._extensions['.ts'] = (mod, filename) => {
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText, filename);
};

const {
  GAME_STATE_STORAGE_KEY,
  GAME_PERSISTENCE_VERSION,
  PRESET_12_STANDARD,
  useGameStore,
} = require('../src/store/gameStore.ts');
const { gamePersistStorage } = require('../src/store/persistStorage.ts');
const {
  GAME_HISTORY_STORAGE_KEY,
  GAME_HISTORY_VERSION,
  MAX_GAME_HISTORY_RECORDS,
  appendHistoryRecord,
  archiveCurrentGame,
  buildGameHistoryRecord,
  clearGameHistory,
  countPlayedNights,
  deleteGameHistoryRecord,
  formatGameHistoryRecord,
  loadGameHistory,
  parseGameHistoryPayload,
  removeHistoryRecord,
  saveGameHistoryRecord,
} = require('../src/store/gameHistory.ts');

assert.notStrictEqual(GAME_HISTORY_STORAGE_KEY, GAME_STATE_STORAGE_KEY);
assert.strictEqual(GAME_HISTORY_VERSION, 1);

function source(overrides = {}) {
  return {
    gameMode: 'single',
    playerCount: 9,
    configName: '單身分預設',
    sheriffExplosionRule: 'none',
    currentNight: 1,
    currentStep: 0,
    nightActions: [],
    nightHistory: [],
    roleMembersMap: {},
    playerCardMap: {},
    upperDeadPlayers: [],
    cupidLovers: null,
    slaveTraderSlaves: [],
    fireWolfBurnRecords: [],
    winResult: null,
    gameLog: [],
    deathRecords: [],
    ...overrides,
  };
}

function minimalRecord(id, overrides = {}) {
  return buildGameHistoryRecord(source({
    winResult: { winner: 'village', reason: '屠邊' },
  }), {
    outcome: 'win',
    id,
    savedAt: '2026-01-02T03:04:00.000Z',
    ...overrides,
  });
}

assert.strictEqual(countPlayedNights(source({
  nightHistory: [
    { nightNumber: 1, actions: [], summary: [] },
    { nightNumber: 2, actions: [], summary: [] },
  ],
  currentNight: 2,
})), 2, 'a finished day counts the nights already stored');

assert.strictEqual(countPlayedNights(source({
  nightHistory: [{ nightNumber: 1, actions: [], summary: [] }],
  nightActions: [{ roleId: 'werewolf', members: [1], killTarget: 2 }],
  currentNight: 2,
})), 2, 'an in-progress night counts even before it is stored');

assert.strictEqual(countPlayedNights(source()), 0, 'a game that has not entered a night counts as zero');
assert.strictEqual(countPlayedNights(source({ currentStep: 2 })), 1, 'a started night with no stored record still counts');

const dual = buildGameHistoryRecord(source({
  gameMode: 'dual',
  playerCount: 2,
  configName: '雙身分 9 人預設',
  currentNight: 2,
  nightHistory: [{ nightNumber: 2, actions: [], summary: [] }],
  playerCardMap: {
    1: { upper: 'seer', lower: 'werewolf' },
    2: { upper: 'villager', lower: 'witch' },
  },
  winResult: { winner: 'village', reason: '屠邊' },
}), { outcome: 'win', id: 'dual-1', savedAt: '2026-06-01T00:00:00.000Z' });

assert.strictEqual(dual.mode, 'dual');
assert.strictEqual(dual.configName, '雙身分 9 人預設');
assert.strictEqual(dual.playerCount, 2);
assert.strictEqual(dual.nightCount, 2);
assert.strictEqual(dual.winner, 'village');
assert.deepStrictEqual(dual.seats, [
  { player: 1, roleId: null, upperRoleId: 'seer', lowerRoleId: 'werewolf' },
  { player: 2, roleId: null, upperRoleId: 'villager', lowerRoleId: 'witch' },
]);
const dualText = formatGameHistoryRecord(dual);
assert.ok(dualText.includes('上：🔮 預言家'), 'dual export names the upper card');
assert.ok(dualText.includes('下：🐺 狼人'), 'dual export names the lower card');
assert.ok(dualText.includes('好人勝利：屠邊'));
assert.ok(dualText.includes('雙身分'));

const single = buildGameHistoryRecord(source({
  playerCount: 5,
  roleMembersMap: { witch: [3], werewolf: [1] },
  gameLog: [{ id: 1, night: 1, phase: '夜晚結算', text: '平安夜' }],
  nightHistory: [{
    nightNumber: 1,
    actions: [{ roleId: 'werewolf', members: [1], killTarget: 5 }],
    summary: [],
  }],
}), {
  outcome: 'win',
  winner: 'wolf',
  winReason: '屠城',
  id: 'single-1',
  savedAt: '2026-06-01T00:00:00.000Z',
});
assert.strictEqual(single.seats[2].roleId, 'witch', 'single seats fall back to the role member map');
assert.deepStrictEqual(
  single.deathRecords.filter(record => record.player === 5),
  [{ night: 1, timing: 'night', player: 5, cause: '狼刀' }],
  'a winning night that was not committed still keeps the death cause',
);
assert.ok(single.gameLog.some(entry => entry.text === '5號死亡（死因：狼刀）'));
assert.ok(single.gameLog.some(entry => entry.text === '狼人勝利：屠城'));
assert.ok(single.gameLog.some(entry => entry.text === '平安夜'), 'existing log lines stay on the record');

const alreadyRecorded = buildGameHistoryRecord(source({
  deathRecords: [{ night: 1, timing: 'day', player: 4, cause: '投票放逐' }],
  nightHistory: [{
    nightNumber: 1,
    actions: [{ roleId: 'werewolf', members: [1], killTarget: 6 }],
    summary: [],
  }],
}), { outcome: 'win', winner: 'wolf', winReason: '屠邊', id: 'kept' });
assert.deepStrictEqual(alreadyRecorded.deathRecords, [
  { night: 1, timing: 'day', player: 4, cause: '投票放逐' },
], 'nights that already have death records are not recomputed');

const overridden = buildGameHistoryRecord(source({
  nightHistory: [{
    nightNumber: 1,
    actions: [{ roleId: 'werewolf', members: [1], killTarget: 5 }],
    summary: [],
  }],
}), {
  outcome: 'win',
  winner: 'village',
  winReason: '屠邊',
  id: 'extra',
  extraDeathRecords: [{ night: 1, timing: 'night', player: 5, cause: '女巫毒藥' }],
});
assert.deepStrictEqual(overridden.deathRecords, [
  { night: 1, timing: 'night', player: 5, cause: '女巫毒藥' },
]);

const abandoned = buildGameHistoryRecord(source({
  winResult: { winner: 'wolf', reason: '不該被記' },
  playerCount: 1,
  roleMembersMap: { villager: [1] },
}), { outcome: 'abandoned', id: 'left' });
assert.strictEqual(abandoned.outcome, 'abandoned');
assert.strictEqual(abandoned.winner, null);
assert.strictEqual(abandoned.winReason, null);
assert.ok(formatGameHistoryRecord(abandoned).includes('未完成'));
assert.ok(!formatGameHistoryRecord(abandoned).includes('不該被記'));

let capped = [];
for (let index = 0; index < 5; index += 1) {
  capped = appendHistoryRecord(capped, minimalRecord(`n-${index}`), 3);
}
assert.deepStrictEqual(capped.map(record => record.id), ['n-4', 'n-3', 'n-2']);
assert.deepStrictEqual(
  removeHistoryRecord(capped, 'n-3').map(record => record.id),
  ['n-4', 'n-2'],
);

assert.deepStrictEqual(parseGameHistoryPayload('not-json'), []);
assert.deepStrictEqual(parseGameHistoryPayload(''), []);
assert.deepStrictEqual(parseGameHistoryPayload(null), []);
const legacy = parseGameHistoryPayload([
  { id: 'legacy', mode: 'dual', winner: 'wolf', winReason: '屠城', configName: '舊陣列', playerCount: 8, nightCount: 1 },
  { id: 'bad' },
]);
assert.strictEqual(legacy.length, 1);
assert.strictEqual(legacy[0].outcome, 'win');
assert.strictEqual(legacy[0].configName, '舊陣列');
assert.strictEqual(legacy[0].mode, 'dual');
assert.strictEqual(legacy[0].sheriffExplosionRule, 'none', 'records saved before the sheriff field still load');
assert.deepStrictEqual(legacy[0].ruleOptions, useGameStore.getState().ruleOptions, 'records saved before ruleOptions normalize to defaults');

const future = parseGameHistoryPayload(JSON.stringify({
  version: 7,
  extra: { keep: false },
  records: [
    {
      id: 'future-1',
      mode: 'single',
      savedAt: '2024-05-06T07:08:00.000Z',
      configName: '未來版',
      playerCount: 6,
      sheriffExplosionRule: 'double',
      winner: 'village',
      winReason: '屠邊',
      nightCount: 3,
      seats: [{ player: 2, roleId: 'seer', unexpected: true }],
      gameLog: [{ text: '平安', extra: 1 }, { phase: '跳過' }],
      deathRecords: [{ player: 2, cause: '狼刀', night: 1, timing: 'night', extra: true }],
      brandNewField: 'ignored',
    },
  ],
}));
assert.strictEqual(future.length, 1);
assert.strictEqual(future[0].configName, '未來版');
assert.strictEqual(future[0].sheriffExplosionRule, 'double');
assert.strictEqual(future[0].winner, 'village');
assert.strictEqual(future[0].seats[0].roleId, 'seer');
assert.strictEqual(future[0].gameLog[0].text, '平安');
assert.strictEqual(future[0].deathRecords[0].cause, '狼刀');
assert.strictEqual(future[0].brandNewField, undefined);

async function run() {
  await useGameStore.persist.rehydrate();
  await clearGameHistory();

  const marker = buildGameHistoryRecord(source({
    configName: '分離測試',
    playerCount: 4,
    roleMembersMap: { seer: [1] },
  }), { outcome: 'abandoned', id: 'history-marker-id', savedAt: '2026-02-03T04:05:00.000Z' });
  await saveGameHistoryRecord(marker);
  useGameStore.setState({ configName: 'live-only-config' });
  const gameRaw = await gamePersistStorage.getItem(GAME_STATE_STORAGE_KEY);
  const historyRaw = await gamePersistStorage.getItem(GAME_HISTORY_STORAGE_KEY);
  assert.ok(historyRaw && historyRaw.includes('history-marker-id'));
  assert.ok(gameRaw && gameRaw.includes('live-only-config'));
  assert.ok(!gameRaw.includes('history-marker-id'), 'history records must not be written into the live game state');

  await clearGameHistory();
  for (let index = 0; index < MAX_GAME_HISTORY_RECORDS + 2; index += 1) {
    await saveGameHistoryRecord(minimalRecord(`cap-${index}`));
  }
  const stored = await loadGameHistory();
  assert.strictEqual(stored.length, MAX_GAME_HISTORY_RECORDS);
  assert.strictEqual(stored[0].id, `cap-${MAX_GAME_HISTORY_RECORDS + 1}`);
  assert.strictEqual(stored.at(-1).id, 'cap-2');

  const afterDelete = await deleteGameHistoryRecord(stored[0].id);
  assert.strictEqual(afterDelete.length, MAX_GAME_HISTORY_RECORDS - 1);
  assert.ok(!afterDelete.some(record => record.id === stored[0].id));
  assert.ok(afterDelete.some(record => record.id === 'cap-2'));

  await gamePersistStorage.setItem(GAME_HISTORY_STORAGE_KEY, '{broken');
  assert.deepStrictEqual(await loadGameHistory(), []);
  await saveGameHistoryRecord(minimalRecord('recovered'));
  assert.deepStrictEqual((await loadGameHistory()).map(record => record.id), ['recovered']);

  useGameStore.getState().startNewGame('dual');
  useGameStore.setState({
    historyRecordId: null,
    playerCount: 2,
    configName: '雙身分測試',
    playerCardMap: {
      1: { upper: 'seer', lower: 'werewolf' },
      2: { upper: 'villager', lower: 'witch' },
    },
    nightHistory: [{
      nightNumber: 1,
      actions: [{ roleId: 'werewolf', members: [1], killTarget: 2 }],
      summary: [],
    }],
    gameLog: [{ id: 1, night: 1, phase: '夜晚結算', text: '測試日誌' }],
    winResult: null,
  });
  const saved = await archiveCurrentGame({ outcome: 'win', winner: 'wolf', winReason: '屠邊' });
  assert.ok(saved);
  assert.strictEqual(saved.winner, 'wolf');
  assert.strictEqual(saved.seats[0].upperRoleId, 'seer');
  assert.strictEqual(saved.seats[0].lowerRoleId, 'werewolf');
  assert.strictEqual(saved.deathRecords[0].player, 2);
  assert.strictEqual(saved.deathRecords[0].cause, '狼刀');
  assert.strictEqual(useGameStore.getState().historyRecordId, saved.id);
  assert.strictEqual(useGameStore.getState().winResult.winner, 'wolf');
  assert.strictEqual(await archiveCurrentGame({ outcome: 'win', winner: 'wolf', winReason: '屠邊' }), null);

  const idsBeforeReset = (await loadGameHistory()).map(record => record.id);
  useGameStore.getState().startNewGame('single');
  assert.deepStrictEqual((await loadGameHistory()).map(record => record.id), idsBeforeReset, 'starting a new game must keep history');
  assert.strictEqual(useGameStore.getState().historyRecordId, null);
  useGameStore.getState().resetGameProgress();
  assert.deepStrictEqual((await loadGameHistory()).map(record => record.id), idsBeforeReset, 'resetting the live game must keep history');

  useGameStore.setState({ historyRecordId: null, winResult: { winner: 'village', reason: '先有勝負' } });
  const left = await archiveCurrentGame({ outcome: 'abandoned' });
  assert.ok(left);
  assert.strictEqual(left.outcome, 'abandoned');
  assert.strictEqual(left.winner, null);
  assert.strictEqual(useGameStore.getState().winResult.winner, 'village', 'an abandoned save must not invent a winner');

  useGameStore.getState().startNewGame('single');
  useGameStore.getState().applyConfig(PRESET_12_STANDARD);
  assert.strictEqual(useGameStore.getState().sheriffExplosionRule, 'double');
  assert.strictEqual(useGameStore.getState().configName, '12 人預女獵白');
  useGameStore.setState({
    historyRecordId: null,
    roleMembersMap: {
      werewolf: [1, 2, 3, 4],
      seer: [5],
      witch: [6],
      hunter: [7],
      idiot: [8],
      villager: [9, 10, 11, 12],
    },
  });
  const presetSaved = await archiveCurrentGame({ outcome: 'win', winner: 'village', winReason: '屠邊' });
  assert.ok(presetSaved);
  assert.strictEqual(presetSaved.configName, PRESET_12_STANDARD.name);
  assert.strictEqual(presetSaved.playerCount, 12);
  assert.strictEqual(presetSaved.mode, 'single');
  assert.strictEqual(presetSaved.sheriffExplosionRule, 'double');
  assert.strictEqual(presetSaved.seats[4].roleId, 'seer');
  assert.ok(formatGameHistoryRecord(presetSaved).includes('警徽：雙爆吞警徽'));
  const reloadedPreset = (await loadGameHistory()).find(record => record.id === presetSaved.id);
  assert.ok(reloadedPreset);
  assert.strictEqual(reloadedPreset.sheriffExplosionRule, 'double');

  useGameStore.setState({ playerCount: 11, gameMode: 'dual' });
  const historyBeforeMigration = await loadGameHistory();
  await gamePersistStorage.setItem(GAME_STATE_STORAGE_KEY, JSON.stringify({
    state: { currentNight: 4, configName: '舊局配置' },
    version: 0,
  }));
  await useGameStore.persist.rehydrate();
  assert.strictEqual(useGameStore.getState().currentNight, 4, 'older persisted versions must keep the in-progress night');
  assert.strictEqual(useGameStore.getState().configName, '舊局配置');
  assert.strictEqual(useGameStore.getState().playerCount, 11, 'fields missing from an older save must stay on the current game');
  assert.strictEqual(useGameStore.getState().gameMode, 'dual');
  assert.strictEqual(typeof useGameStore.getState().endDay, 'function');
  assert.notStrictEqual(GAME_PERSISTENCE_VERSION, 0);
  assert.deepStrictEqual(await loadGameHistory(), historyBeforeMigration, 'migrating the live game must not touch history');

  await clearGameHistory();
  assert.deepStrictEqual(await loadGameHistory(), []);

  console.log('game history tests passed');
}

run().catch(error => {
  console.error(error);
  process.exit(1);
});
