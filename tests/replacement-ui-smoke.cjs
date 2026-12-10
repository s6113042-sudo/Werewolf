const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}}), errors=[];
    page.on('pageerror',e=>errors.push(e.stack));
    await page.goto('http://localhost:8089',{waitUntil:'networkidle'});
    await page.getByText('雙身分',{exact:true}).click();await page.getByText('雙身分 9 人預設',{exact:true}).click();await page.getByText('（18/18，繼續）',{exact:true}).click();
    await page.evaluate(()=>{
      for(const [,m] of globalThis.__r.getModules()) if(m.publicModule?.exports?.useGameStore)globalThis.__store=m.publicModule.exports.useGameStore;
      globalThis.__store.getState().resetGameProgress();
      globalThis.__store.setState({gameMode:'dual',playerCount:4,currentNight:1,currentStep:0,nightOrder:['nurarihyon_seer','nurarihyon_witch'],
        selectedRoles:[{roleId:'nurarihyon_seer',count:1},{roleId:'nurarihyon_witch',count:1},{roleId:'werewolf',count:1},{roleId:'villager',count:5}],
        roleMembersMap:{nurarihyon_seer:[1],nurarihyon_witch:[2],werewolf:[3],villager:[1,2,3,4]},
        playerCardMap:{1:{upper:'nurarihyon_seer',lower:'villager'},2:{upper:'nurarihyon_witch',lower:'villager'},3:{upper:'werewolf',lower:'villager'},4:{upper:'villager',lower:'villager'}},
      });
    });
    await page.getByText('🌙 開始夜晚',{exact:true}).click();
    await page.getByText('特殊確認身分階段',{exact:true}).waitFor();
    await page.getByText('確認身分，下一項',{exact:true}).click();await page.getByText('確認完成，繼續夜晚流程',{exact:true}).click();
    await page.getByLabel('查驗',{exact:true}).click();await page.getByLabel('3號',{exact:true}).click();
    await page.getByText('查驗結果：狼人',{exact:true}).waitFor();await page.getByLabel('完成此步，繼續',{exact:true}).click();
    await page.getByLabel('毒藥',{exact:true}).click();await page.getByLabel('4號',{exact:true}).click();await page.getByLabel('完成此步，繼續',{exact:true}).click();
    const actions=await page.evaluate(()=>globalThis.__store.getState().nightActions);
    assert.equal(actions[0].sourceRoleId,'nurarihyon_seer');assert.equal(actions[0].checkResult,'wolf');assert.equal(actions[1].sourceRoleId,'nurarihyon_witch');assert.equal(actions[1].poisonTarget,4);
    assert.deepEqual(errors,[]);console.log('PASS replacement shared confirmation, seer report and witch input in dual mode');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
