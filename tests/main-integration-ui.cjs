const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out='outputs/interface-consistency';fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
    page.on('pageerror',e=>errors.push(e.stack));
    await page.goto('http://localhost:8089',{waitUntil:'networkidle',timeout:60000});
    await page.getByText('單身分',{exact:true}).click();await page.getByText('愧疚小丑',{exact:true}).first().click();await page.getByText('（12/12，繼續）',{exact:true}).click();

    await page.evaluate(()=>{for(const [,m] of globalThis.__r.getModules())if(m.publicModule?.exports?.useGameStore)globalThis.__interfaceStore=m.publicModule.exports.useGameStore;});
    await page.getByText('🌙 開始夜晚',{exact:true}).click();
    for(const [id,skill,targets,field] of [
      ['trickster','交換號碼（選2人）',[2,3],'tricksterSwap'],
      ['medium','查驗具體身分',[2],'mediumCheckTarget'],
      ['mech_wolf','學習身分',[2],'mechWolfLearnTarget'],
      ['big_gray_wolf','追刀',[2],'bigGrayWolfKillTarget'],
      ['gargoyle','查驗具體身分',[2],'gargoyleCheckTarget'],
      ['nurarihyon_medium','查驗具體身分',[2],'mediumCheckTarget'],
    ]) {
      await page.evaluate(id=>{const st=globalThis.__interfaceStore;const s=st.getState();const cards={1:{upper:id},2:{upper:'seer'},3:{upper:'villager'}};for(let p=4;p<=12;p++)cards[p]={upper:'villager'};st.setState({currentStep:0,currentNight:2,nightOrder:[id],selectedRoles:[{roleId:id,count:1},{roleId:'seer',count:1},{roleId:'villager',count:10}],playerCardMap:cards,roleMembersMap:{[id]:[1],seer:[2],villager:[3,4,5,6,7,8,9,10,11,12]},nightActions:[],nightHistory:[],deadPlayers:[],upperDeadPlayers:[],nightStepSnapshots:{},winResult:null,ruleOptions:{...s.ruleOptions,gargoyleMode:'official'}});},id);
      await page.getByTestId('night-player-grid').waitFor();
      if(id.startsWith('nurarihyon_'))for(let n=0;n<8;n++){const next=page.getByText(/^(確認身分，下一項|確認完成，繼續夜晚流程)$/);if(!await next.count())break;await next.click();}
      const button=page.getByText(skill,{exact:true}).last();await button.waitFor();
      if(id.startsWith('nurarihyon_'))await button.click();
      if(!await page.getByText('↑ 點選'+skill+'目標',{exact:true}).count()){};
      // A new step can select its first available control automatically.
      for(const p of targets)await page.getByTestId('player-'+p).click();
      await page.getByText('完成 → 結束夜晚',{exact:true}).click();
      const action=await page.evaluate(()=>globalThis.__interfaceStore.getState().nightActions[0]);
      assert.deepEqual(action?.[field],targets.length>1?targets:targets[0],id+' skill must submit');
      console.log('PASS integrated native skill: '+id);
    }

    await page.evaluate(()=>{const st=globalThis.__interfaceStore;const s=st.getState();st.setState({currentStep:0,currentNight:2,nightOrder:['black_market'],selectedRoles:[{roleId:'black_market',count:1},{roleId:'seer',count:1},{roleId:'villager',count:10}],roleMembersMap:{black_market:[1],seer:[2]},playerCardMap:{1:{upper:'black_market'},2:{upper:'seer'}},nightActions:[],nightHistory:[],deadPlayers:[],upperDeadPlayers:[],nightStepSnapshots:{},winResult:null});});
    await page.getByText('🔍 查驗',{exact:true}).click();await page.getByTestId('player-2').click();
    await page.getByText('完成 → 結束夜晚',{exact:true}).click();
    assert.equal(await page.evaluate(()=>globalThis.__interfaceStore.getState().nightActions[0]?.blackMarketTarget),2);
    console.log('PASS integrated black market gift selection');

    await page.evaluate(()=>{const st=globalThis.__interfaceStore;st.setState({currentStep:0,currentNight:2,nightOrder:['nurarihyon_black_market'],selectedRoles:[{roleId:'nurarihyon_black_market',count:1},{roleId:'seer',count:1},{roleId:'villager',count:10}],roleMembersMap:{nurarihyon_black_market:[1],seer:[2]},playerCardMap:{1:{upper:'nurarihyon_black_market'},2:{upper:'seer'}},nightActions:[],nightHistory:[],deadPlayers:[],upperDeadPlayers:[],nightStepSnapshots:{},winResult:null});});
    for(let n=0;n<8;n++){const next=page.getByText(/^(確認身分，下一項|確認完成，繼續夜晚流程)$/);if(!await next.count())break;await next.click();}
    await page.getByLabel('送查驗',{exact:true}).click();await page.getByTestId('player-2').click();
    await page.getByLabel('完成此步，繼續',{exact:true}).click();
    assert.equal(await page.evaluate(()=>globalThis.__interfaceStore.getState().nightActions[0]?.blackMarketTarget),2);
    assert.equal(await page.evaluate(()=>globalThis.__interfaceStore.getState().nightActions[0]?.blackMarketGift),'check');
    console.log('PASS replaced black market gift selection');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
