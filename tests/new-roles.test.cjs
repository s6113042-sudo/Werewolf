require('./load-typescript.cjs');
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { ROLES, getRole, FISH_ROLES, canRoleSelfDestruct } = require('../src/data/roles.ts');
const { SINGLE_BOARDS } = require('../src/data/boards.ts');
const { emptyBoardState, vampireSequence, evaluateBoard, sunConditions, nearestFisher, recordPressureVote, replacementDeck, configurationError } = require('../src/game/newRoles.ts');
const { computeNightDeaths, useGameStore, getWolfNightParticipants, getDeathSkillTriggers } = require('../src/store/gameStore.ts');
const { createDualFlow, resolveNight, advanceDualStage, votePlayer, useDaySkill, deathProjection, activeCard, cardRole } = require('../src/game/dualFlow.ts');
const { getIdentityConfirmations } = require('../src/game/identityConfirmation.ts');
const { boardOrderError } = require('../src/game/newRoles.ts');
function fixture(ids, night = 1, before = emptyBoardState(), extra = []) {
  const cards = {}, members = {}, counts = {};
  ids.forEach((id, i) => { cards[i + 1] = { upper: id }; (members[id] ??= []).push(i + 1); counts[id] = (counts[id] ?? 0) + 1; });
  const boardContext = { before, night, dead: [], playerCount: ids.length };
  return { cards, members, selectedRoles: Object.entries(counts).map(([roleId, count]) => ({ roleId, count })),
    actions: [{ roleId: 'villager', members: [], boardContext }, ...extra], boardContext };
}
function deaths(f, output) { return computeNightDeaths(f.actions, f.members, f.cards, [], undefined, null, 'single', true, [], [], output); }
function flow(f) { return createDualFlow({ mode: 'single', singleWinRule: 'edge', boardBefore: f.boardContext.before,
  night: f.boardContext.night, playerCount: Object.keys(f.cards).length, selectedRoles: f.selectedRoles, cards: f.cards,
  members: f.members, upperDead: [], dead: [], actions: f.actions, history: [], goldenBabies: [], burns: [],
  sheriff: null, usedSkills: [], bishops: [], sheriffExplosionRule: 'none', sheriffExplosionCount: 0, sheriffBadgeDestroyed: false }); }
beforeEach(() => useGameStore.getState().resetGameProgress());
test('three single presets contain twelve legal cards and four wolf cards', () => {
  assert.equal(SINGLE_BOARDS.length, 5);
  for (const b of SINGLE_BOARDS) { assert.equal(configurationError(b.selectedRoles, b.playerCount, 'single'), null); assert.equal(b.selectedRoles.filter(r => getRole(r.roleId).team === 'wolf').reduce((n,r) => n+r.count,0), 4); }
});
test('vampire resets only on a fresh god, can stop or repeat after reset, and never gets four charges', () => {
  const roleAt = p => ({ 1:'seer',2:'witch',3:'villager',4:'werewolf' })[p];
  const before = emptyBoardState();
  assert.equal(vampireSequence([], before, roleAt).available, true);
  assert.equal(vampireSequence([1,2,3], before, roleAt).error, null);
  assert.ok(vampireSequence([3,1], before, roleAt).error);
  assert.deepEqual(vampireSequence([1,1], before, roleAt).deaths, [1]);
  assert.ok(vampireSequence([1,1,2], before, roleAt).error);
  assert.deepEqual(before.weak, []);
  assert.equal(vampireSequence([1],before,()=> 'nurarihyon_seer').available,false);
});
test('vampire fresh weakening is not stopped by dream; its lethal bite is', () => {
  let f=fixture(['vampire','seer','dreamwalker','villager'],1,emptyBoardState(),[
    {roleId:'vampire',members:[1],vampireTargets:[2,2]}, {roleId:'dreamwalker',members:[3],dreamwalkerTarget:2}]);
  assert.deepEqual(deaths(f), []);
  assert.deepEqual(evaluateBoard(f.actions,p=>f.cards[p].upper).state.weak,[2]);
});
test('clown lowers pressure before guilt executes; backlash is skill damage and dream can stop it', () => {
  const before=emptyBoardState();before.pressure[4]=2;
  const f=fixture(['guilt','clown','dreamwalker','villager','werewolf'],1,before,[
    {roleId:'guilt',members:[1],guiltKillTargets:[4]}, {roleId:'clown',members:[2],circusTargets:[4]}]);
  assert.deepEqual(deaths(f),[]);
  assert.equal(evaluateBoard(f.actions,p=>f.cards[p].upper).state.pressure[4],1);
  f.actions.push({roleId:'clown',members:[2],circusTargets:[1,5]});
  assert.ok(deaths(f).includes(2));
  f.actions.push({roleId:'dreamwalker',members:[3],dreamwalkerTarget:2});
  assert.ok(!deaths(f).includes(2));
});
test('guilt execution is not stopped by guard; dream blocks it; zero pressure is a floor', () => {
  const before=emptyBoardState();before.pressure[4]=2;
  const f=fixture(['guilt','guard','dreamwalker','villager'],1,before,[{roleId:'guilt',members:[1],guiltKillTargets:[4]},{roleId:'guard',members:[2],protectTarget:4}]);
  assert.deepEqual(deaths(f),[4]);f.actions.push({roleId:'dreamwalker',members:[3],dreamwalkerTarget:4});assert.deepEqual(deaths(f),[]);
  const next=evaluateBoard([{roleId:'clown',members:[2],circusTargets:[4]}],p=>'villager');assert.equal(next.state.pressure[4],0);
});
test('pressure applies once per distinct successful-exile voter, not on a tied vote', () => {
  const before=emptyBoardState();before.marked=[2];
  assert.deepEqual(recordPressureVote(before,null,[1,3]).pressure,{});
  assert.deepEqual(recordPressureVote(before,2,[1,1,3]).pressure,{1:1,3:1});
  assert.deepEqual(before.pressure,{});
});
test('fishermen first three nights accumulate half damage; zero health dies; heal is before death', () => {
  let before=emptyBoardState();
  for(let night=1;night<=3;night++) {
    const f=fixture([...FISH_ROLES,'plague_doctor','villager'],night,before,
      FISH_ROLES.slice(0,night).map((roleId,i)=>({roleId,members:[i+1],fisherTarget:6})));
    if(night===2) f.actions.push({roleId:'plague_doctor',members:[5],healTarget:6});
    const out={}; const result=deaths(f,out);
    if(night===1) {assert.deepEqual(result,[]);assert.equal(out.state.health[6],.5);}
    if(night===2) {assert.deepEqual(result,[6]);assert.equal(out.state.health[6],0);}
    if(night===3) assert.ok(result.includes(6));
    before=out.state;
  }
});
test('guard absorbs two half knives, three half knives leave half damage; heal caps at one', () => {
  const f=fixture([...FISH_ROLES,'guard','plague_doctor','villager'],3,emptyBoardState(),
    FISH_ROLES.slice(0,3).map((roleId,i)=>({roleId,members:[i+1],fisherTarget:7})));
  f.actions.push({roleId:'guard',members:[5],protectTarget:7});
  const out={};assert.deepEqual(deaths(f,out),[]);assert.equal(out.state.health[7],.5);
  f.actions.push({roleId:'plague_doctor',members:[6],healTarget:7});deaths(f,out);assert.equal(out.state.health[7],1);
});
test('future fishermen cannot use a knife early; dead seat distance is omitted and no fisher means equal', () => {
  const f=fixture([...FISH_ROLES,'villager'],1,emptyBoardState(),[{roleId:'fisher_medium',members:[2],fisherTarget:5}]);assert.deepEqual(deaths(f),[]);
  assert.equal(nearestFisher(5,5,[2,3],p=>f.cards[p].upper,1),'順時針');
  assert.equal(nearestFisher(5,5,[1],p=>f.cards[p].upper,1),'等距');
});
test('sun still shines through dream and follows composed magician exchanges', () => {
  const f=fixture(['sun_knight','werewolf','villager','dreamwalker'],1,emptyBoardState(),[
    {roleId:'magician',members:[4],magicianSwap:[2,3]},{roleId:'sun_knight',members:[1],sunTarget:2},{roleId:'dreamwalker',members:[4],dreamwalkerTarget:2}]);
  assert.deepEqual(evaluateBoard(f.actions,p=>f.cards[p].upper).state.flares,[3]);
});
test('sun can win on a peaceful night, permanent marks remain after death, wolf victory takes priority', () => {
  const before=emptyBoardState();before.flares=[1];
  let f=fixture(['sun_knight','werewolf','villager'],1,before,[{roleId:'sun_knight',members:[1],sunTarget:3}]);
  let next=resolveNight(flow(f));assert.match(next.winner.reason,/太陽騎士特殊/);
  f=fixture(['sun_knight','werewolf','villager'],1,{...before,flares:[1,2,3]},[]);
  next=resolveNight(flow(f));assert.ok(next.deaths.some(d=>d.player===1));assert.equal(next.winner.winner,'wolf');
  assert.equal(sunConditions(before,[],()=>undefined,true).specialWin,false);
});
test('single new-board death commits once, carries state, and never flips to a lower card', () => {
  const f=fixture(['fisher_heavy','seer','villager','villager'],1,emptyBoardState(),[{roleId:'fisher_heavy',members:[1],fisherTarget:3}]);
  let next=resolveNight(flow(f));assert.equal(next.boardState.health[3],.5);assert.deepEqual(deathProjection(next).deadPlayers,[]);
  next.stage='night_results';next=advanceDualStage(next);assert.equal(next.stage,'speech');next=advanceDualStage(next);next=votePlayer(next,4);assert.equal(next.stage,'next_night');
  useGameStore.setState({gameMode:'single',currentNight:1,selectedRoles:f.selectedRoles,dualFlow:next});assert.equal(useGameStore.getState().commitDualFlow(),true);
  assert.deepEqual(useGameStore.getState().deadPlayers,[4]);assert.deepEqual(useGameStore.getState().upperDeadPlayers,[]);assert.equal(useGameStore.getState().boardState.health[3],.5);
  assert.equal(useGameStore.getState().restoreDayCommitSnapshot(),true);assert.equal(useGameStore.getState().currentNight,1);
});
test('replacement draws distinct physical god cards, removes token, and rejects an insufficient god deck', () => {
  assert.throws(()=>replacementDeck([{roleId:'nurarihyon',count:2},{roleId:'seer',count:1}]),/神職/);
  const result=replacementDeck([{roleId:'nurarihyon',count:2},{roleId:'seer',count:1},{roleId:'witch',count:1},{roleId:'villager',count:2}],()=>0);
  assert.deepEqual(result,[{roleId:'villager',count:2},{roleId:'nurarihyon_seer',count:1},{roleId:'nurarihyon_witch',count:1}]);
  assert.equal(getRole('nurarihyon_seer').team,'wolf');assert.equal(getRole('nurarihyon_seer').seerResult,'wolf');
  assert.ok(getRole('nurarihyon_seer').skills.some(s=>s.id==='seer.check'));
});
test('replacement lower cards cannot meet until active; replaced hunter has the gun and poison blocks it', () => {
  const cards={1:{upper:'villager',lower:'nurarihyon_hunter'}};
  assert.deepEqual(getWolfNightParticipants('dual',{},cards,[],[]),[]);
  assert.deepEqual(getWolfNightParticipants('dual',{},cards,[1],[]),[1]);
  assert.equal(getDeathSkillTriggers([[1]],'night',[],{},cards,[1],'dual')[0].roleId,'hunter');
  assert.deepEqual(getDeathSkillTriggers([[1]],'night',[{roleId:'poisoner',members:[2],toxicTarget:1}],{},cards,[1],'dual'),[]);
});
test('meeting self-explosion rule includes fisher exception and excludes vampire/mummy', () => {
  for(const id of ['guilt','nurarihyon_seer',...FISH_ROLES]) assert.equal(canRoleSelfDestruct(id),true);
  for(const id of ['vampire','mummy','anubis']) assert.equal(canRoleSelfDestruct(id),false);
});
function loadStore(f, night=1) {
  useGameStore.setState({gameMode:'single',playerCount:Object.keys(f.cards).length,currentNight:night,currentStep:0,selectedRoles:f.selectedRoles,
    playerCardMap:f.cards,roleMembersMap:f.members,nightActions:[],nightHistory:[],boardState:f.boardContext.before,nightOrder:[]});
}
test('store rejects illegal sunlight targets after magic, permits targeting a swapped-away number, and rejects circus outsiders', () => {
  const f=fixture(['guilt','sun_knight','werewolf','villager','clown']);loadStore(f);
  useGameStore.setState({currentStep:2,nightActions:[{roleId:'magician',members:[5],magicianSwap:[3,4],boardContext:f.boardContext},{roleId:'sun_knight',members:[2],sunTarget:3}]});
  assert.equal(useGameStore.getState().recordAction({roleId:'guilt',members:[1],guiltMarkTarget:3}),false);
  assert.equal(useGameStore.getState().recordAction({roleId:'guilt',members:[1],guiltMarkTarget:4}),true);
  useGameStore.setState({currentStep:1,nightActions:[{roleId:'clown',members:[5],circusTargets:[4],boardContext:f.boardContext}]});
  assert.equal(useGameStore.getState().recordAction({roleId:'werewolf',members:[1,3],killTarget:2}),false);
  assert.equal(useGameStore.getState().recordAction({roleId:'werewolf',members:[1,3],killTarget:4}),true);
});
test('store validates permanent sun/mark history, mutually exclusive guilt inputs and future fish knife', () => {
  const before=emptyBoardState();before.flares=[4];before.marked=[3];
  const f=fixture(['guilt','sun_knight','villager','villager','fisher_medium'],1,before);loadStore(f);
  assert.equal(useGameStore.getState().recordAction({roleId:'sun_knight',members:[2],sunTarget:4}),false);
  assert.equal(useGameStore.getState().recordAction({roleId:'guilt',members:[1],guiltMarkTarget:3}),false);
  assert.equal(useGameStore.getState().recordAction({roleId:'guilt',members:[1],guiltMarkTarget:2,guiltKillTargets:[3]}),false);
  assert.equal(useGameStore.getState().recordAction({roleId:'fisher_medium',members:[5],fisherTarget:4}),false);
});
test('poisoner use and healer consecutive lock are enforced through real store writes', () => {
  const f=fixture(['poisoner','plague_doctor','villager','werewolf']);loadStore(f);
  useGameStore.setState({currentNight:2,nightHistory:[{nightNumber:1,actions:[{roleId:'poisoner',members:[1],toxicTarget:3},{roleId:'plague_doctor',members:[2],healTarget:3}],summary:[]}]});
  assert.equal(useGameStore.getState().recordAction({roleId:'poisoner',members:[1],toxicTarget:4}),false);
  assert.equal(useGameStore.getState().recordAction({roleId:'plague_doctor',members:[2],healTarget:3}),false);
  assert.equal(useGameStore.getState().recordAction({roleId:'plague_doctor',members:[2],healTarget:2}),true);
});
test('nurarihyon seer writes retain source card, wolf meeting, resources and undo', () => {
  const f=fixture(['nurarihyon_seer','werewolf','villager','villager']);loadStore(f);
  useGameStore.setState({currentNight:2,nightOrder:['nurarihyon_seer'],identityConfirmationHistory:[{key:'replacement_identity',sourceRoleId:'nurarihyon_seer',night:2,answers:{}}]});
  useGameStore.getState().captureNightStepSnapshot(0);
  assert.equal(useGameStore.getState().recordAction({roleId:'nurarihyon_seer',members:[1],checkTarget:2,checkResult:'wolf'}),true);
  assert.equal(useGameStore.getState().nightActions[0].sourceRoleId,'nurarihyon_seer');
  assert.equal(useGameStore.getState().nightActions[0].roleId,'seer');
  useGameStore.getState().rewindNightStep(0);assert.deepEqual(useGameStore.getState().nightActions,[]);
});
test('executioner redirects all living votes before exile and pressure follows the final target', () => {
  const before=emptyBoardState();before.marked=[4];
  const f=fixture(['guilt','executioner','seer','villager','villager'],1,before);
  const start=flow(f);start.stage='vote';
  const next=votePlayer(start,4,[3],2);
  assert.deepEqual(next.boardState.pressure,{1:1,2:1,3:1,4:1,5:1});
  assert.equal(next.lastExiled.player,4);assert.ok(next.audit.some(x=>x.includes('劊子手')));
  assert.equal(votePlayer(start,4,[3],3),start);
});
test('executioner vote redirect is active only in single mode and ignored in dual mode', () => {
  const f = fixture(['guilt', 'executioner', 'seer', 'villager', 'villager'], 1, emptyBoardState());
  const singleStart = flow(f);
  singleStart.stage = 'vote';
  // 主持人選定的放逐目標為 4 號，2 號劊子手發動改票
  const singleNext = votePlayer(singleStart, 4, [3], 2);
  assert.equal(singleNext.lastExiled.player, 4);
  assert.ok(singleNext.audit.some(x => x.includes('劊子手')));
  for (const mode of ['dual', undefined]) {
    const dualStart = createDualFlow({ ...singleStart.context, mode });
    dualStart.stage = 'vote';
    const dualNext = votePlayer(dualStart, 4, [3], 2);
    assert.equal(dualNext.lastExiled.player, 4);
    assert.ok(!dualNext.audit.some(x => x.includes('劊子手')));
  }
});
test('all replacements retain exactly their original god skills plus one shared knife', () => {
  for(const god of ROLES.filter(r=>r.sideCategory==='god'&&!r.hiddenFromSetup)) {
    const copy=getRole('nurarihyon_'+god.id);
    assert.ok(copy, god.id);
    assert.deepEqual(copy.skills.filter(s=>!s.shared).map(s=>s.id),god.skills.filter(s=>!s.shared).map(s=>s.id));
    assert.equal(copy.skills.filter(s=>s.shared).length,1);
    assert.equal(copy.dualIdentity,god.dualIdentity);
  }
});
test('new damage sources respect dream and scientist immunity without guard blocking skill damage', () => {
  for (const target of ['villager','frankenstein']) for (const protection of ['none','guard','dream']) {
    const before=emptyBoardState();before.pressure[4]=2;before.weak=[4];
    for(const source of ['guilt','vampire','poisoner','fisher_heavy']) {
      const f=fixture([source,'guard','dreamwalker',target],2,before,[]);
      f.actions.push({roleId:source,members:[1],...({guilt:{guiltKillTargets:[4]},vampire:{vampireTargets:[4]},poisoner:{toxicTarget:4},fisher_heavy:{fisherTarget:4}}[source])});
      if(protection==='guard')f.actions.push({roleId:'guard',members:[2],protectTarget:4});
      if(protection==='dream')f.actions.push({roleId:'dreamwalker',members:[3],dreamwalkerTarget:4});
      const lethal=deaths(f).includes(4);
      const expected=source!=='fisher_heavy'&&target==='villager'&&protection!=='dream';
      assert.equal(lethal,expected,`${source} -> ${target} (${protection})`);
    }
  }
});
test('fixed fish ranks do not skip dead intermediate cards and prior damage persists in an otherwise peaceful night', () => {
  const before=emptyBoardState();before.health[5]=.5;
  const f=fixture([...FISH_ROLES,'villager'],2,before,[{roleId:'fisher_light',members:[3],fisherTarget:5}]);
  f.boardContext.dead=[2];const out={};assert.deepEqual(deaths(f,out),[]);assert.equal(out.state.health[5],.5);
  assert.equal(nearestFisher(5,5,[1,2],p=>f.cards[p].upper,2),'等距');
});
test('a replaced witch and ordinary witch have independent potions even in single mode', () => {
  const f=fixture(['nurarihyon_witch','witch','werewolf','villager','villager']);loadStore(f);
  useGameStore.setState({currentNight:2,nightOrder:['nurarihyon_witch','witch'],identityConfirmationHistory:[{key:'replacement_identity',night:2,sourceRoleId:'nurarihyon_witch',answers:{}}]});
  assert.equal(useGameStore.getState().recordAction({roleId:'nurarihyon_witch',members:[1],poisonTarget:4}),true);
  useGameStore.setState({currentStep:1});
  assert.equal(useGameStore.getState().recordAction({roleId:'witch',members:[2],poisonTarget:5}),true);
  assert.deepEqual(useGameStore.getState().nightActions.map(a=>a.poisonTarget),[4,5]);
});
test('vampire becomes normal after a fresh villager or god, resists night death, then resets next night', () => {
  for(const role of ['villager','seer']) {
    const f=fixture(['vampire',role,'werewolf','witch'],1,emptyBoardState(),[
      {roleId:'vampire',members:[1],vampireTargets:[2]}, {roleId:'werewolf',members:[3],killTarget:1},{roleId:'witch',members:[4],poisonTarget:1}]);
    assert.deepEqual(deaths(f),[]);
    const out={};deaths(f,out);assert.equal(out.state.vampireThirsty[1],false);
    const next=fixture(['vampire',role,'werewolf','witch'],2,out.state,[{roleId:'werewolf',members:[3],killTarget:1}]);
    assert.ok(deaths(next).includes(1));
  }
});
test('a thirsty vampire dies to a seer check, and a knife plus antidote still saves it', () => {
  const f=fixture(['vampire','seer','werewolf','witch'],1,emptyBoardState(),[{roleId:'seer',members:[2],checkTarget:1}]);
  assert.ok(deaths(f).includes(1));
  f.actions=[f.actions[0],{roleId:'werewolf',members:[3],killTarget:1},{roleId:'witch',members:[4],saveTarget:1}];
  assert.deepEqual(deaths(f),[]);
});
test('new-board order preserves magic, sun, circus and fixed independent fish order', () => {
  assert.equal(boardOrderError(['magician','sun_knight','vampire','clown','werewolf','guilt']),null);
  assert.ok(boardOrderError(['sun_knight','magician','werewolf']));
  assert.ok(boardOrderError(['werewolf','clown']));
  assert.ok(boardOrderError(['fisher_medium','fisher_heavy']));
});
test('healer and guard consecutive restrictions use the actual card after magic swaps', () => {
  for(const [roleId,binding] of [['plague_doctor','healTarget'],['guard','protectTarget']]) {
    const f=fixture([roleId,'magician','villager','villager','werewolf']);loadStore(f);
    useGameStore.setState({currentNight:2,nightHistory:[{nightNumber:1,actions:[{roleId:'magician',members:[2],magicianSwap:[3,4]},{roleId,members:[1],[binding]:3}],summary:[]}]});
    assert.equal(useGameStore.getState().recordAction({roleId,members:[1],[binding]:4}),false);
    assert.equal(useGameStore.getState().recordAction({roleId,members:[1],[binding]:3}),true);
  }
});

test('wolf knife target validation reports circus and illumination restrictions before submission', () => {
  const { getWolfKnifeTargetError } = require('../src/game/newRoles.ts');
  const actions=[{roleId:'clown',members:[4],circusTargets:[10,9,5]}];
  assert.match(getWolfKnifeTargetError(12,actions),/馬戲團/);
  assert.equal(getWolfKnifeTargetError(9,actions),undefined);
  assert.equal(getWolfKnifeTargetError(undefined,actions),undefined);
  assert.equal(getWolfKnifeTargetError(12,[]),undefined);
  assert.match(getWolfKnifeTargetError(9,[...actions,{roleId:'sun_knight',members:[3],sunTarget:9}]),/照耀/);
  const swapped=[{roleId:'magician',members:[2],magicianSwap:[9,12]},...actions];
  assert.equal(getWolfKnifeTargetError(9,swapped),undefined);
  assert.match(getWolfKnifeTargetError(12,swapped),/馬戲團/);
});


test('sunlight death uses the vampire final state after all bites', () => {
  for (const targets of [[2], [2,3]]) {
    const f=fixture(['vampire','seer','werewolf','sun_knight','villager'],1,emptyBoardState(),[
      {roleId:'sun_knight',members:[4],sunTarget:1},
      {roleId:'vampire',members:[1],vampireTargets:targets}]);
    const out={}; const result=deaths(f,out);
    assert.equal(out.state.vampireThirsty[1],targets.length===2);
    assert.equal(result.includes(1),targets.length===2);
  }
});
