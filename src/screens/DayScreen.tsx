import { useHostHeader } from '../components/useHostHeader';
import { isNewRole } from '../data/roles';
﻿import React, { useState, useEffect, useRef } from 'react';
import {
  BackHandler, View, Text, StyleSheet, TouchableOpacity, ScrollView, useWindowDimensions,
} from 'react-native';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { Colors } from '../theme/colors';
import { ROLES, getRoleTeam, canRoleSelfDestruct, selfDestructEndsDay as roleSelfDestructEndsDay,
  getRoleSkill, getDeathActionSkill, getSkillTargetError, getSkillInputError, isSkillSpent,
} from '../data/roles';
import {
  useGameStore, canPlayerSelfDestruct,
  computeNightDeaths,
  getMagicSwap,
  getTricksterExileSwap,
  resolveTricksterExile,
  applyMagicSwapTarget,
  getPreviousDreamwalkerTarget,
  resolveAutomaticDeathRounds,
  getDeathSkillTriggers,
  isDreamwalkerDeathForPlayer,
  getActiveRoleAtPhaseStart,
  getMechWolfState,
  getMechWolfSkillForRole,
  getNightDeathAbilityStatus,
  getBlackMarketState,
  getBlackMarketGunHolder,
  resolveTimedDeathSkillTarget,
  computeWinResult,
  projectDeathState, projectPhaseDeaths, getSkillCardKey,
  shouldShowSheriffStepForState,
  buildDeathCauseMap,
  getNightDeathCauseMap,
  DeathCauseMap,
  DeathRecord,
  WinResult,
} from '../store/gameStore';
import PlayerButton, { RoleInfo } from '../components/PlayerButton';
import HeaderMenuButton from '../components/HeaderMenuButton';
import ConfirmModal from '../components/ConfirmModal';
import { getDayDeathSkillSkipConfirm, getSequencePrinceSkipConfirm, SkipConfirm } from '../utils/skipConfirm';
import { getGuardedPlayers, getPoisonedPlayers, getPlayerStatusMarkers } from '../utils/playerStatusMarkers';
import { archiveCurrentGame } from '../store/gameHistory';
import { hasNightDeathStepTransientState } from '../utils/dayBackState';
import PhaseAmbience from '../components/PhaseAmbience';
import PhaseTransition from '../components/PhaseTransition';
import DualDayScreen from './DualDayScreen';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Day'>;
type NightAbility = 'none' | 'hunter' | 'wolfking';
type ExileAbility = 'none' | 'hunter' | 'wolfking' | 'idiot';
type BadgeAction  = 'handover' | 'tear' | null;
type KnightResult = 'wolf' | 'good' | null;
type SpeechDeathNotice = 'self_destruct' | 'knight_good' | 'knight_wolf' | null;

export default function DayScreen() {
  const mode = useGameStore(state => state.gameMode);
  const newRoles = useGameStore(state => state.selectedRoles.some(r => isNewRole(r.roleId)));
  return mode === 'dual' || newRoles ? <DualDayScreen /> : <LegacyDayScreen />;
}

function LegacyDayScreen() {
  const navigation = useNavigation<Nav>();
  const {
    gameMode, playerCount, currentNight, selectedRoles, nightOrder,
    nightActions, nightHistory, deadPlayers, upperDeadPlayers, playerCardMap, roleMembersMap,
    singleWinRule, sheriffExplosionRule, sheriffExplosionCount, sheriffBadgeDestroyed, winResult, ruleOptions,
    badgeEnabled, dayUiStep, setDayUiStep, dayUiPrince, setDayUiPrince,
    dayCommitRestoreVersion,
    sheriffPlayer, lostVotePlayers, idiotFlippedPlayers,
    cupidLovers, bishopHolder, bishopLineages, knightUsed, usedDaySkillCards, goldenBabyPlayers, monkVoteTarget, slaveTraderSlaves,
    sequencePrinceUsed, sequencePrinceFlippedPlayers,

    fireWolfBurnedPlayers, fireWolfBurnedCards, fireWolfBurnRecords,
    bloodMoonSealedNight,
    setSheriff, setSheriffExplosionState, endDay, appendLog, setBishopHolder, setKnightUsed, setRoleMembers, setPlayerCardRole, rewindNightStep, resetGameProgress,
    setSequencePrinceUsed, setSequencePrinceFlippedPlayers,
    setMonkVoteTarget, setMonkVoteCard, captureDayStepSnapshot, restoreDayStepSnapshot,
  } = useGameStore();
  const leaveRef = useRef<{ win: WinResult | null; extraDeathRecords: DeathRecord[] }>({
    win: null,
    extraDeathRecords: [],
  });
  const requestLeaveRef = useRef<() => void>(() => {});
  const leavingRef = useRef(false);
  const [leavePrompt, setLeavePrompt] = useState(false);

  const isDualMode = gameMode === 'dual';
  const { width } = useWindowDimensions();
  const totalPlayers = playerCount;
  const playerNums = Array.from({ length: totalPlayers }, (_, i) => i + 1);
  const COLS = totalPlayers > 12 ? 5 : 4;
  const GAP = 6;
  const effectiveWidth = Math.min(width, 390);
  const btnSize = Math.min(72, Math.floor((effectiveWidth - 32 - (COLS - 1) * GAP) / COLS));

  // Actual deaths (regardless of blood moon)
  const prevDreamwalkerTarget = getPreviousDreamwalkerTarget(nightHistory, currentNight);
  const directNightDeaths = computeNightDeaths(
    nightActions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    prevDreamwalkerTarget,
    cupidLovers,
    gameMode,
    false,
    slaveTraderSlaves,
    fireWolfBurnRecords,
    ruleOptions.gargoyleMode,
  );
  const isBloodMoonSealedNight =
    ruleOptions.bloodMoonMode === 'day_explode' &&
    bloodMoonSealedNight === currentNight;

  // 血月：上一晚是否發動（延後夜晚資訊與夜晚死亡結算）
  const bloodMoonActivated = nightActions.some(a => a.roleId === 'blood_moon' && a.bloodMoonActivated);
  const bloodMoonInGame = selectedRoles.some(entry => entry.roleId === 'blood_moon');
  const bearTamerInGame = selectedRoles.some(entry => entry.roleId === 'bear_tamer');
  // 訓熊師真實結果（血月發動時延後公布）
  const bearTamerReports = nightActions.filter(action => action.roleId === 'bear_tamer' && action.members.length > 0 && action.bearTamerResult);
  const bearTamerResult = bearTamerReports.length > 0;
  const bearTamerLabel = bearTamerReports.map(action => `${action.members.join('、')}號：熊${action.bearTamerResult === 'growl' ? '叫了（鄰座有狼人）' : '沒有叫'}`).join('；');

  const currentMagicSwap = getMagicSwap(nightActions);

  // 烏鴉環繞：次日不可被投票
  const crowSurroundTargets = nightActions.filter(action => action.roleId === 'crow' && action.surroundTarget !== undefined)
    .map(action => applyMagicSwapTarget(action.surroundTarget, currentMagicSwap)!)
    .filter(player => !isDualMode || !computeNightDeaths(nightActions, roleMembersMap, playerCardMap, upperDeadPlayers, prevDreamwalkerTarget, cupidLovers, gameMode, true, slaveTraderSlaves, fireWolfBurnRecords).includes(player));
  const crowSurroundLabel = [...new Set(crowSurroundTargets)].join('、');
  const resolvedNightDeathRounds = resolveAutomaticDeathRounds(
    directNightDeaths,
    'night',
    nightActions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    deadPlayers,
    prevDreamwalkerTarget,
    cupidLovers,
    gameMode,
    [],
    fireWolfBurnRecords,
  );
  // 只要場上有血月且早上會宣布平安夜，票逐後就保留獨立的延後死訊階段。
  const delayedDeathAnnouncementRequired =
    bloodMoonInGame && (bloodMoonActivated || resolvedNightDeathRounds.length === 0);
  // 血月發動時，真實夜晚死亡延後到放逐結果後才套用。
  const initialNightDeathRounds = bloodMoonActivated ? [] : resolvedNightDeathRounds;
  const [nightDeathRounds, setNightDeathRounds] = useState<number[][]>(initialNightDeathRounds);
  const initialNightDeathCauses = getNightDeathCauseMap(
    initialNightDeathRounds,
    nightActions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    cupidLovers,
    gameMode,
    slaveTraderSlaves,
    fireWolfBurnRecords,
    prevDreamwalkerTarget,
  );
  const [nightDeathCauses, setNightDeathCauses] = useState<DeathCauseMap>(initialNightDeathCauses);
  const [handledNightDeathSkills, setHandledNightDeathSkills] = useState<number[]>([]);
  const [nightDeathSkillTarget, setNightDeathSkillTarget] = useState<number | null>(null);
  const [nightDeathSkillBlocked, setNightDeathSkillBlocked] = useState<number | null>(null);
  const nightChainDeaths = [...new Set(nightDeathRounds.flat())];
  const blackMarketGunHolder = getBlackMarketGunHolder(nightHistory, currentNight);
  const pendingNightDeathSkill = getDeathSkillTriggers(
    nightDeathRounds,
    'night',
    nightActions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    gameMode,
    fireWolfBurnRecords,
    prevDreamwalkerTarget,
    ruleOptions.dreamwalkerDeathSealsSkills,
    isBloodMoonSealedNight,
    blackMarketGunHolder,
  ).find(trigger => !handledNightDeathSkills.includes(trigger.player));
  const nightChainComplete = pendingNightDeathSkill === undefined;

  const getDeathRole = (p: number): string | undefined => {
    return getActiveRoleAtPhaseStart(
      p,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    );
  };

  const revealableRoles = selectedRoles
    .filter(entry => entry.roleId !== 'golden_baby')
    .map(entry => ROLES.find(role => role.id === entry.roleId))
    .filter((role): role is (typeof ROLES)[number] => Boolean(role));

  // 雙身分白天有效身分：上牌已死（含昨晚剛死）→ 下牌；否則 → 上牌
  const getActiveDayRole = (p: number): string | undefined => {
    const nightDeathsHaveBeenAnnounced =
      sheriffExplosionPlayer === null || sheriffExplosionChainAnnounced;
    const upperIsDead =
      upperDeadPlayers.includes(p) ||
      (nightDeathsHaveBeenAnnounced && nightChainComplete && nightChainDeaths.includes(p));
    return getActiveRoleAtPhaseStart(
      p,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperIsDead ? [...new Set([...upperDeadPlayers, p])] : upperDeadPlayers,
      fireWolfBurnRecords,
    );
  };

  const sheriffDiedLastNight = sheriffPlayer !== null && nightChainDeaths.includes(sheriffPlayer);
  const pendingSecondSheriffElection =
    sheriffExplosionRule === 'double' &&
    sheriffExplosionCount === 1 &&
    sheriffPlayer === null &&
    !sheriffBadgeDestroyed;
  const shouldShowSheriffStep = shouldShowSheriffStepForState(
    currentNight,
    sheriffDiedLastNight,
    sheriffPlayer,
    sheriffExplosionRule,
    sheriffExplosionCount,
    sheriffBadgeDestroyed,
    badgeEnabled,
  );

  useEffect(() => {
    navigation.setOptions({
      title: `第 ${currentNight} 天`,
      headerLeft: () => (
        <TouchableOpacity
          onPress={() => requestLeaveRef.current()}
          style={{ paddingHorizontal: 4, paddingVertical: 6 }}
        >
          <Text style={{ color: Colors.text, fontSize: 22, fontWeight: 'bold' }}>⌂</Text>
        </TouchableOpacity>
      ),
      headerRight: () => null,
    });
  }, [navigation, currentNight, resetGameProgress]);

  // 0=警長  1=公布死亡  2=發言  3=投票  4=放逐結果
  const [skipConfirm, setSkipConfirm] = useState<{ confirm: SkipConfirm; proceed: () => void } | null>(null);
  const [step, setStepState] = useState(() => {
    // 自動存檔：回到白天時接續上次的白天步驟；沒有警徽時不會停在警長步驟。
    if (dayUiStep >= 0 && dayUiStep <= 4 && (dayUiStep !== 0 || shouldShowSheriffStep)) return dayUiStep;
    return shouldShowSheriffStep ? 0 : 1;
  });
  const setStep = (next: number | ((previous: number) => number)) => {
    setStepState(previous => {
      const value = typeof next === 'function' ? next(previous) : next;
      setDayUiStep(value);
      return value;
    });
  };

  const clearDayStepState = (fromStep: number) => {
    restoreDayStepSnapshot(fromStep);
    if (fromStep === 0) {
      setBadgeAction(null);
      setBadgeRecipient(null);
      setSheriffExplosionMode(false);
      setSheriffExplosionPlayer(null);
      setSheriffExplosionChainAnnounced(false);
      setLocalSheriff(() => {
        if (!sheriffPlayer) return null;
        if (nightChainDeaths.includes(sheriffPlayer) || deadPlayers.includes(sheriffPlayer)) return null;
        return sheriffPlayer;
      });
    }
    if (fromStep >= 4) {
      setDayResolvedWinResult(null);
      setExileBadgeAction(null);
      setExileBadgeRecipient(null);
      setExileBadgeResolved(false);
      setExileAbility('none');
      setExileAbilityTarget(null);
      setExileAbilityResolved(false);
      setBmHunterTarget(null);
      setBmHunterResolved(false);
      setBmWolfKingTarget(null);
      setBmWolfKingResolved(false);
      setAnnouncedBloodMoonSkillRoundCount(0);
      setResultDayDeathsAnnounced(false);
      setBloodMoonDeathsAnnounced(false);
    }
    if (fromStep >= 3) {
      setDayResolvedWinResult(null);
      setExiledPlayer(null);
      setMonkVoteMode(false);
      setMonkVoteTarget(null);
      setMonkVoteCard(null);
      setDayDeathRounds([]);
      setDayDeathCauses({});
      setVoteDeathRoundStart(0);
      setHandledDayDeathSkills([]);
      setDayDeathSkillTarget(null);
      // 回到投票步驟：本次投票的定序王子確認重新開始（技能仍未用掉）
      setSequencePrinceSkippedThisVote(false);
      // 此處刻意不重設 voteRound：避免把 PK 輪（第二輪）倒回第一輪，讓定序王子又能發動。
    }
    if (fromStep >= 2) {
      setDayResolvedWinResult(null);
      setPendingSelfDestruct(null);
      setLastWordsPlayer(null);
      setSpeechDeaths([]);
      setSpeechAbility('none');
      setSpeechAbilityTarget(null);
      setSpeechAbilityResolved(false);
      setSpeechAbilityKills([]);
      setWwBringTarget(null);
      setWwBringResolved(false);
      setDayDeathRounds([]);
      setDayDeathCauses({});
      setVoteDeathRoundStart(0);
      setHandledDayDeathSkills([]);
      setDayDeathSkillTarget(null);
      setSpeechBadgeAction(null);
      setSpeechBadgeRecipient(null);
      setSpeechBadgeResolved(false);
      setSpeechRevealPlayer(null);
      setSpeechDeathNotice(null);
      setKnightDuelActive(false);
      setKnightPlayer(null);
      setKnightTarget(null);
      setKnightResult(null);
      setKnightDuelResolved(false);
      setKnightDuelKills([]);
      setKnightEndsDay(false);
      setSequencePrinceExtraSpeech(false);
    }
    if (fromStep >= 1) {
      setDayResolvedWinResult(null);
      setNightDeathRounds(initialNightDeathRounds);
      setNightDeathCauses(initialNightDeathCauses);
      setHandledNightDeathSkills([]);
      setNightDeathSkillTarget(null);
      setNightDeathSkillBlocked(null);
      setNightDeathBadgeAction(null);
      setNightDeathBadgeRecipient(null);
      setNightDeathBadgeResolved(false);
      setBishopTriggerStep(null);
      setBishopRevealTarget(null);
      setBishopResolved(false);
      if (sheriffExplosionPlayer !== null) {
        setSheriffExplosionChainAnnounced(false);
        setLastWordsPlayer(sheriffExplosionPlayer);
        setSpeechDeathNotice('self_destruct');
      }
    }
  };

  // Sheriff
  const [localSheriff, setLocalSheriff] = useState<number | null>(() => {
    if (!sheriffPlayer) return null;
    if (nightChainDeaths.includes(sheriffPlayer) || deadPlayers.includes(sheriffPlayer)) return null;
    return sheriffPlayer;
  });

  // Step 0: badge handover when sheriff died last night
  const [badgeAction, setBadgeAction] = useState<BadgeAction>(null);
  const [badgeRecipient, setBadgeRecipient] = useState<number | null>(null);
  const [sheriffExplosionMode, setSheriffExplosionMode] = useState(false);
  const [sheriffExplosionPlayer, setSheriffExplosionPlayer] = useState<number | null>(null);
  const [sheriffExplosionChainAnnounced, setSheriffExplosionChainAnnounced] = useState(false);

  // Step 1: 夜晚摘要展開狀態
  const [showNightSummary, setShowNightSummary] = useState(false);

  // Badge when localSheriff is in effectiveNightDeaths（含步驟0新當選但昨晚牌已死）
  const [nightDeathBadgeAction, setNightDeathBadgeAction] = useState<BadgeAction>(null);
  const [nightDeathBadgeRecipient, setNightDeathBadgeRecipient] = useState<number | null>(null);
  const [nightDeathBadgeResolved, setNightDeathBadgeResolved] = useState(false);

  // Step 2: speech phase
  const [pendingSelfDestruct, setPendingSelfDestruct] = useState<number | null>(null);
  const [lastWordsPlayer, setLastWordsPlayer] = useState<number | null>(null);
  const [speechDeaths, setSpeechDeaths] = useState<number[]>([]);
  const [speechAbility, setSpeechAbility] = useState<NightAbility>('none');
  const [speechAbilityTarget, setSpeechAbilityTarget] = useState<number | null>(null);
  const [speechAbilityResolved, setSpeechAbilityResolved] = useState(false);
  const [speechAbilityKills, setSpeechAbilityKills] = useState<number[]>([]);
  // 白狼王白天帶人
  const [wwBringTarget, setWwBringTarget] = useState<number | null>(null);
  const [wwBringResolved, setWwBringResolved] = useState(false);
  const [dayDeathRounds, setDayDeathRounds] = useState<number[][]>([]);
  const [dayDeathCauses, setDayDeathCauses] = useState<DeathCauseMap>({});
  const [voteDeathRoundStart, setVoteDeathRoundStart] = useState(0);
  const [handledDayDeathSkills, setHandledDayDeathSkills] = useState<number[]>([]);
  const [dayDeathSkillTarget, setDayDeathSkillTarget] = useState<number | null>(null);
  // Badge when sheriff self-destructs
  const [speechBadgeAction, setSpeechBadgeAction] = useState<BadgeAction>(null);
  const [speechBadgeRecipient, setSpeechBadgeRecipient] = useState<number | null>(null);
  const [speechBadgeResolved, setSpeechBadgeResolved] = useState(false);
  const [speechRevealPlayer, setSpeechRevealPlayer] = useState<number | null>(null);
  const [speechDeathNotice, setSpeechDeathNotice] = useState<SpeechDeathNotice>(null);

  // Step 3: exile (null=未選, undefined=流票, number=放逐對象)
  const [exiledPlayer, setExiledPlayer] = useState<number | null | undefined>(null);
  // 詭術師：exiledPlayer 是白天投票選出的人；實際被放逐的人可能因詭術師交換而變成另一人
  const tricksterExileSwap = getTricksterExileSwap(nightActions);
  const resolvedExiledPlayer: number | null | undefined =
    typeof exiledPlayer === 'number' ? resolveTricksterExile(exiledPlayer, nightActions) : exiledPlayer;
  const tricksterExileRedirected =
    typeof exiledPlayer === 'number' && resolvedExiledPlayer !== exiledPlayer;
  const [monkVoteMode, setMonkVoteMode] = useState(false);
  // 定序王子翻牌後的「額外發言期間」：只有定序王子多講一次（不是整輪重來）。
  // 期間狼隊與老流氓不可自爆、騎士不能使用技能。
  // 自動存檔：只有接續同一個白天（dayUiStep 有效）時才還原定序王子的暫存狀態。
  const [restoredDayUiPrince] = useState(() => (dayUiStep >= 0 ? dayUiPrince : null));
  const [sequencePrinceExtraSpeech, setSequencePrinceExtraSpeech] = useState(restoredDayUiPrince?.extraSpeech ?? false);
  // 本次放逐投票已按「不發動」：結束確認狀態、讓結果繼續確定；技能保留到之後的白天，
  // 因此不會把 sequencePrinceUsed 設為 true。
  const [sequencePrinceSkippedThisVote, setSequencePrinceSkippedThisVote] = useState(restoredDayUiPrince?.skippedThisVote ?? false);
  // 放逐投票輪次旗標：1＝當日第一次放逐投票（定序王子可發動）；2＝平票後的 PK 輪（不可發動）。
  // 警長投票不走本白天流程，因此天然不會觸發定序王子技能。
  const [voteRound, setVoteRound] = useState(1);
  const isFirstExileVote = voteRound === 1;
  // 自動存檔還原：接續同一個白天時，PK 輪（第二輪）不會被倒回第一輪。
  useEffect(() => {
    if (restoredDayUiPrince?.voteRound === 2) setVoteRound(2);
  }, [restoredDayUiPrince]);
  useEffect(() => {
    setDayUiPrince({
      extraSpeech: sequencePrinceExtraSpeech,
      skippedThisVote: sequencePrinceSkippedThisVote,
      voteRound,
    });
  }, [setDayUiPrince, sequencePrinceExtraSpeech, sequencePrinceSkippedThisVote, voteRound]);

  // Step 4: badge handover when sheriff is exiled
  const [exileBadgeAction, setExileBadgeAction] = useState<BadgeAction>(null);
  const [exileBadgeRecipient, setExileBadgeRecipient] = useState<number | null>(null);
  const [exileBadgeResolved, setExileBadgeResolved] = useState(false);

  // Step 4: exile ability (hunter/wolf king/idiot)
  const [exileAbility, setExileAbility] = useState<ExileAbility>('none');
  const [exileAbilityTarget, setExileAbilityTarget] = useState<number | null>(null);
  const [exileAbilityResolved, setExileAbilityResolved] = useState(false);

  // 主教：查驗並傳遞技能 (step 1 and step 4)
  const [bishopTriggerStep, setBishopTriggerStep] = useState<1 | 4 | null>(null);
  const [bishopRevealTarget, setBishopRevealTarget] = useState<number | null>(null);
  const [bishopResolved, setBishopResolved] = useState(false);

  // 騎士：白天決鬥 (step 2)
  const [knightDuelActive, setKnightDuelActive] = useState(false);
  const [knightPlayer, setKnightPlayer] = useState<number | null>(null);
  const [knightTarget, setKnightTarget] = useState<number | null>(null);
  const [knightResult, setKnightResult] = useState<KnightResult>(null);
  const [knightDuelResolved, setKnightDuelResolved] = useState(false);
  const [knightDuelKills, setKnightDuelKills] = useState<number[]>([]);
  const [knightEndsDay, setKnightEndsDay] = useState(false);

  // 血月延後技能觸發（step 4）
  const [resultDayDeathsAnnounced, setResultDayDeathsAnnounced] = useState(false);
  const [bloodMoonDeathsAnnounced, setBloodMoonDeathsAnnounced] = useState(false);
  const [bmHunterTarget, setBmHunterTarget] = useState<number | null>(null);
  const [bmHunterResolved, setBmHunterResolved] = useState(false);
  const [bmWolfKingTarget, setBmWolfKingTarget] = useState<number | null>(null);
  const [bmWolfKingResolved, setBmWolfKingResolved] = useState(false);
  const [announcedBloodMoonSkillRoundCount, setAnnouncedBloodMoonSkillRoundCount] = useState(0);
  const [dayResolvedWinResult, setDayResolvedWinResult] = useState<WinResult | null>(null);
  const handledCommitRestoreVersion = useRef(dayCommitRestoreVersion);

  useEffect(() => {
    captureDayStepSnapshot(step);
  }, [captureDayStepSnapshot, step]);

  useEffect(() => {
    setDayUiStep(step);
  }, [setDayUiStep, step]);

  useEffect(() => {
    if (dayCommitRestoreVersion === handledCommitRestoreVersion.current) return;
    handledCommitRestoreVersion.current = dayCommitRestoreVersion;
    clearDayStepState(step);
    if (step === 4) setStep(3);
  }, [dayCommitRestoreVersion]);

  const handleBack = () => {
    if (showNightSummary) {
      setShowNightSummary(false);
      return;
    }
    if (speechRevealPlayer !== null) {
      setSpeechRevealPlayer(null);
      return;
    }

    const returnToPreviousNight = () => {
      rewindNightStep(Math.max(nightOrder.length - 1, 0));
      if (navigation.canGoBack()) navigation.goBack();
      else navigation.navigate('Night');
    };
    const shouldClearNightDeathStep = hasNightDeathStepTransientState({
      nightDeathRounds,
      initialNightDeathRounds,
      handledNightDeathSkills,
      nightDeathSkillTarget,
      nightDeathSkillBlocked,
      nightDeathBadgeAction,
      nightDeathBadgeRecipient,
      nightDeathBadgeResolved,
      bishopTriggerStep,
      bishopRevealTarget,
      bishopResolved,
    });

    if (step === 0) {
      returnToPreviousNight();
    } else if (step === 1 && shouldClearNightDeathStep) {
      clearDayStepState(1);
    } else if (step === 1 && !shouldShowSheriffStep) {
      returnToPreviousNight();
    } else if (
      step === 2 &&
      (
        pendingSelfDestruct !== null ||
        lastWordsPlayer !== null ||
        speechDeathNotice !== null ||
        sequencePrinceExtraSpeech ||
        speechDeaths.length > 0 ||
        dayDeathRounds.length > 0 ||
        handledDayDeathSkills.length > 0 ||
        knightDuelActive ||
        knightDuelResolved ||
        knightDuelKills.length > 0
      )
    ) {
      clearDayStepState(2);
    } else if (
      step === 3 &&
      (exiledPlayer !== null || monkVoteMode || monkVoteTarget !== null)
    ) {
      clearDayStepState(3);
    } else if (step === 4) {
      clearDayStepState(4);
      setStep(3);
    } else {
      clearDayStepState(step - 1);
      setStep(previous => Math.max(previous - 1, 0));
    }
  };

  useFocusEffect(React.useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
  }, [handleBack]));

  const sheriffExplosionChainPending =
    sheriffExplosionPlayer !== null && !sheriffExplosionChainAnnounced;
  const announcedNightChainDeaths = sheriffExplosionChainPending ? [] : nightChainDeaths;
  const dayPhaseUpperDeadPlayers = [
    ...new Set([...upperDeadPlayers, ...announcedNightChainDeaths]),
  ];
  const dayChainDeaths = [...new Set(dayDeathRounds.flat())];
  const voteDeathRounds = dayDeathRounds.slice(voteDeathRoundStart);
  const needsResultDayDeathAnnouncement = step === 4;
  const resolveBloodMoonSkillTarget = (target: number | null) => target === null
    ? undefined
    : resolveTimedDeathSkillTarget(
        target,
        'night',
        nightActions,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        prevDreamwalkerTarget,
        gameMode,
        fireWolfBurnRecords,
      );
  const resolvedBmHunterTarget = resolveBloodMoonSkillTarget(bmHunterTarget);
  const resolvedBmWolfKingTarget = resolveBloodMoonSkillTarget(bmWolfKingTarget);
  const extraDirectDayDeathRounds = [
    ...knightDuelKills,
  ].map(player => [player]);
  const dayDeathTriggerRounds = [
    ...dayDeathRounds,
    ...extraDirectDayDeathRounds,
  ];
  const pendingDayDeathSkill = getDeathSkillTriggers(
    dayDeathTriggerRounds,
    'day',
    nightActions,
    roleMembersMap,
    playerCardMap,
    dayPhaseUpperDeadPlayers,
    gameMode,
    fireWolfBurnRecords,
    prevDreamwalkerTarget,
    ruleOptions.dreamwalkerDeathSealsSkills,
    false,
    blackMarketGunHolder,
  ).find(trigger =>
    !handledDayDeathSkills.includes(trigger.player) &&
    !(trigger.roleId === 'wolf_king' && speechDeaths.includes(trigger.player))
  );

  const directDayDeaths = [...new Set([
    ...dayChainDeaths,
    ...extraDirectDayDeathRounds.flat(),
  ])];
  const resolvedDayDeaths = directDayDeaths;
  // ── 定序王子（sequence_prince）──────────────────────────────────────────
  // 找人時排除「白天發言階段就已死亡」的玩家（自爆、騎士決鬥、白狼王帶人等），
  // 但**不排除本次放逐投票才造成的死亡**：場上有定序王子時，放逐投票後、確定結果前
  // 先檢查並給他發動機會，因此被放逐的王子自己也能用，而且此時遊戲還沒結束。
  const sequencePrincePlayer = playerNums.find(p => {
    if (deadPlayers.includes(p)) return false;
    // dayChainDeaths 扣掉本次投票輪造成的死亡，剩下的就是白天發言階段已死亡者
    const votePhaseDeaths = voteDeathRounds.flat();
    if (dayChainDeaths.includes(p) && !votePhaseDeaths.includes(p)) return false;
    if (announcedNightChainDeaths.includes(p) && !(isDualMode && !upperDeadPlayers.includes(p))) {
      return false;
    }
    return getActiveDayRole(p) === 'sequence_prince';
  });
  const sequencePrinceFlipped = sequencePrincePlayer !== undefined
    && sequencePrinceFlippedPlayers.includes(sequencePrincePlayer);
  // 只有「當日第一次放逐投票結束後、確定結果前」可發動：
  // 平票後的 PK 輪（voteRound === 2）與警長投票不能發動，流票同屬第一輪仍可發動。
  // 刻意不以勝負預覽作為條件：被放逐且這次放逐會結束遊戲的王子仍要能翻牌，
  // 而且在決定之前遊戲不能結束（由 resultFlowComplete／canAdvance 擋住）。
  const canUseSequencePrince =
    step === 4 &&
    !sequencePrinceUsed &&
    !sequencePrinceSkippedThisVote &&
    isFirstExileVote &&
    sequencePrincePlayer !== undefined;
  const isSequencePrinceEligibleThisVote =
    !sequencePrinceUsed &&
    !sequencePrinceSkippedThisVote &&
    isFirstExileVote &&
    sequencePrincePlayer !== undefined;

  const clearSpeechPhaseState = () => {
    setPendingSelfDestruct(null);
    setLastWordsPlayer(null);
    setSpeechDeaths([]);
    setSpeechAbility('none');
    setSpeechAbilityTarget(null);
    setSpeechAbilityResolved(false);
    setSpeechAbilityKills([]);
    setWwBringTarget(null);
    setWwBringResolved(false);
    setSpeechBadgeAction(null);
    setSpeechBadgeRecipient(null);
    setSpeechBadgeResolved(false);
    setSpeechRevealPlayer(null);
    setSpeechDeathNotice(null);
    setKnightDuelActive(false);
    setKnightPlayer(null);
    setKnightTarget(null);
    setKnightResult(null);
    setKnightDuelResolved(false);
    setKnightDuelKills([]);
    setKnightEndsDay(false);
  };

  /** 翻牌發動：時間回到這次投票前，重新投票（整局一次）。翻牌不是死亡、警徽保留。 */
  const handleSequencePrinceRewind = () => {
    if (!canUseSequencePrince || sequencePrincePlayer === undefined) return;
    setSequencePrinceUsed(true);
    setSequencePrinceFlippedPlayers([...sequencePrinceFlippedPlayers, sequencePrincePlayer]);
    appendLog(
      '白天技能',
      `🤴 定序王子 ${sequencePrincePlayer} 號翻牌發動技能：時間回到這次投票前，重新投票（整局一次；翻牌不代表死亡${badgeEnabled ? '，警徽保留' : ''}）`,
    );

    // 撤銷本次投票造成的所有白天結算
    setDayResolvedWinResult(null);
    setExiledPlayer(null);
    setMonkVoteMode(false);
    setMonkVoteTarget(null);
    setMonkVoteCard(null);
    const keptRounds = dayDeathRounds.slice(0, voteDeathRoundStart);
    const keptPlayers = new Set(keptRounds.flat());
    setDayDeathRounds(keptRounds);
    setDayDeathCauses(
      Object.fromEntries(
        Object.entries(dayDeathCauses).filter(([player]) => keptPlayers.has(Number(player))),
      ),
    );
    setVoteDeathRoundStart(keptRounds.length);
    setHandledDayDeathSkills(handledDayDeathSkills.filter(player => keptPlayers.has(player)));
    setDayDeathSkillTarget(null);

    // 票逐造成的警徽與放逐技能（未處理完的也一併撤銷）
    setExileBadgeAction(null);
    setExileBadgeRecipient(null);
    setExileBadgeResolved(false);
    setExileAbility('none');
    setExileAbilityTarget(null);
    setExileAbilityResolved(false);

    // 票逐結果階段的主教暫存（查驗傳承）一併撤銷
    setBishopTriggerStep(null);
    setBishopRevealTarget(null);
    setBishopResolved(false);

    // 血月延後死訊與黑市白天槍
    setResultDayDeathsAnnounced(false);
    setBloodMoonDeathsAnnounced(false);
    setAnnouncedBloodMoonSkillRoundCount(0);
    setBmHunterTarget(null);
    setBmHunterResolved(false);
    setBmWolfKingTarget(null);
    setBmWolfKingResolved(false);

    // 上一輪發言階段的自爆／遺言／白狼王帶人／騎士決鬥等殘留
    clearSpeechPhaseState();

    setVoteRound(1);
    setSequencePrinceSkippedThisVote(false);
    setSequencePrinceExtraSpeech(true);
    setStep(2);
  };

  const applyExileVoteDeath = () => {
    if (typeof resolvedExiledPlayer === 'number') {
      const activeRole = getActiveDayRole(resolvedExiledPlayer);
      if (activeRole !== 'idiot') appendDayDeathRounds(
        [resolvedExiledPlayer],
        tricksterExileRedirected ? `投票放逐（詭術師交換：投票 ${exiledPlayer} 號 → 實際放逐 ${resolvedExiledPlayer} 號）` : '投票放逐',
      );
    }
  };

  /** 不發動：本次投票照原結果繼續；技能保留到之後的白天，不算用掉整局一次。 */
  const handleSequencePrinceSkip = () => {
    if (!canUseSequencePrince || sequencePrincePlayer === undefined) return;
    applyExileVoteDeath();
    // 結束本次確認狀態（不改 sequencePrinceUsed），結果流程才能繼續確定、白天才能結束。
    setSequencePrinceSkippedThisVote(true);
    appendLog(
      '白天技能',
      `🤴 定序王子 ${sequencePrincePlayer} 號不發動技能：本次投票結果確定，技能保留到之後的白天`,
    );
  };

  /** 「不發動」前先確認（空過確認）。 */
  const requestSequencePrinceSkip = () => {
    if (!canUseSequencePrince || sequencePrincePlayer === undefined) return;
    setSkipConfirm({
      confirm: getSequencePrinceSkipConfirm(sequencePrincePlayer),
      proceed: handleSequencePrinceSkip,
    });
  };


  // 血月延後結算時，先排除白天已死亡者，再重新建立夜晚死訊。
  // 這可避免已在白天死亡的原始目標仍觸發殉情、夢遊者等夜晚連鎖。
  const delayedNightDeathRounds = delayedDeathAnnouncementRequired
    ? resolveAutomaticDeathRounds(
        directNightDeaths,
        'night',
        nightActions,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        deadPlayers,
        prevDreamwalkerTarget,
        cupidLovers,
        gameMode,
        resolvedDayDeaths,
        fireWolfBurnRecords,
      )
    : [];
  const delayedNightDeaths = [...new Set(delayedNightDeathRounds.flat())];
  const bmHunterDeathRounds = bmHunterResolved && resolvedBmHunterTarget !== undefined
    ? resolveAutomaticDeathRounds(
        [resolvedBmHunterTarget],
        'night',
        nightActions,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        deadPlayers,
        prevDreamwalkerTarget,
        cupidLovers,
        gameMode,
        [...resolvedDayDeaths, ...delayedNightDeaths],
        fireWolfBurnRecords,
      )
    : [];
  const bmHunterDeaths = bmHunterDeathRounds.flat();
  const bmWolfKingDeathRounds = bmWolfKingResolved && resolvedBmWolfKingTarget !== undefined
    ? resolveAutomaticDeathRounds(
        [resolvedBmWolfKingTarget],
        'night',
        nightActions,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        deadPlayers,
        prevDreamwalkerTarget,
        cupidLovers,
        gameMode,
        [...resolvedDayDeaths, ...delayedNightDeaths, ...bmHunterDeaths],
        fireWolfBurnRecords,
      )
    : [];
  const bloodMoonSkillDeathRounds = [...bmHunterDeathRounds, ...bmWolfKingDeathRounds];
  const unannouncedBloodMoonSkillDeathRounds = bloodMoonSkillDeathRounds.slice(
    announcedBloodMoonSkillRoundCount,
  );
  const completeDelayedNightDeathRounds = [
    ...delayedNightDeathRounds,
    ...bloodMoonSkillDeathRounds,
  ];
  // 血月延後公布：機械狼學獵人的槍，死因須顯示「機械狼（獵人）發動技能」而非「狼王帶走」
  const delayedWolfKingViaMech = delayedDeathAnnouncementRequired && getDeathSkillTriggers(
    completeDelayedNightDeathRounds,
    'night',
    nightActions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    gameMode,
    fireWolfBurnRecords,
    prevDreamwalkerTarget,
    ruleOptions.dreamwalkerDeathSealsSkills,
    isBloodMoonSealedNight,
    blackMarketGunHolder,
  ).some(trigger => trigger.roleId === 'wolf_king' && trigger.viaMechWolf);
  const delayedNightDeathCauses = getNightDeathCauseMap(
    delayedNightDeathRounds,
    nightActions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    cupidLovers,
    gameMode,
    slaveTraderSlaves,
    fireWolfBurnRecords,
    prevDreamwalkerTarget,
  );
  const bmHunterDeathCauses = buildDeathCauseMap(
    bmHunterDeathRounds,
    Object.fromEntries((bmHunterDeathRounds[0] ?? []).map(player => [player, bmHunterViaBlackMarket ? LUCKY_GUN_CAUSE : '獵人開槍'])),
    nightActions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    cupidLovers,
    gameMode,
    fireWolfBurnRecords,
  );
  const bmWolfKingDeathCauses = buildDeathCauseMap(
    bmWolfKingDeathRounds,
    Object.fromEntries((bmWolfKingDeathRounds[0] ?? []).map(player => [player, delayedWolfKingViaMech ? '機械狼（獵人）發動技能' : '狼王帶走'])),
    nightActions,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    cupidLovers,
    gameMode,
    fireWolfBurnRecords,
  );
  const completeDelayedNightDeathCauses: DeathCauseMap = {
    ...delayedNightDeathCauses,
    ...bmHunterDeathCauses,
    ...bmWolfKingDeathCauses,
  };
  const allResolvedDeathCauses: DeathCauseMap = {
    ...(delayedDeathAnnouncementRequired ? completeDelayedNightDeathCauses : nightDeathCauses),
    ...dayDeathCauses,
  };
  const completeDelayedNightDeaths = [...new Set(completeDelayedNightDeathRounds.flat())];
  const settledNightDeaths = delayedDeathAnnouncementRequired && step >= 4
    ? completeDelayedNightDeaths
    : announcedNightChainDeaths;
  const dreamwalkerCarryDeaths = resolvedDayDeaths.filter(p => !directDayDeaths.includes(p));
  const previewDeaths = [
    ...settledNightDeaths,
    ...resolvedDayDeaths,
  ];
  const previewDeathState = projectPhaseDeaths(
    gameMode,
    deadPlayers,
    upperDeadPlayers,
    settledNightDeaths, resolvedDayDeaths,
  );
  const visualDeathState = step >= 1
    ? previewDeathState
    : { deadPlayers, upperDeadPlayers };

  // 公布死訊前（step 0 警長競選）：死亡尚未生效，所有非前一局確認死亡者皆可競選
  const sheriffCandidates = playerNums.filter(p => !deadPlayers.includes(p));
  const sheriffExplosionCandidates = sheriffCandidates.filter(player => {
    const roleId = getActiveRoleAtPhaseStart(
      player,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    );
    return roleSelfDestructEndsDay(roleId);

  });

  // Alive players（死亡公布後使用）
  // 雙身分：昨晚上牌死 → 以下牌繼續，有全程白天參與權
  const aliveNums = playerNums.filter(p => {
    if (deadPlayers.includes(p)) return false;
    if (resolvedDayDeaths.includes(p)) return false;
    if (announcedNightChainDeaths.includes(p)) {
      if (isDualMode && !upperDeadPlayers.includes(p)) return true;
      return false;
    }
    return true;
  });

  // ── Role detection helpers ─────────────────────────────────────────────
  const hasActiveRole = (p: number, roleId: string): boolean => {
    return getActiveDayRole(p) === roleId;
  };

  const isActiveWolf = (p: number): boolean => {
    const wolfTeamIds = new Set(ROLES.filter(r => getRoleTeam(r.id) === 'wolf').map(r => r.id));
    const active = getActiveDayRole(p);
    return active !== undefined && wolfTeamIds.has(active);
  };

  const canSelectRoleSkillTarget = (roleId: string, skillId: string, actor: number | null, player: number): boolean => {
    const skill = getRoleSkill(roleId, skillId);
    return !!skill && getSkillTargetError(skill, player, {
      actors: actor === null ? [] : [actor], deadPlayers: playerNums.filter(p => !aliveNums.includes(p)), playerCount,
    }) === null;
  };

  const appendDayDeathRounds = (initialDeaths: number[], cause: string) => {
    setDayDeathRounds(previous => {
      const existingDeaths = previous.flat();
      const addedRounds = resolveAutomaticDeathRounds(
        initialDeaths,
        'day',
        nightActions,
        roleMembersMap,
        playerCardMap,
        dayPhaseUpperDeadPlayers,
        deadPlayers,
        prevDreamwalkerTarget,
        cupidLovers,
        gameMode,
        existingDeaths,
        fireWolfBurnRecords,
      );
      if (addedRounds.length > 0) {
        const firstRoundCauses = Object.fromEntries(
          addedRounds[0].map(player => [player, cause]),
        );
        const addedCauses = buildDeathCauseMap(
          addedRounds,
          firstRoundCauses,
          nightActions,
          roleMembersMap,
          playerCardMap,
          dayPhaseUpperDeadPlayers,
          cupidLovers,
          gameMode,
          fireWolfBurnRecords,
          'day',
        );
        setDayDeathCauses(current => ({ ...current, ...addedCauses }));
      }
      return addedRounds.length > 0 ? [...previous, ...addedRounds] : previous;
    });
  };

  const finalizeSheriffExplosionChain = () => {
    const filteredNightRounds = resolveAutomaticDeathRounds(
      directNightDeaths,
      'night',
      nightActions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      deadPlayers,
      prevDreamwalkerTarget,
      cupidLovers,
      gameMode,
      dayChainDeaths,
      fireWolfBurnRecords,
    );
    const filteredNightCauses = getNightDeathCauseMap(
      filteredNightRounds,
      nightActions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      cupidLovers,
      gameMode,
      slaveTraderSlaves,
      fireWolfBurnRecords,
      prevDreamwalkerTarget,
    );
    setNightDeathRounds(filteredNightRounds);
    setNightDeathCauses(filteredNightCauses);
    dayDeathRounds.forEach((round, index) => {
      appendLog(
        index === 0 ? '警上自爆死訊' : '警上自爆連鎖',
        round.map(player => `${player}號死亡（死因：${dayDeathCauses[player] ?? '死亡連鎖'}）`).join('、'),
      );
    });
    appendLog(
      '昨晚死訊',
      filteredNightRounds.length === 0
        ? '平安夜'
        : filteredNightRounds.flat().map(player =>
            `${player}號死亡（死因：${filteredNightCauses[player] ?? '夜晚技能'}）`
          ).join('、'),
    );
    setSheriffExplosionChainAnnounced(true);
  };

  // Bishop: detect current holder's death
  const pendingBishopLineages = bishopLineages.filter(lineage =>
    (nightChainDeaths.includes(lineage.player) && lineage.slot === (isDualMode ? upperDeadPlayers.includes(lineage.player) ? 'lower' : 'upper' : 'single')) ||
    (resolvedDayDeaths.includes(lineage.player) && lineage.slot === (isDualMode ? dayPhaseUpperDeadPlayers.includes(lineage.player) ? 'lower' : 'upper' : 'single')) ||
    (delayedDeathAnnouncementRequired && completeDelayedNightDeaths.includes(lineage.player) && lineage.slot === (isDualMode ? upperDeadPlayers.includes(lineage.player) ? 'lower' : 'upper' : 'single')));
  const currentBishopLineage = pendingBishopLineages.find(lineage => lineage.player === lastWordsPlayer) ?? pendingBishopLineages[0];
  const currentBishopHolder = currentBishopLineage?.player ?? null;
  useEffect(() => { setBishopResolved(false); setBishopRevealTarget(null); }, [currentBishopLineage?.id]);
  const bishopInGame = selectedRoles.some(r => r.roleId === 'bishop');
  const bishopSealedByNightDreamwalker =
    ruleOptions.dreamwalkerDeathSealsSkills &&
    currentBishopHolder !== null &&
    isDreamwalkerDeathForPlayer(
      currentBishopHolder,
      nightDeathRounds,
      'night',
      nightActions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      gameMode,
      fireWolfBurnRecords,
      prevDreamwalkerTarget,
    );
  const bishopSealedByDayDreamwalker =
    ruleOptions.dreamwalkerDeathSealsSkills &&
    currentBishopHolder !== null &&
    isDreamwalkerDeathForPlayer(
      currentBishopHolder,
      dayDeathTriggerRounds,
      'day',
      nightActions,
      roleMembersMap,
      playerCardMap,
      dayPhaseUpperDeadPlayers,
      gameMode,
      fireWolfBurnRecords,
      prevDreamwalkerTarget,
    );
  const bishopDiedNight = currentBishopHolder !== null &&
    nightChainDeaths.includes(currentBishopHolder) && !bishopResolved && !bishopSealedByNightDreamwalker;
  const bishopDiedExile = currentBishopHolder !== null &&
    typeof resolvedExiledPlayer === 'number' && resolvedExiledPlayer === currentBishopHolder && !bishopResolved;
  const bishopLastWords = bishopInGame && currentBishopHolder !== null &&
    lastWordsPlayer === currentBishopHolder && !bishopResolved;
  const bishopDiedDayChain = bishopInGame && currentBishopHolder !== null &&
    dayChainDeaths.includes(currentBishopHolder) && !bishopResolved && !bishopSealedByDayDreamwalker;

  // 主教持有者自動偵測：所有神職夜晚睜眼，系統已知誰持有主教活躍牌
  useEffect(() => {
    if (!bishopInGame) return;
    if (bishopLineages.length === 0 && bishopHolder !== null) {
      setBishopHolder(bishopHolder, undefined, upperDeadPlayers);
      return;
    }
    for (const phaseUpper of [upperDeadPlayers, dayPhaseUpperDeadPlayers]) {
      for (const player of [...new Set([...aliveNums, ...nightChainDeaths])]) {
        const activeRole = getActiveRoleAtPhaseStart(player, gameMode, roleMembersMap, playerCardMap, phaseUpper, fireWolfBurnRecords);
        const id = getSkillCardKey('bishop.transfer', player, gameMode, phaseUpper);
        if (activeRole === 'bishop' && !bishopLineages.some(lineage => lineage.id === id)) setBishopHolder(player, id, phaseUpper);
      }
    }
  }, [bishopInGame, bishopLineages, playerCardMap, roleMembersMap, dayPhaseUpperDeadPlayers.join(',')]);

  // 白痴第一次被票逐自動翻牌存活（強制，非選填）
  useEffect(() => {
    if (step !== 4 || canUseSequencePrince || typeof resolvedExiledPlayer !== 'number') return;
    if (exileAbilityResolved || exileAbility !== 'none') return;
    if ((isDualMode ? usedDaySkillCards.includes(getSkillCardKey('idiot.flip', resolvedExiledPlayer, gameMode, dayPhaseUpperDeadPlayers)) : idiotFlippedPlayers.includes(resolvedExiledPlayer))) return;
    const isIdiot = getActiveDayRole(resolvedExiledPlayer) === 'idiot';
    if (isIdiot) {
      setExileAbility('idiot');
      setExileAbilityResolved(true);
    }
  }, [step, canUseSequencePrince, exiledPlayer, resolvedExiledPlayer]);

  // 血月延後死亡仍屬夜晚死亡，沿用夜晚的毒殺、木乃伊封印等技能判定。
  const bloodMoonDeathSkillTriggers = delayedDeathAnnouncementRequired
    ? getDeathSkillTriggers(
        completeDelayedNightDeathRounds,
        'night',
        nightActions,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        gameMode,
        fireWolfBurnRecords,
        prevDreamwalkerTarget,
        ruleOptions.dreamwalkerDeathSealsSkills,
        isBloodMoonSealedNight,
        blackMarketGunHolder,
      )
    : [];
  const bmHunterPlayer = bloodMoonDeathSkillTriggers.find(trigger => trigger.roleId === 'hunter')?.player;
  const bmHunterViaBlackMarket = bloodMoonDeathSkillTriggers.find(trigger => trigger.roleId === 'hunter')?.viaBlackMarket === true;
  const bmWolfKingPlayer = bloodMoonDeathSkillTriggers.find(trigger => trigger.roleId === 'wolf_king')?.player;
  const bmWolfKingViaMech = bloodMoonDeathSkillTriggers.find(trigger => trigger.roleId === 'wolf_king')?.viaMechWolf === true;
  const blockedBloodMoonHunters = completeDelayedNightDeaths
    .filter(player => getActiveRoleAtPhaseStart(
      player,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    ) === 'hunter')
    .map(player => ({
      player,
      status: getNightDeathAbilityStatus(
        player,
        nightActions,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        prevDreamwalkerTarget,
        cupidLovers,
        gameMode,
        fireWolfBurnRecords,
        ruleOptions.dreamwalkerDeathSealsSkills,
        isBloodMoonSealedNight,
      ),
    }))
    .filter(({ status }) => status !== 'can_trigger');
  const bishopSealedByBloodMoonDreamwalker =
    ruleOptions.dreamwalkerDeathSealsSkills &&
    currentBishopHolder !== null &&
    isDreamwalkerDeathForPlayer(
      currentBishopHolder,
      completeDelayedNightDeathRounds,
      'night',
      nightActions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      gameMode,
      fireWolfBurnRecords,
      prevDreamwalkerTarget,
    );
  const bishopDiedBloodMoon = bishopInGame && delayedDeathAnnouncementRequired &&
    currentBishopHolder !== null && completeDelayedNightDeaths.includes(currentBishopHolder) && !bishopResolved &&
    !bishopSealedByBloodMoonDreamwalker;
  const lastWordsRoleForPreview = lastWordsPlayer !== null
    ? getActiveDayRole(lastWordsPlayer)
    : undefined;
  const whiteWolfBringChainComplete =
    lastWordsRoleForPreview !== 'white_wolf' ||
    wwBringResolved;
  const bloodMoonDeathChainComplete =
    !delayedDeathAnnouncementRequired ||
    step < 4 ||
    (bloodMoonDeathsAnnounced &&
     (bmHunterPlayer === undefined || bmHunterResolved) &&
     (bmWolfKingPlayer === undefined || bmWolfKingResolved) &&
     announcedBloodMoonSkillRoundCount >= bloodMoonSkillDeathRounds.length &&
     !bishopDiedBloodMoon);
  const dayDeathChainComplete =
    step >= 1 &&
    nightChainComplete &&
    pendingDayDeathSkill === undefined &&
    pendingSelfDestruct === null &&
    whiteWolfBringChainComplete &&
    (!needsResultDayDeathAnnouncement || resultDayDeathsAnnounced) &&
    bloodMoonDeathChainComplete &&
    !(step === 2 && knightDuelActive);
  const computeCurrentDayWinResult = (extraDeaths: number[] = []) => {
    const deathState = extraDeaths.length > 0
      ? projectPhaseDeaths(
          gameMode,
          deadPlayers,
          upperDeadPlayers,
          settledNightDeaths, [...new Set([...resolvedDayDeaths, ...extraDeaths])],
        )
      : previewDeathState;
    const previewIdiotFlipped =
      exileAbilityResolved && exileAbility === 'idiot' && typeof resolvedExiledPlayer === 'number'
        ? [...new Set([...idiotFlippedPlayers, resolvedExiledPlayer])]
        : idiotFlippedPlayers;
    return computeWinResult({
      gameMode,
      singleWinRule,
      selectedRoles,
        nightActions, nightHistory,
      roleMembersMap,
      deadPlayers: deathState.deadPlayers,
      upperDeadPlayers: deathState.upperDeadPlayers,
      playerCardMap,
      goldenBabyPlayers,
      fireWolfBurnedPlayers,
      resolutionPhase: 'day',
      idiotFlippedPlayers: previewIdiotFlipped,
      idiotFlippedCountsAsGod: ruleOptions.idiotFlippedCountsAsGod,
    });
  };
  // 定序王子技能尚未決定時不做白天勝負預覽（遊戲還沒結束）。
  const previewWinResult = dayDeathChainComplete && !canUseSequencePrince
    ? computeCurrentDayWinResult()
    : null;
  const displayedWinResult = dayResolvedWinResult ?? previewWinResult ?? winResult;
  const archiveDeathRecords: DeathRecord[] = [
    ...settledNightDeaths.map(player => ({
      night: currentNight,
      timing: 'night' as const,
      player,
      cause: allResolvedDeathCauses[player] ?? '技能造成死亡',
    })),
    ...resolvedDayDeaths
      .filter(player => !settledNightDeaths.includes(player))
      .map(player => ({
        night: currentNight,
        timing: 'day' as const,
        player,
        cause: allResolvedDeathCauses[player] ?? '技能造成死亡',
      })),
  ];
  leaveRef.current = { win: displayedWinResult, extraDeathRecords: archiveDeathRecords };
  const saveDisplayedWin = async () => {
    const win = leaveRef.current.win;
    if (!win) return;
    await archiveCurrentGame({
      outcome: 'win',
      winner: win.winner,
      winReason: win.reason,
      extraDeathRecords: leaveRef.current.extraDeathRecords,
    });
  };
  const leaveToHome = () => {
    resetGameProgress();
    useGameStore.setState({ nightOrder: [] });
    navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));
  };
  const runLeave = (task: () => Promise<void> | void) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    void Promise.resolve(task()).catch(() => {
      leavingRef.current = false;
    });
  };
  requestLeaveRef.current = () => {
    if (leaveRef.current.win) {
      runLeave(async () => {
        await saveDisplayedWin();
        leaveToHome();
      });
      return;
    }
    setLeavePrompt(true);
  };
  const stopIfDayWin = (extraDeaths: number[] = []): boolean => {
    const canCheckWithExtraDeaths =
      extraDeaths.length > 0 &&
      step >= 1 &&
      nightChainComplete &&
      pendingDayDeathSkill === undefined &&
      pendingSelfDestruct === null &&
      whiteWolfBringChainComplete &&
      bloodMoonDeathChainComplete;
    if (!dayDeathChainComplete && !canCheckWithExtraDeaths) return false;
    const result = computeCurrentDayWinResult(extraDeaths);
    if (!result) return false;
    setDayResolvedWinResult(result);
    return true;
  };

  // Knight: detect if in game
  const knightInGame = selectedRoles.some(r => r.roleId === 'knight');

  // 天狗角色牌一旦死亡，之後每次投票都改為閉眼投票。
  const tenguHasDied = (() => {
    const projected = projectPhaseDeaths(
      gameMode,
      deadPlayers,
      upperDeadPlayers,
      settledNightDeaths, resolvedDayDeaths,
    );
    if (!isDualMode) {
      return (roleMembersMap['tengu'] ?? []).some(player => projected.deadPlayers.includes(player));
    }
    return Object.entries(playerCardMap).some(([playerText, cards]) => {
      const player = Number(playerText);
      return (
        cards.upper === 'tengu' &&
        (projected.upperDeadPlayers.includes(player) || projected.deadPlayers.includes(player))
      ) || (
        cards.lower === 'tengu' && projected.deadPlayers.includes(player)
      );
    });
  })();

  // ── Self-destruct helpers ──────────────────────────────────────────────
  const canSelfDestruct = (n: number): boolean => {
    const role = getActiveDayRole(n);
    // 夢魘、狼兄、狼弟不能自爆
    if (role === 'nightmare' || role === 'wolf_elder' || role === 'wolf_younger') return false;
    // 定序王子額外發言期間：狼隊與老流氓都不能自爆（好人本來就不能爆，不受影響）
    if (sequencePrinceExtraSpeech && canRoleSelfDestruct(role, ruleOptions)) return false;
    return canRoleSelfDestruct(role, ruleOptions);
  };

  // 機械狼學到獵人而發動的槍：流程沿用狼王帶人，但畫面顯示「機械狼（獵人）」
  const MECH_GUN_TITLE = '🤖 機械狼（獵人）發動技能';
  const MECH_GUN_CAUSE = '機械狼（獵人）發動技能';
  const LUCKY_GUN_TITLE = '🔫 幸運兒（獵槍）開槍';
  const LUCKY_GUN_CAUSE = '幸運兒（獵槍）開槍';
  const isLuckyGunExile = (): boolean =>
    typeof resolvedExiledPlayer === 'number' && blackMarketGunHolder === resolvedExiledPlayer;
  const isMechGunExile = (): boolean =>
    typeof resolvedExiledPlayer === 'number' &&
    getActiveDayRole(resolvedExiledPlayer) === 'mech_wolf' &&
    getMechWolfSkillForRole(getMechWolfState(nightHistory, currentNight).activeRole) === 'gun';

  const selfDestructEndsDay = (n: number): boolean => {
    const role = getActiveDayRole(n);
    return roleSelfDestructEndsDay(role);
  };

  const getSpeechRole = (n: number): string | undefined => {
    return getActiveDayRole(n);
  };

  const getSpeechRoleSlot = (n: number): 'upper' | 'lower' => {
    if (!isDualMode) return 'upper';
    const upperIsDead =
      upperDeadPlayers.includes(n) ||
      (nightChainComplete && nightChainDeaths.includes(n));
    return upperIsDead ? 'lower' : 'upper';
  };

  const handleWolfSelfDestructEnd = (
    finalSheriff: number | null,
    extraDayKills: number[] = [],
    extraDeathCauses: DeathCauseMap = {},
  ) => {
    if (stopIfDayWin(extraDayKills)) return;
    if (delayedDeathAnnouncementRequired) {
      setLocalSheriff(finalSheriff);
      setExiledPlayer(undefined);
      setLastWordsPlayer(null);
      setStep(4);
      return;
    }
    setSheriff(finalSheriff);
    endDay({
      exiledPlayer: undefined,
      isIdiotFlip: false,
      nightChainDeaths: delayedDeathAnnouncementRequired ? completeDelayedNightDeaths : nightChainDeaths,
      dayKills: [...dayChainDeaths, ...extraDayKills, ...knightDuelKills],
      deathCauses: { ...allResolvedDeathCauses, ...extraDeathCauses },
    });
    navigation.navigate('Night');
  };

  // ── Role info helpers ──────────────────────────────────────────────────
  const toRoleInfo = (id: string | undefined): RoleInfo | undefined => {
    if (!id) return undefined;
    const r = ROLES.find(x => x.id === id);
    if (!r) return undefined;
    const teamColor = getRoleTeam(r.id) === 'wolf' ? Colors.wolf
      : getRoleTeam(r.id) === 'village' ? Colors.village
      : Colors.neutral;
    return { name: r.name, teamColor };
  };
  const getDualRoles = (num: number) => {
    const cards = playerCardMap[num];
    if (!cards) return {};
    return { upper: toRoleInfo(cards.upper), lower: toRoleInfo(cards.lower) };
  };

  // ── Badge helper UI ────────────────────────────────────────────────────
  const renderBadgeUI = (
    deadPlayer: number,
    action: BadgeAction,
    setAction: (a: BadgeAction) => void,
    recipient: number | null,
    setRecipient: (n: number | null) => void,
    resolved: boolean,
    onConfirm: (action: BadgeAction, recipient: number | null) => void,
    candidateNums: number[],
  ) => {
    if (resolved) {
      return (
        <View style={[styles.banner, { borderColor: Colors.warning }]}>
          <Text style={[styles.bannerText, { color: Colors.warning }]}>
            {action === 'tear'
              ? '🗑️  警徽已撕毀'
              : `⭐ 警徽移交給 ${recipient} 號`}
          </Text>
        </View>
      );
    }
    return (
      <>
        <Text style={[styles.hint, { marginTop: 4 }]}>
          ⚠️ 警長 {deadPlayer} 號死亡，警徽如何處理？（必選）
        </Text>
        <View style={styles.abilityRow}>
          <TouchableOpacity
            style={[styles.abilityBtn, action === 'handover' && styles.abilityBtnOn]}
            onPress={() => { setAction('handover'); setRecipient(null); }}
          >
            <Text style={[styles.abilityBtnText, action === 'handover' && { color: Colors.warning }]}>
              ⭐ 移交警徽
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.abilityBtn, action === 'tear' && styles.abilityBtnOn]}
            onPress={() => { setAction('tear'); setRecipient(null); }}
          >
            <Text style={[styles.abilityBtnText, action === 'tear' && { color: Colors.warning }]}>
              🗑️ 撕毀警徽
            </Text>
          </TouchableOpacity>
        </View>

        {action === 'handover' && (
          <>
            <Text style={styles.hint}>選擇接收警徽的玩家</Text>
            {renderGrid(
              playerNums,
              n => !candidateNums.includes(n)
                ? disabledGridStyle
                : n === recipient
                ? { bg: Colors.warning + '25', border: Colors.warning, textColor: Colors.warning }
                : { bg: Colors.surface, border: Colors.surfaceLight, textColor: Colors.textDim },
              n => n === recipient ? '⭐' : undefined,
              n => {
                if (!candidateNums.includes(n)) return;
                setRecipient(recipient === n ? null : n);
              },
              { isDisabled: n => !candidateNums.includes(n) },
            )}
          </>
        )}

      </>
    );
  };

  // 白天玩家格子下方的狀態標記
  const lastNightActionsForStatus = nightHistory.at(-1)?.actions ?? nightActions;
  const statusGuardedPlayers = getGuardedPlayers(lastNightActionsForStatus);
  const statusPoisonedPlayers = getPoisonedPlayers(lastNightActionsForStatus);
  const statusBlackMarket = getBlackMarketState(nightHistory, currentNight, true);
  const getTileStatusMarkers = (num: number): string[] => {
    const isDead = visualDeathState.deadPlayers.includes(num);
    const role = getActiveDayRole(num);
    const hasGun = role === 'hunter' || role === 'wolf_king' ||
      (statusBlackMarket.gift === 'gun' && !statusBlackMarket.failed && statusBlackMarket.luckyPlayer === num);
    const cannotShoot = isDead && hasGun && getNightDeathAbilityStatus(
      num,
      nightActions,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      prevDreamwalkerTarget,
      cupidLovers,
      gameMode,
      fireWolfBurnRecords,
      ruleOptions.dreamwalkerDeathSealsSkills,
      isBloodMoonSealedNight,
    ) !== 'can_trigger';
    return getPlayerStatusMarkers({
      player: num,
      isDead,
      lastNightActions: lastNightActionsForStatus,
      guardedPlayers: statusGuardedPlayers,
      poisonedPlayers: statusPoisonedPlayers,
      blackMarket: statusBlackMarket,
      cannotShoot,
      lostVote: lostVotePlayers.includes(num),
      idiotFlipped: idiotFlippedPlayers.includes(num),
    }).map(marker => marker.text);
  };

  // ── Shared player grid ─────────────────────────────────────────────────
  const renderGrid = (
    nums: number[],
    getStyle: (n: number) => { bg: string; border: string; textColor: string },
    getLabel: (n: number) => string | undefined,
    onPress: (n: number) => void,
    opts?: { hideRoles?: boolean; isDisabled?: (n: number) => boolean },
  ) => (
    <View style={styles.grid}>
      {nums.map(num => {
        const { bg, border, textColor } = getStyle(num);
        const isGoldenBaby = goldenBabyPlayers.includes(num);
        const finalBorder = isGoldenBaby && border === Colors.surfaceLight ? '#ffd54f' : border;
        const finalTextColor = isGoldenBaby ? '#ffd54f' : textColor;
        const { upper, lower } = (isDualMode && !opts?.hideRoles) ? getDualRoles(num) : {};
        const isBishopHolder = bishopInGame && bishopLineages.some(lineage => lineage.player === num);
        const isSheriff = displayedSheriffPlayer !== null && num === displayedSheriffPlayer;
        const isSequencePrinceFlipped = sequencePrinceFlippedPlayers.includes(num);
        const statusIcons = `${isSheriff ? '⭐' : ''}${isBishopHolder ? '✝️' : ''}${isSequencePrinceFlipped ? '🤴' : ''}`;
        return (
          <PlayerButton
            key={num}
            num={num}
            size={btnSize}
            bg={bg}
            border={finalBorder}
            textColor={finalTextColor}
            label={getLabel(num)}
            sublabel={statusIcons !== '' ? statusIcons : undefined}
            statusMarkers={getTileStatusMarkers(num)}
            isDead={visualDeathState.deadPlayers.includes(num)}
            isDualMode={isDualMode}
            upperRole={upper}
            lowerRole={lower}
            upperRoleTextColor={fireWolfBurnedCards.some(card => card.player === num && card.slot === 'upper') ? Colors.danger : undefined}
            lowerRoleTextColor={fireWolfBurnedCards.some(card => card.player === num && card.slot === 'lower') ? Colors.danger : undefined}
            upperDead={
              isDualMode &&
              visualDeathState.upperDeadPlayers.includes(num)
            }
            disabled={opts?.isDisabled?.(num)}
            onPress={() => onPress(num)}
          />
        );
      })}
    </View>
  );

  const defaultGridStyle = (n: number, selected: boolean) =>
    selected
      ? { bg: Colors.danger + '25', border: Colors.danger, textColor: Colors.danger }
      : { bg: Colors.surface, border: Colors.surfaceLight, textColor: Colors.textDim };

  const disabledGridStyle = { bg: Colors.surface, border: Colors.textMuted, textColor: Colors.textMuted };
  const sheriffBadgeTorn =
    !badgeEnabled ||
    sheriffBadgeDestroyed ||
    badgeAction === 'tear' ||
    nightDeathBadgeAction === 'tear' ||
    speechBadgeAction === 'tear' ||
    exileBadgeAction === 'tear';
  const displayedSheriffPlayer =
    !badgeEnabled
      ? null
      : localSheriff !== null
      ? localSheriff
      : !sheriffBadgeTorn && sheriffPlayer !== null && !deadPlayers.includes(sheriffPlayer)
      ? sheriffPlayer
      : null;
  const deathRoundTitle = (index: number) => index === 0 ? '第一輪死訊' : `連鎖死訊 ${index}`;
  const renderDeathRoundNotices = (
    rounds: number[][],
    keyPrefix: string,
    causes: DeathCauseMap,
  ) => (
    <>
      {rounds.map((round, index) => (
        <View
          key={`${keyPrefix}-${index}`}
          style={[styles.banner, { borderColor: index === 0 ? Colors.danger : Colors.warning }]}
        >
          <Text style={[styles.bannerText, { color: index === 0 ? Colors.danger : Colors.warning }]}>
            {deathRoundTitle(index)}：{round.map(player => `${player}號（死因：${causes[player] ?? '技能造成死亡'}）`).join('、')}
          </Text>
        </View>
      ))}
    </>
  );

  // ── Step 0: 警長事宜 ──────────────────────────────────────────────────
  const renderSheriff = () => {
    // Case A: sheriff died last night → badge handover/tear
    if (sheriffDiedLastNight) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          <View style={[styles.banner, styles.bannerDanger]}>
            <Text style={styles.bannerText}>⚠️  警長 {sheriffPlayer} 號昨晚死亡</Text>
          </View>
          {renderBadgeUI(
            sheriffPlayer!,
            badgeAction, setBadgeAction,
            badgeRecipient, setBadgeRecipient,
            false,
            (a, r) => {
              if (a === 'tear') setLocalSheriff(null);
              else if (a === 'handover' && r !== null) setLocalSheriff(r);
              setBadgeAction(a);
              setBadgeRecipient(r);
            },
            sheriffCandidates.filter(n => n !== sheriffPlayer),
          )}
        </ScrollView>
      );
    }

    // Case B: sheriff alive → show and confirm
    if (localSheriff !== null) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          <View style={[styles.banner, { borderColor: Colors.warning }]}>
            <Text style={[styles.bannerText, { color: Colors.warning }]}>⭐ 現任警長：{localSheriff} 號</Text>
          </View>
          <Text style={styles.hint}>確認後進行死亡公布</Text>
        </ScrollView>
      );
    }

    // Case C: no sheriff → election
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
        <Text style={styles.hint}>
          {sheriffExplosionMode
            ? '點選一名狼隊角色自爆（再次點擊撤回）'
            : '點選當選玩家（再次點擊取消，可不設警長）'}
        </Text>
        {renderGrid(
          playerNums,
          n => sheriffExplosionMode && n === sheriffExplosionPlayer
            ? { bg: Colors.danger + '25', border: Colors.danger, textColor: Colors.danger }
            : sheriffExplosionMode && !sheriffExplosionCandidates.includes(n)
            ? disabledGridStyle
            : !sheriffCandidates.includes(n)
            ? disabledGridStyle
            : n === localSheriff
            ? { bg: Colors.warning + '25', border: Colors.warning, textColor: Colors.warning }
            : { bg: Colors.surface, border: Colors.surfaceLight, textColor: Colors.textDim },
          n => sheriffExplosionMode && n === sheriffExplosionPlayer ? '爆' : n === localSheriff ? '⭐' : undefined,
          n => {
            if (!sheriffCandidates.includes(n)) return;
            if (sheriffExplosionMode) {
              if (!sheriffExplosionCandidates.includes(n)) return;
              setSheriffExplosionPlayer(previous => previous === n ? null : n);
              setLocalSheriff(null);
              return;
            }
            setLocalSheriff(p => p === n ? null : n);
            setSheriffExplosionPlayer(null);
          },
          {
            isDisabled: n => sheriffExplosionMode
              ? !sheriffExplosionCandidates.includes(n)
              : !sheriffCandidates.includes(n),
          },
        )}
        {sheriffExplosionRule !== 'none' && (
          <TouchableOpacity
            style={[styles.abilityBtn, sheriffExplosionMode && styles.abilityBtnOn, { marginTop: 10 }]}
            onPress={() => {
              setSheriffExplosionMode(previous => !previous);
              setSheriffExplosionPlayer(null);
              setLocalSheriff(null);
            }}
          >
            <Text style={[styles.abilityBtnText, sheriffExplosionMode && { color: Colors.danger }]}>💥 自爆</Text>
          </TouchableOpacity>
        )}
        {pendingSecondSheriffElection && (
          <View style={[styles.banner, { borderColor: Colors.warning, marginTop: 10 }]}>
            <Text style={[styles.bannerText, { color: Colors.warning }]}>雙爆規則：昨日已有一名狼人自爆</Text>
          </View>
        )}
        {sheriffExplosionMode &&
          sheriffExplosionPlayer !== null &&
          ruleOptions.bloodMoonMode === 'day_explode' &&
          getActiveDayRole(sheriffExplosionPlayer) === 'blood_moon' && (
          <View style={[styles.banner, { borderColor: Colors.wolf, backgroundColor: Colors.wolf + '20', marginTop: 10 }]}>
            <Text style={[styles.bannerText, { color: Colors.wolf }]}>🌑 血月使徒自爆：今晚所有神職技能封印</Text>
          </View>
        )}
      </ScrollView>
    );
  };

  // ── Step 1: 公布死亡 + 夜間技能觸發 ──────────────────────────────────
  const nightDeathKilledSheriff = badgeEnabled && localSheriff !== null && nightChainDeaths.includes(localSheriff);

  const lastNightSummary = nightHistory.at(-1)?.summary ?? [];
  const canSelectNightDeathSkillTarget = (player: number) =>
    !deadPlayers.includes(player) &&
    !nightChainDeaths.includes(player) &&
    player !== pendingNightDeathSkill?.player;

  const renderDeaths = () => {
    if (sheriffExplosionPlayer !== null && !sheriffExplosionChainAnnounced) {
      return renderSpeech();
    }
    if (pendingNightDeathSkill) {
      const isHunter = pendingNightDeathSkill.roleId === 'hunter';
      const resolvedTarget = nightDeathSkillTarget === null
        ? undefined
        : resolveTimedDeathSkillTarget(
            nightDeathSkillTarget,
            'night',
            nightActions,
            roleMembersMap,
            playerCardMap,
            upperDeadPlayers,
            prevDreamwalkerTarget,
            gameMode,
            fireWolfBurnRecords,
          );
      return (
        <View style={styles.skillScreen}>
          <View style={styles.skillHeader}>
            <Text style={styles.skillTitle}>
              {pendingNightDeathSkill.viaBlackMarket ? LUCKY_GUN_TITLE : isHunter ? '🏹 獵人開槍' : pendingNightDeathSkill.viaMechWolf ? MECH_GUN_TITLE : '👑 狼王帶人'}
            </Text>
            <Text style={styles.skillActor}>{pendingNightDeathSkill.player}號</Text>
          </View>

          <Text style={styles.hint}>
            {pendingNightDeathSkill.viaBlackMarket
              ? '選擇幸運兒（獵槍）開槍目標，再按下方按鈕完成'
              : isHunter
              ? '選擇獵人開槍目標，再按下方按鈕完成'
              : pendingNightDeathSkill.viaMechWolf
              ? '選擇機械狼（獵人）要帶走的玩家，再按下方按鈕完成'
              : '選擇狼王帶走的玩家，再按下方按鈕完成'}
          </Text>
          {renderDeathRoundNotices(nightDeathRounds, 'pending-night-round', nightDeathCauses)}
          {renderGrid(
            playerNums,
            n => canSelectNightDeathSkillTarget(n)
              ? defaultGridStyle(n, n === nightDeathSkillTarget)
              : disabledGridStyle,
            n => n === nightDeathSkillTarget ? '💀' : undefined,
            n => {
              if (!canSelectNightDeathSkillTarget(n)) return;
              setNightDeathSkillTarget(previous => previous === n ? null : n);
              setNightDeathSkillBlocked(null);
            },
            { isDisabled: n => !canSelectNightDeathSkillTarget(n) },
          )}

          {nightDeathSkillTarget !== null && (
            <View style={styles.skillSelection}>
              <Text style={styles.skillSelectionText}>
                {resolvedTarget === undefined
                  ? '目標具有夜間免疫，本次技能不會造成死亡'
                  : `實際目標：${resolvedTarget}號`}
              </Text>
            </View>
          )}
          {nightDeathSkillBlocked !== null && (
            <View style={[styles.banner, { borderColor: Colors.textMuted }]}>
              <Text style={styles.hint}>🛡️ {nightDeathSkillBlocked}號受到夜間抗性保護，未加入死訊</Text>
            </View>
          )}
        </View>
      );
    }

    return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>

      {/* 夜晚摘要（可展開） */}
      <TouchableOpacity
        style={styles.summaryToggleBtn}
        onPress={() => setShowNightSummary(p => !p)}
      >
        <Text style={styles.summaryToggleBtnText}>
          📋 夜晚摘要（主持人參考）{showNightSummary ? ' ▲' : ' ▼'}
        </Text>
      </TouchableOpacity>
      {showNightSummary && (
        <View style={styles.summaryBox}>
          {lastNightSummary.map((line, i) => {
            if (line.trim() === '') return <View key={i} style={{ height: 4 }} />;
            const isFinal = line.startsWith('💀') || line.startsWith('✨');
            return (
              <Text key={i} style={[styles.summaryLine, isFinal && styles.summaryLineFinal]}>
                {line}
              </Text>
            );
          })}
        </View>
      )}

      {/* 公布昨晚資訊 */}
      {!bloodMoonActivated && bearTamerResult && (
        <View style={[styles.banner, { borderColor: Colors.warning }]}>
          <Text style={[styles.bannerText, { color: Colors.warning }]}>
            🐻 訓熊師：{bearTamerLabel}
          </Text>
          <Text style={styles.hint}>← 向玩家宣布此結果</Text>
        </View>
      )}
      {!bloodMoonActivated && crowSurroundTargets.length > 0 && (
        <View style={[styles.banner, { borderColor: Colors.textMuted }]}>
          <Text style={[styles.bannerText, { color: Colors.text }]}>
            🐦‍⬛ 烏鴉環繞：{crowSurroundLabel}號，本日不可被投票
          </Text>
        </View>
      )}

      {/* 血月：對玩家宣布平安夜 */}
      {bloodMoonActivated ? (
        <>
          <View style={styles.peaceBox}>
            <Text style={styles.peaceEmoji}>🌑</Text>
            <Text style={styles.peaceText}>血月發動 — 對玩家宣布：昨晚平安夜</Text>
            <Text style={[styles.hint, { textAlign: 'center', marginTop: 4 }]}>
              延後夜晚資訊請見放逐結果頁公布
            </Text>
          </View>
          {bearTamerInGame && (
            <View style={[styles.banner, { borderColor: Colors.warning }]}>
              <Text style={[styles.bannerText, { color: Colors.warning }]}>
                🐻 訓熊師：熊沒有叫
              </Text>
              <Text style={styles.hint}>← 血月期間向玩家宣布此結果</Text>
            </View>
          )}
        </>
      ) : nightDeathRounds.length === 0 ? (
        <View style={styles.peaceBox}>
          <Text style={styles.peaceEmoji}>✨</Text>
          <Text style={styles.peaceText}>昨晚平安，無人死亡</Text>
        </View>
      ) : (
        nightDeathRounds.map((round, roundIndex) => (
          <View key={`round-${roundIndex}`} style={[styles.banner, { borderColor: roundIndex === 0 ? Colors.danger : Colors.warning }]}>
            <Text style={[styles.bannerText, { color: roundIndex === 0 ? Colors.danger : Colors.warning }]}>
              {roundIndex === 0 ? '第一輪死訊' : `連鎖死訊 ${roundIndex}`}：{round.map(player =>
                `${player}號（死因：${nightDeathCauses[player] ?? '技能造成死亡'}）`
              ).join('、')}
            </Text>
            {round.map(p => {
              const { upper, lower } = isDualMode ? getDualRoles(p) : {};
              const isSecondDeath = upperDeadPlayers.includes(p);
              return (
                <View key={p} style={[styles.deathRow, { marginTop: 6 }]}>
                  <View style={styles.deathNumBox}>
                    <Text style={styles.deathNum}>{p}</Text>
                    <Text style={styles.deathNumLabel}>號</Text>
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    {isDualMode ? (
                      <>
                        <Text style={styles.deathSubTitle}>
                          {isSecondDeath ? '下牌死亡（完全出局）' : '上牌死亡'}
                        </Text>
                        <View style={styles.chipRow}>
                          {upper && <Chip text={`上 ${upper.name}`} color={upper.teamColor} faded={isSecondDeath} />}
                          {lower && <Chip text={`下 ${lower.name}`} color={lower.teamColor} faded={!isSecondDeath} />}
                        </View>
                        {getDeathRole(p) === undefined && (
                          <View style={styles.revealRoleBox}>
                            <Text style={styles.revealRoleHint}>死亡身分未定，請補上身分：</Text>
                            <View style={styles.revealRoleGrid}>
                              {revealableRoles.map(role => (
                                <TouchableOpacity
                                  key={`${p}-${role.id}`}
                                  style={[
                                    styles.revealRoleBtn,
                                    { borderColor: role.team === 'wolf' ? Colors.wolf : Colors.village },
                                  ]}
                                  onPress={() => setRoleMembers(role.id, [...(roleMembersMap[role.id] ?? []), p])}
                                >
                                  <Text
                                    style={[
                                      styles.revealRoleText,
                                      { color: role.team === 'wolf' ? Colors.wolf : Colors.village },
                                    ]}
                                  >
                                    {role.name}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          </View>
                        )}
                      </>
                    ) : (
                      <Text style={styles.deathSubTitle}>本輪出局</Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        ))
      )}

      {nightDeathSkillBlocked !== null && (
        <View style={[styles.banner, { borderColor: Colors.textMuted }]}>
          <Text style={styles.hint}>
            🛡️ {nightDeathSkillBlocked}號受到夜間抗性保護，沒有新增死訊
          </Text>
        </View>
      )}

      {/* 主教：僅在系統已辨識持有者死亡時觸發查驗傳承 */}
      {bishopInGame && bishopDiedNight && renderBishopUI()}

      {/* 夜晚死亡的持徽角色 → 警徽處理 */}
      {nightDeathKilledSheriff && renderBadgeUI(
        localSheriff!,
        nightDeathBadgeAction, setNightDeathBadgeAction,
        nightDeathBadgeRecipient, setNightDeathBadgeRecipient,
        nightDeathBadgeResolved,
        (a, r) => {
          if (a === 'tear') setLocalSheriff(null);
          else if (a === 'handover' && r !== null) setLocalSheriff(r);
          setNightDeathBadgeAction(a);
          setNightDeathBadgeRecipient(r);
          setNightDeathBadgeResolved(true);
        },
        aliveNums.filter(n => n !== localSheriff),
      )}
    </ScrollView>
    );
  };

  // ── Step 2: 發言環節 ──────────────────────────────────────────────────
  const renderDayDeathSkill = (showVoteHeader = false) => {
    if (!pendingDayDeathSkill) return null;
    const isHunter = pendingDayDeathSkill.roleId === 'hunter';
    const canSelectDayDeathSkillTarget = (player: number) =>
      canSelectRoleSkillTarget(pendingDayDeathSkill.roleId, getDeathActionSkill(pendingDayDeathSkill.roleId)!.id, pendingDayDeathSkill.player, player) &&
      !dayChainDeaths.includes(player);
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollPad, { flexGrow: 1 }]}>
        {showVoteHeader && (
          <View style={[styles.banner, { borderColor: Colors.warning, marginBottom: 8 }]}>
            <Text style={[styles.bannerText, { color: Colors.warning }]}>🗳️ 票逐資訊</Text>
            <Text style={styles.hint}>處理票逐死訊與死亡角色技能</Text>
          </View>
        )}
        <View style={styles.skillHeader}>
          <Text style={styles.skillTitle}>{pendingDayDeathSkill.viaBlackMarket ? LUCKY_GUN_TITLE : isHunter ? '🏹 獵人開槍' : pendingDayDeathSkill.viaMechWolf ? MECH_GUN_TITLE : '👑 狼王帶人'}</Text>
          <Text style={styles.skillActor}>{pendingDayDeathSkill.player}號</Text>
        </View>
        <Text style={styles.hint}>本次死亡屬於白天，選擇目標後繼續結算連鎖</Text>
        {renderDeathRoundNotices(showVoteHeader ? voteDeathRounds : dayDeathRounds, 'pending-day-round', dayDeathCauses)}
        {renderGrid(
          playerNums,
          n => canSelectDayDeathSkillTarget(n)
            ? defaultGridStyle(n, n === dayDeathSkillTarget)
            : disabledGridStyle,
          n => n === dayDeathSkillTarget ? '💀' : undefined,
          n => {
            if (!canSelectDayDeathSkillTarget(n)) return;
            setDayDeathSkillTarget(previous => previous === n ? null : n);
          },
          { isDisabled: n => !canSelectDayDeathSkillTarget(n) },
        )}
        {dayDeathSkillTarget !== null && (
          <View style={styles.skillSelection}>
            <Text style={styles.skillSelectionText}>已選擇：{dayDeathSkillTarget}號</Text>
          </View>
        )}
      </ScrollView>
    );
  };

  const renderDeathRoundDetails = (
    rounds: number[][],
    keyPrefix: string,
    causes: DeathCauseMap = dayDeathCauses,
  ) => (
    <>
      {rounds.map((round, roundIndex) => (
        <View
          key={`${keyPrefix}-${roundIndex}`}
          style={[styles.banner, { borderColor: roundIndex === 0 ? Colors.danger : Colors.warning }]}
        >
          <Text style={[styles.bannerText, { color: roundIndex === 0 ? Colors.danger : Colors.warning }]}>
            {roundIndex === 0 ? '第一輪死訊' : `連鎖死訊 ${roundIndex}`}：{round.map(player => `${player}號（死因：${causes[player] ?? '技能造成死亡'}）`).join('、')}
          </Text>
          {round.map(p => {
            const previousDayDeaths = rounds.slice(0, roundIndex).flat();
            const deathSlot: 'upper' | 'lower' =
              upperDeadPlayers.includes(p) || nightChainDeaths.includes(p) || previousDayDeaths.includes(p)
                ? 'lower'
                : 'upper';
            const { upper, lower } = isDualMode ? getDualRoles(p) : {};
            const isSecondDeath = deathSlot === 'lower';
            const currentDeathRole = playerCardMap[p]?.[deathSlot];
            return (
              <View key={`${keyPrefix}-${roundIndex}-${p}`} style={[styles.deathRow, { marginTop: 6 }]}>
                <View style={styles.deathNumBox}>
                  <Text style={styles.deathNum}>{p}</Text>
                  <Text style={styles.deathNumLabel}>號</Text>
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  {isDualMode ? (
                    <>
                      <Text style={styles.deathSubTitle}>
                        {isSecondDeath ? '下牌死亡（完全出局）' : '上牌死亡'}
                      </Text>
                      <View style={styles.chipRow}>
                        {upper && <Chip text={`上 ${upper.name}`} color={upper.teamColor} faded={isSecondDeath} />}
                        {lower && <Chip text={`下 ${lower.name}`} color={lower.teamColor} faded={!isSecondDeath} />}
                      </View>
                      {currentDeathRole === undefined && (
                        <View style={styles.revealRoleBox}>
                          <Text style={styles.revealRoleHint}>死亡身分未定，請補上身分：</Text>
                          <View style={styles.revealRoleGrid}>
                            {revealableRoles.map(role => (
                              <TouchableOpacity
                                key={`${keyPrefix}-${roundIndex}-${p}-${role.id}`}
                                style={[
                                  styles.revealRoleBtn,
                                  { borderColor: role.team === 'wolf' ? Colors.wolf : Colors.village },
                                ]}
                                onPress={() => {
                                  setPlayerCardRole(p, deathSlot, role.id);
                                }}
                              >
                                <Text
                                  style={[
                                    styles.revealRoleText,
                                    { color: role.team === 'wolf' ? Colors.wolf : Colors.village },
                                  ]}
                                >
                                  {role.name}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                      )}
                    </>
                  ) : (
                    <Text style={styles.deathSubTitle}>本輪出局</Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </>
  );

  const renderSpeech = () => {
    const announcingSheriffExplosion =
      sheriffExplosionPlayer !== null && !sheriffExplosionChainAnnounced;
    if (pendingDayDeathSkill && !(announcingSheriffExplosion && speechDeathNotice !== null)) {
      return renderDayDeathSkill();
    }

    if (speechDeathNotice !== null) {
      const noticeSheriffDeathPlayer =
        badgeEnabled && localSheriff !== null && dayChainDeaths.includes(localSheriff)
          ? localSheriff
          : null;
      const noticeCanProceed =
        (
          noticeSheriffDeathPlayer === null ||
          (speechBadgeAction !== null && (speechBadgeAction !== 'handover' || speechBadgeRecipient !== null))
        ) &&
        (!bishopDiedDayChain || bishopRevealTarget !== null);
      const noticeButtonText = speechDeathNotice === 'self_destruct'
        ? '確認死訊，發表遺言'
        : speechDeathNotice === 'knight_good'
        ? '確認死訊，繼續發言'
        : '確認死訊，進入夜晚';

      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          <View style={[styles.banner, styles.bannerDanger]}>
            <Text style={styles.bannerText}>白天死訊</Text>
          </View>
          {renderDeathRoundDetails(dayDeathRounds, 'speech-death-notice')}
          {noticeSheriffDeathPlayer !== null && renderBadgeUI(
            noticeSheriffDeathPlayer,
            speechBadgeAction, setSpeechBadgeAction,
            speechBadgeRecipient, setSpeechBadgeRecipient,
            speechBadgeResolved,
            (a, r) => {
              if (a === 'tear') setLocalSheriff(null);
              else if (a === 'handover' && r !== null) setLocalSheriff(r);
              setSpeechBadgeAction(a);
              setSpeechBadgeRecipient(r);
              setSpeechBadgeResolved(true);
            },
            aliveNums,
          )}
          {bishopDiedDayChain && renderBishopUI()}
          <TouchableOpacity
            style={[styles.nextBtn, !noticeCanProceed && styles.nextBtnOff, { marginTop: 8 }]}
            disabled={!noticeCanProceed}
            onPress={() => {
              if (bishopDiedDayChain && bishopRevealTarget !== null) {
                setBishopHolder(bishopRevealTarget, currentBishopLineage?.id, dayPhaseUpperDeadPlayers);
      if (pendingBishopLineages.length > 1) { setBishopResolved(false); setBishopRevealTarget(null); return; }
              }
              let finalSheriff = localSheriff;
              if (noticeSheriffDeathPlayer !== null) {
                if (speechBadgeAction === 'tear') finalSheriff = null;
                else if (speechBadgeAction === 'handover' && speechBadgeRecipient !== null) {
                  finalSheriff = speechBadgeRecipient;
                }
              }
              if (stopIfDayWin()) {
                setSpeechDeathNotice(null);
                setLastWordsPlayer(null);
                return;
              }
              if (speechDeathNotice === 'knight_wolf' && delayedDeathAnnouncementRequired) {
                setLocalSheriff(finalSheriff);
                setExiledPlayer(undefined);
                setSpeechDeathNotice(null);
                setStep(4);
                return;
              }
              if (speechDeathNotice === 'knight_wolf') {
                setSheriff(finalSheriff);
                endDay({
                  exiledPlayer: undefined,
                  isIdiotFlip: false,
                  nightChainDeaths,
                  dayKills: dayChainDeaths,
                  deathCauses: allResolvedDeathCauses,
                });
                navigation.navigate('Night');
                return;
              }
              if (noticeSheriffDeathPlayer !== null) setLocalSheriff(finalSheriff);
              setSpeechDeathNotice(null);
            }}
          >
            <Text style={styles.nextBtnText}>{noticeButtonText}</Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    if (speechRevealPlayer !== null) {
      const slot = getSpeechRoleSlot(speechRevealPlayer);
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          <View style={[styles.banner, { borderColor: Colors.warning }]}>
            <Text style={[styles.bannerText, { color: Colors.warning }]}>
              {speechRevealPlayer} 號身分未定
            </Text>
            <Text style={[styles.hint, { marginTop: 6, textAlign: 'center' }]}>
              請補上{isDualMode ? (slot === 'upper' ? '上牌' : '下牌') : ''}身分
            </Text>
          </View>
          <View style={styles.revealRoleGrid}>
            {revealableRoles.map(role => (
              <TouchableOpacity
                key={`speech-${speechRevealPlayer}-${role.id}`}
                style={[
                  styles.revealRoleBtn,
                  { borderColor: role.team === 'wolf' ? Colors.wolf : Colors.village },
                ]}
                onPress={() => {
                  setPlayerCardRole(speechRevealPlayer, slot, role.id);
                  setSpeechRevealPlayer(null);
                }}
              >
                <Text
                  style={[
                    styles.revealRoleText,
                    { color: role.team === 'wolf' ? Colors.wolf : Colors.village },
                  ]}
                >
                  {role.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            style={[styles.abilityBtn, { marginTop: 8 }]}
            onPress={() => setSpeechRevealPlayer(null)}
          >
            <Text style={styles.abilityBtnText}>取消</Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    // Sub-phase: last words
    if (lastWordsPlayer !== null) {
      const isSheriffExplosionFlow =
        sheriffExplosionPlayer === lastWordsPlayer && !sheriffExplosionChainAnnounced;
      const lwRole = getActiveDayRole(lastWordsPlayer);
      const lwLuckyGun = lastWordsPlayer !== null && blackMarketGunHolder === lastWordsPlayer;
      const lwIsHunter = lwRole === 'hunter' || lwLuckyGun;
      const lwIsWhiteWolf = isDualMode
        ? lwRole === 'white_wolf'
        : (roleMembersMap['white_wolf'] ?? []).includes(lastWordsPlayer);
      const lwEndsDay = selfDestructEndsDay(lastWordsPlayer);
      const lwIsSheriff = lastWordsPlayer === localSheriff;
      const dayChainKilledSheriff =
        localSheriff !== null && dayChainDeaths.includes(localSheriff);
      const speechSheriffDeathPlayer = !badgeEnabled
        ? null
        : lwIsSheriff
        ? lastWordsPlayer
        : dayChainKilledSheriff
        ? localSheriff
        : null;
      const lwCanProceed =
        (!lwIsHunter || handledDayDeathSkills.includes(lastWordsPlayer)) &&
        (!lwIsWhiteWolf || wwBringResolved) &&
        (
          speechSheriffDeathPlayer === null ||
          (speechBadgeAction !== null && (speechBadgeAction !== 'handover' || speechBadgeRecipient !== null))
        ) &&
        (!(bishopLastWords || bishopDiedDayChain) || bishopRevealTarget !== null);

      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          <View style={[styles.banner, styles.bannerDanger]}>
            <Text style={styles.bannerText}>☠️ {lastWordsPlayer} 號 自爆出局</Text>
          </View>

          <View style={styles.peaceBox}>
            <Text style={styles.peaceEmoji}>🗣️</Text>
            <Text style={styles.peaceText}>遺言發表中...</Text>
          </View>

          {/* 獵人技能 */}
          {lwIsHunter && !handledDayDeathSkills.includes(lastWordsPlayer) && (
            <>
              <Text style={[styles.hint, { marginTop: 4 }]}>獵人技能（可跳過）</Text>
              <View style={styles.abilityRow}>
                <TouchableOpacity
                  style={[styles.abilityBtn, speechAbility === 'hunter' && styles.abilityBtnOn]}
                  onPress={() => { setSpeechAbility(p => p === 'hunter' ? 'none' : 'hunter'); setSpeechAbilityTarget(null); }}
                >
                  <Text style={[styles.abilityBtnText, speechAbility === 'hunter' && { color: Colors.warning }]}>
                    {lwLuckyGun && lwRole !== 'hunter' ? LUCKY_GUN_TITLE : '🏹 獵人開槍'}
                  </Text>
                </TouchableOpacity>
              </View>
              {speechAbility === 'hunter' && (
                <>
                  <Text style={styles.hint}>{lwLuckyGun && lwRole !== 'hunter' ? '選擇幸運兒（獵槍）開槍目標' : '選擇獵人開槍目標'}</Text>
                  {renderGrid(
                    playerNums,
                    n => aliveNums.includes(n)
                      ? defaultGridStyle(n, n === speechAbilityTarget)
                      : disabledGridStyle,
                    n => n === speechAbilityTarget ? '💀' : undefined,
                    n => {
                      if (!aliveNums.includes(n)) return;
                      setSpeechAbilityTarget(p => p === n ? null : n);
                    },
                    { isDisabled: n => !aliveNums.includes(n) },
                  )}
                  {speechAbilityTarget !== null && (
                    <View style={styles.skillSelection}>
                      <Text style={styles.skillSelectionText}>已選擇：{speechAbilityTarget}號</Text>
                    </View>
                  )}
                </>
              )}
            </>
          )}

          {speechAbilityResolved && speechAbilityKills.length > 0 && (
            <View style={[styles.banner, { borderColor: Colors.warning }]}>
              <Text style={[styles.bannerText, { color: Colors.warning }]}>
                💀 🏹 獵人帶走 {speechAbilityKills[0]} 號
              </Text>
            </View>
          )}

          {/* 白狼王帶人（白天自爆時） */}
          {lwIsWhiteWolf && !wwBringResolved && (
            <>
              <Text style={[styles.hint, { marginTop: 4 }]}>🤍 白狼王帶走一名玩家</Text>
              {renderGrid(
                playerNums,
                n => canSelectRoleSkillTarget('white_wolf', 'white_wolf.carry', lastWordsPlayer, n)
                  ? defaultGridStyle(n, n === wwBringTarget)
                  : disabledGridStyle,
                n => n === wwBringTarget ? '帶' : undefined,
                n => {
                  if (!canSelectRoleSkillTarget('white_wolf', 'white_wolf.carry', lastWordsPlayer, n)) return;
                  setWwBringTarget(p => p === n ? null : n);
                },
                { isDisabled: n => !canSelectRoleSkillTarget('white_wolf', 'white_wolf.carry', lastWordsPlayer, n) },
              )}
              <View style={styles.abilityRow}>
                {wwBringTarget !== null && (
                  <TouchableOpacity
                    style={[styles.confirmBtn, { flex: 2 }]}
                    onPress={() => {
                      appendDayDeathRounds([wwBringTarget], '白狼王帶走');
                      setWwBringResolved(true);
                    }}
                  >
                    <Text style={styles.confirmBtnText}>確認帶走 {wwBringTarget} 號</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.abilityBtn, { flex: 1 }]}
                  onPress={() => {
                    setSkipConfirm({
                      confirm: getDayDeathSkillSkipConfirm('帶人', '🤍 白狼王'),
                      proceed: () => {
                        setWwBringTarget(null);
                        setWwBringResolved(true);
                      },
                    });
                  }}
                >
                  <Text style={styles.abilityBtnText}>跳過</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {wwBringResolved && wwBringTarget !== null && (
            <View style={[styles.banner, { borderColor: Colors.wolf }]}>
              <Text style={[styles.bannerText, { color: Colors.wolf }]}>
                💀 🤍 白狼王帶走 {wwBringTarget} 號
              </Text>
            </View>
          )}
          {renderDeathRoundDetails(dayDeathRounds, 'speech-chain')}

          {/* 警長自爆 → 警徽處理（必須在遺言前完成） */}
          {speechSheriffDeathPlayer !== null && renderBadgeUI(
            speechSheriffDeathPlayer,
            speechBadgeAction, setSpeechBadgeAction,
            speechBadgeRecipient, setSpeechBadgeRecipient,
            speechBadgeResolved,
            (a, r) => {
              if (a === 'tear') setLocalSheriff(null);
              else if (a === 'handover' && r !== null) setLocalSheriff(r);
              setSpeechBadgeAction(a);
              setSpeechBadgeRecipient(r);
              setSpeechBadgeResolved(true);
            },
            aliveNums,
          )}

          {/* 主教自爆 → 查驗並傳遞技能 */}
          {(bishopLastWords || bishopDiedDayChain) && renderBishopUI()}

          <TouchableOpacity
            style={[styles.nextBtn, !lwCanProceed && styles.nextBtnOff, { marginTop: 8 }]}
            disabled={!lwCanProceed}
            onPress={() => {
              const confirmedHunterTarget =
                lwIsHunter &&
                speechAbility === 'hunter' &&
                !speechAbilityResolved &&
                speechAbilityTarget !== null
                  ? speechAbilityTarget
                  : null;
              if (confirmedHunterTarget !== null) {
                appendDayDeathRounds([confirmedHunterTarget], lwLuckyGun ? LUCKY_GUN_CAUSE : '獵人開槍');
                setSpeechAbilityResolved(true);
              }
              if ((bishopLastWords || bishopDiedDayChain) && bishopRevealTarget !== null) {
                setBishopHolder(bishopRevealTarget, currentBishopLineage?.id, dayPhaseUpperDeadPlayers);
      if (pendingBishopLineages.length > 1) { setBishopResolved(false); setBishopRevealTarget(null); return; }
              }
              let finalSheriff = localSheriff;
              if (speechSheriffDeathPlayer !== null) {
                if (speechBadgeAction === 'tear') finalSheriff = null;
                else if (speechBadgeAction === 'handover' && speechBadgeRecipient !== null) finalSheriff = speechBadgeRecipient;
              }
              if (isSheriffExplosionFlow) {
                if (speechSheriffDeathPlayer !== null) setLocalSheriff(finalSheriff);
                setLastWordsPlayer(null);
                setSpeechAbility('none');
                setSpeechAbilityTarget(null);
                setSpeechAbilityResolved(false);
                setSpeechBadgeAction(null);
                setSpeechBadgeRecipient(null);
                setSpeechBadgeResolved(false);
                finalizeSheriffExplosionChain();
              } else if (lwEndsDay) {
                handleWolfSelfDestructEnd(
                  finalSheriff,
                  confirmedHunterTarget !== null ? [confirmedHunterTarget] : [],
                  confirmedHunterTarget !== null ? { [confirmedHunterTarget]: '獵人開槍' } : {},
                );
              } else {
                if (speechSheriffDeathPlayer !== null) setLocalSheriff(finalSheriff);
                setLastWordsPlayer(null);
                setSpeechAbility('none');
                setSpeechAbilityTarget(null);
                setSpeechAbilityResolved(false);
                setSpeechBadgeAction(null);
                setSpeechBadgeRecipient(null);
                setSpeechBadgeResolved(false);
              }
            }}
          >
            <Text style={styles.nextBtnText}>
              {speechAbility === 'hunter' && !speechAbilityResolved && speechAbilityTarget !== null
                ? `確認獵殺 ${speechAbilityTarget} 號並繼續`
                : isSheriffExplosionFlow
                ? '結束遺言，公布昨晚死訊'
                : lwEndsDay ? '進入夜晚 →' : '結束遺言，繼續'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    // Sub-phase: pending confirmation
    if (pendingSelfDestruct !== null) {
      const pdRole = isDualMode ? getActiveDayRole(pendingSelfDestruct) : undefined;
      const pdDef = ROLES.find(r => r.id === pdRole);
      const pdEndsDay = selfDestructEndsDay(pendingSelfDestruct);
      const isBloodMoonDayExplode =
        ruleOptions.bloodMoonMode === 'day_explode' &&
        getActiveDayRole(pendingSelfDestruct) === 'blood_moon';

      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          <View style={[styles.banner, styles.bannerDanger]}>
            <Text style={styles.bannerText}>💥 {pendingSelfDestruct} 號 宣布自爆</Text>
            {pdDef && (
              <Text style={[styles.hint, { marginTop: 6, textAlign: 'center' }]}>
                {pdEndsDay ? '（狼隊）→ 白天立即結束，直接進夜晚' : '（老流氓）→ 遊戲繼續'}
              </Text>
            )}
          </View>
          {isBloodMoonDayExplode && (
            <View style={[styles.banner, { borderColor: Colors.wolf, backgroundColor: Colors.wolf + '20' }]}>
              <Text style={[styles.bannerText, { color: Colors.wolf }]}>🌑 血月使徒自爆：今晚所有神職技能封印</Text>
            </View>
          )}

          <View style={styles.abilityRow}>
            <TouchableOpacity
              style={styles.abilityBtn}
              onPress={() => setPendingSelfDestruct(null)}
            >
              <Text style={styles.abilityBtnText}>取消</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.confirmBtn, { flex: 1 }]}
              onPress={() => {
                setSpeechDeaths(prev => [...prev, pendingSelfDestruct]);
                appendDayDeathRounds([pendingSelfDestruct], '自爆');
                setLastWordsPlayer(pendingSelfDestruct);
                setSpeechDeathNotice('self_destruct');
                setPendingSelfDestruct(null);
              }}
            >
              <Text style={styles.confirmBtnText}>確認 {pendingSelfDestruct} 號自爆</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      );
    }

    const sequencePrinceExtraSpeaker = sequencePrinceExtraSpeech ? sequencePrincePlayer : undefined;
    const knightActivePlayer = (knightInGame && !knightEndsDay && !sequencePrinceExtraSpeech)
      ? aliveNums.find(p => hasActiveRole(p, 'knight') && !isSkillSpent(getRoleSkill('knight', 'knight.duel')!, { usedFlags: { knightUsed: isDualMode ? usedDaySkillCards.includes(getSkillCardKey('knight.duel', p, gameMode, dayPhaseUpperDeadPlayers)) : knightUsed } }))

      : undefined;

    const speechNums = playerNums;
    // 額外發言只有定序王子多講一次：這段時間只有他能按
    const canSpeak = (p: number) =>
      aliveNums.includes(p) &&
      (sequencePrinceExtraSpeaker === undefined || p === sequencePrinceExtraSpeaker);
    const getSpeechActionLabel = (p: number): string | undefined => {
      if (!canSpeak(p)) return undefined;
      if (p === sequencePrinceExtraSpeaker) return '🤴';
      if (getSpeechRole(p) === undefined) return '?';
      if (p === knightActivePlayer) return '⚔️';
      if (canSelfDestruct(p)) return '爆';
      return undefined;
    };

    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
        {sequencePrinceExtraSpeech && (
          <View style={[styles.banner, { borderColor: Colors.warning }]}>
            <Text style={[styles.bannerText, { color: Colors.warning }]}>
              🤴 定序王子（{sequencePrincePlayer ?? '?'} 號）額外發言中
            </Text>
            <Text style={styles.hint}>
              只有定序王子多講一次（不是整輪重來）；講完按下方按鈕進入重新投票。期間狼隊與老流氓不可自爆、騎士不能使用技能。
            </Text>
          </View>
        )}
        {!knightDuelActive ? (
          <>
            <Text style={styles.hint}>點選發言玩家；未定義身分可先補身分</Text>
            {renderGrid(
              speechNums,
              n => !canSpeak(n)
                ? disabledGridStyle
                : n === knightActivePlayer
                ? { bg: Colors.village + '25', border: Colors.village, textColor: Colors.village }
                : canSelfDestruct(n)
                ? { bg: Colors.wolf + '18', border: Colors.wolf, textColor: Colors.wolf }
                : getSpeechRole(n) === undefined
                ? { bg: Colors.warning + '12', border: Colors.warning, textColor: Colors.warning }
                : { bg: Colors.surface, border: Colors.surfaceLight, textColor: Colors.textDim },
              getSpeechActionLabel,
              n => {
                if (!canSpeak(n)) return;
                if (getSpeechRole(n) === undefined) {
                  setSpeechRevealPlayer(n);
                  return;
                }
                if (n === knightActivePlayer) {
                  setKnightPlayer(n);
                  setKnightTarget(null);
                  setKnightDuelResolved(false);
                  setKnightDuelActive(true);
                  return;
                }
                if (canSelfDestruct(n)) {
                  setPendingSelfDestruct(n);
                }
              },
              { isDisabled: n => !canSpeak(n) },
            )}
          </>
        ) : (
          <>
            <Text style={styles.hint}>⚔️ 騎士（{knightPlayer} 號）發動決鬥 — 選擇決鬥對象</Text>
            {renderGrid(
              playerNums,
              n => !canSelectRoleSkillTarget('knight', 'knight.duel', knightPlayer, n)
                ? disabledGridStyle
                : n === knightTarget
                ? { bg: Colors.danger + '25', border: Colors.danger, textColor: Colors.danger }
                : { bg: Colors.surface, border: Colors.surfaceLight, textColor: Colors.textDim },
              n => n === knightTarget ? '⚔' : undefined,
              n => {
                if (!canSelectRoleSkillTarget('knight', 'knight.duel', knightPlayer, n)) return;
                setKnightTarget(p => p === n ? null : n);
              },
              { isDisabled: n => !canSelectRoleSkillTarget('knight', 'knight.duel', knightPlayer, n) },
            )}
            {knightTarget !== null && (() => {
              const targetIsWolf = isActiveWolf(knightTarget);
              return (
                <View style={[styles.banner, { borderColor: targetIsWolf ? Colors.wolf : Colors.village, marginTop: 8 }]}>
                  <Text style={[styles.bannerText, { color: targetIsWolf ? Colors.wolf : Colors.village }]}>
                    {targetIsWolf
                      ? `🐺 ${knightTarget} 號是狼人 → ${knightTarget} 號死亡，直接進夜晚`
                      : `✅ ${knightTarget} 號是好人 → ${knightPlayer !== null ? `${knightPlayer} 號` : '騎士'}死亡，遊戲繼續`}
                  </Text>
                </View>
              );
            })()}
            <TouchableOpacity
              style={[styles.abilityBtn, { marginTop: 4 }]}
              onPress={() => { setKnightDuelActive(false); setKnightTarget(null); setKnightPlayer(null); }}
            >
              <Text style={styles.abilityBtnText}>取消</Text>
            </TouchableOpacity>
          </>
        )}

        {speechDeaths.length > 0 && (
          <View style={[styles.banner, styles.bannerDanger]}>
            <Text style={styles.bannerText}>💥 已自爆：{speechDeaths.join('、')} 號</Text>
          </View>
        )}

        {knightDuelResolved && (
          <View style={[styles.banner, { borderColor: knightEndsDay ? Colors.wolf : Colors.village }]}>
            <Text style={[styles.bannerText, { color: knightEndsDay ? Colors.wolf : Colors.village }]}>
              ⚔️ 騎士決鬥：{knightEndsDay
                ? `${knightTarget} 號（狼人）死亡 — 白天結束`
                : `${knightDuelKills[0] ?? '?'} 號（騎士）死亡 — 遊戲繼續`}
            </Text>
          </View>
        )}
      </ScrollView>
    );
  };

  // ── Step 3: 投票放逐 ──────────────────────────────────────────────────
  /**
   * 平票後進入 PK 輪（第二輪投票）。規則：平票後的第二輪投票，定序王子不能發動技能。
   * 目前白天流程沒有自動平票判定，出現平票時由主持人在投票頁按下方按鈕進入 PK 輪；
   * 這個入口會實際呼叫 setVoteRound(2)，讓 canUseSequencePrince 的 isFirstExileVote 判定排除 PK 輪。
   */
  const enterPkVoteRound = () => {
    if (voteRound === 2) return;
    setVoteRound(2);
    setExiledPlayer(null);
    setMonkVoteMode(false);
    setMonkVoteTarget(null);
    setMonkVoteCard(null);
    setSequencePrinceSkippedThisVote(false);
    appendLog('白天流程', '🗳️ 平票：進入第二輪（PK）投票；定序王子不能發動技能');
    setStep(3);
  };

  const renderVote = () => {
    const canVoteTarget = (n: number) => aliveNums.includes(n) && !crowSurroundTargets.includes(n);
    const monkActive = playerNums.some(n => {
      if (!aliveNums.includes(n)) return false;
      return getActiveDayRole(n) === 'monk';
    });
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
        {monkActive && (
          <TouchableOpacity
            style={[styles.abilityBtn, monkVoteMode && { borderColor: Colors.warning, backgroundColor: Colors.warning + '20' }]}
            onPress={() => setMonkVoteMode(prev => !prev)}
          >
            <Text style={[styles.abilityBtnText, monkVoteMode && { color: Colors.warning }]}>
              {monkVoteMode ? '正在選擇僧侶投票' : `僧侶投票${monkVoteTarget ? `：${monkVoteTarget}號` : ''}`}
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.abilityBtn, voteRound === 2 && styles.abilityBtnOn]}
          onPress={enterPkVoteRound}
        >
          <Text style={[styles.abilityBtnText, voteRound === 2 && { color: Colors.warning }]}>
            {voteRound === 2 ? '目前為平票後第二輪（PK）投票' : '🔁 平票：進入第二輪（PK）投票'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.hint}>點選被放逐的玩家</Text>
        {tenguHasDied && (
          <View style={[styles.banner, { borderColor: Colors.wolf }]}>
            <Text style={[styles.bannerText, { color: Colors.wolf }]}>⚡ 天狗已死亡，請所有玩家閉眼投票</Text>
          </View>
        )}
        {crowSurroundTargets.some(player => aliveNums.includes(player)) && (
          <Text style={styles.hintWarn}>
            🐦‍⬛ 烏鴉：{crowSurroundLabel} 號本回合不可被投票
          </Text>
        )}
        {lostVotePlayers.length > 0 && (
          <Text style={styles.hintWarn}>
            注意：{lostVotePlayers.join('、')} 號已失去投票權
          </Text>
        )}
        {renderGrid(
          playerNums,
          n => !aliveNums.includes(n) || crowSurroundTargets.includes(n)
            ? { bg: Colors.textMuted + '18', border: Colors.textMuted, textColor: Colors.textMuted }
            : monkVoteMode && n === monkVoteTarget
            ? { bg: Colors.warning + '25', border: Colors.warning, textColor: Colors.warning }
            : n === exiledPlayer
            ? { bg: Colors.danger + '25', border: Colors.danger, textColor: Colors.danger }
            : { bg: Colors.surface, border: Colors.surfaceLight, textColor: Colors.textDim },
          n => monkVoteMode && n === monkVoteTarget ? '僧' : n === exiledPlayer ? '放' : undefined,
          n => {
            if (!canVoteTarget(n)) return;
            if (monkVoteMode) {
              const nextPlayer = monkVoteTarget === n ? null : n;
              setMonkVoteTarget(nextPlayer);
              setMonkVoteCard(nextPlayer === null ? null : {
                player: nextPlayer,
                slot: isDualMode && upperDeadPlayers.includes(nextPlayer) ? 'lower' : 'upper',
              });
              return;
            }
            setExiledPlayer(p => p === n ? null : n);
          },
          { isDisabled: n => !canVoteTarget(n) },
        )}
      </ScrollView>
    );
  };

  // ── Step 4: 放逐結果 + 警徽處理 + 特殊技能 ───────────────────────────
  const renderResult = () => {
    const noVote       = exiledPlayer === undefined;
    const sheriffExiled = !noVote && typeof resolvedExiledPlayer === 'number' && resolvedExiledPlayer === localSheriff;
    const sheriffKilledByDayChain =
      localSheriff !== null &&
      dayChainDeaths.includes(localSheriff) &&
      !sheriffExiled;
    const sheriffKilledByBloodMoon =
      delayedDeathAnnouncementRequired &&
      localSheriff !== null &&
      completeDelayedNightDeaths.includes(localSheriff) &&
      !sheriffExiled &&
      !sheriffKilledByDayChain;
    const resultSheriffDeathPlayer = !badgeEnabled
      ? null
      : sheriffExiled
      ? resolvedExiledPlayer as number
      : sheriffKilledByDayChain
      ? localSheriff
      : sheriffKilledByBloodMoon
      ? localSheriff
      : null;
    const isIdiotFlip  = exileAbilityResolved && exileAbility === 'idiot';
    const needBadge =
      resultSheriffDeathPlayer !== null &&
      !(sheriffExiled && isIdiotFlip) &&
      !exileBadgeResolved;
    const targetNums   = aliveNums.filter(p =>
      !completeDelayedNightDeaths.includes(p) && (isIdiotFlip || p !== resolvedExiledPlayer)
    );
    const canSelectExileAbilityTarget = (player: number) => {
      const roleId = exileAbility === 'wolfking' ? 'wolf_king' : 'hunter';
      return targetNums.includes(player) && canSelectRoleSkillTarget(roleId, getDeathActionSkill(roleId)!.id, typeof exiledPlayer === 'number' ? exiledPlayer : null, player);
    };

    const exileAbilityModes: ExileAbility[] = (() => {
      if (noVote || typeof resolvedExiledPlayer !== 'number') return [];
      const alreadyFlipped = (isDualMode ? usedDaySkillCards.includes(getSkillCardKey('idiot.flip', resolvedExiledPlayer, gameMode, dayPhaseUpperDeadPlayers)) : idiotFlippedPlayers.includes(resolvedExiledPlayer));
      if (dayChainDeaths.includes(resolvedExiledPlayer)) return [];
      const modes: ExileAbility[] = [];
      const role = getActiveDayRole(resolvedExiledPlayer);
      if (role === 'hunter') modes.push('hunter');
      if (role === 'wolf_king') modes.push('wolfking');
      // 機械狼學到獵人（已生效）：被放逐時比照狼王帶人
      if (
        role === 'mech_wolf' &&
        getMechWolfSkillForRole(getMechWolfState(nightHistory, currentNight).activeRole) === 'gun'
      ) modes.push('wolfking');
      if (role === 'idiot' && !alreadyFlipped) modes.push('idiot');
      return modes;
    })();
    const bloodMoonCandidates = playerNums.filter(p => {
      if (deadPlayers.includes(p)) return false;
      if (resolvedDayDeaths.includes(p)) return false;
      if (completeDelayedNightDeaths.includes(p)) return false;
      if (typeof resolvedExiledPlayer === 'number' && p === resolvedExiledPlayer) return false;
      return true;
    });
    const canSelectBloodMoonTarget = (player: number) => bloodMoonCandidates.includes(player);
    const renderVoteHeader = (detail: string) => (
      <View style={[styles.banner, { borderColor: Colors.warning, marginTop: 8 }]}>
        <Text style={[styles.bannerText, { color: Colors.warning }]}>🗳️ 票逐資訊</Text>
        {detail !== '' && <Text style={[styles.hint, { color: Colors.text, marginTop: 4 }]}>{detail}</Text>}
      </View>
    );
    const renderBloodMoonHeader = (detail: string) => (
      <View style={[styles.banner, { borderColor: Colors.wolf, marginTop: 8 }]}>
        <Text style={[styles.bannerText, { color: Colors.wolf }]}>🌑 血月延後資訊</Text>
        {detail !== '' && <Text style={[styles.hint, { color: Colors.text, marginTop: 4 }]}>{detail}</Text>}
      </View>
    );
    const renderBloodMoonInfo = () => (
      <>
        {renderBloodMoonHeader('')}
        {completeDelayedNightDeathRounds.length === 0 && (
          <Text style={[styles.hint, { textAlign: 'center' }]}>昨晚平安夜</Text>
        )}
        {bearTamerResult && (
          <Text style={[styles.hint, { color: Colors.text, textAlign: 'center' }]}>
            🐻 訓熊師真實結果：{bearTamerLabel}
          </Text>
        )}
        {crowSurroundTargets.length > 0 && (
          <Text style={[styles.hint, { color: Colors.text, textAlign: 'center' }]}>
            🐦‍⬛ 烏鴉環繞：{crowSurroundLabel}號
          </Text>
        )}
        {renderDeathRoundDetails(
          completeDelayedNightDeathRounds,
          'blood-moon-complete',
          completeDelayedNightDeathCauses,
        )}
        {blockedBloodMoonHunters.map(({ player, status }) => (
          <View key={`blocked-blood-moon-hunter-${player}`} style={[styles.banner, { borderColor: Colors.textMuted }]}>
            <Text style={styles.hint}>
              🏹 {player}號獵人因{status === 'poisoned' ? '巫毒死亡' : '被木乃伊封印'}，無法開槍
            </Text>
          </View>
        ))}
      </>
    );
    const renderBloodMoonHunterSkill = () => (
      <>
        <View style={styles.skillHeader}>
          <Text style={styles.skillTitle}>{bmHunterViaBlackMarket ? LUCKY_GUN_TITLE : '🏹 獵人開槍'}</Text>
          <Text style={styles.skillActor}>{bmHunterPlayer}號{bmHunterViaBlackMarket ? '幸運兒（獵槍）' : '獵人'}</Text>
        </View>
        <Text style={styles.hint}>選擇目標；不選目標即放棄開槍</Text>
        {renderGrid(
          playerNums,
          n => canSelectBloodMoonTarget(n)
            ? defaultGridStyle(n, n === bmHunterTarget)
            : disabledGridStyle,
          n => n === bmHunterTarget ? '💀' : undefined,
          n => {
            if (!canSelectBloodMoonTarget(n)) return;
            setBmHunterTarget(p => p === n ? null : n);
          },
          { isDisabled: n => !canSelectBloodMoonTarget(n) },
        )}
        {bmHunterTarget !== null && (
          <View style={styles.skillSelection}>
            <Text style={styles.skillSelectionText}>
              {resolvedBmHunterTarget === undefined
                ? '目標受到夜晚規則保護，本次不會死亡'
                : resolvedBmHunterTarget === bmHunterTarget
                ? `已選擇：${bmHunterTarget}號`
                : `已選擇：${bmHunterTarget}號，實際目標：${resolvedBmHunterTarget}號`}
            </Text>
          </View>
        )}
      </>
    );
    const renderBloodMoonWolfKingSkill = () => (
      <>
        <View style={styles.skillHeader}>
          <Text style={styles.skillTitle}>{bmWolfKingViaMech ? MECH_GUN_TITLE : '👑 狼王帶人'}</Text>
          <Text style={styles.skillActor}>{bmWolfKingPlayer}號{bmWolfKingViaMech ? '機械狼（獵人）' : '狼王'}</Text>
        </View>
        <Text style={styles.hint}>選擇目標；不選目標即放棄帶人</Text>
        {renderGrid(
          playerNums,
          n => canSelectBloodMoonTarget(n)
            ? defaultGridStyle(n, n === bmWolfKingTarget)
            : disabledGridStyle,
          n => n === bmWolfKingTarget ? '💀' : undefined,
          n => {
            if (!canSelectBloodMoonTarget(n)) return;
            setBmWolfKingTarget(p => p === n ? null : n);
          },
          { isDisabled: n => !canSelectBloodMoonTarget(n) },
        )}
        {bmWolfKingTarget !== null && (
          <View style={styles.skillSelection}>
            <Text style={styles.skillSelectionText}>
              {resolvedBmWolfKingTarget === undefined
                ? '目標受到夜晚規則保護，本次不會死亡'
                : resolvedBmWolfKingTarget === bmWolfKingTarget
                ? `已選擇：${bmWolfKingTarget}號`
                : `已選擇：${bmWolfKingTarget}號，實際目標：${resolvedBmWolfKingTarget}號`}
            </Text>
          </View>
        )}
      </>
    );

    if (pendingDayDeathSkill) return renderDayDeathSkill(true);

    // 定序王子：放逐投票結果出來後，先由定序王子決定是否翻牌重投，之後才結算放逐
    // （死訊公布、遺言、警徽、主教、血月延後死訊、黑市／血月槍、放逐後獵人／狼王／機械狼開槍）；
    // 不發動（或本輪不能發動）後，這些流程照常進行，不會被擋住或跳過。
    if (canUseSequencePrince) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          {renderVoteHeader(
            sequencePrincePlayer === resolvedExiledPlayer
              ? '定序王子被放逐：遊戲尚未結束，他自己仍可翻牌重投'
              : exiledPlayer === undefined
              ? '流票（第一輪）：定序王子可發動技能'
              : '定序王子技能',
          )}
          <View style={[styles.banner, { borderColor: Colors.warning }]}>
            <Text style={[styles.bannerText, { color: Colors.warning }]}>
              🤴 定序王子（{sequencePrincePlayer} 號）可翻開角色牌發動技能
            </Text>
            <Text style={[styles.hint, { marginTop: 6, textAlign: 'center' }]}>
              發動：時間回到這次投票前並重新投票；重投前定序王子可額外發言一次，期間狼隊與老流氓不可自爆、騎士不能使用技能。{'\n'}
              整局只能發動一次且必須翻牌；翻牌只是表明身分、不代表死亡，若他是警長仍保留警徽。
            </Text>
          </View>
          <TouchableOpacity style={styles.confirmBtn} onPress={handleSequencePrinceRewind}>
            <Text style={styles.confirmBtnText}>🤴 翻牌發動：回到投票前重新投票</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.abilityBtn} onPress={requestSequencePrinceSkip}>
            <Text style={styles.abilityBtnText}>❌ 不發動（技能保留到之後的白天）</Text>
          </TouchableOpacity>
          {sequencePrinceFlipped && (
            <View style={[styles.banner, styles.bannerNeutral]}>
              <Text style={styles.hint}>🤴 定序王子已翻牌（整局一次已用過）</Text>
            </View>
          )}
        </ScrollView>
      );
    }

    if (needsResultDayDeathAnnouncement && !resultDayDeathsAnnounced) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          {renderVoteHeader('')}
          {tricksterExileRedirected && (
            <View style={[styles.banner, { borderColor: '#e91e63' }]}>
              <Text style={[styles.bannerText, { color: '#e91e63' }]}>
                🃏 詭術師交換：投票 {exiledPlayer} 號 → 實際放逐 {resolvedExiledPlayer} 號
              </Text>
            </View>
          )}
          {renderDeathRoundDetails(voteDeathRounds, 'result-day-chain')}
          {voteDeathRounds.length === 0 && (
            <View style={[styles.banner, styles.bannerNeutral]}>
              <Text style={styles.bannerText}>本次票逐沒有產生死亡</Text>
            </View>
          )}
          <View style={[styles.banner, { borderColor: Colors.textMuted, marginTop: 8 }]}>
            <Text style={styles.hint}>票逐死訊已公布，確認後繼續處理相關操作</Text>
          </View>
        </ScrollView>
      );
    }

    const voteSheriffDeathPlayer = !badgeEnabled
      ? null
      : sheriffExiled
      ? resolvedExiledPlayer as number
      : sheriffKilledByDayChain
      ? localSheriff
      : null;
    const needsVoteBadge =
      voteSheriffDeathPlayer !== null &&
      !(sheriffExiled && isIdiotFlip) &&
      !exileBadgeResolved;

    if (needsVoteBadge) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          {renderVoteHeader('處理票逐死亡造成的警徽移交')}
          {renderBadgeUI(
            voteSheriffDeathPlayer,
            exileBadgeAction, setExileBadgeAction,
            exileBadgeRecipient, setExileBadgeRecipient,
            exileBadgeResolved,
            (a, r) => {
              if (a === 'tear') setLocalSheriff(null);
              else if (a === 'handover' && r !== null) setLocalSheriff(r);
              setExileBadgeAction(a);
              setExileBadgeRecipient(r);
              setExileBadgeResolved(true);
            },
            targetNums,
          )}
        </ScrollView>
      );
    }

    if ((bishopDiedExile || bishopDiedDayChain) && !bishopResolved) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          {renderVoteHeader('處理票逐死亡角色技能')}
          {renderBishopUI()}
        </ScrollView>
      );
    }

    if (delayedDeathAnnouncementRequired && !bloodMoonDeathsAnnounced) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          {renderBloodMoonInfo()}
          {bmHunterPlayer !== undefined && !bmHunterResolved
            ? renderBloodMoonHunterSkill()
            : bmWolfKingPlayer !== undefined && !bmWolfKingResolved
            ? renderBloodMoonWolfKingSkill()
            : null}
        </ScrollView>
      );
    }

    if (unannouncedBloodMoonSkillDeathRounds.length > 0) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          {renderBloodMoonInfo()}
          <View style={[styles.banner, { borderColor: Colors.textMuted }]}>
            <Text style={styles.hint}>新增死訊已公布，確認後繼續處理死亡角色技能</Text>
          </View>
        </ScrollView>
      );
    }

    if (delayedDeathAnnouncementRequired && bmHunterPlayer !== undefined && !bmHunterResolved) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollPad, { flexGrow: 1 }]}>
          {renderBloodMoonInfo()}
          {renderBloodMoonHunterSkill()}
        </ScrollView>
      );
    }

    if (delayedDeathAnnouncementRequired && bmWolfKingPlayer !== undefined && !bmWolfKingResolved) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollPad, { flexGrow: 1 }]}>
          {renderBloodMoonInfo()}
          {renderBloodMoonWolfKingSkill()}
        </ScrollView>
      );
    }

    if (delayedDeathAnnouncementRequired && bishopDiedBloodMoon) {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
          {renderBloodMoonInfo()}
          {renderBishopUI()}
        </ScrollView>
      );
    }

    if (!exileAbilityResolved && (exileAbility === 'hunter' || exileAbility === 'wolfking')) {
      return (
        <View style={styles.skillScreen}>
          <View style={styles.skillHeader}>
            <Text style={styles.skillTitle}>
              {exileAbility === 'hunter' ? (isLuckyGunExile() ? '🔫 放逐後幸運兒（獵槍）開槍' : '🏹 放逐後獵人開槍') : isMechGunExile() ? '🤖 放逐後機械狼（獵人）發動技能' : '👑 放逐後狼王帶人'}
            </Text>
            <TouchableOpacity
              style={styles.skillCancelBtn}
              onPress={() => {
                setExileAbility('none');
                setExileAbilityTarget(null);
              }}
            >
              <Text style={styles.skillCancelText}>取消技能</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.hint}>選擇目標，再按下方按鈕完成</Text>
          {renderGrid(
            playerNums,
            n => canSelectExileAbilityTarget(n)
              ? defaultGridStyle(n, n === exileAbilityTarget)
              : disabledGridStyle,
            n => n === exileAbilityTarget ? '💀' : undefined,
            n => {
              if (!canSelectExileAbilityTarget(n)) return;
              setExileAbilityTarget(p => p === n ? null : n);
            },
            { isDisabled: n => !canSelectExileAbilityTarget(n) },
          )}
          {exileAbilityTarget !== null && (
            <View style={styles.skillSelection}>
              <Text style={styles.skillSelectionText}>已選擇：{exileAbilityTarget}號</Text>
            </View>
          )}
        </View>
      );
    }

    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollPad}>
        {/* 放逐警長 → 警徽處理 */}
        {resultSheriffDeathPlayer !== null && !(sheriffExiled && isIdiotFlip) && renderBadgeUI(
          resultSheriffDeathPlayer,
          exileBadgeAction, setExileBadgeAction,
          exileBadgeRecipient, setExileBadgeRecipient,
          exileBadgeResolved,
          (a, r) => {
            if (a === 'tear') setLocalSheriff(null);
            else if (a === 'handover' && r !== null) setLocalSheriff(r);
            setExileBadgeAction(a);
            setExileBadgeRecipient(r);
            setExileBadgeResolved(true);
          },
          targetNums,
        )}

        {/* 血月延後死亡技能處理結果 */}
        {delayedDeathAnnouncementRequired && (() => {
          return (
            <>
              {/* 血月延後技能：狼王 */}
              {bmWolfKingPlayer !== undefined && bmWolfKingResolved && (
                <View style={[styles.banner, { borderColor: Colors.warning, marginTop: 8 }]}>
                  <Text style={[styles.bannerText, { color: Colors.warning }]}>
                    {bmWolfKingViaMech ? '🤖 機械狼（獵人）' : '👑 狼王'}（{bmWolfKingPlayer} 號）{
                      bmWolfKingTarget === null
                        ? '放棄帶人'
                        : resolvedBmWolfKingTarget === undefined
                        ? '目標受到夜晚保護，未造成死亡'
                        : `帶走 ${resolvedBmWolfKingTarget} 號`
                    }
                  </Text>
                </View>
              )}

              {/* 血月延後技能：主教 */}
              {bishopDiedBloodMoon && renderBishopUI()}
            </>
          );
        })()}

        {/* Special abilities */}
        {!noVote && !needBadge && !exileAbilityResolved && exileAbilityModes.length > 0 && (
          <>
            <Text style={[styles.hint, { marginTop: 8 }]}>特殊技能觸發（可跳過）</Text>
            <View style={styles.abilityRow}>
              {exileAbilityModes.map(mode => (
                <TouchableOpacity
                  key={mode}
                  style={[styles.abilityBtn, exileAbility === mode && styles.abilityBtnOn]}
                  onPress={() => { setExileAbility(p => p === mode ? 'none' : mode); setExileAbilityTarget(null); }}
                >
                  <Text style={[styles.abilityBtnText, exileAbility === mode && { color: Colors.warning }]}>
                    {mode === 'hunter' ? '🏹 獵人開槍' : mode === 'wolfking' ? (isMechGunExile() ? MECH_GUN_TITLE : '👑 狼王帶人') : '😶 白痴翻牌'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {exileAbility === 'idiot' && (
              <TouchableOpacity style={styles.confirmBtn} onPress={() => setExileAbilityResolved(true)}>
                <Text style={styles.confirmBtnText}>確認：{resolvedExiledPlayer} 號翻牌存活，不失去投票權</Text>
              </TouchableOpacity>
            )}

          </>
        )}

        {exileAbilityResolved && exileAbility !== 'hunter' && (
          <View style={[styles.banner, { borderColor: Colors.warning }]}>
            <Text style={[styles.bannerText, { color: Colors.warning }]}>
              {exileAbility === 'idiot'
                ? `😶  ${resolvedExiledPlayer} 號翻牌存活（不失去投票權）`
                : isMechGunExile()
                ? (exileAbilityTarget === null ? '🤖 機械狼（獵人）放棄發動技能' : `🤖 機械狼（獵人）帶走 ${exileAbilityTarget} 號`)
                : exileAbilityTarget === null ? '👑 狼王放棄帶人' : `👑 狼王帶走 ${exileAbilityTarget} 號`}
            </Text>
          </View>
        )}
          {tricksterExileRedirected && step === 4 && (
            <View style={[styles.banner, { borderColor: '#e91e63' }]}>
              <Text style={[styles.bannerText, { color: '#e91e63' }]}>
                🃏 詭術師交換：投票 {exiledPlayer} 號 → 實際放逐 {resolvedExiledPlayer} 號
              </Text>
            </View>
          )}
          {!needsResultDayDeathAnnouncement && renderDeathRoundDetails(voteDeathRounds, 'day-chain')}

        {/* 主教：放逐時觸發查驗傳承 */}
        {bishopInGame && bishopDiedExile && renderBishopUI()}
        {bishopDiedDayChain && !bishopDiedExile && renderBishopUI()}
      </ScrollView>
    );
  };

  // ── 主教技能 UI ────────────────────────────────────────────────────────
  const renderBishopUI = () => {
    const getRevealColor = (target: number | null, resolved: boolean) => {
      if (target === null) return Colors.village;
      const rid = getActiveDayRole(target);
      const def = ROLES.find(r => r.id === rid);
      return Colors[getRoleTeam(def?.id) ?? 'village'];
    };

    if (bishopResolved) {
      const revealedRole = getActiveDayRole(bishopRevealTarget!);
      const revealedDef = ROLES.find(r => r.id === revealedRole);
      const resolvedColor = Colors[getRoleTeam(revealedDef?.id) ?? 'village'];
      return (
        <View style={[styles.banner, { borderColor: resolvedColor }]}>
          <Text style={[styles.bannerText, { color: resolvedColor }]}>
            ✝️ 主教技能：{bishopRevealTarget} 號（{revealedDef ? `${revealedDef.emoji}${revealedDef.name}` : '未知'}）已公布身分並繼承主教
          </Text>
        </View>
      );
    }

    const candidates = aliveNums.filter(n => canSelectRoleSkillTarget('bishop', 'bishop.transfer', currentBishopHolder, n));
    const targetColor = getRevealColor(bishopRevealTarget, false);
    const targetRid = bishopRevealTarget !== null
      ? getActiveDayRole(bishopRevealTarget)
      : undefined;
    const targetDef = ROLES.find(r => r.id === targetRid);

    return (
      <>
        <Text style={[styles.hint, { marginTop: 4 }]}>
          ✝️ 主教（{currentBishopHolder ?? '?'} 號）死亡 — 選擇一名玩家查驗並公布身分，查驗者繼承技能
        </Text>
        {renderGrid(
          playerNums,
          n => !candidates.includes(n)
            ? disabledGridStyle
            : n === bishopRevealTarget
            ? { bg: targetColor + '25', border: targetColor, textColor: targetColor }
            : { bg: Colors.surface, border: Colors.surfaceLight, textColor: Colors.textDim },
          n => n === bishopRevealTarget ? '✝️' : undefined,
          n => {
            if (!candidates.includes(n)) return;
            setBishopRevealTarget(p => p === n ? null : n);
          },
          { isDisabled: n => !candidates.includes(n) },
        )}
        {bishopRevealTarget !== null && (
          <View style={[styles.banner, { borderColor: targetColor }]}>
            <Text style={[styles.bannerText, { color: targetColor }]}>
              {targetDef ? `${targetDef.emoji} ${targetDef.name}（${targetDef.team === 'wolf' ? '狼人陣營' : '好人陣營'}）` : '好人陣營（未記錄）'}
            </Text>
          </View>
        )}
      </>
    );
  };

  // ── Navigation ─────────────────────────────────────────────────────────
  const goHome = () => navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));

  const finishDay = () => {
    const isIdiotFlip = exileAbilityResolved && exileAbility === 'idiot';
    const exileKills: number[] = [];
    if ((exileAbilityResolved || exileAbility === 'hunter' || exileAbility === 'wolfking') &&
        exileAbilityTarget !== null &&
        (exileAbility === 'hunter' || exileAbility === 'wolfking')) {
      exileKills.push(exileAbilityTarget);
    }
    let finalSheriff = localSheriff;
    const sheriffExiledNow = typeof resolvedExiledPlayer === 'number' && resolvedExiledPlayer === localSheriff;
    const sheriffKilledInDayChain = localSheriff !== null && dayChainDeaths.includes(localSheriff);
    const sheriffKilledInDelayedNight = delayedDeathAnnouncementRequired &&
      localSheriff !== null && completeDelayedNightDeaths.includes(localSheriff);
    if ((sheriffKilledInDayChain || sheriffKilledInDelayedNight || (sheriffExiledNow && !isIdiotFlip))) {
      if (exileBadgeAction === 'tear') finalSheriff = null;
      else if (exileBadgeAction === 'handover' && exileBadgeRecipient !== null) finalSheriff = exileBadgeRecipient;
    }
    setSheriff(finalSheriff);
    if ((bishopDiedExile || bishopDiedBloodMoon || bishopDiedDayChain) && bishopRevealTarget !== null) {
      setBishopHolder(bishopRevealTarget, currentBishopLineage?.id, dayPhaseUpperDeadPlayers);
      if (pendingBishopLineages.length > 1) { setBishopResolved(false); setBishopRevealTarget(null); return; }
    }
    endDay({
      exiledPlayer: typeof exiledPlayer === 'number' ? exiledPlayer : undefined,
      isIdiotFlip,
      nightChainDeaths: delayedDeathAnnouncementRequired ? completeDelayedNightDeaths : nightChainDeaths,
      dayKills: [...dayChainDeaths, ...exileKills, ...knightDuelKills],
      deathCauses: allResolvedDeathCauses,
    });
    navigation.navigate('Night');
  };

  const sheriffExiledAtResult =
    typeof resolvedExiledPlayer === 'number' && resolvedExiledPlayer === localSheriff;
  const sheriffKilledAtResult =
    localSheriff !== null &&
    (dayChainDeaths.includes(localSheriff) ||
      (delayedDeathAnnouncementRequired && completeDelayedNightDeaths.includes(localSheriff)));
  const resultBadgePending =
    badgeEnabled && (sheriffExiledAtResult || sheriffKilledAtResult) &&
    !(sheriffExiledAtResult && exileAbilityResolved && exileAbility === 'idiot') &&
    !exileBadgeResolved;
  const resultBishopPending =
    (bishopDiedExile || bishopDiedDayChain || bishopDiedBloodMoon) && !bishopResolved;
  const resultBloodMoonPending =
    delayedDeathAnnouncementRequired && (
      !bloodMoonDeathsAnnounced ||
      unannouncedBloodMoonSkillDeathRounds.length > 0 ||
      (bmHunterPlayer !== undefined && !bmHunterResolved) ||
      (bmWolfKingPlayer !== undefined && !bmWolfKingResolved) ||
      (bishopDiedBloodMoon && !bishopResolved)
    );
  const resultAbilityPending =
    !exileAbilityResolved && (exileAbility === 'hunter' || exileAbility === 'wolfking');
  const resultIdiotPending =
    typeof resolvedExiledPlayer === 'number' &&
    !(isDualMode ? usedDaySkillCards.includes(getSkillCardKey('idiot.flip', resolvedExiledPlayer, gameMode, dayPhaseUpperDeadPlayers)) : idiotFlippedPlayers.includes(resolvedExiledPlayer)) &&
    !exileAbilityResolved &&
    getActiveDayRole(resolvedExiledPlayer) === 'idiot';
  const resultFlowComplete =
    step === 4 &&
    resultDayDeathsAnnounced &&
    !canUseSequencePrince &&
    pendingDayDeathSkill === undefined &&
    !resultBadgePending &&
    !resultBishopPending && pendingBishopLineages.length === 0 &&
    !resultBloodMoonPending &&
    !resultAbilityPending &&
    !resultIdiotPending;
  const finishingDayRef = useRef(false);

  useEffect(() => {
    if (!resultFlowComplete || displayedWinResult || finishingDayRef.current || exiledOptionalSkillSkipped) return;
    finishingDayRef.current = true;
    finishDay();
  }, [resultFlowComplete, displayedWinResult]);

  const handleNext = () => {
    if (displayedWinResult) {
      runLeave(async () => {
        await saveDisplayedWin();
        goHome();
      });
      return;
    }

    if (pendingDayDeathSkill) {
      const skill = getDeathActionSkill(pendingDayDeathSkill.roleId)!;
      if (getSkillInputError(skill, dayDeathSkillTarget ?? undefined, {
        actors: [pendingDayDeathSkill.player], deadPlayers: playerNums.filter(player => !aliveNums.includes(player)), playerCount,
      })) return;
      if (dayDeathSkillTarget !== null) {
        appendDayDeathRounds(
          [dayDeathSkillTarget],
          pendingDayDeathSkill.viaBlackMarket ? LUCKY_GUN_CAUSE : pendingDayDeathSkill.roleId === 'hunter' ? '獵人開槍' : pendingDayDeathSkill.viaMechWolf ? MECH_GUN_CAUSE : '狼王帶走',
        );
      }
      if (pendingDayDeathSkill.player === resolvedExiledPlayer) {
        setExileAbility(pendingDayDeathSkill.roleId === 'hunter' ? 'hunter' : 'wolfking');
        setExileAbilityTarget(dayDeathSkillTarget);
        setExileAbilityResolved(true);
      }
      setHandledDayDeathSkills(previous => [
        ...new Set([...previous, pendingDayDeathSkill.player]),
      ]);
      setDayDeathSkillTarget(null);
      return;
    }

    if (step === 0) {
      if (sheriffDiedLastNight) {
        if (badgeAction === 'tear') setLocalSheriff(null);
        else if (badgeAction === 'handover' && badgeRecipient !== null) setLocalSheriff(badgeRecipient);
      }
      if (sheriffExplosionPlayer !== null) {
        const nextExplosionCount = sheriffExplosionCount + 1;
        const badgeDestroyed =
          sheriffExplosionRule === 'single' ||
          (sheriffExplosionRule === 'double' && nextExplosionCount >= 2);
        setSheriff(null);
        setLocalSheriff(null);
        setSheriffExplosionState(nextExplosionCount, badgeDestroyed);
        setSpeechDeaths(previous => [...new Set([...previous, sheriffExplosionPlayer])]);
        appendDayDeathRounds([sheriffExplosionPlayer], '警上自爆');
        setLastWordsPlayer(sheriffExplosionPlayer);
        setSpeechDeathNotice('self_destruct');
      } else if (pendingSecondSheriffElection) {
        // The second election ended without another explosion, so the two-day sequence expires.
        setSheriffExplosionState(0, false);
      }
      setStep(1);
      return;
    }
    if (step === 1) {
      if (pendingNightDeathSkill) {
        const resolvedTarget = nightDeathSkillTarget === null
          ? undefined
          : resolveTimedDeathSkillTarget(
              nightDeathSkillTarget,
              'night',
              nightActions,
              roleMembersMap,
              playerCardMap,
              upperDeadPlayers,
              prevDreamwalkerTarget,
              gameMode,
              fireWolfBurnRecords,
            );
        if (nightDeathSkillTarget !== null && resolvedTarget === undefined) {
          setNightDeathSkillBlocked(nightDeathSkillTarget);
        }
        if (resolvedTarget !== undefined) {
          const addedRounds = resolveAutomaticDeathRounds(
            [resolvedTarget],
            'night',
            nightActions,
            roleMembersMap,
            playerCardMap,
            upperDeadPlayers,
            deadPlayers,
            prevDreamwalkerTarget,
            cupidLovers,
            gameMode,
            nightChainDeaths,
            fireWolfBurnRecords,
          );
          if (addedRounds.length > 0) {
            setNightDeathRounds(previous => [...previous, ...addedRounds]);
            const directCause = pendingNightDeathSkill.viaBlackMarket ? LUCKY_GUN_CAUSE : pendingNightDeathSkill.roleId === 'hunter' ? '獵人開槍' : pendingNightDeathSkill.viaMechWolf ? MECH_GUN_CAUSE : '狼王帶走';
            const addedCauses = buildDeathCauseMap(
              addedRounds,
              Object.fromEntries(addedRounds[0].map(player => [player, directCause])),
              nightActions,
              roleMembersMap,
              playerCardMap,
              upperDeadPlayers,
              cupidLovers,
              gameMode,
              fireWolfBurnRecords,
            );
            setNightDeathCauses(current => ({ ...current, ...addedCauses }));
          }
        }
        setHandledNightDeathSkills(previous => [
          ...new Set([...previous, pendingNightDeathSkill.player]),
        ]);
        setNightDeathSkillTarget(null);
        return;
      }

      let newSheriff = localSheriff;
      if (nightDeathKilledSheriff && !nightDeathBadgeResolved) {
        if (nightDeathBadgeAction === 'tear') newSheriff = null;
        else if (nightDeathBadgeAction === 'handover' && nightDeathBadgeRecipient !== null) newSheriff = nightDeathBadgeRecipient;
        setNightDeathBadgeResolved(true);
      }
      if (newSheriff !== localSheriff) setLocalSheriff(newSheriff);
      if (bishopDiedNight && bishopRevealTarget !== null) {
        setBishopHolder(bishopRevealTarget, currentBishopLineage?.id, dayPhaseUpperDeadPlayers);
      if (pendingBishopLineages.length > 1) { setBishopResolved(false); setBishopRevealTarget(null); return; }
      }
      if (sheriffExplosionPlayer !== null && sheriffExplosionChainAnnounced) {
        handleWolfSelfDestructEnd(newSheriff);
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (knightDuelActive && knightTarget !== null) {
        // 系統自動判斷決鬥結果，套用並前進
        const targetIsWolf = isActiveWolf(knightTarget);
        const kills: number[] = targetIsWolf ? [knightTarget] : (knightPlayer !== null ? [knightPlayer] : []);
        setKnightDuelKills(kills);
        setKnightEndsDay(targetIsWolf);
        setKnightDuelResolved(true);
        setKnightUsed(true, knightPlayer ?? undefined, dayPhaseUpperDeadPlayers);
        setKnightDuelActive(false);
        appendDayDeathRounds(kills, targetIsWolf ? '騎士決鬥' : '騎士決鬥失敗');
        setSpeechDeathNotice(targetIsWolf ? 'knight_wolf' : 'knight_good');
        return;
      }
      setVoteDeathRoundStart(dayDeathRounds.length);
      if (sequencePrinceExtraSpeech) setSequencePrinceExtraSpeech(false);
      // 若已在 PK 輪（voteRound === 2）保留 2，不重設為 1；一般投票保持 1
      setVoteRound(prev => (prev === 2 ? 2 : 1));
      setSequencePrinceSkippedThisVote(false);
      setStep(3);
      return;
    }
    if (step === 3) {
      if (!isSequencePrinceEligibleThisVote) {
        applyExileVoteDeath();
      }
      setStep(4);
      return;
    }

    // Step 4 → end day
    if (canUseSequencePrince) return;
    if (needsResultDayDeathAnnouncement && !resultDayDeathsAnnounced) {
      setResultDayDeathsAnnounced(true);
      return;
    }
    if ((bishopDiedExile || bishopDiedDayChain) && !bishopResolved && bishopRevealTarget !== null) {
      setBishopHolder(bishopRevealTarget, currentBishopLineage?.id, dayPhaseUpperDeadPlayers);
      if (pendingBishopLineages.length > 1) { setBishopResolved(false); setBishopRevealTarget(null); return; }
      setBishopResolved(true);
      return;
    }
    if (delayedDeathAnnouncementRequired && !bloodMoonDeathsAnnounced) {
      setBloodMoonDeathsAnnounced(true);
      if (bmHunterPlayer !== undefined && !bmHunterResolved) {
        setBmHunterResolved(true);
      } else if (bmWolfKingPlayer !== undefined && !bmWolfKingResolved) {
        setBmWolfKingResolved(true);
      }
      return;
    }
    if (unannouncedBloodMoonSkillDeathRounds.length > 0) {
      setAnnouncedBloodMoonSkillRoundCount(bloodMoonSkillDeathRounds.length);
      return;
    }
    if (delayedDeathAnnouncementRequired && bmHunterPlayer !== undefined && !bmHunterResolved) {
      setBmHunterResolved(true);
      return;
    }
    if (delayedDeathAnnouncementRequired && bmWolfKingPlayer !== undefined && !bmWolfKingResolved) {
      setBmWolfKingResolved(true);
      return;
    }
    if (delayedDeathAnnouncementRequired && bishopDiedBloodMoon && bishopRevealTarget !== null) {
      setBishopHolder(bishopRevealTarget, currentBishopLineage?.id, dayPhaseUpperDeadPlayers);
      if (pendingBishopLineages.length > 1) { setBishopResolved(false); setBishopRevealTarget(null); return; }
      setBishopResolved(true);
      return;
    }
    finishDay();
  };

  const canAdvance = (): boolean => {
    // 定序王子技能尚未決定：只能用頁面上的「翻牌發動／不發動」按鈕；
    // 即使 Already 已有勝負預覽，也要先讓王子決定，遊戲不能在此時結束。
    if (canUseSequencePrince) return false;
    if (displayedWinResult) return true;
    if (pendingDayDeathSkill) return true;
    if (step === 0 && sheriffDiedLastNight) {
      return badgeAction === 'tear' || (badgeAction === 'handover' && badgeRecipient !== null);
    }
    if (step === 0 && sheriffExplosionMode) return sheriffExplosionPlayer !== null;
    if (step === 1 && pendingNightDeathSkill) return true;
    if (step === 1 && nightDeathKilledSheriff && !nightDeathBadgeResolved) {
      if (!nightDeathBadgeAction) return false;
      if (nightDeathBadgeAction === 'handover' && nightDeathBadgeRecipient === null) return false;
    }
    if (step === 1 && bishopDiedNight && !bishopResolved) return bishopRevealTarget !== null;
    if (step === 2) {
      if (pendingSelfDestruct !== null || lastWordsPlayer !== null) return false;
      if (knightDuelActive) return knightTarget !== null;
      return true;
    }
    if (step === 3) return exiledPlayer !== null;
    if (step === 4) {
      const noVote = exiledPlayer === undefined;
      const isIdiotFlip = exileAbilityResolved && exileAbility === 'idiot';
      const sheriffExiled = !noVote && typeof resolvedExiledPlayer === 'number' && resolvedExiledPlayer === localSheriff;
      const sheriffKilledInDayChain = localSheriff !== null && dayChainDeaths.includes(localSheriff);
      const sheriffKilledInDelayedNight = delayedDeathAnnouncementRequired &&
        localSheriff !== null && completeDelayedNightDeaths.includes(localSheriff);
      if (needsResultDayDeathAnnouncement && !resultDayDeathsAnnounced) return true;
      const voteSheriffDied = sheriffKilledInDayChain || (sheriffExiled && !isIdiotFlip);
      if (voteSheriffDied && !exileBadgeResolved) {
        if (!exileBadgeAction) return false;
        if (exileBadgeAction === 'handover' && exileBadgeRecipient === null) return false;
      }
      if ((bishopDiedExile || bishopDiedDayChain) && !bishopResolved) return bishopRevealTarget !== null;
      if (delayedDeathAnnouncementRequired && !bloodMoonDeathsAnnounced) return true;
      if (delayedDeathAnnouncementRequired && bmHunterPlayer !== undefined && !bmHunterResolved) return true;
      if (unannouncedBloodMoonSkillDeathRounds.length > 0) return true;
      if (delayedDeathAnnouncementRequired && bmWolfKingPlayer !== undefined && !bmWolfKingResolved) return true;
      if (bishopDiedBloodMoon && !bishopResolved) return bishopRevealTarget !== null;
      if (!exileAbilityResolved && (exileAbility === 'hunter' || exileAbility === 'wolfking')) {
        return exileAbilityTarget !== null;
      }
      if (
        sheriffKilledInDelayedNight &&
        !exileBadgeResolved
      ) {
        if (!exileBadgeAction) return false;
        if (exileBadgeAction === 'handover' && exileBadgeRecipient === null) return false;
      }
      if (bishopDiedExile && !bishopResolved) return bishopRevealTarget !== null;
      if (bishopDiedDayChain && !bishopResolved) return bishopRevealTarget !== null;
    }
    return true;
  };

  // ── 空過確認（白天）──
  // 被放逐者有可跳過的死亡技能（獵人開槍／狼王帶人）但主持人沒有選擇發動
  const exiledOptionalSkillSkipped = (() => {
    if (step !== 4 || exiledPlayer === undefined || typeof resolvedExiledPlayer !== 'number') return false;
    if (exileAbilityResolved || exileAbility !== 'none') return false;
    if (dayChainDeaths.includes(resolvedExiledPlayer)) return false;
    const role = getActiveDayRole(resolvedExiledPlayer);
    return role === 'hunter' || role === 'wolf_king' ||
      (role === 'mech_wolf' &&
        getMechWolfSkillForRole(getMechWolfState(nightHistory, currentNight).activeRole) === 'gun');
  })();
  const getExileSkillSkipConfirm = (): SkipConfirm => {
    const role = typeof resolvedExiledPlayer === 'number' ? getActiveDayRole(resolvedExiledPlayer) : undefined;
    const action = role === 'hunter' ? '開槍' : '帶人';
    return getDayDeathSkillSkipConfirm(action, `${resolvedExiledPlayer}號`);
  };

  const getDaySkipConfirm = (): SkipConfirm | null => {
    if (displayedWinResult) return null;
    if (pendingDayDeathSkill) {
      if (dayDeathSkillTarget !== null) return null;
      const action = pendingDayDeathSkill.roleId === 'hunter' ? '開槍' : '帶人';
      return getDayDeathSkillSkipConfirm(action, `${pendingDayDeathSkill.player}號`);
    }
    if (step === 1 && pendingNightDeathSkill) {
      if (nightDeathSkillTarget !== null) return null;
      const action = pendingNightDeathSkill.roleId === 'hunter' ? '開槍' : '帶人';
      return getDayDeathSkillSkipConfirm(action, `${pendingNightDeathSkill.player}號`);
    }
    if (step === 4) {
      if (needsResultDayDeathAnnouncement && !resultDayDeathsAnnounced) return null;
      if ((bishopDiedExile || bishopDiedDayChain) && !bishopResolved) return null;
      if (delayedDeathAnnouncementRequired && !bloodMoonDeathsAnnounced) {
        if (bmHunterPlayer !== undefined && !bmHunterResolved) {
          return bmHunterTarget === null ? getDayDeathSkillSkipConfirm('開槍', `${bmHunterPlayer}號獵人`) : null;
        }
        if (bmWolfKingPlayer !== undefined && !bmWolfKingResolved) {
          return bmWolfKingTarget === null ? getDayDeathSkillSkipConfirm('帶人', `${bmWolfKingPlayer}號狼王`) : null;
        }
        return null;
      }
      if (unannouncedBloodMoonSkillDeathRounds.length > 0) return null;
      if (delayedDeathAnnouncementRequired && bmHunterPlayer !== undefined && !bmHunterResolved) {
        return bmHunterTarget === null ? getDayDeathSkillSkipConfirm('開槍', `${bmHunterPlayer}號獵人`) : null;
      }
      if (delayedDeathAnnouncementRequired && bmWolfKingPlayer !== undefined && !bmWolfKingResolved) {
        return bmWolfKingTarget === null ? getDayDeathSkillSkipConfirm('帶人', `${bmWolfKingPlayer}號狼王`) : null;
      }
      if (exiledOptionalSkillSkipped) return getExileSkillSkipConfirm();
    }
    return null;
  };
  const requestNext = () => {
    const skip = getDaySkipConfirm();
    if (skip) {
      setSkipConfirm({ confirm: skip, proceed: handleNext });
      return;
    }
    handleNext();
  };

  // ── Step display metadata ──
  const STEP_EMOJI  = ['⭐', '☠️', '💬', '🗳️', '📢'];
  const STEP_TITLE  = [
    sheriffDiedLastNight ? '警長警徽處理' : (localSheriff !== null ? `警長：${localSheriff}號` : '警長競選'),
    '公布昨晚資訊',
    '發言環節',
    '投票放逐',
    '放逐結果',
  ];
  const nextLabel = (() => {
    if (canUseSequencePrince) return '請先決定定序王子是否翻牌';
    if (displayedWinResult) return '遊戲已結束';
    if (pendingDayDeathSkill) {
      const action = pendingDayDeathSkill.roleId === 'hunter' ? '開槍' : '帶人';
      return dayDeathSkillTarget === null
        ? `放棄${action}並繼續`
        : `確認${action} ${dayDeathSkillTarget}號並公布連鎖死訊`;
    }
    if (step === 0 && sheriffDiedLastNight) {
      return badgeAction === 'tear' ? '確認撕毀' : badgeAction === 'handover' ? '確認移交' : '確認';
    }
    if (step === 0 && sheriffExplosionPlayer !== null) {
      const willDestroyBadge =
        sheriffExplosionRule === 'single' ||
        (sheriffExplosionRule === 'double' && sheriffExplosionCount + 1 >= 2);
      return willDestroyBadge
        ? `確認 ${sheriffExplosionPlayer}號自爆並吞警徽`
        : `確認 ${sheriffExplosionPlayer}號自爆`;
    }
    if (step === 2 && knightDuelActive && knightTarget !== null)
      return isActiveWolf(knightTarget) ? '⚔️ 騎士擊殺狼人 — 進入夜晚' : '⚔️ 確認決鬥 — 遊戲繼續';
    if (step === 2 && knightDuelResolved && knightEndsDay) return '⚔️ 騎士擊殺狼人 — 進入夜晚';
    if (step === 1 && pendingNightDeathSkill) {
      const action = pendingNightDeathSkill.roleId === 'hunter' ? '開槍' : '帶人';
      if (nightDeathSkillTarget === null) return `放棄${action}並繼續`;
      const resolvedTarget = resolveTimedDeathSkillTarget(
        nightDeathSkillTarget,
        'night',
        nightActions,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        prevDreamwalkerTarget,
        gameMode,
        fireWolfBurnRecords,
      );
      return resolvedTarget === undefined
        ? `確認目標受保護並繼續`
        : `確認${action} ${resolvedTarget}號並公布連鎖死訊`;
    }
    if (step === 4 && needsResultDayDeathAnnouncement && !resultDayDeathsAnnounced) {
      return '確認票逐與白天連鎖死訊，繼續';
    }
    if (step === 4 && (bishopDiedExile || bishopDiedDayChain) && !bishopResolved) {
      return bishopRevealTarget === null ? '請選擇主教傳承目標' : '確認主教傳承，繼續';
    }
    if (step === 4 && delayedDeathAnnouncementRequired && !bloodMoonDeathsAnnounced) {
      if (bmHunterPlayer !== undefined && !bmHunterResolved) {
        return bmHunterTarget === null
          ? '放棄開槍並繼續'
          : resolvedBmHunterTarget === undefined
          ? '確認目標受保護並繼續'
          : `確認獵殺 ${resolvedBmHunterTarget} 號並繼續`;
      }
      if (bmWolfKingPlayer !== undefined && !bmWolfKingResolved) {
        return bmWolfKingTarget === null
          ? '放棄帶人並繼續'
          : resolvedBmWolfKingTarget === undefined
          ? '確認目標受保護並繼續'
          : `確認帶走 ${resolvedBmWolfKingTarget} 號並繼續`;
      }
      return delayedNightDeathRounds.length === 0
        ? '確認平安夜，繼續'
        : '確認死訊，繼續';
    }
    if (step === 4 && unannouncedBloodMoonSkillDeathRounds.length > 0) {
      return '確認新增死訊，繼續';
    }
    if (step === 4 && delayedDeathAnnouncementRequired && bmHunterPlayer !== undefined && !bmHunterResolved) {
      return bmHunterTarget === null
        ? '放棄開槍並繼續'
        : resolvedBmHunterTarget === undefined
        ? '確認目標受保護並繼續'
        : `確認獵殺 ${resolvedBmHunterTarget} 號並繼續`;
    }
    if (step === 4 && delayedDeathAnnouncementRequired && bmWolfKingPlayer !== undefined && !bmWolfKingResolved) {
      return bmWolfKingTarget === null
        ? '放棄帶人並繼續'
        : resolvedBmWolfKingTarget === undefined
        ? '確認目標受保護並繼續'
        : `確認帶走 ${resolvedBmWolfKingTarget} 號並繼續`;
    }
    if (step === 4 && bishopDiedBloodMoon && !bishopResolved) {
      return bishopRevealTarget === null ? '請選擇主教傳承目標' : '確認主教傳承，繼續';
    }
    if (step === 4 && !exileAbilityResolved && exileAbility === 'hunter') {
      return exileAbilityTarget === null
        ? '請選擇獵殺目標'
        : `確認獵殺 ${exileAbilityTarget} 號並結束白天`;
    }
    if (step === 4 && !exileAbilityResolved && exileAbility === 'wolfking') {
      return exileAbilityTarget === null
        ? '請選擇帶走目標'
        : `確認帶走 ${exileAbilityTarget} 號並結束白天`;
    }
    if (step === 3) return exiledPlayer === undefined ? '確認流票' : '確認放逐';
    if (step === 4) return '☀️  結束白天，進入下一晚';
    return '確認，繼續';
  })();

  return (
    <View style={styles.container}>
      <PhaseAmbience phase="day" />
      {/* 進度條 */}
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${(step / 4) * 100}%` as any }]} />
      </View>

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerEmoji}>{STEP_EMOJI[step]}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>第 {currentNight} 天 · {STEP_TITLE[step]}</Text>
          {localSheriff !== null && step >= 1 && (
            <Text style={styles.sheriffLine}>⭐ 警長：{localSheriff} 號</Text>
          )}
        </View>
        <Text style={styles.headerSun}>☀️</Text>
        <HeaderMenuButton onBack={handleBack} />
      </View>

      {displayedWinResult && !canUseSequencePrince && (
        <View style={[
          styles.winCard,
          { borderColor: displayedWinResult.winner === 'wolf' ? Colors.wolf : Colors.village },
        ]}>
          <Text style={[
            styles.winTitle,
            { color: displayedWinResult.winner === 'wolf' ? Colors.wolf : Colors.village },
          ]}>
            {displayedWinResult.winner === 'wolf' ? '狼人勝利' : '好人勝利'}
          </Text>
          <Text style={styles.winReason}>{displayedWinResult.reason}</Text>
        </View>
      )}

      {/* Content */}
      <View style={{ flex: 1 }}>
        {step === 0 && renderSheriff()}
        {step === 1 && renderDeaths()}
        {step === 2 && renderSpeech()}
        {step === 3 && renderVote()}
        {step === 4 && renderResult()}
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        {step === 3 && (
          <TouchableOpacity
            style={[styles.noVoteBtn, exiledPlayer === undefined && styles.noVoteBtnOn]}
            onPress={() => setExiledPlayer(p => p === undefined ? null : undefined)}
          >
            <Text style={[
              styles.noVoteBtnText,
              exiledPlayer === undefined && { color: Colors.success },
            ]}>
              {exiledPlayer === undefined ? '✓ 已選擇流票' : '🗳️  流票（今天無人出局）'}
            </Text>
          </TouchableOpacity>
        )}
        {!(step === 2 && (
          pendingSelfDestruct !== null ||
          speechDeathNotice !== null ||
          (lastWordsPlayer !== null && !pendingDayDeathSkill)
        )) && (
          <TouchableOpacity
            style={[styles.nextBtn, !canAdvance() && styles.nextBtnOff]}
            onPress={requestNext}
            disabled={!canAdvance()}
          >
            <Text style={styles.nextBtnText}>{nextLabel}</Text>
          </TouchableOpacity>
        )}
      </View>
      <ConfirmModal
        visible={leavePrompt}
        title="離開本局？"
        message="這局還沒有分出勝負。要先存進歷史對局嗎？"
        confirmLabel="儲存並離開"
        secondaryLabel="不儲存"
        onCancel={() => setLeavePrompt(false)}
        onSecondary={() => {
          setLeavePrompt(false);
          leaveToHome();
        }}
        onConfirm={() => {
          setLeavePrompt(false);
          runLeave(async () => {
            await archiveCurrentGame({
              outcome: 'abandoned',
              extraDeathRecords: leaveRef.current.extraDeathRecords,
            });
            leaveToHome();
          });
        }}
      />
            <ConfirmModal
        visible={skipConfirm !== null}
        title={skipConfirm?.confirm.title ?? ''}
        message={skipConfirm?.confirm.message ?? ''}
        confirmLabel="確定放棄"
        onCancel={() => setSkipConfirm(null)}
        onConfirm={() => {
          const proceed = skipConfirm?.proceed;
          setSkipConfirm(null);
          proceed?.();
        }}
      />
      <PhaseTransition phase="day" />
    </View>
  );
}

// ── Chip ──────────────────────────────────────────────────────────────────
function Chip({ text, color, faded }: { text: string; color: string; faded?: boolean }) {
  return (
    <View style={[chipSt.wrap, { borderColor: color, opacity: faded ? 0.35 : 1 }]}>
      <Text style={[chipSt.text, { color }]}>{text}</Text>
    </View>
  );
}
const chipSt = StyleSheet.create({
  wrap: { borderWidth: 1.5, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  text: { fontSize: 12, fontWeight: 'bold' },
});

// ── Styles ─────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  progressBar: { height: 3, backgroundColor: Colors.surfaceLight },
  progressFill: { height: '100%' as any, backgroundColor: Colors.warning },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: Colors.dayTop,
    borderBottomWidth: 1,
    borderBottomColor: Colors.warning + '55',
  },
  headerSun: { fontSize: 18 },
  headerEmoji: { fontSize: 24 },
  headerTitle: { color: Colors.text, fontSize: 15, fontWeight: 'bold' },
  sheriffLine: { color: Colors.warning, fontSize: 11, marginTop: 2 },
  toolColumn: { alignItems: 'flex-end', gap: 4 },
  winCard: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 2,
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1.5,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  winTitle: { fontSize: 18, fontWeight: 'bold' },
  winReason: { color: Colors.textDim, fontSize: 12, textAlign: 'center' },

  scroll: { flex: 1 },
  scrollPad: { padding: 16, gap: 10 },
  skillScreen: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  skillHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  skillTitle: { color: Colors.text, fontSize: 16, fontWeight: 'bold' },
  skillActor: { color: Colors.textDim, fontSize: 12, fontWeight: 'bold' },
  skillCancelBtn: {
    borderWidth: 1,
    borderColor: Colors.textMuted,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  skillCancelText: { color: Colors.textDim, fontSize: 11, fontWeight: 'bold' },
  skillSelection: {
    borderWidth: 1,
    borderColor: Colors.danger,
    borderRadius: 6,
    paddingVertical: 7,
    alignItems: 'center',
    backgroundColor: Colors.danger + '15',
  },
  skillSelectionText: { color: Colors.danger, fontSize: 13, fontWeight: 'bold' },

  hint: { color: Colors.textDim, fontSize: 12 },
  hintWarn: { color: Colors.warning, fontSize: 11 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  peaceBox: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  peaceEmoji: { fontSize: 48 },
  peaceText: { color: Colors.textDim, fontSize: 16 },

  deathRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.danger + '50',
  },
  deathNumBox: { alignItems: 'center', minWidth: 36 },
  deathNum: { color: Colors.danger, fontSize: 22, fontWeight: 'bold', lineHeight: 26 },
  deathNumLabel: { color: Colors.textDim, fontSize: 11 },
  deathSubTitle: { color: Colors.text, fontSize: 13, fontWeight: 'bold' },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  revealRoleBox: { gap: 6, marginTop: 4 },
  revealRoleHint: { color: Colors.warning, fontSize: 12, fontWeight: 'bold' },
  revealRoleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  revealRoleBtn: {
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: Colors.background,
  },
  revealRoleText: { fontSize: 12, fontWeight: 'bold' },

  banner: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 16,
    alignItems: 'center',
    backgroundColor: Colors.surface,
  },
  bannerNeutral: { borderColor: Colors.textDim },
  bannerDanger: { borderColor: Colors.danger + '80' },
  bannerText: { color: Colors.text, fontSize: 15, fontWeight: 'bold' },

  abilityRow: { flexDirection: 'row', gap: 8 },
  abilityBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: Colors.surfaceLight,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
  },
  abilityBtnOn: { borderColor: Colors.warning, backgroundColor: Colors.warning + '18' },
  abilityBtnText: { color: Colors.textDim, fontSize: 12, fontWeight: 'bold' },

  confirmBtn: {
    borderWidth: 1.5,
    borderColor: Colors.danger,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: Colors.danger + '18',
  },
  confirmBtnText: { color: Colors.danger, fontSize: 14, fontWeight: 'bold' },

  footer: {
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceLight,
    padding: 12,
    paddingBottom: 20,
    gap: 8,
  },
  noVoteBtn: {
    borderWidth: 1.5,
    borderColor: Colors.textDim,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
  },
  noVoteBtnOn: { borderColor: Colors.success, backgroundColor: Colors.success + '15' },
  noVoteBtnText: { color: Colors.textMuted, fontSize: 13 },

  nextBtn: {
    backgroundColor: Colors.warning,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  nextBtnOff: { backgroundColor: Colors.textMuted },
  nextBtnText: { color: Colors.background, fontSize: 15, fontWeight: 'bold' },

  summaryToggleBtn: {
    borderWidth: 1.5,
    borderColor: Colors.surfaceLight,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: Colors.surface,
    alignItems: 'center',
  },
  summaryToggleBtnText: { color: Colors.textDim, fontSize: 13, fontWeight: 'bold' },
  summaryBox: {
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.surfaceLight,
    backgroundColor: Colors.surface,
    padding: 12,
    gap: 4,
  },
  summaryLine: { color: Colors.text, fontSize: 13, lineHeight: 20 },
  summaryLineFinal: { color: Colors.primary, fontWeight: 'bold', fontSize: 14 },
});

