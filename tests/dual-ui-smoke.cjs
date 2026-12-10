// Run against `npx expo start --web --localhost --port 8089`.
// Fixture injection uses Metro's development module registry, never a production debug API.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve('outputs/dual-flow-verification');
fs.mkdirSync(output, { recursive: true });

async function openDay(browser, bloodMoon = false, killTarget = 1) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.DUAL_TEST_URL ?? 'http://localhost:8089', { waitUntil: 'networkidle' });
  await page.getByText('雙身分', { exact: true }).click();
  await page.getByText('雙身分 9 人預設', { exact: true }).click();
  await page.getByText('（18/18，繼續）', { exact: true }).click();
  await page.evaluate(({ bloodMoon, killTarget }) => {
    for (const [, module] of globalThis.__r.getModules()) {
      if (module.publicModule?.exports?.useGameStore) globalThis.__dualTestStore = module.publicModule.exports.useGameStore;
    }
    const store = globalThis.__dualTestStore;
    if (!store) throw new Error('Metro development store was not found');
    const cards = {
      1: { upper: 'hunter', lower: 'seer' }, 2: { upper: bloodMoon ? 'blood_moon' : 'werewolf', lower: 'villager' },
      3: { upper: 'villager', lower: 'werewolf' }, 4: { upper: 'guard', lower: 'villager' },
      5: { upper: 'villager', lower: 'villager' }, 6: { upper: 'villager', lower: 'villager' },
    };
    const counts = {}, members = {};
    for (const [text, pair] of Object.entries(cards)) for (const role of Object.values(pair)) {
      counts[role] = (counts[role] ?? 0) + 1;
      members[role] = [...new Set([...(members[role] ?? []), Number(text)])];
    }
    store.getState().resetGameProgress();
    store.setState({ badgeEnabled:true, gameMode: 'dual', playerCount: 6, selectedRoles: Object.entries(counts).map(([roleId, count]) => ({ roleId, count })),
      playerCardMap: cards, roleMembersMap: members, goldenBabyPlayers: [5], currentNight: 1,
      nightOrder: ['werewolf'], currentStep: 1, nightHistory: [],
      nightActions: [...(bloodMoon ? [{ roleId: 'blood_moon', members: [2], bloodMoonActivated: true }] : []), { roleId: 'werewolf', members: [2], killTarget }],
    });
  }, { bloodMoon, killTarget });
  await page.getByText('🌙 開始夜晚', { exact: true }).click();
  await page.getByText('☀️ 進入白天 →', { exact: true }).click();
  await page.getByText('競選完成，進入公布夜間結果', { exact: true }).waitFor();
  return { page, errors };
}
async function state(page) {
  return page.evaluate(() => {
    const store = globalThis.__dualTestStore.getState();
    return { flow: store.dualFlow, night: store.currentNight, upperDead: store.upperDeadPlayers, dead: store.deadPlayers };
  });
}
(async () => {
  const browser = await chromium.launch({ headless: true, channel: process.env.DUAL_TEST_BROWSER ?? 'chrome' });
  try {
    {
      const { page, errors } = await openDay(browser);
      assert.equal((await state(page)).flow.activeSlots[1], 'upper');
      await page.getByText('競選完成，進入公布夜間結果', { exact: true }).click();
      await page.getByText('公布真結果並執行夜間死亡結算', { exact: true }).click();
      await page.getByText('1號・獵人開槍', { exact: true }).waitFor();
      assert.equal((await state(page)).flow.activeSlots[1], 'upper');
      await page.getByText('不發動／沒有有效目標', { exact: true }).click();
      await page.getByText('夜間連鎖完成，進入身分切換', { exact: true }).click();
      await page.getByText('確認切換：啟用夜間上牌死亡者的下牌', { exact: true }).click();
      assert.equal((await state(page)).flow.activeSlots[1], 'lower');
      await page.getByText('發言完成，進入投票', { exact: true }).click();
      await page.getByLabel('6號 上牌・村民', { exact: true }).first().click();
      await page.getByText('確認放逐並執行死亡結算', { exact: true }).click();
      await page.screenshot({ path: path.join(output, 'normal-before-night-switch.png'), fullPage: true });
      await page.getByText('確認切換：啟用日間上牌死亡者的下牌', { exact: true }).click();
      await page.getByText('開始下一晚技能操作', { exact: true }).click();
      assert.equal((await state(page)).night, 2);
      assert.deepEqual((await state(page)).upperDead.sort(), [1,6]);
      assert.deepEqual(errors, []);
      await page.close();
      console.log('PASS normal day, hunter, explicit switches, vote and next-night commit');
    }
    {
      const { page, errors } = await openDay(browser, true);
      await page.getByText('競選完成，進入公布夜間結果', { exact: true }).click();
      await page.getByText('公布假結果：平安夜，繼續白天', { exact: true }).click();
      await page.getByText('確認切換：啟用夜間上牌死亡者的下牌', { exact: true }).click();
      assert.equal((await state(page)).flow.deaths.length, 0);
      await page.getByText('發言完成，進入投票', { exact: true }).click();
      await page.getByText('流票', { exact: true }).click();
      await page.getByText('公布真結果並執行延後夜間結算', { exact: true }).click();
      await page.getByText('不發動／沒有有效目標', { exact: true }).click();
      await page.getByText('夜間連鎖完成，補做白天身分切換', { exact: true }).click();
      assert.equal((await state(page)).flow.activeSlots[1], 'upper');
      await page.getByText('確認切換：啟用夜間上牌死亡者的下牌', { exact: true }).click();
      assert.equal((await state(page)).flow.activeSlots[1], 'lower');
      await page.screenshot({ path: path.join(output, 'blood-extra-switch.png'), fullPage: true });
      assert.deepEqual(errors, []);
      await page.close();
      console.log('PASS blood moon fake result, deferred settlement and extra day switch');
    }
    {
      const { page, errors } = await openDay(browser, false, 2);
      await page.getByLabel('日間技能',{exact:true}).click();
      await page.getByLabel('2號 上牌・狼人', { exact: true }).last().click();
      await page.getByText('確認自爆', { exact: true }).click();
      await page.getByText('公布真結果並執行夜間死亡結算', { exact: true }).click();
      const flow = (await state(page)).flow;
      assert.equal(flow.deaths.length, 1);
      assert.equal(flow.deaths[0].timing, 'day');
      assert.equal(flow.activeSlots[2], 'upper');
      assert.deepEqual(errors, []);
      await page.close();
      console.log('PASS day death suppresses pending death of the same night card');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
