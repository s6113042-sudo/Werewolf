require('./load-typescript.cjs');
const {createDualFlow}=require('../src/game/dualFlow.ts');
module.exports=function fixture(mode='single',roles=['sequence_prince','werewolf','villager','villager','idiot','knight']){
 const cards={},members={},counts=new Map();
 roles.forEach((role,i)=>{cards[i+1]={upper:role,...(mode==='dual'?{lower:'villager'}:{})};(members[role]??=[]).push(i+1);counts.set(role,(counts.get(role)??0)+1);if(mode==='dual')counts.set('villager',(counts.get('villager')??0)+1);});
 const flow=createDualFlow({mode,night:1,playerCount:roles.length,selectedRoles:[...counts].map(([roleId,count])=>({roleId,count})),cards,members,upperDead:[],dead:[],actions:[],history:[],goldenBabies:[],burns:[],sheriff:1,usedSkills:[],bishops:[],sheriffExplosionRule:'none',sheriffExplosionCount:0,sheriffBadgeDestroyed:false});
 flow.stage='vote';flow.nightResolved=true;flow.nightAnnounced=true;return flow;
};
