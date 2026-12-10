import {getPlayerStatusMarkers,getGuardedPlayers,getPoisonedPlayers} from '../utils/playerStatusMarkers';
import { archiveCurrentGame } from '../store/gameHistory';
import { useHostHeader } from '../components/useHostHeader';
import { dayStyles as shared } from '../theme/dayStyles';
import PlayerButton from '../components/PlayerButton';
import HeaderMenuButton from '../components/HeaderMenuButton';
import React, { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { Colors } from '../theme/colors';
import { ROLES, roleMechanic, canRoleSelfDestruct, getRole, isRoleAvailableInMode } from '../data/roles';
import { useGameStore, getNightDeathAbilityStatus, getBlackMarketState, canPlayerSelfDestruct, getPreviousDreamwalkerTarget } from '../store/gameStore';
import {
  answerSequencePrince, sequencePrinceCandidates, enterDualPkRound, createDualFlow, advanceDualStage, activeCard, cardRole, livingPlayers, isCardDead,
  answerChoice, choiceTargets, choiceTargetCard, electSheriff, useDaySkill, votePlayer, voteTargets,
  registerActiveRole, recordMonkVote, type DualFlow, type DualStage,
} from '../game/dualFlow';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Day'>;
const titles: Record<DualStage, string> = {
  prince_review:'定序王子確認', prince_speech:'定序王子額外發言', sheriff: '競選警長', night_results: '公布夜間結果', day_switch: '白天身分切換',
  speech: '發言', vote: '投票放逐', blood_results: '血月真結果與夜間結算',
  blood_switch: '血月後白天身分切換', night_switch: '進入夜晚・身分切換',
  next_night: '夜間技能操作', ended: '遊戲結束',
};
const choiceNames = { hunter: '獵人開槍', wolf_king: '狼王帶人', white_wolf: '白狼王帶人', bishop: '主教查驗與傳承', badge: '警徽移交' };

export default function DualDayScreen() {
  const navigation = useNavigation<Nav>();
  const store = useGameStore();
  const flow = store.dualFlow;
  const isDual = store.gameMode === 'dual';
  const { width } = useWindowDimensions();
  const [dayActionOpen, setDayActionOpen] = useState(false);
  const [selectingVoters, setSelectingVoters] = useState(false);
  const [voteReview, setVoteReview] = useState(false);
  const [executioner, setExecutioner] = useState<number | undefined>();
  const [voters, setVoters] = useState<number[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  const [actor, setActor] = useState<number | null>(null);
  const [reveal, setReveal] = useState<number | null>(null);
  const update = (next: DualFlow) => { if (next !== flow) { store.setDualFlow(next); if(next.stage==='prince_speech'){setVoters([]);setExecutioner(undefined);setVoteReview(false);} setTarget(null); setActor(null); setDayActionOpen(false); setSelectingVoters(false); } };

  useEffect(() => {
    if (store.dualFlow || store.winResult) return;
    store.setDualFlow(createDualFlow({ badgeEnabled:store.badgeEnabled, ruleOptions: store.ruleOptions, bloodMoonSealedNight: store.bloodMoonSealedNight, lovers: store.cupidLovers, slaves: store.slaveTraderSlaves, mode: store.gameMode, singleWinRule: store.singleWinRule, boardBefore: store.boardState, night: store.currentNight, playerCount: store.playerCount,
      selectedRoles: store.selectedRoles, cards: store.playerCardMap, members: store.roleMembersMap,
      upperDead: store.upperDeadPlayers, dead: store.deadPlayers, actions: store.nightActions,
      history: store.nightHistory, goldenBabies: store.goldenBabyPlayers, burns: store.fireWolfBurnRecords,
      previousDreamTarget: getPreviousDreamwalkerTarget(store.nightHistory, store.currentNight),
      sheriff: store.sheriffPlayer, usedSkills: store.usedDaySkillCards, bishops: store.bishopLineages,
      sheriffExplosionRule: store.sheriffExplosionRule, sheriffExplosionCount: store.sheriffExplosionCount,
      sheriffBadgeDestroyed: store.sheriffBadgeDestroyed,
      prepared: store.nightHistory.find(record => record.nightNumber === store.currentNight)?.settlement,
    }), false);
  }, [store.dualFlow, store.winResult]);

  useEffect(() => { setVoters([]); setVoteReview(false); setExecutioner(undefined); setTarget(null); setActor(null); }, [store.currentNight]);
  const back = () => {
    if (reveal !== null || selectingVoters || dayActionOpen) { setReveal(null); setSelectingVoters(false); setDayActionOpen(false); setActor(null); setTarget(null); return; }
    if (voteReview && flow?.stage === 'vote') { setVoteReview(false); setExecutioner(undefined); return; }
    setTarget(null); setActor(null); setReveal(null);
    if (store.dualFlowUndo.length) { store.undoDualFlow(); return; }
    store.setDualFlow(null);
    store.rewindNightStep(Math.max(0, store.nightOrder.length - 1));
    navigation.navigate('Night');
  };
  useFocusEffect(React.useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => subscription.remove();
  }, [store.dualFlowUndo.length, store.nightOrder.length, reveal, selectingVoters, dayActionOpen, voteReview]));
  useHostHeader(navigation, '第 ' + store.currentNight + ' 天', store.resetGameProgress);
  const home = async () => { await archiveCurrentGame({ outcome: useGameStore.getState().winResult ? 'win' : 'abandoned' }); navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] })); };
  if (!flow) return <View style={styles.page}><Text style={styles.title}>{store.winResult?.reason ?? '準備白天流程…'}</Text>{store.winResult && <TouchableOpacity style={styles.primary} onPress={home}><Text style={styles.buttonText}>回首頁</Text></TouchableOpacity>}</View>;

  const pending = flow.pending[0];
  const living = livingPlayers(flow);
  const players = Array.from({ length: flow.context.playerCount }, (_, i) => i + 1);
  const roleName = (player: number) => getRole(cardRole(flow, activeCard(flow, player)))?.name ?? '尚未登記';
  const label = (player: number) => `${player}號${isDual ? ' ' + (activeCard(flow,player).slot === 'upper' ? '上牌' : '下牌') : ''}・${roleName(player)}`;
  const actorRole = actor === null ? undefined : cardRole(flow, activeCard(flow, actor));
  const usedKnight = actor !== null && flow.usedSkills.includes(`knight.duel:${actor}:${activeCard(flow, actor).slot}`);
  const canAct = !pending && !flow.winner && ['sheriff', 'speech', 'vote'].includes(flow.stage);
  const size = Math.min(72, Math.floor((Math.min(width,390) - 32 - (players.length > 12 ? 4 : 3) * 6) / (players.length > 12 ? 5 : 4)));
  const roleInfo = (id?: string) => { const def = getRole(id); return def ? { name: def.name, teamColor: def.team === 'wolf' ? Colors.wolf : def.team === 'village' ? Colors.village : Colors.neutral } : undefined; };
  const grid = (allowed: number[], onSelect: (player: number) => void, selected = target, multiple?: number[]) => <View testID="host-player-grid" style={[shared.grid,{ maxWidth:390, width:'100%', alignSelf:'center' }]}>{players.map(player => {
    const card = activeCard(flow,player), dead = isCardDead(flow,card), pair = flow.context.cards[player];
    const chosen = multiple ? multiple.includes(player) : selected === player;
    return <PlayerButton key={player} num={player} size={size} accessibilityLabel={label(player) + (allowed.includes(player) ? '' : ' 不可選')}
      bg={chosen ? Colors.danger + '25' : Colors.surface} border={chosen ? Colors.danger : Colors.surfaceLight} textColor={chosen ? Colors.danger : Colors.text}
      statusMarkers={getPlayerStatusMarkers({player,isDead:dead,lastNightActions:flow.context.actions,
        guardedPlayers:flow.nightAnnounced && flow.nightResolved ? getGuardedPlayers(flow.context.actions):[],
        poisonedPlayers:flow.nightAnnounced && flow.nightResolved ? getPoisonedPlayers(flow.context.actions):[],
        blackMarket:getBlackMarketState([...flow.context.history.filter(r=>r.nightNumber!==flow.context.night),{nightNumber:flow.context.night,actions:flow.context.actions,summary:[]}],flow.context.night,true),
        cannotShoot:flow.nightAnnounced && flow.nightResolved && ['hunter','wolf_king'].includes(roleMechanic(cardRole(flow,card))??'') && getNightDeathAbilityStatus(player,flow.context.actions,flow.context.members,flow.context.cards,flow.context.upperDead,flow.context.previousDreamTarget,flow.context.lovers,flow.context.mode,flow.context.burns)!=='can_trigger',
        lostVote:store.ruleOptions.idiotFlippedCanVote===false && flow.usedSkills.includes('idiot.flip:'+player+':'+card.slot),
        idiotFlipped:flow.usedSkills.includes('idiot.flip:'+player+':'+card.slot)}).map(m=>m.text).concat(flow.usedSkills.includes('sequence_prince.rewind:'+player+':'+card.slot)?['🤴翻牌']:[])}
      label={chosen ? '✓' : undefined} sublabel={flow.sheriff === player ? '⭐' : undefined} isDead={dead} disabled={!allowed.includes(player)}
      isDualMode={isDual} upperRole={roleInfo(pair?.upper)} lowerRole={roleInfo(pair?.lower)} upperDead={card.slot === 'lower'} onPress={() => onSelect(player)} />;
  })}</View>;
  const button = (text: string, onPress: () => void, disabled = false) => <TouchableOpacity accessibilityLabel={text} disabled={disabled} onPress={onPress} style={[styles.primary, !/^(確認|公布|競選完成|發言完成|夜間|開始|儲存)/.test(text) && styles.secondary, disabled && styles.disabled]}><Text style={styles.buttonText}>{text}</Text></TouchableOpacity>;
  const next = () => {
    if (flow.stage === 'next_night') {
      if (store.commitDualFlow()) navigation.navigate('Night');
      return;
    }
    update(advanceDualStage(flow));
  };
  const nextLabel = flow.stage === 'night_results'
    ? flow.bloodMoon ? '公布假結果：平安夜，繼續白天' : flow.nightResolved ? isDual ? '夜間連鎖完成，進入身分切換' : '夜間結果確認，進入發言' : '公布真結果並執行夜間死亡結算'
    : flow.stage === 'blood_results' ? flow.nightResolved ? isDual ? '夜間連鎖完成，補做白天身分切換' : '確認夜間結果，結束白天' : '公布真結果並執行延後夜間結算'
    : flow.stage === 'day_switch' || flow.stage === 'blood_switch' ? '確認切換：啟用夜間上牌死亡者的下牌'
    : flow.stage === 'night_switch' ? '確認切換：啟用日間上牌死亡者的下牌'
    : flow.stage === 'next_night' ? '開始下一晚技能操作'
    : flow.stage === 'sheriff' ? '競選完成，進入公布夜間結果'
    : flow.stage === 'prince_speech' ? '王子發言完成，重新投票' : '發言完成，進入投票';

  const stageTitle = flow.stage === 'vote' && voteReview ? '放逐結果' : titles[flow.stage];
  const stageProgress = { prince_review:78,prince_speech:70,sheriff:0, night_results:25, day_switch:35, speech:50, vote:75, blood_results:85, blood_switch:90, night_switch:95, next_night:100, ended:100 }[flow.stage];
  return <View style={shared.container}>
    <View style={shared.progressBar}><View style={[shared.progressFill,{ width:stageProgress + '%' as any }]} /></View>
    <View style={shared.header}><Text style={shared.headerEmoji}>{flow.stage === 'sheriff' ? '⭐' : flow.stage === 'speech' ? '💬' : flow.stage === 'vote' ? '🗳️' : '📢'}</Text>
      <View style={{ flex:1 }}><Text style={shared.headerTitle}>第 {flow.context.night} 天 · {stageTitle}</Text><Text style={styles.hint}>{flow.sheriff === null ? '無警長' : '警長：' + flow.sheriff + '號'} · {living.length} 名存活玩家</Text></View>
      <HeaderMenuButton onBack={back} />
    </View>
    <ScrollView style={shared.scroll} contentContainerStyle={shared.scrollPad}>
    {flow.winner ? <View style={styles.panel}>
      <Text style={styles.title}>{flow.winner.winner === 'wolf' ? '狼人勝利' : '好人勝利'}</Text>
      <Text style={styles.text}>{flow.winner.reason}</Text>
      <Text style={styles.hint}>勝利已鎖定，後續死亡技能與階段停止。</Text>
      {button('儲存結果並回首頁', () => { store.commitDualFlow(); home(); })}
    </View> : pending ? <View style={styles.panel}>
      <Text style={styles.title}>{pending.player}號・{choiceNames[pending.kind]}</Text>
      <Text style={styles.hint}>{pending.timing === 'night' ? '夜間死亡連鎖，沿用該晚牌位與效果' : '日間死亡連鎖'}。勝利判定已完成且尚無勝方。</Text>
      {grid(choiceTargets(flow, pending), setTarget)}
      {pending.kind === 'bishop' && target !== null && <Text style={styles.text}>查驗結果：{getRole(cardRole(flow, choiceTargetCard(flow, pending, target)))?.name ?? '請先補登目標身分'}</Text>}
      {button('確認指定目標', () => update(answerChoice(flow, target)), target === null || (pending.kind === 'bishop' && cardRole(flow, choiceTargetCard(flow, pending, target)) === undefined))}
      {button(pending.kind === 'badge' ? '撕毀警徽' : '不發動／沒有有效目標', () => update(answerChoice(flow, null)), pending.kind === 'bishop' && choiceTargets(flow, pending).length > 0)}
    </View> : <>
      {flow.stage === 'prince_review' && <View style={styles.panel}>
        <Text style={styles.text}>先確認定序王子是否翻牌重投，再結算放逐；被選為放逐對象的王子仍可發動。</Text>
        {sequencePrinceCandidates(flow).map(p=>button(p+'號定序王子發動，翻牌重新投票',()=>update(answerSequencePrince(flow,p))))}
        {button('定序王子不發動，確認原投票',()=>update(answerSequencePrince(flow,null)))}
      </View>}
      {flow.stage === 'prince_speech' && <Text style={styles.text}>僅定序王子額外發言一次；期間不能自爆或騎士決鬥。</Text>}
      {flow.stage === 'sheriff' && !dayActionOpen && <View style={styles.panel}>
        <Text style={styles.text}>請選擇警長；夜間資訊將於競選後公布。</Text>
        {!dayActionOpen && grid(living, setTarget)}
        {button('設定警長', () => update(electSheriff(flow, target)), target === null || flow.sheriffBadgeDestroyed)}
        {button('本局無警長／無人當選', () => update(electSheriff(flow, null)))}
        {flow.sheriffBadgeDestroyed && <Text style={styles.hint}>警上自爆規則已使警徽流失。</Text>}
      </View>}
      {(flow.stage === 'night_results' || flow.stage === 'blood_results') && <View style={styles.panel}>
        <Text style={styles.text}>{flow.bloodMoon && flow.stage === 'night_results'
          ? '血月：公布平安夜、熊沒有叫；此時不進行真實死亡結算。'
          : flow.nightResolved ? `夜間死亡：${flow.deaths.filter(death => death.timing === 'night').map(death => `${death.player}號${isDual ? death.slot === 'upper' ? '上牌' : '下牌' : ''}`).join('、') || '無，平安夜'}`
          : '確認後整批處理夜間死亡、結算前連鎖、勝利判定及結算後技能。'}</Text>
        {flow.nightResolved && Object.keys(flow.boardState?.health ?? {}).length > 0 && <Text style={styles.hint}>血量：{Object.entries(flow.boardState?.health ?? {}).map(([p,value]) => p + '號 ' + value).join('、')}</Text>}
        {flow.nightResolved && Object.keys(flow.boardState?.pressure ?? {}).length > 0 && <Text style={styles.hint}>壓力：{Object.entries(flow.boardState?.pressure ?? {}).map(([p,value]) => p + '號 ' + value + '層').join('、')}</Text>}
        {flow.nightResolved && flow.context.actions.filter(action => action.roleId === 'bear_tamer' && action.members.length > 0).map((action, index) => <Text key={index} style={styles.text}>訓熊師 {action.members.join('、')} 號：{action.bearTamerResult === 'growl' ? '熊叫了' : '熊沒有叫'}</Text>)}
      </View>}
      {['day_switch', 'blood_switch', 'night_switch'].includes(flow.stage) && <View style={styles.panel}>
        <Text style={styles.text}>死亡連鎖已處理完成。只有這個切換階段會啟用下牌；不會額外扣牌，也不會讓舊效果轉移到下牌。</Text>
        {grid([], () => {})}
      </View>}
      {flow.stage === 'speech' && !dayActionOpen && <View style={styles.panel}><Text style={styles.text}>發言環節</Text>{!dayActionOpen && grid(living, player => { setActor(player); setTarget(null); setDayActionOpen(true); },actor)}</View>}
      {flow.stage === 'vote' && !dayActionOpen && <View style={styles.panel}>
        <Text style={styles.text}>選擇放逐對象；烏鴉限制只作用於當晚指定且仍生效的那張牌。</Text>
        {!dayActionOpen && !selectingVoters && grid(voteTargets(flow), setTarget)}
        {flow.context.selectedRoles.some(r => roleMechanic(r.roleId) === 'guilt') && <>
          <Text style={styles.text}>登記最終成功放逐票的投票者（不含警長選舉或進入PK的票）：{voters.join('、') || '無'}</Text>
          {button(selectingVoters ? '票型登記完成' : '登記投票者', () => { setSelectingVoters(!selectingVoters); setDayActionOpen(false); })}
          {selectingVoters && grid(living,p => setVoters(voters.includes(p) ? voters.filter(n => n !== p) : [...voters,p]),null,voters)}
        </>}
        {living.some(p => roleMechanic(cardRole(flow, activeCard(flow, p))) === 'executioner') && <>
          {button('公布票型，確認劊子手是否發動', () => setVoteReview(true))}
          {voteReview && <>
            <Text style={styles.text}>請上帝確認劊子手是否發動；若發動，重新選擇放逐目標，全部存活玩家的票改投該目標。</Text>
            {living.filter(p => roleMechanic(cardRole(flow, activeCard(flow, p))) === 'executioner').map(p => button(`${p}號劊子手${executioner === p ? '已發動' : '發動改票'}`, () => setExecutioner(executioner === p ? undefined : p)))}
            {button('劊子手不發動', () => setExecutioner(undefined))}
          </>}
        </>}

        {flow.voteRound !== 2 && button('平票，進入第二輪（PK）投票',()=>update(enterDualPkRound(flow)))}
        {button('流票', () => update(votePlayer(flow, null)))}
        {living.some(player => cardRole(flow, activeCard(flow, player)) === 'monk') && <>
          {button('記錄僧侶票型', () => { if (target !== null) update(recordMonkVote(flow, target)); }, target === null)}
          <Text style={styles.hint}>僧侶票型：{flow.monkVoteCard ? `${flow.monkVoteCard.player}號${isDual ? flow.monkVoteCard.slot === 'upper' ? '上牌' : '下牌' : ''}` : '未記錄'}</Text>
        </>}
      </View>}
      {canAct && <View style={styles.panel}>
        {button(dayActionOpen ? '收起日間技能' : '日間技能', () => { setDayActionOpen(!dayActionOpen); setSelectingVoters(false); setActor(null); setTarget(null); })}
        {dayActionOpen && actor === null && <><Text style={styles.hint}>選擇技能發動者</Text>{grid(living,p => { setActor(p); setTarget(null); },actor)}</>}
        {dayActionOpen && actor !== null && <>
          <Text style={styles.text}>{label(actor)}</Text>{button('選擇其他發動者', () => { setActor(null); setTarget(null); })}
          {cardRole(flow, activeCard(flow, actor)) === undefined && button('補登這張生效牌', () => setReveal(actor))}
          {canPlayerSelfDestruct(actor, store.gameMode, flow.context.members, flow.context.cards, store.upperDeadPlayers, store.deadPlayers, { gargoyleMode: store.ruleOptions.gargoyleMode, bigGrayWolfCanSelfDestruct: store.ruleOptions.bigGrayWolfCanSelfDestruct, selectedRoles: flow.context.selectedRoles, nightActions: flow.context.actions, nightHistory: flow.context.history, currentNight: flow.context.night, fireWolfUsed: store.fireWolfUsed }) && ['sheriff', 'speech'].includes(flow.stage) && (actorRole !== 'old_rogue' || flow.stage === 'speech') && button('確認自爆', () => update(useDaySkill(flow, actor, 'self_destruct')))}
          {roleMechanic(actorRole) === 'knight' && !usedKnight && <>
            <Text style={styles.hint}>騎士決鬥目標</Text>{grid(living.filter(player => player !== actor), setTarget)}
            {button('確認決鬥', () => update(useDaySkill(flow, actor, 'knight', target ?? undefined)), target === null || cardRole(flow, activeCard(flow, target)) === undefined)}
          </>}
        </>}
      </View>}


    </>}
    {reveal !== null && <View style={styles.panel}>
      <Text style={styles.title}>補登 {reveal} 號生效牌</Text>
      {ROLES.filter(role => !role.isExtraOption && isRoleAvailableInMode(role.id, store.gameMode) && flow.context.selectedRoles.some(entry => entry.roleId === role.id && entry.count > 0)).map(role => <View key={role.id}>{button(role.name, () => {
        const next = registerActiveRole(flow, reveal, role.id);
        if (next !== flow) { update(next); setReveal(null); }
      }, registerActiveRole(flow, reveal, role.id) === flow)}</View>)}
      {button('取消補登', () => setReveal(null))}
    </View>}
    </ScrollView>
    {!pending && !flow.winner && flow.stage !== 'prince_review' && !dayActionOpen && !selectingVoters && <View style={shared.footer}>
      {flow.stage === 'vote' ? button('確認放逐並執行死亡結算', () => update(votePlayer(flow,target,voters,executioner)),target === null || cardRole(flow,activeCard(flow,target)) === undefined || (living.some(p => roleMechanic(cardRole(flow,activeCard(flow,p))) === 'executioner') && !voteReview))
        : button(nextLabel,next)}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: Colors.background }, content: { padding: 16, paddingBottom: 40 },
  title: { color: Colors.text, fontSize: 16, fontWeight: 'bold', marginBottom: 10 },
  text: { color: Colors.text, fontSize: 12, lineHeight: 18, marginBottom: 8 },
  hint: { color: Colors.textMuted, fontSize: 13, lineHeight: 20, marginBottom: 8 },
  small: { color: Colors.textDim, fontSize: 11, textAlign: 'center' },
  panel: { gap:8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  player: { width: '22%', minHeight: 78, padding: 5, justifyContent: 'center', borderWidth: 1, borderColor: Colors.surfaceLight, borderRadius: 10 },
  playerNumber: { color: Colors.text, fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginBottom: 3 },
  selected: { borderColor: Colors.primary, backgroundColor: Colors.primary + '25' },
  dead: { backgroundColor: Colors.background }, disabled: { opacity: 0.4 },
  primary: { backgroundColor: Colors.primary, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10, marginTop: 4 },
  secondary: { backgroundColor: Colors.surfaceLight, borderColor: Colors.surfaceLight, borderWidth:1 },
  buttonText: { color: '#fff', textAlign: 'center', fontWeight: 'bold', fontSize: 13 },
  link: { color: Colors.text, fontSize: 16, padding: 8 },
});
