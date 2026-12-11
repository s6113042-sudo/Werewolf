import { roleMechanic } from '../data/roles';
import type { NightAction, NightRecord, GameMode } from '../store/gameStore';
export interface RoleCardIdentity { player: number; slot: 'single' | 'upper' | 'lower'; roleId: string }
export function roleCardKey(card: RoleCardIdentity): string { return card.roleId+':'+card.player+':'+card.slot; }
export function actionCard(action: Pick<NightAction,'roleId'|'members'|'actorCards'|'sourceRoleId'|'ownerCard'|'processedPlayers'>): RoleCardIdentity | undefined {
  if(action.ownerCard) return action.ownerCard;
  const player=action.members[0] ?? action.processedPlayers?.[0];
  return player===undefined?undefined:{player,slot:action.actorCards?.[player]??'single',roleId:action.sourceRoleId??action.roleId};
}
export function sameRoleCard(previous: NightAction, current: NightAction): boolean {
  const a=actionCard(previous),b=actionCard(current);
  if((previous.ownerCard?.roleId??previous.sourceRoleId??previous.roleId)!==(current.ownerCard?.roleId??current.sourceRoleId??current.roleId)) return false;
  if(!b) return true;
  if(!a) return false;
  const slot=previous.actorCards?.[a.player]??previous.ownerCard?.slot??(b.slot==='single'?'single':previous.phaseUpperDeadPlayers?.includes(a.player)?'lower':'upper');
  return a.player===b.player && slot===b.slot;
}
/** Scope one role's resources while retaining every other action needed for target exchanges and interactions. */
export function historyForCard(history: NightRecord[], card?: RoleCardIdentity): NightRecord[] {
  if(!card)return history;
  return history.map(record=>({...record,actions:record.actions.filter(action=>roleMechanic(action.sourceRoleId??action.roleId)!==roleMechanic(card.roleId) || sameRoleCard(action,{roleId:card.roleId,members:[card.player],ownerCard:card}))}));
}
export function identityAt(roleId:string,player:number,mode:GameMode,upperDead:number[]):RoleCardIdentity {
  return {roleId,player,slot:mode==='single'?'single':upperDead.includes(player)?'lower':'upper'};
}
export function recipientCardMatches(card: {player:number;slot:'single'|'upper'|'lower'}|undefined,player:number,mode:GameMode,upperDead:number[]):boolean {
  return !card || card.player===player && card.slot===(mode==='single'?'single':upperDead.includes(player)?'lower':'upper');
}
