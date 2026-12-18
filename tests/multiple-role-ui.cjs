const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,channel:'chrome'});try{
 for(const role of ['wolf_younger','mask']){
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:8089',{waitUntil:'networkidle',timeout:60000});
 await page.getByText('單身分',{exact:true}).click();await page.getByText('愧疚小丑',{exact:true}).first().click();await page.getByText('（12/12，繼續）',{exact:true}).click();
 await page.evaluate(()=>{for(const [,m]of globalThis.__r.getModules())if(m.publicModule?.exports?.useGameStore)globalThis.__multiStore=m.publicModule.exports.useGameStore;});
 await page.getByText('🌙 開始夜晚',{exact:true}).click();
  await page.evaluate(role=>{const st=globalThis.__multiStore,s=st.getState(),cards={},members={};for(let p=1;p<=12;p++){const id=[7,8].includes(p)?role:p===1||p===2?(role==='wolf_younger'?'wolf_elder':'werewolf'):'villager';cards[p]={upper:id};(members[id]??=[]).push(p);}st.setState({gameMode:'single',playerCount:12,currentNight:2,currentStep:0,nightOrder:[role,role],selectedRoles:Object.entries(members).map(([roleId,members])=>({roleId,count:members.length})),playerCardMap:cards,roleMembersMap:members,deadPlayers:role==='wolf_younger'?[1]:[],upperDeadPlayers:[],nightHistory:[],nightActions:[],nightStepSnapshots:{},identityConfirmationHistory:[],winResult:null,dualFlow:null});},role);
  for(let i=0;i<2;i++){
   await page.getByTestId('night-player-grid').waitFor();
   if(role==='mask')await page.getByText('👹 給予面具',{exact:true}).click();

   await page.getByTestId('player-9').click();
   await page.getByText(i===0?'完成 → 下一位':'完成 → 結束夜晚',{exact:true}).click();
   const skip=page.getByText(/確定(?:略過|空過)/);if(await skip.count())await skip.click();
  }
  const records=await page.evaluate(()=>globalThis.__multiStore.getState().nightActions);
  assert.deepEqual(records.map(a=>a.members[0]),[7,8]);
  assert.deepEqual(records.map(a=>role==='mask'?a.maskTarget:a.wolfYoungerKillTarget),[9,9]);
  if(role==='wolf_younger')assert.ok(records.every(a=>a.wolfYoungerAwakeningNight));
  console.log('PASS mobile independent '+role+' cards, same target');
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
