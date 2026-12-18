import NightPage from '../components/NightPage';
import PlayerButton from '../components/PlayerButton';
import HeaderMenuButton from '../components/HeaderMenuButton';
import { nightStyles as styles } from '../theme/nightStyles';
import { useHostHeader } from '../components/useHostHeader';
import React, { useEffect, useState } from 'react';
import { BackHandler, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { getRole } from '../data/roles';
import { useGameStore, getActiveNightRoleMembers } from '../store/gameStore';
import { canConfirmActiveCard, type PendingIdentityConfirmation } from '../game/identityConfirmation';
import { Colors } from '../theme/colors';

export default function SpecialIdentityScreen({ requirement }: { requirement: PendingIdentityConfirmation }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'Night'>>();
  const state = useGameStore();
  useHostHeader(navigation, '第 ' + state.currentNight + ' 晚', state.resetGameProgress);
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [error, setError] = useState('');
  const task = requirement.tasks[index];
  const known = task.roleId ? getActiveNightRoleMembers(task.roleId, state.roleMembersMap[task.roleId] ?? [], state.gameMode,
    state.roleMembersMap, state.playerCardMap, state.upperDeadPlayers, state.deadPlayers) : [];
  const selected = answers[task.id] ?? known;
  const proposed = { ...state.playerCardMap };
  for (const step of requirement.tasks) if (step.roleId) for (const player of answers[step.id] ?? []) {
    const slot = state.gameMode === 'dual' && state.upperDeadPlayers.includes(player) ? 'lower' : 'upper';
    proposed[player] = { ...proposed[player], [slot]: step.roleId };
  }
  const back = () => {
    setError('');
    if (index > 0) { setIndex(index - 1); return; }
    state.rewindNightStep(0);
    if (state.currentNight > 1 && state.restoreDayCommitSnapshot()) navigation.navigate('Day');
    else if (navigation.canGoBack()) navigation.goBack();
  };
  useEffect(() => { state.captureNightStepSnapshot(0); }, []);

  useFocusEffect(React.useCallback(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => listener.remove();
  }, [index]));
  const complete = () => {
    const next = { ...answers, [task.id]: [...selected] };
    setAnswers(next); setError('');
    if (index + 1 < requirement.tasks.length) { setIndex(index + 1); return; }
    state.captureNightStepSnapshot(0);
    if (!state.confirmSpecialIdentity(requirement.key, next)) setError('確認未完成：請檢查角色張數、生效牌位及是否有重複指定。');
  };

  const columns = state.playerCount > 12 ? 5 : 4;
  const size = Math.min(72,Math.floor((Math.min(width,390) - 32 - (columns-1)*6) / columns));
  const info = (id?: string) => { const role = getRole(id); return role ? { name:role.name,teamColor:role.team === 'wolf' ? Colors.wolf : role.team === 'village' ? Colors.village : Colors.neutral } : undefined; };
  return <NightPage progress={index / requirement.tasks.length * 100}
    header={<View style={styles.roleRow}><Text style={styles.roleEmoji}>🪪</Text><View style={{ flex:1 }}>
      <Text style={styles.roleName}>特殊確認身分階段</Text><Text style={styles.modeLabel}>{getRole(requirement.sourceRoleId)?.name} · {task.roleId ? '確認' + getRole(task.roleId)?.name + '位置' : '主持人確認'}</Text>
    </View><HeaderMenuButton onBack={back} /><Text style={styles.stepBadge}>{index+1}/{requirement.tasks.length}</Text></View>}
    players={task.roleId ? <View style={[styles.grid,{ maxWidth:390,alignSelf:'center',width:'100%' }]}>{Array.from({ length:state.playerCount },(_,i)=>i+1).map(player=>{
      const allowed = canConfirmActiveCard(task.roleId!,player,state.gameMode,proposed,state.upperDeadPlayers,state.deadPlayers);
      const chosen = selected.includes(player), pair = state.playerCardMap[player];
      return <PlayerButton key={player} num={player} accessibilityLabel={'確認' + getRole(task.roleId)?.name + ' ' + player + '號'} size={size}
        bg={chosen ? Colors.primary + '30' : Colors.surface} border={chosen ? Colors.primary : Colors.surfaceLight} textColor={chosen ? Colors.primary : Colors.text}
        label={chosen ? '✓' : undefined} isDead={state.deadPlayers.includes(player)} disabled={!allowed} isDualMode={state.gameMode === 'dual'}
        upperRole={info(pair?.upper)} lowerRole={info(pair?.lower)} upperDead={state.upperDeadPlayers.includes(player)}
        onPress={()=>{ setAnswers({ ...answers,[task.id]:chosen ? selected.filter(p=>p!==player) : [...selected,player] });setError(''); }} />;
    })}</View> : <View style={[styles.infoCard,{ borderColor:Colors.surfaceLight }]}><Text style={styles.infoCardBody}>{task.prompt}</Text></View>} footer={<TouchableOpacity style={styles.nextBtn} onPress={complete}><Text style={styles.nextBtnText}>{index+1 === requirement.tasks.length ? '確認完成，繼續夜晚流程' : '確認身分，下一項'}</Text></TouchableOpacity>}>
    {task.roleId && <Text style={styles.noActionText}>{task.prompt}</Text>}
    <Text style={styles.infoCardBody}>僅確認身分，不發動技能、不消耗次數。{state.gameMode === 'dual' ? '只登記當前生效牌。' : '請確認存活角色的位置。'}</Text>
    {!!error && <Text style={[styles.noActionText,{ color:Colors.warning }]}>{error}</Text>}
    
  </NightPage>;
}
