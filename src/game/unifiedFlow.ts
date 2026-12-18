import {getPreviousDreamwalkerTarget, type useGameStore} from '../store/gameStore';
import {createDualFlow,prepareNightSettlement} from './dualFlow';

export function prepareGameFlow(state:ReturnType<typeof useGameStore.getState>){
  return prepareNightSettlement(createDualFlow({
      badgeEnabled:state.badgeEnabled,ruleOptions:state.ruleOptions,bloodMoonSealedNight:state.bloodMoonSealedNight,
      lovers:state.cupidLovers,slaves:state.slaveTraderSlaves,mode:state.gameMode,singleWinRule:state.singleWinRule,
      boardBefore:state.boardState,night:state.currentNight,playerCount:state.playerCount,selectedRoles:state.selectedRoles,
      cards:state.playerCardMap,members:state.roleMembersMap,upperDead:state.upperDeadPlayers,dead:state.deadPlayers,
      actions:state.nightActions,history:state.nightHistory,goldenBabies:state.goldenBabyPlayers,burns:state.fireWolfBurnRecords,
      previousDreamTarget:getPreviousDreamwalkerTarget(state.nightHistory,state.currentNight),sheriff:state.sheriffPlayer,usedSkills:state.usedDaySkillCards,
      bishops:state.bishopLineages,sheriffExplosionRule:state.sheriffExplosionRule,sheriffExplosionCount:state.sheriffExplosionCount,
      sheriffBadgeDestroyed:state.sheriffBadgeDestroyed,prepared:state.nightHistory.find(record=>record.nightNumber===state.currentNight)?.settlement,
    }));
}
