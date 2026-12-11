require('./load-typescript.cjs');
const assert=require('node:assert/strict'),{test}=require('node:test');
const fixture=require('./unified-fixture.cjs');
const f=require('../src/game/dualFlow.ts');
for(const mode of ['single','dual'])test(mode+': prince rewind preserves speech deaths, causes, handled skills and sheriff',()=>{
 let flow=fixture(mode);flow.deaths=[{player:4,slot:'upper',timing:'day',cause:'發言技能',batch:1}];flow.handled=['4:upper:hunter:'];flow.batch=1;
 flow=f.answerSequencePrince(f.votePlayer(flow,3,[1,2]),1);
 assert.equal(flow.stage,'prince_speech');assert.deepEqual(flow.deaths,[{player:4,slot:'upper',timing:'day',cause:'發言技能',batch:1}]);assert.deepEqual(flow.handled,['4:upper:hunter:']);assert.equal(flow.sheriff,1);
 flow=f.advanceDualStage(flow);flow=f.votePlayer(flow,3,[1,2]);assert.ok(flow.deaths.some(d=>d.player===4&&d.cause==='發言技能'));assert.ok(flow.deaths.some(d=>d.player===3));
});
