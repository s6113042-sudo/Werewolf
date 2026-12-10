const { chromium } = require('playwright');
const assert = require('node:assert/strict');
async function storeOn(page) {
  await page.evaluate(() => { for (const [,m] of globalThis.__r.getModules()) if (m.publicModule?.exports?.useGameStore) globalThis.__testStore=m.publicModule.exports.useGameStore; });
}
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'chrome'});
  try {
    for(const name of ['吸血鬼太陽騎士','愧疚小丑','漁人漁夫']) {
      const page=await browser.newPage({viewport:{width:390,height:844}}), errors=[];
      page.on('pageerror',e=>errors.push(e.stack));
      await page.goto('http://localhost:8089',{waitUntil:'networkidle'});
      await page.getByText('單身分',{exact:true}).click();
      await page.getByText(name,{exact:true}).first().click();
      await page.getByText('（12/12，繼續）',{exact:true}).click();
      await storeOn(page);
      // Check configured role definitions through normal setup before registering a known physical deal.
      await page.evaluate(()=>{
        const s=globalThis.__testStore.getState(), members={},cards={};let p=1;
        for(const entry of s.selectedRoles) for(let i=0;i<entry.count;i++,p++) { (members[entry.roleId]??=[]).push(p);cards[p]={upper:entry.roleId}; }
        globalThis.__testStore.setState({roleMembersMap:members,playerCardMap:cards});
      });
      await page.getByText('🌙 開始夜晚',{exact:true}).click();
      // Acknowledge all configured prechecks without invoking any skill.
      for(let i=0;i<15 && await page.getByText('特殊確認身分階段',{exact:true}).count();i++) {
        const next=page.getByText('確認身分，下一項',{exact:true});
        if(await next.count()) await next.click(); else await page.getByText('確認完成，繼續夜晚流程',{exact:true}).click();
      }
      if(name==='吸血鬼太陽騎士') {
        await page.getByLabel('完成此步，繼續',{exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>globalThis.__testStore.getState().nightActions.length),0);
      }
      // Drive the new role host screen through a real target and persist the action.
      await page.evaluate((name)=>{
        const s=globalThis.__testStore.getState();
        const id=name==='吸血鬼太陽騎士'?'sun_knight':name==='愧疚小丑'?'clown':'fisher_heavy';
        const step=s.nightOrder.indexOf(id);globalThis.__testStore.setState({currentStep:step,nightActions:s.nightOrder.slice(0,step).map(roleId=>({roleId,members:[]}))});
      },name);
      const skill=name==='吸血鬼太陽騎士'?'照耀':name==='愧疚小丑'?'馬戲團':'漁人半刀';
      await page.getByLabel(skill,{exact:true}).click();
      await page.getByLabel('12號',{exact:true}).click();
      await page.getByLabel('完成此步，繼續',{exact:true}).click();
      const action=await page.evaluate(()=>globalThis.__testStore.getState().nightActions.filter(Boolean).at(-1));
      assert.ok(action.sunTarget===12 || action.circusTargets?.includes(12) || action.fisherTarget===12);
      await page.evaluate(()=>{
        const s=globalThis.__testStore.getState();
        const actions=s.nightOrder.map((roleId,i)=>s.nightActions[i]??({roleId,members:[]}));
        globalThis.__testStore.setState({nightActions:actions,currentStep:s.nightOrder.length});
      });
      await page.getByText('☀️ 進入白天 →',{exact:true}).click();
      await page.getByText('競選完成，進入公布夜間結果',{exact:true}).click();
      await page.getByText('公布真結果並執行夜間死亡結算',{exact:true}).click();
      await page.getByText('夜間結果確認，進入發言',{exact:true}).click();
      await page.getByText('發言完成，進入投票',{exact:true}).click();
      await page.getByLabel(/11號/).first().click();
      if(name==='吸血鬼太陽騎士') {
        await page.getByText('公布票型，確認劊子手是否發動',{exact:true}).click();
        await page.getByText('劊子手不發動',{exact:true}).click();
      }
      await page.getByText('確認放逐並執行死亡結算',{exact:true}).click();
      await page.getByText('開始下一晚技能操作',{exact:true}).click();
      assert.equal(await page.evaluate(()=>globalThis.__testStore.getState().currentNight),2);
      assert.ok((await page.evaluate(()=>globalThis.__testStore.getState().deadPlayers)).includes(11));
      assert.deepEqual(await page.evaluate(()=>globalThis.__testStore.getState().upperDeadPlayers),[]);
      assert.deepEqual(errors,[]);
      await page.close();console.log('PASS preset, confirmation and skill UI: '+name);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
