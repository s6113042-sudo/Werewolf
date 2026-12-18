// Development-only fixture; no production role enables this stage yet.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://localhost:8089', { waitUntil: 'networkidle' });
    await page.getByText('雙身分', { exact: true }).click();
    await page.getByText('雙身分 9 人預設', { exact: true }).click();
    await page.getByText('（18/18，繼續）', { exact: true }).click();
    await page.evaluate(() => {
      let roles;
      for (const [, module] of globalThis.__r.getModules()) {
        const exports = module.publicModule?.exports;
        if (exports?.useGameStore) globalThis.__identityStore = exports.useGameStore;
        if (exports?.ROLES) roles = exports.ROLES;
      }
      roles.find(role => role.id === 'seer').identityConfirmations = [{
        id: 'ui_fixture', title: '測試提前確認', schedule: { maxTimes: 1 },
        steps: [{ id: 'wake', kind: 'role_positions', prompt: '確認身分', categories: ['god', 'wolf'] }],
      }];
      const store = globalThis.__identityStore;
      store.getState().resetGameProgress();
      store.setState({ gameMode: 'dual', playerCount: 6, currentNight: 1, currentStep: 0,
        selectedRoles: [{ roleId: 'seer', count: 1 }, { roleId: 'werewolf', count: 1 }, { roleId: 'guard', count: 1 }, { roleId: 'villager', count: 9 }],
        nightOrder: ['seer'], playerCardMap: {}, roleMembersMap: {}, nightActions: [], nightHistory: [] });
    });
    await page.getByText('🌙 開始夜晚', { exact: true }).click();
    await page.getByText('特殊確認身分階段', { exact: true }).waitFor();
    for (const [role, player, last] of [['預言家', 1, false], ['狼人', 2, false], ['守衛', 3, true]]) {
      await page.getByLabel(`確認${role} ${player}號`, { exact: true }).click();
      await page.getByText(last ? '確認完成，繼續夜晚流程' : '確認身分，下一項', { exact: true }).click();
    }
    await page.getByText('特殊確認身分階段', { exact: true }).waitFor({ state: 'hidden' });
    const result = await page.evaluate(() => {
      const state = globalThis.__identityStore.getState();
      return { history: state.identityConfirmationHistory.length, actions: state.nightActions, cards: state.playerCardMap };
    });
    assert.equal(result.history, 1);
    assert.deepEqual(result.actions, []);
    assert.equal(result.cards[1].upper, 'seer');
    assert.equal(result.cards[2].upper, 'werewolf');
    assert.equal(result.cards[3].upper, 'guard');
    await page.evaluate(() => globalThis.__identityStore.getState().rewindNightStep(0));
    await page.getByText('特殊確認身分階段', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS special identity stage, independent confirmations, no skill actions and rewind');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
