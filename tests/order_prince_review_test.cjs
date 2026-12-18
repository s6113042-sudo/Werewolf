require('./load-typescript.cjs');
const assert=require('node:assert/strict'),{test}=require('node:test');
const fixture=require('./unified-fixture.cjs');
const f=require('../src/game/dualFlow.ts');
for(const mode of ['single','dual']){
 test(mode+': prince reviews own exile before death and preserves badge',()=>{
  let flow=f.votePlayer(fixture(mode),1,[2,3]);assert.equal(flow.stage,'prince_review');assert.equal(flow.deaths.length,0);assert.equal(flow.winner,null);
  flow=f.answerSequencePrince(flow,1);assert.equal(flow.stage,'prince_speech');assert.equal(flow.deaths.length,0);assert.equal(flow.sheriff,1);assert.ok(flow.usedSkills.includes('sequence_prince.rewind:1:upper'));
 });
 test(mode+': peaceful first vote also permits rewind',()=>{
  let flow=f.votePlayer(fixture(mode),null);assert.equal(flow.stage,'prince_review');flow=f.answerSequencePrince(flow,1);assert.equal(flow.stage,'prince_speech');
 });
 test(mode+': skip preserves the skill for a later day',()=>{
  let flow=f.votePlayer(fixture(mode),3);flow=f.answerSequencePrince(flow,null);assert.equal(flow.usedSkills.length,0);assert.ok(flow.deaths.some(d=>d.player===3));
 });
 test(mode+': PK reviews once before PK, not again on PK vote',()=>{
  let flow=f.enterDualPkRound(fixture(mode));assert.equal(flow.stage,'prince_review');flow=f.answerSequencePrince(flow,null);assert.equal(flow.voteRound,2);assert.notEqual(f.votePlayer(flow,3).stage,'prince_review');
 });
 test(mode+': prince extra speech rejects explosions and duels',()=>{
  let flow=f.answerSequencePrince(f.votePlayer(fixture(mode),1),1);assert.equal(f.useDaySkill(flow,2,'self_destruct'),flow);assert.equal(f.useDaySkill(flow,6,'knight',2),flow);
 });
 test(mode+': repeat vote cannot use the skill again',()=>{
  let flow=f.answerSequencePrince(f.votePlayer(fixture(mode),3),1);flow=f.advanceDualStage(flow);assert.equal(flow.stage,'vote');assert.notEqual(f.votePlayer(flow,4).stage,'prince_review');
 });
 test(mode+': idiot flip happens only after prince declines review',()=>{
  let flow=f.votePlayer(fixture(mode),5);assert.equal(flow.usedSkills.length,0);flow=f.answerSequencePrince(flow,null);assert.ok(flow.usedSkills.includes('idiot.flip:5:upper'));assert.equal(flow.deaths.length,0);
 });
}
