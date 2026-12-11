require('./load-typescript.cjs');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const g=require('../src/store/gameStore.ts');
const f=require('../src/game/dualFlow.ts');
const card=(roleId,player,slot='single')=>({roleId,player,slot});
const action=(roleId,player,extra={},slot='single')=>({roleId,members:[player],ownerCard:card(roleId,player,slot),...extra});
test('multiple mechanical wolves retain independent learning and potion history',()=>{
 const history=[{nightNumber:1,summary:[],actions:[action('mech_wolf',1,{mechWolfLearnTarget:4,mechWolfLearnRole:'witch'}),action('mech_wolf',2,{mechWolfLearnTarget:5,mechWolfLearnRole:'guard'})]}];
 const one=g.getMechWolfState(history,2,card('mech_wolf',1));
 const two=g.getMechWolfState(history,2,card('mech_wolf',2));
 assert.equal(one.activeRole,'witch');assert.equal(two.activeRole,'guard');
});
test('black-market gifts belong to each merchant and do not transfer to a lower card',()=>{
 const history=[{nightNumber:1,summary:[],actions:[action('black_market',1,{blackMarketTarget:3,blackMarketGift:'check',blackMarketRecipientCard:card('seer',3,'upper')}),action('black_market',2,{blackMarketTarget:4,blackMarketGift:'poison'})]}];
 const states=g.getBlackMarketStates(history,2);
 assert.equal(states.length,2);assert.equal(states[0].luckyPlayer,3);assert.equal(states[1].luckyPlayer,4);
 assert.equal(g.getLuckyNightSkill(states[0],2,[],'dual',[3]),null);
 assert.equal(g.getLuckyNightSkill(states[1],2,[],'single',[]),'poison');
});
test('all nightmares seal their respective actors and any wolf fear cancels the collective knife',()=>{
 const actions=[action('nightmare',1,{nightmareTarget:3}),action('nightmare',2,{nightmareTarget:4})];
 assert.equal(g.isNightmareFearedAction(action('witch',3),actions),true);
 assert.equal(g.isNightmareFearedAction(action('seer',4),actions),true);
 assert.equal(g.isNightmareCancelingWolfKnife(actions,'single',{villager:[3],werewolf:[4]}),true);
});
test('multiple gifts create distinct gun choices alongside the intrinsic hunter skill',()=>{
 const gifts=[1,2].map(player=>({ownerCard:card('black_market',player),luckyPlayer:3,gift:'gun',failed:false,failedMerchants:[],luckyPoisonUsedBefore:false}));
 const triggers=g.getDeathSkillTriggers([[3]],'day',[],{hunter:[3]}, {},[],'single',[],undefined,true,false,gifts);
 assert.equal(triggers.length,3);assert.equal(new Set(triggers.filter(t=>t.giftId).map(t=>t.giftId)).size,2);
});
function fixture(){return f.createDualFlow({mode:'dual',night:1,playerCount:4,selectedRoles:[{roleId:'werewolf',count:2},{roleId:'hunter',count:1},{roleId:'villager',count:5}],cards:{1:{upper:'hunter',lower:'villager'},2:{upper:'werewolf',lower:'villager'},3:{upper:'villager',lower:'werewolf'},4:{upper:'villager',lower:'villager'}},members:{hunter:[1],werewolf:[2,3],villager:[1,2,3,4]},upperDead:[],dead:[],actions:[action('werewolf',2,{killTarget:1},'upper')],history:[],goldenBabies:[],burns:[],sheriff:null,usedSkills:[],bishops:[],sheriffExplosionRule:'none',sheriffExplosionCount:0,sheriffBadgeDestroyed:false});}
test('night settlement is completed before election while deaths and gun choices remain hidden',()=>{
 let flow=f.prepareNightSettlement(fixture());
 assert.equal(flow.stage,'sheriff');assert.equal(flow.deaths.length,0);assert.equal(flow.pending.length,0);
 assert.equal(flow.nightSettlement.deaths[0].player,1);assert.equal(flow.nightSettlement.pending[0].kind,'hunter');
 assert.ok(f.livingPlayers(flow).includes(1));
 flow=f.advanceDualStage(flow);flow=f.advanceDualStage(flow);
 assert.equal(flow.deaths[0].player,1);assert.equal(flow.pending[0].kind,'hunter');
 assert.equal(f.activeCard(flow,1).slot,'upper');
});
test('blood moon defers actual settlement until the true-results stage',()=>{
 const input=fixture();input.context.actions.push(action('blood_moon',2,{bloodMoonActivated:true},'upper'));input.bloodMoon=true;
 const flow=f.prepareNightSettlement(input);assert.equal(flow.nightSettlement,undefined);assert.equal(flow.nightResolved,false);
});
test('multiple trickster swaps compose and only matching magician pairs cancel',()=>{
 const actions=[action('trickster',1,{tricksterSwap:[3,4]}),action('trickster',2,{tricksterSwap:[4,5]}),action('magician',6,{magicianSwap:[3,4]})];
 assert.equal(g.resolveTricksterExile(4,actions),5);assert.equal(g.resolveTricksterExile(3,actions),3);assert.equal(g.getMagicSwap(actions),undefined);
});
test('all Cupid links participate in one before-win death chain and stay on their captured cards',()=>{
 let flow=fixture();flow.context.actions=[action('werewolf',2,{killTarget:2},'upper')];
 flow.context.history=[{nightNumber:0,summary:[],actions:[action('cupid',1,{linkTargets:[2,3],phaseUpperDeadPlayers:[]},'upper'),action('cupid',4,{linkTargets:[3,4],phaseUpperDeadPlayers:[]},'upper')]}];
 flow=f.resolveNight(flow);assert.deepEqual(flow.deaths.map(d=>d.player).sort(),[2,3,4]);
 flow=fixture();flow.context.history=[{nightNumber:0,summary:[],actions:[action('cupid',4,{linkTargets:[1,3],phaseUpperDeadPlayers:[]},'upper')]}];flow.context.upperDead=[3];flow.activeSlots[3]='lower';
 flow=f.resolveNight(flow);assert.deepEqual(flow.deaths.map(d=>d.player),[1]);
});
test('merchant death leaves a lucky check scheduled under the original upper card',()=>{
 const history=[{nightNumber:1,summary:[],actions:[action('black_market',1,{blackMarketTarget:2,blackMarketGift:'check',blackMarketRecipientCard:card('seer',2,'upper')},'upper')]}];
 const cards=g.getBlackMarketStepCards('black_market',[],history,2,'dual',[1],[]);
 assert.deepEqual(cards,[card('black_market',1,'upper')]);
});
test('upper and lower copies have independent resource histories, including replaced god cards',()=>{
 const upper=action('witch',1,{poisonTarget:3},'upper');upper.sourceRoleId='nurarihyon_witch';upper.ownerCard.roleId='nurarihyon_witch';
 const same=action('witch',1,{},'upper');same.ownerCard.roleId='nurarihyon_witch';
 const lower=action('witch',1,{},'lower');lower.ownerCard.roleId='nurarihyon_witch';
 assert.equal(g.isSameSkillCard(upper,same),true);assert.equal(g.isSameSkillCard(upper,lower),false);
 assert.equal(g.getCardSkillFlags(same,[upper]).poisonUsed,true);assert.equal(g.getCardSkillFlags(lower,[upper]).poisonUsed,undefined);
});
test('each slave trader substitutes only a slave enslaved by that card',()=>{
 let flow=fixture();flow.context.cards[1].upper='slave_trader';flow.context.cards[2].upper='slave_trader';
 flow.context.members={slave_trader:[1,2],werewolf:[3],villager:[3,4]};
 flow.context.actions=[action('werewolf',3,{killTarget:1},'lower'),action('mech_wolf',3,{mechWolfKillTarget:2},'lower')];
 flow.context.history=[{nightNumber:0,summary:[],actions:[action('slave_trader',1,{slaveTarget:3,phaseUpperDeadPlayers:[]},'upper'),action('slave_trader',2,{slaveTarget:4,phaseUpperDeadPlayers:[]},'upper')]}];
 flow=f.resolveNight(flow);assert.deepEqual(flow.deaths.map(d=>d.player).sort(),[3,4]);
});
test('independent mechanical poisons are reflected only to their actual casters',()=>{
 const actions=[action('mech_wolf',1,{mechWolfProtectTarget:4,mechWolfReflectPoison:true}),action('mech_wolf',2,{mechWolfPoisonTarget:4}),action('witch',3,{poisonTarget:5})];
 const roles={mech_wolf:[1,2],witch:[3],villager:[4,5]};
 const deaths=g.computeNightDeaths(actions,roles,{},[],undefined,null,'single',false);
 assert.deepEqual(deaths.sort(),[2,5]);
 const causes=g.getNightDeathCauseMap([deaths],actions,roles);
 assert.match(causes[2],/反彈/);
});
test('one elder death awakens every younger while other elders remain alive',()=>{
 const roles={wolf_elder:[1,2],wolf_younger:[3,4]};
 assert.equal(g.isWolfYoungerSoloKnifeNight([],roles,[]),false);
 assert.equal(g.isWolfYoungerSoloKnifeNight([],roles,[1]),true);
 assert.deepEqual(g.getWolfYoungerCampCheckOverrides(roles,[1]),{});
 const history=[{nightNumber:2,summary:[],actions:[action('wolf_younger',3,{wolfYoungerAwakeningNight:true}),action('wolf_younger',4,{wolfYoungerAwakeningNight:true})]}];
 assert.equal(g.isWolfYoungerJoinedWolf(history,roles,[1]),true);
 assert.deepEqual(g.getWolfNightParticipants('single',roles,{},[],[1],{nightHistory:history}),[2,3,4]);
 assert.equal(g.isWolfYoungerSoloKnifeNight(history,roles,[1,2]),false,'second elder death does not refresh knives');
});
test('two masks cancel and a third restores the flip without altering actual role',()=>{
 const roleAt=p=>p===3?'werewolf':'villager';
 const floor=action('dancer',1,{dancerTargets:[3,4,5]});
 const one=[floor,action('mask',6,{maskTarget:4})];
 assert.deepEqual(g.getDanceFloorDeaths(one,roleAt),[5]);
 const two=[...one,action('mask',7,{maskTarget:4})];assert.deepEqual(g.getMaskedPlayers(two),[]);assert.deepEqual(g.getDanceFloorDeaths(two,roleAt),[3]);
 const three=[...two,action('mask',8,{maskTarget:4})];assert.deepEqual(g.getDanceFloorDeaths(three,roleAt),[5]);assert.equal(roleAt(4),'villager');
});
test('each dance floor resolves its own majority with all effective masks',()=>{
 const actions=[action('dancer',1,{dancerTargets:[3,4,5]}),action('dancer',2,{dancerTargets:[6,7,8]}),action('mask',9,{maskTarget:7})];
 const roles={dancer:[1,2],werewolf:[3,6],villager:[4,5,7,8],mask:[9]};
 const roleAt=p=>Object.keys(roles).find(id=>roles[id].includes(p));
 assert.deepEqual(g.getDanceFloors(actions),[[3,4,5],[6,7,8]]);
 assert.deepEqual(g.getDanceFloorDeaths(actions,roleAt),[3,8]);
 const deaths=g.computeNightDeaths(actions,roles,{},[],undefined,null,'single',false);
 assert.deepEqual(deaths.sort(),[3,8]);
});
test('a dancer in one floor grants knife immunity only to that floor',()=>{
 const floors=[action('dancer',1,{dancerTargets:[1,3,4]}),action('dancer',2,{dancerTargets:[5,6,7]})];
 const roleAt=p=>p===1||p===2?'dancer':p===3||p===5?'werewolf':'villager';
 assert.equal(g.isDanceWolfKnifeImmuneInActions(3,floors,roleAt),true);
 assert.equal(g.isDanceWolfKnifeImmuneInActions(5,floors,roleAt),false);
});
test('per-card sanitizers do not inherit another magician or mask history',()=>{
 const history=[{nightNumber:2,summary:[],actions:[action('magician',1,{magicianSwap:[3,4]}),action('mask',2,{maskTarget:4})]}];
 assert.deepEqual(g.sanitizeMagicianAction(action('magician',5,{magicianSwap:[3,6]}),history,true,3).magicianSwap,[3,6]);
 assert.equal(g.sanitizeMaskAction(action('mask',7,{maskTarget:4}),history,3).maskTarget,4);
});
test('a copied magician scopes resource history by source even beside a native magician',()=>{
 const copied=card('nurarihyon_magician',2);
 const history=[{nightNumber:1,summary:[],actions:[action('magician',1,{magicianSwap:[3,4]}),{roleId:'magician',sourceRoleId:'nurarihyon_magician',ownerCard:copied,members:[2],magicianSwap:[5,6]}]}];
 const scoped=g.historyForCard(history,copied);
 assert.deepEqual(g.getMagicianSwappedPlayers(scoped,2).sort(),[5,6]);
});
test('a dancer with fewer than three eligible players can complete the step without a floor',()=>{
 g.useGameStore.getState().resetGameProgress();
 g.useGameStore.setState({gameMode:'single',currentNight:3,currentStep:0,nightOrder:['dancer'],playerCount:6,selectedRoles:[{roleId:'dancer',count:1},{roleId:'werewolf',count:1},{roleId:'villager',count:4}],roleMembersMap:{dancer:[1],werewolf:[6],villager:[2,3,4,5]},playerCardMap:{1:{upper:'dancer'},2:{upper:'villager'},3:{upper:'villager'},4:{upper:'villager'},5:{upper:'villager'},6:{upper:'werewolf'}},deadPlayers:[5],nightHistory:[{nightNumber:2,summary:[],actions:[action('dancer',1,{dancerTargets:[2,3,4]})]}],nightActions:[],bloodMoonSealedNight:null,identityConfirmationHistory:[]});
 assert.equal(g.useGameStore.getState().recordAction(action('dancer',1)),true);
 assert.equal(g.useGameStore.getState().nightActions[0].dancerTargets,undefined);
});
test('exchange locks release a dead upper target without releasing other used cards',()=>{
 for(const role of ['magician','trickster']){
  const field=role==='magician'?'magicianSwap':'tricksterSwap';
  const previous=g.withActorCards(action(role,1,{[field]:[3,4]},'upper'),'dual',[]);
  const current=g.withActorCards(action(role,1,{[field]:[3,5]},'upper'),'dual',[3]);
  const history=[{nightNumber:1,summary:[],actions:[previous]}];
  const result=role==='magician'?g.sanitizeMagicianAction(current,history,true,2):g.sanitizeTricksterAction(current,history,2);
  assert.deepEqual(result[field],[3,5]);assert.deepEqual(g.getCardSkillLocks(current,history,[],[3]).targets,[4]);
 }
});
test('one fire wolf using its skill never makes the other fire wolf join or self-destruct',()=>{
 const members={fire_wolf:[1,2],werewolf:[3],villager:[4]},selectedRoles=[{roleId:'fire_wolf',count:2},{roleId:'werewolf',count:1},{roleId:'villager',count:1}];
 const context={selectedRoles,currentNight:2,fireWolfUsed:true,nightActions:[g.withActorCards(action('fire_wolf',1,{fireWolfTarget:4}),'single',[])]};
 assert.deepEqual(g.getWolfNightParticipants('single',members,{},[],[],context).sort(),[1,3]);
 assert.equal(g.canPlayerSelfDestruct(2,'single',members,{},[],[],context),false);
 assert.equal(g.canPlayerSelfDestruct(1,'single',members,{},[],[],context),true);
});
