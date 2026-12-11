import { getBlackMarketState, getBlackMarketStepCards, getLuckyNightSkill, getDanceFloor, isNightmareFearedAction } from '../store/gameStore';
import { useHostHeader } from '../components/useHostHeader';
import React, { useState, useEffect } from 'react';
import { Text, TouchableOpacity, View, StyleSheet, useWindowDimensions, BackHandler } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { getRole, isSkillSelected, isWolfCheckRole, getRoleSkills, getSkillValue, roleMechanic, FISH_ROLES } from '../data/roles';
import { useGameStore, getActiveNightRoleMembers, getNightStepActors, identityAt, isSameSkillCard, withActorCards, getCardSkillFlags, getMagicSwap, applyMagicSwapTarget, type NightAction } from '../store/gameStore';
import { fishCanAct, evaluateBoard, vampireSequence, roleForPlayer, getIlluminated, nearestFisher } from '../game/newRoles';
import { canConfirmActiveCard } from '../game/identityConfirmation';
import { Colors } from '../theme/colors';
import { nightStyles as styles } from '../theme/nightStyles';
import NightPage from '../components/NightPage';
import PlayerButton from '../components/PlayerButton';
import HeaderMenuButton from '../components/HeaderMenuButton';

// New roles and replaced god cards share one validated host input surface.
export default function NewRoleNightScreen() {
  const state = useGameStore(), navigation = useNavigation<any>();
  useHostHeader(navigation, '第 ' + state.currentNight + ' 晚', state.resetGameProgress);
  const source = state.nightOrder[state.currentStep], role = getRole(source)!;
  const base = roleMechanic(source)!;
  const [positions, setPositions] = useState<number[]>(state.roleMembersMap[source] ?? []);
  const [values, setValues] = useState<Record<string, any>>({});
  const [field, setField] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { width } = useWindowDimensions();
  const [candidate, setCandidate] = useState<number | null>(null);
  const members = getActiveNightRoleMembers(source, positions, state.gameMode, state.roleMembersMap, state.playerCardMap, state.upperDeadPlayers, state.deadPlayers);
  const occurrence = state.nightOrder.slice(0, state.currentStep).filter(id => id === source).length;
  const blackOwner=base==='black_market'?getBlackMarketStepCards(source,members,state.nightHistory,state.currentNight,state.gameMode,state.upperDeadPlayers,state.deadPlayers)[occurrence]:undefined;
  const actor=base==='black_market'?(blackOwner && members.includes(blackOwner.player) && blackOwner.slot===identityAt(source,blackOwner.player,state.gameMode,state.upperDeadPlayers).slot?blackOwner.player:undefined):getNightStepActors(source,state.gameMode,members,state.nightActions.slice(0,state.currentStep))[0];
  const ownerCard=blackOwner??(actor===undefined?undefined:identityAt(source,actor,state.gameMode,state.upperDeadPlayers));
  const earlier = state.nightActions.slice(0, state.currentStep);
  const roleAt = (p: number) => roleForPlayer(p, state.playerCardMap, state.roleMembersMap, state.upperDeadPlayers);
  const currentBoard = earlier.length ? evaluateBoard(earlier, roleAt).state : state.boardState;
  const sealed = earlier.some(a => a.members.length && a.mummySealedRole === base) || getRole(base)?.sideCategory==='god' && (isNightmareFearedAction({roleId:base,members:actor===undefined?[]:[actor]},earlier) || state.ruleOptions.bloodMoonMode==='day_explode'&&state.bloodMoonSealedNight===state.currentNight);
  const danceUsed=[...state.nightHistory.filter(r=>r.nightNumber<state.currentNight).flatMap(r=>getDanceFloor(r.actions)),...getDanceFloor(earlier)];
  const danceUnavailable=base==='dancer'&&(state.currentNight===1||Array.from({length:state.playerCount},(_,i)=>i+1).filter(p=>!state.deadPlayers.includes(p)&&!danceUsed.includes(p)).length<3);
  const blackHistory = state.nightHistory.map(record => ({ ...record, actions: record.actions.filter(a => a.sourceRoleId === source || (source === 'black_market' && !a.sourceRoleId && a.roleId === source)) }));
  const blackState = getBlackMarketState(blackHistory,state.currentNight,false,ownerCard);
  const luckySkill = getLuckyNightSkill(blackState,state.currentNight,state.deadPlayers,state.gameMode,state.upperDeadPlayers);
  const active = !sealed && !danceUnavailable && fishCanAct(source, state.currentNight) && (actor !== undefined || base === 'black_market' && luckySkill !== null);
  const skills = getRoleSkills(source).filter(skill => skill.phases.includes('night') && skill.trigger === 'manual' && !skill.shared && (base !== 'black_market' || (skill.binding === 'blackMarketTarget' ? blackState.giftNight === undefined && actor !== undefined : skill.binding === 'luckyCheckTarget' ? luckySkill === 'check' : skill.binding === 'luckyPoisonTarget' && luckySkill === 'poison')));
  const action = { ownerCard, roleId: source, members: actor === undefined ? [] : [actor], ...values } as NightAction;
  const card = withActorCards({ ...action, roleId: base }, state.gameMode, state.upperDeadPlayers);
  const flags = getCardSkillFlags(card, [...state.nightHistory.filter(r => r.nightNumber < state.currentNight).flatMap(r => r.actions), ...earlier]);
  const button = (label: string, click: () => void, disabled = false) => <TouchableOpacity key={label} accessibilityLabel={label} disabled={disabled} style={[styles.actionBtn, { borderColor: Colors.primary, minWidth: '42%', flexGrow: 1 }, disabled && extra.disabled]} onPress={click}><Text style={[styles.actionBtnText, { color: Colors.text }]}>{label}</Text></TouchableOpacity>;
  const swap = (p: number) => applyMagicSwapTarget(p, getMagicSwap(earlier))!;
  const selectPlayer = (p: number) => {
    if (!field) {
      if (!canConfirmActiveCard(source, p, state.gameMode, state.playerCardMap, state.upperDeadPlayers, state.deadPlayers)) return;
      const max = state.selectedRoles.find(r => r.roleId === source)?.count ?? 0;
      if (!positions.includes(p) && positions.length >= max) return;
      setPositions(positions.includes(p) ? positions.filter(n => n !== p) : [...positions, p]); return;
    }
    if(field==='dancerTargets'&&danceUsed.includes(p))return;
    if (field === 'vampireTargets') { setCandidate(p); return; }
    const skill = skills.find(s => s.binding === field || s.extraBindings?.includes(field as any));
    if (!skill) { setValues({ ...values, [field]: p }); return; }
    const array = field === skill.binding && skill.input.type === 'players' && skill.input.max > 1;
    if (!array) setValues({ ...values, [field]: values[field] === p ? undefined : p });
    else {
      const current: number[] = values[field] ?? [];
      setValues({ ...values, [field]: current.includes(p) ? current.filter(n => n !== p) : [...current, p] });
    }
  };
  const finish = () => {
    if (base === 'medium' && values.mediumCheckTarget !== undefined) {
      if (!roleAt(swap(values.mediumCheckTarget))) { setError('請先確認查驗目標的生效身分。'); return; }
      action.mediumCheckRole = roleAt(swap(values.mediumCheckTarget));
    }
    if (base === 'black_market' && (values.blackMarketGift !== undefined || values.blackMarketTarget !== undefined)) {
      if (values.blackMarketGift === undefined || values.blackMarketTarget === undefined) { setError('請選擇禮物種類與送禮目標。'); return; }
      action.blackMarketTradeFailed = getRole(roleAt(values.blackMarketTarget))?.team === 'wolf';
    }
    if (base === 'black_market' && values.luckyCheckTarget !== undefined) action.luckyCheckResult = isWolfCheckRole(roleAt(values.luckyCheckTarget)) ? 'wolf' : 'good';
    if (base === 'black_market' && values.luckyPoisonTarget !== undefined) {
      action.luckyPoisonUser = blackState.luckyPlayer;
    }
    if (!positions.length && state.gameMode === 'single') { setError('請先登記角色位置，再確認是否發動技能。'); return; }
    state.captureNightStepSnapshot(state.currentStep);
    if (JSON.stringify(state.roleMembersMap[source] ?? []) !== JSON.stringify(positions)) state.setRoleMembers(source, positions);
    const live = getActiveNightRoleMembers(source, positions, state.gameMode, useGameStore.getState().roleMembersMap, useGameStore.getState().playerCardMap, state.upperDeadPlayers, state.deadPlayers);
    if (base === 'seer' && action.checkTarget !== undefined) {
      if (!roleAt(swap(action.checkTarget))) { setError('請先登記查驗目標的生效身分，不能將未知身分直接回報為好人。'); return; }
      action.checkResult = isWolfCheckRole(roleAt(swap(action.checkTarget))) ? 'wolf' : 'good';
    }
    const next = { ...action, members: active && actor !== undefined && live.includes(actor) ? [actor] : [], processedPlayers: actor === undefined ? [] : [actor] };
    if (!state.recordAction(next)) { setError('輸入無效：請檢查目標、已用次數、重複選擇、照耀限制及角色位置。'); return; }
    state.nextStep();
  };
  const sequence = vampireSequence((values.vampireTargets ?? []).map(swap), currentBoard, roleAt);

  const back = () => {
    if (state.currentStep > 0) state.rewindNightStep(state.currentStep - 1);
    else { state.rewindNightStep(0); if (state.currentNight > 1 && state.restoreDayCommitSnapshot()) navigation.navigate('Day'); else navigation.goBack(); }
  };
  useFocusEffect(React.useCallback(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => listener.remove();
  }, [state.currentStep, state.currentNight]));
  useEffect(() => { state.captureNightStepSnapshot(state.currentStep); }, [state.currentStep]);
  const columns = state.playerCount > 12 ? 5 : 4;
  const size = Math.min(72, Math.floor((Math.min(width, 390) - 32 - (columns - 1) * 6) / columns));
  const fieldSkill = skills.find(skill => skill.binding === field || skill.extraBindings?.includes(field as any));
  const chosen = field === null ? positions : field === 'vampireTargets' ? candidate === null ? [] : [candidate]
    : Array.isArray(values[field]) ? values[field] : typeof values[field] === 'number' ? [values[field]] : [];
  const info = (id?: string) => { const def = getRole(id); return def ? { name: def.name, teamColor: def.team === 'wolf' ? Colors.wolf : def.team === 'village' ? Colors.village : Colors.neutral } : undefined; };
  const mode = !actor ? '點選' + role.name + '是誰' : !active ? sealed ? '被木乃伊封印，確認後跳過' : '本晚無可發動技能，確認後繼續'
    : fieldSkill ? '點選' + fieldSkill.name + '目標' : '選擇技能';
  const displayName = FISH_ROLES.includes(base) && fishCanAct(source,state.currentNight) ? role.name.replace('漁民','漁人') : role.name;
  const selectedText = Object.entries(values).filter(([,v]) => v !== undefined).map(([key,v]) =>
    (skills.find(skill => skill.binding === key || skill.extraBindings?.includes(key as any))?.name ?? (key === 'sharpshooterTarget' ? '射擊目標' : '模式')) + '：' +
    (Array.isArray(v) ? v.map(p => p + '號').join('、') : typeof v === 'boolean' ? v ? '發動' : '不發動' : typeof v === 'number' ? v + '號' : v)).join('；');
  return <NightPage progress={state.currentStep / state.nightOrder.length * 100}
    header={<View style={styles.roleRow}>
      <Text style={styles.roleEmoji}>{role.emoji}</Text>
      <View style={{ flex: 1 }}><Text style={styles.roleName}>{displayName}{actor ? ' · ' + actor + '號' : ''}</Text><Text style={styles.modeLabel}>{mode}</Text></View>
      <HeaderMenuButton onBack={back} /><Text style={styles.stepBadge}>{state.currentStep + 1}/{state.nightOrder.length}</Text>
    </View>}
    players={<View style={[styles.grid, { maxWidth: 390, alignSelf: 'center', width: '100%' }]}>{Array.from({ length: state.playerCount }, (_, i) => i + 1).map(p => {
      const dead = state.deadPlayers.includes(p), selected = chosen.includes(p), pair = state.playerCardMap[p];
      const unavailable = dead || (field === null && !canConfirmActiveCard(source,p,state.gameMode,state.playerCardMap,state.upperDeadPlayers,state.deadPlayers));
      return <PlayerButton key={p} num={p} accessibilityLabel={p + '號'} size={size}
        bg={selected ? Colors.primary + '30' : Colors.surface} border={selected ? Colors.primary : Colors.surfaceLight}
        textColor={selected ? Colors.primary : Colors.text} label={selected ? field === null ? '📍' : '🎯' : undefined}
        sublabel={positions.includes(p) ? role.emoji : undefined} isDead={dead} disabled={unavailable}
        isDualMode={state.gameMode === 'dual'} upperRole={info(pair?.upper)} lowerRole={info(pair?.lower)} upperDead={state.upperDeadPlayers.includes(p)}
        onPress={() => selectPlayer(p)} />;
    })}</View>} footer={<TouchableOpacity accessibilityLabel="完成此步，繼續" style={styles.nextBtn} onPress={finish}><Text style={styles.nextBtnText}>{state.currentStep === state.nightOrder.length - 1 ? '完成 → 結束夜晚' : '完成 → 下一位'}</Text></TouchableOpacity>}>
    {role.team === 'wolf' && state.selectedRoles.some(r => roleMechanic(r.roleId) === 'sun_knight') && <Text style={styles.noActionText}>當晚照耀的實際玩家：{getIlluminated(earlier).join('、') || '無'}</Text>}
    {!active && <Text style={styles.noActionText}>{sealed ? '被封印，本晚技能失效' : FISH_ROLES.includes(base) && !fishCanAct(source,state.currentNight) ? '尚未轉化為漁人，本晚不能出刀' : actor ? '此角色目前無法行動' : '請先選擇角色位置'}</Text>}
    {active && <View style={[styles.actionRow, { flexWrap: 'wrap' }]}>{skills.map(skill => {
      const spent = skill.usage.scope === 'game' && (flags[skill.usage.stateFlag!] || state.nightHistory.some(record => record.actions.some(a => isSameSkillCard(a,card) && isSkillSelected(skill,a))));
      const selected = field === skill.binding || skill.input.type === 'decision' && !!values[skill.binding!];
      return <TouchableOpacity key={skill.id} accessibilityLabel={skill.name} disabled={!!spent}
        style={[styles.actionBtn, { minWidth: '42%', borderColor: selected ? Colors.primary : Colors.surfaceLight, backgroundColor: selected ? Colors.primary + '30' : Colors.surfaceLight }, spent && extra.disabled]}
        onPress={() => {
          setError(''); if (skill.input.type === 'decision') { setValues({ ...values, [skill.binding!]: !values[skill.binding!] }); return; }
          if (skill.input.type === 'none' || !skill.binding) return;
          if (field === skill.binding) { setField(null); return; }
          const reset = { ...values };
          for (const group of role.skillGroups ?? []) if (group.skillIds.includes(skill.id)) for (const other of skills) if (other.id !== skill.id && group.skillIds.includes(other.id) && other.binding) delete reset[other.binding];
          if (base === 'shaman') reset.shamanMode = state.lastDayExiledRoleId ? getRole(state.lastDayExiledRoleId)?.team === 'wolf' ? 'knife' : 'shield' : 'none';
          if (base === 'blind_swordsman') { reset.blindSwordsmanMode = skill.when?.equals; if (skill.when?.equals === 'monk_vote') reset.blindSwordsmanTarget = state.monkVoteTarget ?? undefined; }
          setValues(reset); setField(skill.binding);
        }}><Text style={[styles.actionBtnText, { color: spent ? Colors.textMuted : selected ? Colors.primary : Colors.text }]}>{skill.name}{spent ? '（已使用）' : selected ? ' ✓' : ''}</Text></TouchableOpacity>;
    })}</View>}
    {active && base === 'medium' && values.mediumCheckTarget !== undefined && <Text style={styles.infoCardBody}>查驗身分：{getRole(roleAt(swap(values.mediumCheckTarget)))?.name ?? '尚未登記'}</Text>}
    {active && base === 'black_market' && blackState.giftNight === undefined && actor !== undefined && <View style={styles.actionRow}>{(['check','poison','gun'] as const).map(gift => button(gift === 'check' ? '送查驗' : gift === 'poison' ? '送毒藥' : '送獵槍', () => { setValues({ ...values, blackMarketGift:gift }); setField('blackMarketTarget'); }))}</View>}
    {active && base === 'sharpshooter' && values.sharpshooterDeclared && button('選擇射擊目標', () => setField('sharpshooterTarget'))}
    {active && ['old_fisherman','explorer'].includes(base) && button(base === 'old_fisherman' ? '回報最近漁人方向' : '回報最近狼人方向', () => {
      const result = nearestFisher(swap(actor!),state.playerCount,state.deadPlayers,base === 'old_fisherman' ? roleAt : p => getRole(roleAt(p))?.team === 'wolf' ? 'fisher_heavy' : undefined,base === 'old_fisherman' ? state.currentNight : 1);
      setError(base === 'explorer' && result === '等距' ? '未知' : result);
    })}
    {base === 'gravedigger' && active && <Text style={styles.infoCardBody}>昨日放逐者資訊：{state.lastDayExileInfo && (state.gameMode === 'single' || !state.deadPlayers.includes(state.lastDayExileInfo.player)) ? getRole(roleAt(state.lastDayExileInfo.player))?.team === 'wolf' ? '狼人' : '好人' : '無可回報資訊'}</Text>}
    {active && base === 'seer' && values.checkTarget !== undefined && <>
      <View style={[styles.checkResultCard, { borderColor: Colors.primary }]}><Text style={[styles.checkResultText,{ color: Colors.text }]}>查驗結果：{roleAt(swap(values.checkTarget)) ? isWolfCheckRole(roleAt(swap(values.checkTarget))) ? '狼人' : '好人' : '請先補登目標身分'}</Text></View>
      {!roleAt(swap(values.checkTarget)) && <View style={styles.thiefRoleGrid}>{state.selectedRoles.map(r => button('登記為' + getRole(r.roleId)?.name, () => state.setPlayerCardRole(swap(values.checkTarget),state.gameMode === 'dual' && state.upperDeadPlayers.includes(swap(values.checkTarget)) ? 'lower' : 'upper',r.roleId),Object.values(state.playerCardMap).filter(pair => pair.upper === r.roleId || pair.lower === r.roleId).length >= r.count))}</View>}
    </>}
    {field === 'vampireTargets' && <>
      <Text style={styles.noActionText}>{sequence.available ? '仍可吸血；選擇目標後確認，可隨時停手' : '本晚吸血次數已用完'}</Text>
      {sequence.reports.map((line,i) => <Text key={i} style={styles.infoCardBody}>{line}</Text>)}
      {candidate !== null && <>
        {!roleAt(swap(candidate)) && <View style={styles.thiefRoleGrid}>{state.selectedRoles.filter(r => r.count > 0).map(r => button('登記為' + getRole(r.roleId)!.name, () => state.setPlayerCardRole(swap(candidate),state.gameMode === 'dual' && state.upperDeadPlayers.includes(swap(candidate)) ? 'lower' : 'upper',r.roleId)))}</View>}
        {button('確認吸血' + candidate + '號', () => {
          const targets = [...(values.vampireTargets ?? []),candidate]; const result = vampireSequence(targets.map(swap),currentBoard,roleAt);
          if (getIlluminated(earlier).includes(swap(candidate))) { setError('實際目標受到照耀，不能指定'); return; }
          if (result.error) { setError(result.error); return; } setValues({ ...values,vampireTargets:targets }); setCandidate(null); setError('');
        },!sequence.available)}
      </>}
    </>}
    {selectedText !== '' && <Text style={styles.noActionText}>{selectedText}</Text>}
    {error !== '' && <Text style={[styles.noActionText,{ color: Colors.warning }]}>{error}</Text>}
    
  </NightPage>;
}
const extra = StyleSheet.create({ disabled: { opacity: 0.4 } });
