import { useHostHeader } from '../components/useHostHeader';
import NightPage from '../components/NightPage';
import { nightStyles as styles } from '../theme/nightStyles';
import { getIlluminated, getCircus, getWolfKnifeTargetError } from '../game/newRoles';
import NewRoleNightScreen from './NewRoleNightScreen';
import { isNewRole, roleMechanic } from '../data/roles';
﻿import React, { useState, useEffect } from 'react';
import { BackHandler, View, Text, TouchableOpacity, useWindowDimensions } from 'react-native';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { Colors } from '../theme/colors';
import {
  ROLES, shouldSkipNightConfirmation, getNightControls, getSkillTargetError, getSkillValue,
  getRoleSkill, getExclusiveNightControlKeys, getNightSkillActionValues, isSkillSpent, getSkillReportLabel,
  getRoleTeam, isWolfCheckRole, isGodRoleId, getForcedCardSlot, hasNightStep, isRoleAvailableInMode,
} from '../data/roles';
import {
  useGameStore,
  NightAction,
  computeNightDeaths,
  getMagicSwap,
  applyMagicSwapTarget,
  getEffectiveDreamwalkerTarget,
  getActiveNightRoleMembers,
  canAssignNightRolePosition,
  getWolfNightParticipants,
  getInPlayRoleEntries,
  isSpiritWolfMimicTargetAllowed,
  getNightActionError,
  hasUsedNightSkill,
  getNightDeathAbilityStatus,
  getActiveRoleAtPhaseStart,
  getGravediggerLowerInfo,
  getTenguKillAllowance,
  computeWinResult,
  projectDeathState,
  withActorCards, isSameSkillCard, getCardSkillFlags, getCardSkillLocks, getNightStepActors, getPreviousSkillTargets, getConsecutiveInputTargets,
} from '../store/gameStore';
import PlayerButton, { RoleInfo } from '../components/PlayerButton';
import HeaderMenuButton from '../components/HeaderMenuButton';
import SpecialIdentityScreen from './SpecialIdentityScreen';
import { getIdentityConfirmations } from '../game/identityConfirmation';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Night'>;

export default function NightScreen() {
  const state = useGameStore();
  const pending = getIdentityConfirmations({ gameMode: state.gameMode, currentNight: state.currentNight,
    selectedRoles: getInPlayRoleEntries(state.selectedRoles, state.nightActions, state.nightHistory), history: state.identityConfirmationHistory,
  });
  if (pending.length > 0 && state.currentStep === 0) return <SpecialIdentityScreen key={pending[0].key} requirement={pending[0]} />;
  if (isNewRole(state.nightOrder[state.currentStep]) || (state.nightOrder[state.currentStep] === 'witch' && state.selectedRoles.some(r => ROLES.find(role => role.id === r.roleId)?.copiedFrom))) return <NewRoleNightScreen key={`${state.currentNight}:${state.currentStep}`} />;
  return <NightSkillScreen />;
}

function NightSkillScreen() {
  const navigation = useNavigation<Nav>();
  const {
    gameMode, playerCount, nightOrder, currentStep, currentNight, selectedRoles, singleWinRule,
    nightActions, nightHistory, saveUsed, poisonUsed, checkedPlayers,
    roleMembersMap, deadPlayers, upperDeadPlayers, playerCardMap,
    winResult,
    lastDayExileInfo, lastDayExiledRoleId, sharpshooterUsed, anubisScaledPlayers, anubisScaledCards, cupidLovers,
    goldenBabyConfig, goldenBabyPlayers, spiritWolfMimic, spiritWolfSaveUsed, spiritWolfPoisonUsed, mummySealedRoles, monkVoteTarget, monkVoteCard, fireWolfBurnedPlayers, fireWolfBurnedCards, fireWolfBurnRecords, fireWolfUsed, slaveTraderSlaves, deathRecords,
    recordAction, captureNightStepSnapshot, nextStep, prevStep, rewindNightStep, restoreDayCommitSnapshot, finishNight, resetNight, resetGameProgress, setRoleMembers, transformThief, setGoldenBabyPlayers,
  } = useGameStore();
  const inPlayRoles = getInPlayRoleEntries(selectedRoles, nightActions, nightHistory);
  const isDualMode = gameMode === 'dual';
  const { width } = useWindowDimensions();

  const totalPlayers = playerCount;
  const playerNums = Array.from({ length: totalPlayers }, (_, i) => i + 1);
  const isAnubisScaledTargetLocked = (num: number): boolean => {
    if (!isDualMode && roleId !== 'magician') return anubisScaledPlayers.includes(num);
    return !deadPlayers.includes(num) && cardSkillLocks.targets.includes(num);
  };
  const COLS = totalPlayers > 12 ? 5 : 4;
  const GAP = 6;
  // 限制最大 390px（web 的 useWindowDimensions 回傳全瀏覽器寬）
  const effectiveWidth = Math.min(width, 390);
  const btnSize = Math.min(72, Math.floor((effectiveWidth - 32 - (COLS - 1) * GAP) / COLS));

  // ── 通用狀態 ──
  const [members, setMembers] = useState<number[]>([]);
  const [pendingRolePlayers, setPendingRolePlayers] = useState<number[]>([]);
  const [selectionError, setSelectionError] = useState('');
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [actionTargets, setActionTargets] = useState<Record<string, number[]>>({});

  // ── 女巫專用 ──
  const [witchChoice, setWitchChoice] = useState<'save' | 'poison' | null>(null);
  const [poisonTarget, setPoisonTarget] = useState<number | undefined>();

  // ── 血月使徒 ──
  const [bloodMoonActivated, setBloodMoonActivated] = useState(false);
  // ── 訓熊師 ──
  const [bearTamerResult, setBearTamerResult] = useState<'growl' | 'silent' | null>(null);
  // ── 神射手 ──
  const [sharpshooterDeclared, setSharpshooterDeclared] = useState(false);
  const [sharpshooterKillTarget, setSharpshooterKillTarget] = useState<number | undefined>(undefined);
  // ── 盜賊 ──
  const [thiefChosenRole, setThiefChosenRole] = useState<string | null>(null);
  const [thiefUnusedRole, setThiefUnusedRole] = useState<string | null>(null);
  const [mummySelectedRole, setMummySelectedRole] = useState<string | null>(null);

  const isDone = currentStep >= nightOrder.length;
  const roleId = nightOrder[currentStep];
  const role = ROLES.find(r => r.id === roleId);
  const mummyInGame = selectedRoles.some(entry => entry.roleId === 'mummy' && entry.count > 0);
  const effectiveNightActions = mummyInGame
    ? nightActions
    : nightActions.filter(action => action.roleId !== 'mummy');
  const actionHasActiveMummy = (action: { members: number[] }) =>
    getActiveNightRoleMembers(
      'mummy',
      action.members,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      deadPlayers,
    ).length > 0;
  const sealedByMummy = effectiveNightActions.some(a =>
    a.roleId === 'mummy' &&
    actionHasActiveMummy(a) &&
    a.mummySealedRole === roleId
  );
  const roleConfig = { memberHint: role ? `點選${role.name}是誰` : '確認後繼續' };
  const spiritMimicReady = spiritWolfMimic !== null && currentNight >= spiritWolfMimic.availableNight;
  const maxMembers = roleId === 'golden_baby'
    ? goldenBabyConfig.max
    : inPlayRoles.find(r => r.roleId === roleId)?.count ?? (roleId === 'werewolf' ? 0 : 1);
  const currentMagicSwap = getMagicSwap(effectiveNightActions);
  const transformedThiefMembers = roleId === 'thief'
    ? nightHistory.flatMap(night =>
        night.actions
          .filter(action => action.roleId === 'thief' && action.thiefRole)
          .flatMap(action => action.members),
      )
    : [];
  const knownRoleMembers = [
    ...new Set([
      ...(roleId === 'golden_baby' ? goldenBabyPlayers : (roleMembersMap[roleId] ?? [])),
      ...transformedThiefMembers,
    ]),
  ];
  const rolePositionKnown = knownRoleMembers.length > 0;
  const currentActiveMembers = getActiveNightRoleMembers(
    roleId,
    members,
    gameMode,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    deadPlayers,
  );
  const provisionalPlayerCardMap = pendingRolePlayers.reduce((cards, player) => {
    const current = cards[player] ?? {};
    const slot =
      gameMode === 'single' || getForcedCardSlot(roleId) === 'upper'
        ? 'upper'
        : getForcedCardSlot(roleId) === 'lower' || upperDeadPlayers.includes(player)
          ? 'lower'
          : 'upper';
    return { ...cards, [player]: { ...current, [slot]: roleId } };
  }, { ...playerCardMap });
  const roleMemberWriteList = [...members, ...pendingRolePlayers];
  const selectedRoleMembers = [...new Set(roleMemberWriteList)];
  const activeMembers = roleId === 'golden_baby'
    ? selectedRoleMembers.filter(player => !deadPlayers.includes(player))
    : getActiveNightRoleMembers(
        roleId,
        selectedRoleMembers,
        gameMode,
        roleMembersMap,
        provisionalPlayerCardMap,
        upperDeadPlayers,
        deadPlayers,
      );
  const knownRoleCount = roleId === 'golden_baby' || gameMode === 'single'
    ? selectedRoleMembers.length
    : playerNums.reduce((sum, player) => {
        const cards = provisionalPlayerCardMap[player];
        return sum + (cards?.upper === roleId ? 1 : 0) + (cards?.lower === roleId ? 1 : 0);
      }, 0);
  const needsMoreKnownRolePositions = knownRoleCount < maxMembers;
  const canAddSamePlayerLowerRole = (player: number) =>
    gameMode === 'dual' &&
    upperDeadPlayers.includes(player) &&
    !deadPlayers.includes(player) &&
    playerCardMap[player]?.upper === roleId &&
    provisionalPlayerCardMap[player]?.lower !== roleId &&
    knownRoleCount < maxMembers;
  const canEditRolePosition =
    !rolePositionKnown ||
    needsMoreKnownRolePositions ||
    pendingRolePlayers.length > 0 ||
    currentActiveMembers.length === 0;
  const knownWolfNightParticipants = roleId === 'werewolf'
    ? getWolfNightParticipants(
        gameMode,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        deadPlayers,
        { selectedRoles, fireWolfUsed, nightHistory, currentNight, nightActions },
      )
    : [];
  const wolfNightParticipants = roleId === 'werewolf'
    ? [...new Set([
        ...activeMembers,
        ...knownWolfNightParticipants,
      ])]
    : [];
  const isBurnedByFireWolf = (player: number) => {
    if (!isGodRoleId(roleId)) return false;
    if (gameMode === 'single') return fireWolfBurnedPlayers.includes(player);
    const slot = upperDeadPlayers.includes(player) ? 'lower' : 'upper';
    return fireWolfBurnedCards.some(card => card.player === player && card.slot === slot);
  };
  const roleOccurrence = nightOrder.slice(0, currentStep).filter(id => id === roleId).length;
  const independentCardStep = gameMode === 'dual' && roleId !== 'werewolf' && roleId !== 'golden_baby';
  const actingMembers = getNightStepActors(roleId, gameMode, activeMembers, nightActions.slice(0, currentStep));
  const skillMembersRaw = roleId === 'werewolf' ? wolfNightParticipants : actingMembers;
  const burnedByFireWolf = skillMembersRaw.some(isBurnedByFireWolf);
  const skillMembers = skillMembersRaw.filter(player => !isBurnedByFireWolf(player));
  const currentSkillCard = withActorCards({ roleId, members: skillMembers }, gameMode, upperDeadPlayers);
  const cardSkillLocks = getCardSkillLocks(currentSkillCard, nightHistory.filter(record => record.nightNumber < currentNight), nightActions.slice(0, currentStep), upperDeadPlayers);
  const lockedMummyKinds = isDualMode ? cardSkillLocks.roleKinds : mummySealedRoles;
  const skillUsedFlags = gameMode === 'dual' ? getCardSkillFlags(currentSkillCard, [
    ...nightHistory.filter(record => record.nightNumber < currentNight).flatMap(record => record.actions),
    ...nightActions.slice(0, currentStep),
  ]) : { saveUsed, poisonUsed, sharpshooterUsed, fireWolfUsed, spiritWolfSaveUsed, spiritWolfPoisonUsed };
  const availableRoleActions = getNightControls(roleId, {
    night: currentNight, mimic: spiritWolfMimic, usedFlags: skillUsedFlags,
  });
  const singleUseNightSkillUsed = hasUsedNightSkill(roleId, nightHistory, currentNight, currentSkillCard);
  const canUseRoleSkill = skillMembers.length > 0 && !sealedByMummy && !singleUseNightSkillUsed;
  const hasSelectedRolePosition =
    rolePositionKnown || selectedRoleMembers.length > 0 || (roleId === 'werewolf' && wolfNightParticipants.length > 0);
  const shapeshifterMembers = roleMembersMap['shapeshifter'] ?? [];
  // 預言家查驗：依 active card 判斷（上牌存活→上牌，上牌死→下牌），野孩子視為狼
  const wolfCheckPlayers = (() => {
    const result = new Set<number>();
    if (isDualMode) {
      for (const num of playerNums) {
        if (deadPlayers.includes(num)) continue;
        const cards = playerCardMap[num];
        if (cards) {
          const activeRole = upperDeadPlayers.includes(num) ? cards.lower : cards.upper;
          if (isWolfCheckRole(activeRole)) result.add(num);
        }
      }
    } else {
      for (const [rid, ms] of Object.entries(roleMembersMap)) {
        if (isWolfCheckRole(rid)) {
          for (const m of (ms ?? [])) result.add(m);
        }
      }
    }
    return [...result];
  })();
  const seerWolfCheckPlayers = playerNums.filter(num => {
    const effectiveTarget = applyMagicSwapTarget(num, currentMagicSwap);
    return effectiveTarget !== undefined && wolfCheckPlayers.includes(effectiveTarget);
  });

  // 天狗：除正在行動的天狗牌外，所有狼人角色牌死亡後才能出一刀。
  const tenguMaxKills = (() => {
    if (roleId !== 'tengu') return 0;
    return getTenguKillAllowance({
      gameMode,
      selectedRoles,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      deadPlayers,
      actingTenguPlayers: skillMembers,
      nightHistory,
      currentNight,
      nightActions,
    });
  })();

  // 前一晚攝夢人保護目標（供神射手判斷是否觸發使用）
  const prevDreamwalkerTarget = getEffectiveDreamwalkerTarget(nightHistory.at(-1)?.actions ?? []);
  const provisionalNightDeaths = roleId === 'sharpshooter'
    ? computeNightDeaths(
        effectiveNightActions,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        prevDreamwalkerTarget,
        cupidLovers,
        gameMode,
        true,
        [],
        fireWolfBurnRecords,
      )
    : [];
  const sharpshooterWillDie =
    roleId === 'sharpshooter' &&
    activeMembers.some(member => provisionalNightDeaths.includes(member));

  const witchIsInGame = selectedRoles.some(entry => entry.roleId === 'witch' && entry.count > 0);
  const witchHasActed = effectiveNightActions.some(action => action.roleId === 'witch');
  const deathAbilityStatusPending =
    (roleId === 'hunter' || roleId === 'wolf_king') &&
    skillMembers.length > 0 &&
    !sealedByMummy &&
    witchIsInGame &&
    !witchHasActed;
  const deathAbilityStatuses = (roleId === 'hunter' || roleId === 'wolf_king')
    ? skillMembers.map(player => ({
        player,
        status: getNightDeathAbilityStatus(
          player,
          effectiveNightActions,
          roleMembersMap,
          playerCardMap,
          upperDeadPlayers,
          prevDreamwalkerTarget,
          cupidLovers,
          gameMode,
          fireWolfBurnRecords,
        ),
      }))
    : [];

  // 守衛：上一晚守護的目標（不可連續守同一人）
  const lastGuardProtect = (() => {
    const prevNight = nightHistory[nightHistory.length - 1];
    if (!prevNight) return undefined;
    return getConsecutiveInputTargets(getRoleSkill('guard', 'guard.protect')!, prevNight.actions.find(a => isSameSkillCard(a, currentSkillCard)), prevNight.actions, effectiveNightActions, playerCount, isDualMode ? upperDeadPlayers : undefined)[0];
  })();

  // 今晚狼人的刀人目標（給女巫用）
  const wolfKillTarget =
    effectiveNightActions.find(a => a.roleId === 'werewolf' || a.roleId === 'wolf_king')?.killTarget ??
    effectiveNightActions.find(a => a.roleId === 'tengu')?.tenguKillTargets?.[0];
  const shamanKnifeTarget = effectiveNightActions.find(a => a.roleId === 'shaman' && a.shamanMode === 'knife')?.shamanTarget;

  const getOriginalSingleRoleForPlayer = (player: number): string | undefined =>
    Object.entries(roleMembersMap).find(([, list]) => (list ?? []).includes(player))?.[0];
  const getEffectiveRoleForPlayer = (player: number): string | undefined =>
    getActiveRoleAtPhaseStart(
      player,
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      fireWolfBurnRecords,
    );
  const getSingleRoleForPlayer = getEffectiveRoleForPlayer;
  const isGodRole = isGodRoleId;
  const activeWolfPlayers = playerNums.filter(player => {
    if (deadPlayers.includes(player)) return false;
    if (gameMode === 'dual') {
      const activeRole = upperDeadPlayers.includes(player) ? playerCardMap[player]?.lower : playerCardMap[player]?.upper;
      return isWolfCheckRole(activeRole);
    }
    const activeRole = getEffectiveRoleForPlayer(player);
    return isWolfCheckRole(activeRole);
  });
  const explorerResult: number | 'unknown' = (() => {
    const explorer = activeMembers[0];
    if (!explorer || sealedByMummy) return 'unknown';
    const getLivingDistance = (from: number, to: number, direction: 'cw' | 'ccw') => {
      let distance = 0;
      let cursor = from;
      for (let i = 0; i < totalPlayers; i++) {
        cursor = direction === 'cw'
          ? (cursor % totalPlayers) + 1
          : ((cursor + totalPlayers - 2) % totalPlayers) + 1;
        if (deadPlayers.includes(cursor)) continue;
        distance += 1;
        if (cursor === to) return distance;
      }
      return Infinity;
    };
    let nearestDistance = Infinity;
    let nearestWolves: number[] = [];
    for (const wolf of activeWolfPlayers) {
      if (wolf === explorer) continue;
      const cw = getLivingDistance(explorer, wolf, 'cw');
      const ccw = getLivingDistance(explorer, wolf, 'ccw');
      const distance = Math.min(cw, ccw);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestWolves = [wolf];
      } else if (distance === nearestDistance) {
        nearestWolves.push(wolf);
      }
    }
    if (!Number.isFinite(nearestDistance) || nearestWolves.length !== 1) return 'unknown';
    return nearestWolves[0];
  })();
  const mummyNightIndex = nightOrder.indexOf('mummy');
  const selectedRoleIdSet = new Set(inPlayRoles.filter(entry => entry.count > 0).map(entry => roleMechanic(entry.roleId)));
  const mummyRoleOptions = ROLES.filter(r =>
    selectedRoleIdSet.has(r.id) &&
    isGodRoleId(r.id) && hasNightStep(r.id)
  );
  const monkVoteCardDiedToday = (() => {
    if (!monkVoteCard || !lastDayExileInfo || lastDayExileInfo.player !== monkVoteCard.player) return false;
    if (gameMode === 'single') return true;
    const exiledSlot = lastDayExileInfo.upperWasAlive ? 'upper' : 'lower';
    return monkVoteCard.slot === exiledSlot;
  })();
  const effectiveMonkVoteTarget = monkVoteCardDiedToday ? undefined : monkVoteTarget ?? undefined;

  const handleBack = () => {
    let previousStep = currentStep - 1;
    while (previousStep >= 0 && shouldSkipNightConfirmation(nightOrder[previousStep], currentNight, gameMode)) {
      previousStep--;
    }
    if (previousStep >= 0) {
      rewindNightStep(previousStep);
      return;
    }
    if (useGameStore.getState().identityConfirmationHistory.some(record => record.night === currentNight)) {
      rewindNightStep(0);
      return;
    }
    if (currentNight > 1 && restoreDayCommitSnapshot()) {
      if (navigation.canGoBack()) navigation.goBack();
      else navigation.navigate('Day');
    }
  };

  useFocusEffect(React.useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
  }, [handleBack]));

  useHostHeader(navigation, '第 ' + currentNight + ' 晚', resetGameProgress);
  // 單身分的首夜確認角色在後續夜晚自動跳過，雙身分保留確認步驟。
  useEffect(() => {
    const savedMembers = roleId === 'golden_baby'
      ? goldenBabyPlayers
      : roleId ? (roleMembersMap[roleId] ?? []) : [];

    const activeSavedMembers = roleId === 'golden_baby'
      ? savedMembers.filter(player => !deadPlayers.includes(player))
      : getActiveNightRoleMembers(
          roleId,
          savedMembers,
          gameMode,
          roleMembersMap,
          playerCardMap,
          upperDeadPlayers,
          deadPlayers,
        );
    const savedSkillMembers = roleId === 'werewolf'
      ? getWolfNightParticipants(
          gameMode,
          roleMembersMap,
          playerCardMap,
          upperDeadPlayers,
          deadPlayers,
          { selectedRoles, fireWolfUsed, nightHistory, currentNight, nightActions },
        )
      : activeSavedMembers;
    const savedRoleCanAct = savedSkillMembers.length > 0;
    const savedNeedsMoreKnownRolePositions = savedMembers.length < maxMembers;

    const roleStillInPlay = roleId === 'werewolf' || getInPlayRoleEntries(selectedRoles, nightActions, nightHistory).some(entry => entry.roleId === roleId);
    if (!roleStillInPlay || shouldSkipNightConfirmation(roleId, currentNight, gameMode)) {
      captureNightStepSnapshot(currentStep);
      // Keep passive bear information in the nightly record without waking the role.
      recordAction({ roleId, members: roleStillInPlay ? getNightStepActors(roleId, gameMode, activeSavedMembers, nightActions.slice(0, currentStep)) : [] });
      nextStep();
      return;
    }

    setMembers(savedMembers);
    setPendingRolePlayers([]);
    setActionTargets({});
    setSelectionError('');
    setWitchChoice(null);
    setPoisonTarget(undefined);
    setBloodMoonActivated(false);
    setBearTamerResult(null);
    setSharpshooterDeclared(false);
    setSharpshooterKillTarget(undefined);
    setThiefChosenRole(null);
    setThiefUnusedRole(null);
    setMummySelectedRole(null);

    if (roleId === 'werewolf') {
      setActiveKey(null);
    } else if (savedRoleCanAct && !savedNeedsMoreKnownRolePositions) {
      if (roleId === 'seer') {
        setActiveKey('check');
      } else if (roleId !== 'witch') {
        setActiveKey(availableRoleActions[0]?.key ?? null);
      } else {
        setActiveKey(null);
      }
    } else {
      // 尚無活躍成員，停在角色位置選擇模式。
      setActiveKey(null);
    }
  }, [currentStep]);

  // ── 點擊玩家號碼 ──
  const togglePlayer = (num: number) => {
    setSelectionError('');
    if (roleId === 'werewolf' && activeKey === 'kill') {
      const error = getWolfKnifeTargetError(num, nightActions.slice(0, currentStep));
      if (error) { setSelectionError(error); return; }
    }
    if (roleId === 'werewolf' && activeKey === null) {
      if (deadPlayers.includes(num)) return;
      if (!canAssignNightRolePosition(roleId, num, gameMode, playerCardMap, upperDeadPlayers, deadPlayers)) return;
      const addingLower = canAddSamePlayerLowerRole(num);
      if (!members.includes(num) && knownRoleCount >= maxMembers) return;
      captureNightStepSnapshot(currentStep);
      const updated = members.includes(num) && !addingLower ? members.filter(p => p !== num) : [...members, num];
      setMembers(updated);
      setRoleMembers(roleId, updated);
      return;
    }
    const canSelectDeadForSpiritMimic = roleId === 'spirit_wolf' && activeKey === 'mimic';
    if (canSelectDeadForSpiritMimic && !isSpiritWolfMimicTargetAllowed(num, deadPlayers, deathRecords, roleMembersMap)) return;
    if (deadPlayers.includes(num) && !canSelectDeadForSpiritMimic) return;
    const isChoosingRolePosition =
      canEditRolePosition &&
      activeKey === null &&
      !(roleId === 'witch' && witchChoice !== null) &&
      !(roleId === 'sharpshooter' && sharpshooterDeclared && sharpshooterWillDie);
    if (
      isChoosingRolePosition &&
      roleId !== 'golden_baby' &&
      !canAssignNightRolePosition(
        roleId,
        num,
        gameMode,
        playerCardMap,
        upperDeadPlayers,
        deadPlayers,
      )
    ) return;
    if (roleId === 'sharpshooter' && sharpshooterDeclared && sharpshooterWillDie) {
      if (skillMembers.includes(num)) return;
      setSharpshooterKillTarget(prev => prev === num ? undefined : num);
      return;
    }
    if (roleId === 'witch') {
      if (witchChoice === 'poison') {
        if (!canUseRoleSkill) return;
        if (skillMembers.includes(num)) return;
        setPoisonTarget(prev => prev === num ? undefined : num);
      } else {
        if (witchChoice !== null) return;
        if (!canEditRolePosition) return;
        if (rolePositionKnown) {
          setPendingRolePlayers(prev => {
            if (prev.includes(num)) return prev.filter(n => n !== num);
            if (selectedRoleMembers.includes(num) && !canAddSamePlayerLowerRole(num)) return prev;
            if (knownRoleCount >= maxMembers) return prev;
            return [...prev, num];
          });
          return;
        }
        setMembers(prev => {
          if (prev.includes(num)) return prev.filter(n => n !== num);
          if (prev.length >= maxMembers) return prev;
          return [...prev, num];
        });
      }
      return;
    }
    if (roleId === 'seer') {
      if (activeKey === 'check') {
        if (!canUseRoleSkill) return;
        setActionTargets(prev => {
          const curr = prev['check'] ?? [];
          return curr.includes(num) ? { ...prev, check: [] } : { ...prev, check: [num] };
        });
      } else {
        if (!canEditRolePosition) return;
        if (rolePositionKnown) {
          setPendingRolePlayers(prev => {
            if (prev.includes(num)) return prev.filter(n => n !== num);
            if (selectedRoleMembers.includes(num) && !canAddSamePlayerLowerRole(num)) return prev;
            if (knownRoleCount >= maxMembers) return prev;
            return [...prev, num];
          });
          return;
        }
        setMembers(prev => {
          if (prev.includes(num)) return prev.filter(n => n !== num);
          if (prev.length >= maxMembers) return prev;
          return [...prev, num];
        });
      }
      return;
    }
    if (activeKey === null) {
      if (!canEditRolePosition) return;
      if (rolePositionKnown) {
        setPendingRolePlayers(prev => {
          if (prev.includes(num)) return prev.filter(n => n !== num);
          if (selectedRoleMembers.includes(num) && !canAddSamePlayerLowerRole(num)) return prev;
          if (knownRoleCount >= maxMembers) return prev;
          return [...prev, num];
        });
        return;
      }
      setMembers(prev => {
        if (prev.includes(num)) return prev.filter(n => n !== num);
        if (prev.length >= maxMembers) return prev;
        return [...prev, num];
      });
    } else {
      if (!canUseRoleSkill) return;
      const def = availableRoleActions.find(a => a.key === activeKey);
      if (!def || def.maxTargets === 0) return;
      const previousAction = [...nightHistory].reverse().find(record => record.nightNumber < currentNight)?.actions.find(action => isSameSkillCard(action, currentSkillCard));
      if (getSkillTargetError(def.skill, num, {
        actors: skillMembers, deadPlayers, playerCount,
        previousTargets: def.skill.targets.repeat === 'not_consecutive' ? getConsecutiveInputTargets(def.skill, previousAction, [...nightHistory].reverse().find(r => r.nightNumber < currentNight)?.actions ?? [], effectiveNightActions, playerCount, isDualMode ? upperDeadPlayers : undefined) : getPreviousSkillTargets(def.skill, previousAction, isDualMode ? upperDeadPlayers : undefined),
        lockedTargets: def.skill.targets.repeat === 'once_per_card' ? playerNums.filter(isAnubisScaledTargetLocked) : undefined,
      })) return;
      const effectiveMax = roleId === 'tengu' && activeKey === 'kill' ? tenguMaxKills : def.maxTargets;
      if (effectiveMax === 0) return;
      setActionTargets(prev => {
        const curr = prev[activeKey] ?? [];
        if (curr.includes(num)) return { ...prev, [activeKey]: curr.filter(n => n !== num) };
        if (curr.length < effectiveMax) return { ...prev, [activeKey]: [...curr, num] };
        return { ...prev, [activeKey]: [...curr.slice(curr.length - effectiveMax + 1), num] };
      });
    }
  };

  // ── 完成此步驟 ──
  const handleNext = () => {
    if (requiredActionError) return;
    captureNightStepSnapshot(currentStep);
    if (roleId === 'golden_baby') {
      if (selectedRoleMembers.length < goldenBabyConfig.min || selectedRoleMembers.length > goldenBabyConfig.max) return;
      setGoldenBabyPlayers(selectedRoleMembers);
      recordAction({ roleId, members: selectedRoleMembers });
      nextStep();
      return;
    }
    if (!rolePositionKnown || pendingRolePlayers.length > 0) {
      setRoleMembers(roleId, roleMemberWriteList);
    }
    if (!canUseRoleSkill) {
      recordAction({
        roleId,
        members: sealedByMummy ? skillMembers : [],
        processedPlayers: actingMembers,
        invalidatedByFireWolf: burnedByFireWolf,
        invalidatedPlayers: burnedByFireWolf ? skillMembersRaw.filter(isBurnedByFireWolf) : undefined,
      });
      nextStep();
      return;
    }

    const action: NightAction = { ...getNightSkillActionValues(roleId, actionTargets), roleId, members: skillMembers } as NightAction;
    switch (roleId) {
      case 'witch':
        action.witchChoice = witchChoice ?? undefined;
        if (witchChoice === 'save' && wolfKillTarget !== undefined) action.saveTarget = wolfKillTarget;
        if (witchChoice === 'poison' && poisonTarget !== undefined) action.poisonTarget = poisonTarget;
        break;
      case 'seer':
        action.checkTarget = seerCheckTarget;
        action.checkResult = autoCheckResult;
        break;
      case 'blood_moon':
        action.bloodMoonActivated = bloodMoonActivated;
        break;
      case 'bear_tamer':
        // bearTamerResult 由 finishNight 自動計算，此處不手動設定
        break;
      case 'sharpshooter':
        action.sharpshooterDeclared = sharpshooterDeclared;
        if (sharpshooterDeclared && sharpshooterKillTarget !== undefined) {
          action.sharpshooterTarget = sharpshooterKillTarget;
        }
        break;
      case 'thief':
        if (thiefChosenRole) action.thiefRole = thiefChosenRole;
        if (thiefUnusedRole) action.thiefUnusedRole = thiefUnusedRole;
        break;
      case 'mummy':
        if (mummySelectedRole) action.mummySealedRole = mummySelectedRole;
        break;
      case 'explorer':
        action.explorerResult = explorerResult;
        break;
      case 'shaman':
        action.shamanTarget = actionTargets['shaman']?.[0];
        action.shamanMode = lastDayExiledRoleId
          ? (getRoleTeam(lastDayExiledRoleId) === 'wolf' ? 'knife' : 'shield')
          : 'none';
        break;
      case 'slave_trader':
        break;
      case 'spirit_wolf':
        if (action.spiritWolfCheckTarget !== undefined) {
          action.spiritWolfCheckRole = getEffectiveRoleForPlayer(action.spiritWolfCheckTarget);
        }
        action.spiritWolfMimicRole = spiritWolfMimic?.availableNight !== undefined && spiritWolfMimic.availableNight <= currentNight
          ? spiritWolfMimic.roleId
          : undefined;
        break;
      case 'fire_wolf':
        break;
      case 'blind_swordsman':
        action.blindSwordsmanMode = activeKey === 'monkstrike' ? 'monk_vote' : activeKey === 'swordkill' ? 'kill' : undefined;
        action.blindSwordsmanTarget =
          action.blindSwordsmanMode === 'monk_vote'
            ? effectiveMonkVoteTarget
            : actionTargets['swordkill']?.[0];
        break;
      case 'tengu': {
        const kills = actionTargets['kill'] ?? [];
        if (kills.length > 0) action.tenguKillTargets = kills;
        break;
      }
      default:
        break;
    }
    if (!recordAction(action)) { setSelectionError('輸入未通過檢查，請重新確認技能目標。'); return; }
    if (roleId === 'thief' && thiefChosenRole) {
      transformThief(skillMembers, thiefChosenRole);
    }
    nextStep();
  };

  // ── 玩家按鈕視覺 ──
  const getPlayerStyle = (num: number): { bg: string; border: string; textColor: string; dead?: boolean } => {
    if (roleId === 'spirit_wolf' && activeKey === 'mimic' &&
      isSpiritWolfMimicTargetAllowed(num, deadPlayers, deathRecords, roleMembersMap)) {
      const selected = actionTargets['mimic']?.includes(num);
      return { bg: selected ? Colors.wolf + '35' : Colors.surface, border: selected ? Colors.wolf : Colors.textMuted, textColor: Colors.text };
    }
    if (deadPlayers.includes(num))
      return { bg: Colors.surface, border: Colors.textMuted, textColor: Colors.textMuted, dead: true };
    const isChoosingRolePosition =
      canEditRolePosition &&
      activeKey === null &&
      !(roleId === 'witch' && witchChoice !== null) &&
      !(roleId === 'sharpshooter' && sharpshooterDeclared && sharpshooterWillDie);
    if (
      isChoosingRolePosition &&
      roleId !== 'golden_baby' &&
      !canAssignNightRolePosition(
        roleId,
        num,
        gameMode,
        playerCardMap,
        upperDeadPlayers,
        deadPlayers,
      )
    ) {
      return { bg: Colors.surface, border: Colors.textMuted, textColor: Colors.textMuted };
    }
    if (isChoosingRolePosition && selectedRoleMembers.includes(num)) {
      if (roleId === 'golden_baby') {
        return { bg: '#ffd54f25', border: '#ffd54f', textColor: '#ffd54f' };
      }
      return { bg: '#ffffff15', border: Colors.textDim, textColor: Colors.text };
    }
    if (roleId === 'sharpshooter' && sharpshooterDeclared && sharpshooterWillDie) {
      if (skillMembers.includes(num))
        return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
      if (sharpshooterKillTarget === num)
        return { bg: '#9c27b035', border: '#9c27b0', textColor: Colors.text };
      if (seerWolfCheckPlayers.includes(num))
        return { bg: Colors.wolf + '18', border: Colors.wolf + '90', textColor: Colors.text };
    }
    // 女巫毒藥目標
    if (roleId === 'witch' && witchChoice === 'poison' && poisonTarget === num)
      return { bg: Colors.danger + '35', border: Colors.danger, textColor: Colors.text };
    // 女巫解藥：高亮狼刀目標
    if (roleId === 'witch' && witchChoice === 'save' && num === wolfKillTarget)
      return { bg: Colors.village + '30', border: Colors.village, textColor: Colors.text };
    // 預言家查驗模式：選中目標→紫色，已知狼人→紅框提示
    if (roleId === 'seer' && activeKey === 'check') {
      if ((actionTargets['check'] ?? []).includes(num))
        return { bg: '#9c27b035', border: '#9c27b0', textColor: Colors.text };
      if (seerWolfCheckPlayers.includes(num))
        return { bg: Colors.wolf + '18', border: Colors.wolf + '90', textColor: Colors.text };
    }
    // 守衛不可守上一晚同一人 → 灰暗禁止
    if (roleId === 'guard' && activeKey === 'protect' && num === lastGuardProtect)
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 烏鴉不可選自己 → 灰暗禁止
    if (roleId === 'crow' && activeKey === 'surround' && skillMembers.includes(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 阿努比斯：已上過天平且仍存活的角色牌禁止再選 → 灰暗禁止
    if (roleId === 'anubis' && activeKey === 'scale' && isAnubisScaledTargetLocked(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    if (roleId === 'magician' && activeKey === 'swap' && isAnubisScaledTargetLocked(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 通用行動目標（預言家已在上方處理，不走此分支）
    for (const [key, targets] of Object.entries(actionTargets)) {
      if (targets.includes(num)) {
        const def = availableRoleActions.find(a => a.key === key);
        const c = def?.color ?? Colors.primary;
        return { bg: c + '35', border: c, textColor: Colors.text };
      }
    }
    // 成員
    if (goldenBabyPlayers.includes(num))
      return { bg: '#ffd54f18', border: '#ffd54f', textColor: '#ffd54f' };
    if (roleId === 'werewolf' && wolfNightParticipants.includes(num))
      return { bg: Colors.wolf + '22', border: Colors.wolf, textColor: Colors.text };
    if (members.includes(num))
      return { bg: '#ffffff15', border: Colors.textDim, textColor: Colors.text };
    return { bg: Colors.surface, border: Colors.surfaceLight, textColor: Colors.textDim };
  };

  const getPlayerLabel = (num: number): string => {
    if (roleId === 'spirit_wolf' && activeKey === 'mimic' && actionTargets['mimic']?.includes(num)) return '模仿';
    if (deadPlayers.includes(num)) return '死';
    if (roleId === 'werewolf' && shapeshifterMembers.includes(num)) return '變';
    if (roleId === 'sharpshooter' && sharpshooterDeclared && sharpshooterWillDie) {
      if (skillMembers.includes(num)) return '本人';
      if (sharpshooterKillTarget === num) return '射';
    }
    if (roleId === 'witch' && witchChoice === 'poison' && poisonTarget === num) return '毒';
    if (roleId === 'witch' && witchChoice === 'save' && num === wolfKillTarget) return '救';
    if (roleId === 'anubis' && activeKey === 'scale' && isAnubisScaledTargetLocked(num)) return '⛔';
    if (roleId === 'magician' && activeKey === 'swap' && isAnubisScaledTargetLocked(num)) return '⛔';
    for (const [key, targets] of Object.entries(actionTargets)) {
      const idx = targets.indexOf(num);
      if (idx !== -1) {
        if (key === 'kill')         return roleId === 'tengu' ? (idx === 0 ? '①' : '②') : '刀';
        if (key === 'protect')      return '護';
        if (key === 'dreamprotect') return '夢';
        if (key === 'check')        return '查';
        if (key === 'link')         return idx === 0 ? '①' : '②';
        if (key === 'surround')     return '繞';
        if (key === 'ambush')       return '襲';
        if (key === 'hunt')         return '獵';
        if (key === 'scale')        return idx === 0 ? '❶' : '❷';
        if (key === 'swap')         return idx === 0 ? 'A' : 'B';
        if (key === 'explode')      return '爆';
      }
    }
    if ((!rolePositionKnown && members.includes(num)) || pendingRolePlayers.includes(num)) return '★';
    return '';
  };

  // ── 雙身分：從 playerCardMap 取得上下牌角色 ──
  const getTeamColor = (roleId: string): string => {
    const r = ROLES.find(x => x.id === roleId);
    if (!r) return '#888';
    return getRoleTeam(r.id) === 'wolf' ? Colors.wolf : getRoleTeam(r.id) === 'village' ? Colors.village : Colors.neutral;
  };

  const toRoleInfo = (id: string | undefined): RoleInfo | undefined => {
    if (!id) return undefined;
    return { name: ROLES.find(r => r.id === id)?.name ?? '', teamColor: getTeamColor(id) };
  };

  const getDualRoles = (num: number): { upper?: RoleInfo; lower?: RoleInfo } => {
    const cards = playerCardMap[num];
    if (!cards) return {};
    return { upper: toRoleInfo(cards.upper), lower: toRoleInfo(cards.lower) };
  };

  // ── 模式說明 ──
  const getModeLabel = () => {
    if (roleId === 'werewolf') return activeKey === 'kill' ? '點選擊殺目標' : '點選號碼登記狼人，再點一次取消';
    if (!hasSelectedRolePosition) return '請先選擇至少一名角色位置';
    if (sealedByMummy) return '被封印';
    if (burnedByFireWolf) return '被燒成民了';
    if (rolePositionKnown && !canUseRoleSkill) return '場上無活躍角色，請手動跳過';
    if (roleId === 'werewolf' && wolfNightParticipants.some(player => shapeshifterMembers.includes(player))) {
      return '變形怪參與狼人行動';
    }
    if (roleId === 'witch') {
      if (witchChoice === 'save') return `💊 解藥 → 救 ${wolfKillTarget}號`;
      if (witchChoice === 'poison') return '☠️ 點選毒藥目標';
      if (members.length > 0) return '選擇是否使用藥水';
      return roleConfig.memberHint;
    }
    if (roleId === 'seer') {
      if (activeKey === 'check') return '🔮 點選查驗目標';
      return roleConfig.memberHint;
    }
    if (roleId === 'hunter' || roleId === 'wolf_king') {
      if (members.length > 0) {
        return deathAbilityStatusPending
          ? '女巫尚未行動，狀態仍待確認'
          : `確認狀態後告知${roleId === 'hunter' ? '獵人' : '狼王'}，完成繼續`;
      }
      return roleConfig.memberHint;
    }
    if (roleId === 'blood_moon')   return bloodMoonActivated ? '🌑 技能已發動' : '選擇是否發動技能';
    if (roleId === 'bear_tamer')   return bearTamerResult === 'growl' ? '🐻 熊叫了！' : bearTamerResult === 'silent' ? '🔕 熊沒有叫' : '主持人確認鄰座結果後記錄';
    if (roleId === 'gravedigger')  return '🪦 向守墓人告知下牌資訊';
    if (roleId === 'sharpshooter') return sharpshooterDeclared ? '🎯 技能已發動' : '選擇是否發動技能';
    if (roleId === 'thief') {
      const r = ROLES.find(x => x.id === thiefChosenRole);
      return r ? `已選：${r.emoji} ${r.name}` : '選擇盜賊拿走的腳色牌';
    }
    if (activeKey === null) return roleConfig.memberHint;
    const def = availableRoleActions.find(a => a.key === activeKey);
    return def ? `↑ 點選${def.label.replace(/^.+?\s/, '')}目標` : roleConfig.memberHint;
  };

  // ── 守墓人：昨日放逐的下牌資訊 ──
  const gravediggerInfo = isDualMode
    ? getGravediggerLowerInfo(lastDayExileInfo, playerCardMap, deadPlayers)
    : null;
  const previewNightDeaths = isDone
    ? computeNightDeaths(
        nightActions,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        prevDreamwalkerTarget,
        cupidLovers,
        gameMode,
        true,
        slaveTraderSlaves,
        fireWolfBurnRecords,
      )
    : [];
  const previewNightDeathState = projectDeathState(
    gameMode,
    deadPlayers,
    upperDeadPlayers,
    previewNightDeaths,
  );
  const previewNightWinResult = isDone && gameMode !== 'dual' && !selectedRoles.some(r => isNewRole(r.roleId))
    ? computeWinResult({
        gameMode,
        singleWinRule,
        selectedRoles,
        nightActions, nightHistory,
        roleMembersMap,
        deadPlayers: previewNightDeathState.deadPlayers,
        upperDeadPlayers: previewNightDeathState.upperDeadPlayers,
        playerCardMap,
        goldenBabyPlayers,
        fireWolfBurnedPlayers,
        resolutionPhase: 'night',
      })
    : null;
  const displayedWinResult = previewNightWinResult ?? winResult;
  const goHome = () => navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));

  // ── 完成夜晚畫面 ──
  if (isDone) {
    return (
      <View style={styles.doneContainer}>
        <Text style={styles.doneEmoji}>🌙</Text>
        <Text style={styles.doneTitle}>夜晚行動完成</Text>
        {displayedWinResult && (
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
        <TouchableOpacity
          style={styles.doneBtn}
          onPress={() => {
            if (displayedWinResult) {
              if (previewNightWinResult) {
                finishNight();
                resetNight();
              }
              goHome();
              return;
            }
            finishNight();
            navigation.navigate('Day');
          }}
        >
          <Text style={styles.doneBtnText}>{displayedWinResult ? '遊戲已結束，回首頁' : '☀️ 進入白天 →'}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!role) return null;

  const progress = (currentStep / nightOrder.length) * 100;
  const isLastStep = currentStep === nightOrder.length - 1;
  const seerCheckTarget = actionTargets['check']?.[0];
  const effectiveSeerCheckTarget = applyMagicSwapTarget(seerCheckTarget, currentMagicSwap);
  // 自動判斷查驗結果（需要狼人成員已記錄）
  const autoCheckResult: 'wolf' | 'good' | undefined =
    effectiveSeerCheckTarget !== undefined
      ? (wolfCheckPlayers.includes(effectiveSeerCheckTarget) ? 'wolf' : 'good')
      : undefined;
  const witchSelfSaveBlocked = roleId === 'witch' && wolfKillTarget !== undefined && skillMembers.includes(wolfKillTarget);
  const requiredActionError = getNightActionError({
    ...getNightSkillActionValues(roleId, actionTargets),
    roleId,
    members: skillMembers,
    actorCards: currentSkillCard.actorCards,
    thiefRole: thiefChosenRole ?? undefined,
    thiefUnusedRole: thiefUnusedRole ?? undefined,
    magicianSwap: actionTargets['swap'],
    anubisTargets: actionTargets['scale'],
    witchChoice: witchChoice ?? undefined,
    blindSwordsmanMode: activeKey === 'swordkill' ? 'kill' : undefined,
    blindSwordsmanTarget: actionTargets['swordkill']?.[0],
    sharpshooterDeclared,
    sharpshooterTarget: sharpshooterKillTarget,
    linkTargets: actionTargets['link'],
    dreamwalkerTarget: actionTargets['dreamprotect']?.[0],
    poisonTarget,
    saveTarget: witchChoice === 'save' ? wolfKillTarget : undefined,
    slaveTarget: actionTargets['enslave']?.[0],
    surroundTarget: actionTargets['surround']?.[0],
  }, canUseRoleSkill, sharpshooterWillDie, {
    gameMode, selectedRoles: getInPlayRoleEntries(selectedRoles, nightActions.slice(0, currentStep), nightHistory.filter(record => record.nightNumber < currentNight)),
    deadPlayers, playerCount, upperDeadPlayers, usedFlags: skillUsedFlags,
    history: nightHistory, night: currentNight, mimic: spiritWolfMimic,
    previousActions: [...nightHistory].reverse().find(record => record.nightNumber < currentNight)?.actions,
    actionsThisNight: nightActions.slice(0, currentStep),
    lockedTargets: playerNums.filter(isAnubisScaledTargetLocked), lockedRoleKinds: lockedMummyKinds,
  }) ?? (roleId === 'werewolf' ? getWolfKnifeTargetError(actionTargets.kill?.[0], nightActions.slice(0, currentStep)) : undefined);
  const canSave = !isSkillSpent(getRoleSkill('witch', 'witch.save')!, { usedFlags: skillUsedFlags }) && wolfKillTarget !== undefined && !witchSelfSaveBlocked;
  const canPoison = !isSkillSpent(getRoleSkill('witch', 'witch.poison')!, { usedFlags: skillUsedFlags });
  const goldenBabyCountInvalid =
    roleId === 'golden_baby' &&
    (selectedRoleMembers.length < goldenBabyConfig.min || selectedRoleMembers.length > goldenBabyConfig.max);

  return <NightPage progress={progress} banner={<>      {displayedWinResult && (
        <View style={[
          styles.activeWinCard,
          { borderColor: displayedWinResult.winner === 'wolf' ? Colors.wolf : Colors.village },
        ]}>
          <Text style={[
            styles.activeWinTitle,
            { color: displayedWinResult.winner === 'wolf' ? Colors.wolf : Colors.village },
          ]}>
            {displayedWinResult.winner === 'wolf' ? '狼人勝利' : '好人勝利'}
          </Text>
          <Text style={styles.activeWinReason}>{displayedWinResult.reason}</Text>
        </View>
      )}



</>} header={<>        <View style={styles.roleRow}>
          <Text style={styles.roleEmoji}>{role.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.roleName, burnedByFireWolf && { color: Colors.danger }]}>{role.name}{independentCardStep && maxMembers > 1 ? ` · 第${roleOccurrence + 1}張${skillMembers[0] ? `（${skillMembers[0]}號）` : ''}` : ''}</Text>
            <Text style={styles.modeLabel}>{getModeLabel()}</Text>
          </View>
          <HeaderMenuButton onBack={handleBack} />
          <Text style={styles.stepBadge}>{currentStep + 1}/{nightOrder.length}</Text>
        </View>

</>} players={<>        <View style={styles.grid}>
          {playerNums.map(num => {
            const { bg, border, textColor, dead } = getPlayerStyle(num);
            const label = getPlayerLabel(num);
            const { upper: upperRole, lower: lowerRole } = isDualMode ? getDualRoles(num) : {};
            const isChoosingRolePosition =
              (roleId === 'werewolf' || canEditRolePosition) &&
              activeKey === null &&
              !(roleId === 'witch' && witchChoice !== null) &&
              !(roleId === 'sharpshooter' && sharpshooterDeclared && sharpshooterWillDie);
            const positionUnavailable =
              isChoosingRolePosition &&
              roleId !== 'golden_baby' &&
              !canAssignNightRolePosition(
                roleId,
                num,
                gameMode,
                playerCardMap,
                upperDeadPlayers,
                deadPlayers,
              );
            const knownRoleMarker =
              !isDualMode &&
              knownRoleMembers.includes(num) &&
              !transformedThiefMembers.includes(num)
                ? role.emoji
                : undefined;
            return (
              <PlayerButton
                key={num}
                num={num}
                size={btnSize}
                bg={bg}
                border={border}
                textColor={textColor}
                label={label !== '' ? label : undefined}
                sublabel={knownRoleMarker}
                isDead={dead}
                isDualMode={isDualMode}
                upperRole={upperRole}
                lowerRole={lowerRole}
                upperRoleTextColor={fireWolfBurnedCards.some(card => card.player === num && card.slot === 'upper') ? Colors.danger : undefined}
                lowerRoleTextColor={fireWolfBurnedCards.some(card => card.player === num && card.slot === 'lower') ? Colors.danger : undefined}
                upperDead={isDualMode && upperDeadPlayers.includes(num)}
                disabled={positionUnavailable || (roleId === 'spirit_wolf' && activeKey === 'mimic' && !isSpiritWolfMimicTargetAllowed(num, deadPlayers, deathRecords, roleMembersMap))}
                onPress={() => togglePlayer(num)}
              />
            );
          })}
        </View>
</>} footer={<>{(selectionError || requiredActionError) && <Text accessibilityRole="alert" style={[styles.noActionText, { color: Colors.warning }]}>{selectionError || requiredActionError}</Text>}<TouchableOpacity
          style={[styles.nextBtn, (goldenBabyCountInvalid || !!requiredActionError) && styles.nextBtnDisabled]}
          onPress={displayedWinResult ? goHome : handleNext}
          disabled={goldenBabyCountInvalid || !!requiredActionError}
        >
          <Text style={styles.nextBtnText}>
            {displayedWinResult
              ? '遊戲已結束'
              : !canUseRoleSkill
              ? isLastStep ? '跳過 → 結束夜晚' : '跳過 → 下一位'
              : isLastStep ? '完成 → 結束夜晚' : '完成 → 下一位'}
          </Text>
        </TouchableOpacity></>}>
        {(roleId === 'werewolf' || role?.team === 'wolf') && selectedRoles.some(r => roleMechanic(r.roleId) === 'sun_knight') && <Text style={styles.noActionText}>當晚照耀的實際玩家：{getIlluminated(nightActions).join('、') || '無'}</Text>}
        {roleId === 'werewolf' && selectedRoles.some(r => roleMechanic(r.roleId) === 'clown') && <Text style={styles.noActionText}>馬戲團：{getCircus(nightActions).join('、') || '無人，自由刀'}{getCircus(nightActions).length > 0 ? '（狼刀僅限團內成員）' : ''}</Text>}
        {!canUseRoleSkill && (
          <View style={[styles.infoCard, { borderColor: sealedByMummy || burnedByFireWolf ? Colors.warning : Colors.textMuted }]}>
            <Text style={[styles.infoCardTitle, { color: sealedByMummy || burnedByFireWolf ? Colors.warning : Colors.textMuted }]}>
              {sealedByMummy ? '🪦 被封印' : burnedByFireWolf ? '🔥 被燒成民了' : singleUseNightSkillUsed ? '⏭️ 技能已使用' : hasSelectedRolePosition ? '⏭️ 場上無活躍角色' : '📍 尚未確認角色位置'}
            </Text>
            <Text style={styles.infoCardBody}>
              {sealedByMummy
                ? '被木乃伊封印'
                : burnedByFireWolf
                ? '火狼已將這張神職牌燒成平民，本晚技能失效'
                : singleUseNightSkillUsed
                ? '此技能全局限用一次，已於先前夜晚使用'
                : hasSelectedRolePosition
                ? '此角色已死亡或目前不是活躍牌，標記保留，請確認後手動跳過'
                : '請先選擇至少一名角色位置，否則本晚跳過技能'}
            </Text>
          </View>
        )}

        {/* 女巫專用 */}
        {canUseRoleSkill && roleId === 'witch' && (
          <>
            <View style={styles.witchInfo}>
              <Text style={styles.witchInfoText}>
                今晚狼人刀了：
                <Text style={{ color: wolfKillTarget ? Colors.primary : Colors.textDim, fontWeight: 'bold' }}>
                  {wolfKillTarget ? `${wolfKillTarget}號` : '（未刀人）'}
                </Text>
              </Text>
            </View>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[
                  styles.actionBtn,
                  { borderColor: canSave ? Colors.village : Colors.textMuted, opacity: (!canSave || witchChoice === 'poison') ? 0.4 : 1 },
                  witchChoice === 'save' && { backgroundColor: Colors.village + '30' },
                ]}
                onPress={() => canSave && witchChoice !== 'poison' && setWitchChoice(p => p === 'save' ? null : 'save')}
              >
                <Text style={[styles.actionBtnText, { color: canSave ? Colors.village : Colors.textMuted }]}>
                  {skillUsedFlags.saveUsed ? '💊 解藥（已用完）' : `💊 解藥（救${wolfKillTarget ? ` ${wolfKillTarget}號` : ''}）`}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.actionBtn,
                  { borderColor: canPoison ? Colors.danger : Colors.textMuted, opacity: (!canPoison || witchChoice === 'save') ? 0.4 : 1 },
                  witchChoice === 'poison' && { backgroundColor: Colors.danger + '30' },
                ]}
                onPress={() => canPoison && witchChoice !== 'save' && setWitchChoice(p => p === 'poison' ? null : 'poison')}
              >
                <Text style={[styles.actionBtnText, { color: canPoison ? Colors.danger : Colors.textMuted }]}>
                  {skillUsedFlags.poisonUsed ? '☠️ 毒藥（已用完）' : '☠️ 毒藥'}
                </Text>
                {witchChoice === 'poison' && poisonTarget && (
                  <Text style={styles.actionSubText}>目標：{poisonTarget}號</Text>
                )}
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* 預言家專用 */}
        {canUseRoleSkill && roleId === 'seer' && (
          <>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.actionBtn, { borderColor: '#9c27b0' }, activeKey === 'check' && { backgroundColor: '#9c27b030' }]}
                onPress={() => setActiveKey(p => p === 'check' ? null : 'check')}
              >
                <Text style={[styles.actionBtnText, { color: '#9c27b0' }]}>🔮 查驗</Text>
                {seerCheckTarget && <Text style={styles.actionSubText}>目標：{seerCheckTarget}號</Text>}
              </TouchableOpacity>
            </View>
            {autoCheckResult !== undefined && seerCheckTarget !== undefined && (
              <View style={[styles.checkResultCard, { borderColor: autoCheckResult === 'wolf' ? Colors.wolf : Colors.village }]}>
                <Text style={[styles.checkResultText, { color: autoCheckResult === 'wolf' ? Colors.wolf : Colors.village }]}>
                  查驗結果：{seerCheckTarget}號 → {autoCheckResult === 'wolf' ? '狼人陣營 🐺' : '好人陣營 ✅'}
                </Text>
              </View>
            )}
          </>
        )}

        {/* 獵人／狼王死亡技能狀態 */}
        {skillMembers.length > 0 && (roleId === 'hunter' || roleId === 'wolf_king') && (
          deathAbilityStatusPending ? (
            <View style={[styles.infoCard, { borderColor: Colors.warning }]}>
              <Text style={[styles.infoCardTitle, { color: Colors.warning }]}>⏳ 女巫尚未行動</Text>
              <Text style={styles.infoCardBody}>請先完成女巫回合，才能確認白天是否可發動死亡技能</Text>
            </View>
          ) : (
            <>
              {deathAbilityStatuses.map(({ player, status }) => {
                const isHunter = roleId === 'hunter';
                if (status === 'poisoned') {
                  return (
                    <View key={player} style={[styles.infoCard, { borderColor: Colors.danger }]}>
                      <Text style={[styles.infoCardTitle, { color: Colors.danger }]}>❌ {player}號無法發動技能</Text>
                      <Text style={styles.infoCardBody}>{isHunter ? '無法開槍' : '無法發動帶人'}</Text>
                    </View>
                  );
                }
                if (status === 'sealed') {
                  return (
                    <View key={player} style={[styles.infoCard, { borderColor: Colors.textMuted }]}>
                      <Text style={[styles.infoCardTitle, { color: Colors.textMuted }]}>木乃伊封印：{player}號不可發動</Text>
                      <Text style={styles.infoCardBody}>{isHunter ? '獵人不可開槍' : '狼王不可帶人'}</Text>
                    </View>
                  );
                }
                return (
                  <View key={player} style={[styles.infoCard, { borderColor: Colors.village }]}>
                    <Text style={[styles.infoCardTitle, { color: Colors.village }]}>✅ {player}號可以發動技能</Text>
                    <Text style={styles.infoCardBody}>{isHunter ? '可以開槍' : '可以發動帶人'}</Text>
                  </View>
                );
              })}
            </>
          )
        )}

        {/* 血月使徒專用 */}
        {canUseRoleSkill && roleId === 'blood_moon' && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.actionBtn, { borderColor: Colors.wolf }, bloodMoonActivated && { backgroundColor: Colors.wolf + '30' }]}
              onPress={() => setBloodMoonActivated(true)}
            >
              <Text style={[styles.actionBtnText, { color: Colors.wolf }]}>🌑 發動技能</Text>
              <Text style={styles.actionSubText}>隔日宣布平安夜，技能延後</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, { borderColor: Colors.textDim }, !bloodMoonActivated && { backgroundColor: Colors.textDim + '20' }]}
              onPress={() => setBloodMoonActivated(false)}
            >
              <Text style={[styles.actionBtnText, { color: Colors.textDim }]}>⏭️ 跳過</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 訓熊師專用 */}
        {canUseRoleSkill && roleId === 'bear_tamer' && (
          <View style={[styles.infoCard, { borderColor: Colors.warning }]}>
            <Text style={[styles.infoCardTitle, { color: Colors.warning }]}>🐻 系統自動計算</Text>
            <Text style={styles.infoCardBody}>確認訓熊師是誰後繼續，夜晚結束時系統根據鄰座角色自動判定熊叫結果，並在結果頁顯示</Text>
          </View>
        )}

        {/* 守墓人專用 */}
        {canUseRoleSkill && roleId === 'gravedigger' && (
          <>
            {!isDualMode ? (
              <Text style={styles.noActionText}>此技能僅在雙身分模式生效</Text>
            ) : !lastDayExileInfo ? (
              <Text style={styles.noActionText}>第一晚無資訊（昨日無放逐）</Text>
            ) : gravediggerInfo === null ? (
              <View style={[styles.infoCard, { borderColor: Colors.textDim }]}>
                <Text style={[styles.infoCardTitle, { color: Colors.textDim }]}>🔇 無資訊</Text>
                <Text style={styles.infoCardBody}>上牌已死，不公布任何資訊</Text>
              </View>
            ) : (
              <View style={[styles.infoCard, { borderColor: gravediggerInfo.isWolf ? Colors.wolf : Colors.village }]}>
                <Text style={[styles.infoCardTitle, { color: gravediggerInfo.isWolf ? Colors.wolf : Colors.village }]}>
                  {gravediggerInfo.isWolf ? '🐺 狼人陣營' : '✅ 好人陣營'}
                </Text>
                <Text style={styles.infoCardBody}>
                  {lastDayExileInfo.player}號被票逐上牌；只公布下牌陣營，不公布角色
                </Text>
              </View>
            )}
          </>
        )}

        {/* 神射手專用 */}
        {canUseRoleSkill && roleId === 'sharpshooter' && (
          skillUsedFlags.sharpshooterUsed ? (
            <View style={[styles.infoCard, { borderColor: Colors.textMuted }]}>
              <Text style={[styles.infoCardTitle, { color: Colors.textMuted }]}>🎯 技能已消耗</Text>
              <Text style={styles.infoCardBody}>神射手技能已在先前發動，本晚無法再使用</Text>
            </View>
          ) : members.length === 0 ? (
            <View style={[styles.infoCard, { borderColor: Colors.textMuted }]}>
              <Text style={[styles.infoCardBody, { color: Colors.textMuted }]}>請先選擇神射手的位置，才能發動技能</Text>
            </View>
          ) : (
            <>
              <View style={[styles.infoCard, { borderColor: Colors.wolf }]}>
                <Text style={[styles.infoCardTitle, { color: Colors.wolf }]}>🐺 活躍牌狼隊判定</Text>
                <Text style={styles.infoCardBody}>
                  {wolfCheckPlayers.length > 0
                    ? `${wolfCheckPlayers.map(player => `${player}號`).join('、')}（包含野孩子）`
                    : '目前沒有已確認為狼隊的活躍牌'}
                </Text>
              </View>
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.actionBtn, { borderColor: Colors.warning }, sharpshooterDeclared && { backgroundColor: Colors.warning + '30' }]}
                  onPress={() => { setSharpshooterDeclared(true); setSharpshooterKillTarget(undefined); }}
                >
                  <Text style={[styles.actionBtnText, { color: Colors.warning }]}>🎯 發動技能</Text>
                  <Text style={styles.actionSubText}>立刻判定；今晚確定死亡才能開槍</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, { borderColor: Colors.textDim }, !sharpshooterDeclared && { backgroundColor: Colors.textDim + '20' }]}
                  onPress={() => { setSharpshooterDeclared(false); setSharpshooterKillTarget(undefined); }}
                >
                  <Text style={[styles.actionBtnText, { color: Colors.textDim }]}>⏭️ 跳過</Text>
                </TouchableOpacity>
              </View>
              {sharpshooterDeclared && members.length > 0 && (() => {
                if (sharpshooterWillDie) {
                  return (
                    <>
                      <View style={[styles.infoCard, { borderColor: Colors.warning }]}>
                        <Text style={[styles.infoCardTitle, { color: Colors.warning }]}>🎯 技能觸發！今晚確定死亡</Text>
                        <Text style={styles.infoCardBody}>
                          請直接在上方號碼格選擇開槍目標
                        </Text>
                      </View>
                      {sharpshooterKillTarget !== undefined && (
                        <Text style={styles.noActionText}>已選擇：{sharpshooterKillTarget}號</Text>
                      )}
                    </>
                  );
                }
                return (
                  <View style={[styles.infoCard, { borderColor: Colors.textMuted }]}>
                    <Text style={[styles.infoCardTitle, { color: Colors.textMuted }]}>❌ 技能未觸發</Text>
                    <Text style={styles.infoCardBody}>今晚確定不死，技能消耗但不觸發，無法開槍</Text>
                  </View>
                );
              })()}
            </>
          )
        )}

        {/* 盜賊專用 */}
        {canUseRoleSkill && roleId === 'explorer' && (
          <View style={[styles.infoCard, { borderColor: Colors.village }]}>
            <Text style={[styles.infoCardTitle, { color: Colors.village }]}>🧭 探險家資訊</Text>
            <Text style={styles.infoCardBody}>
              {explorerResult === 'unknown' ? '未知' : `最近的狼：${explorerResult}號`}
            </Text>
          </View>
        )}

        {canUseRoleSkill && roleId === 'spirit_wolf' && actionTargets['spiritcheck']?.[0] !== undefined && (
          <View style={[styles.infoCard, { borderColor: '#9c27b0' }]}>
            <Text style={[styles.infoCardTitle, { color: '#9c27b0' }]}>靈狼查驗結果</Text>
            <Text style={styles.infoCardBody}>
              {actionTargets['spiritcheck'][0]}號：
              {ROLES.find(r => r.id === (
                getEffectiveRoleForPlayer(actionTargets['spiritcheck'][0])
              ))?.name ?? '未知'}
            </Text>
          </View>
        )}

        {canUseRoleSkill && roleId === 'spirit_wolf' && spiritWolfMimic?.roleId === 'witch' && spiritMimicReady && (
          <View style={[styles.infoCard, { borderColor: Colors.village }]}>
            <Text style={[styles.infoCardTitle, { color: Colors.village }]}>靈狼女巫看到的刀口</Text>
            <Text style={styles.infoCardBody}>
              {shamanKnifeTarget ? `薩滿刀：${shamanKnifeTarget}號` : '今晚沒有薩滿刀口'}
            </Text>
          </View>
        )}

        {canUseRoleSkill && roleId === 'mummy' && (
          <>
            <Text style={styles.noActionText}>選擇今晚要封印的神職角色種類</Text>
            <View style={styles.thiefRoleGrid}>
              {mummyRoleOptions.map(r => {
                const optionNightIndex = nightOrder.indexOf(r.id);
                const disabled =
                  optionNightIndex === -1 ||
                  mummyNightIndex === -1 ||
                  optionNightIndex <= mummyNightIndex ||
                  lockedMummyKinds.includes(r.id);
                return (
                  <TouchableOpacity
                    key={r.id}
                    style={[
                      styles.thiefRoleBtn,
                      { borderColor: disabled ? Colors.textMuted : Colors.warning, opacity: disabled ? 0.45 : 1 },
                      mummySelectedRole === r.id && { backgroundColor: Colors.warning + '30' },
                    ]}
                    disabled={disabled}
                    onPress={() => setMummySelectedRole(prev => prev === r.id ? null : r.id)}
                  >
                    <Text style={[styles.thiefRoleBtnText, { color: disabled ? Colors.textMuted : Colors.warning }]}>
                      {r.emoji} {r.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}

        {canUseRoleSkill && roleId === 'thief' && (
          <>
            <Text style={styles.noActionText}>登記兩張候選牌：一張被選擇、一張未被選擇；有狼必選狼。</Text>
            {(['chosen', 'unused'] as const).map(kind => (
            <View key={kind}>
              <Text style={styles.noActionText}>{kind === 'chosen' ? '被選擇的角色' : '未被選擇的角色'}</Text>
              <View style={styles.thiefRoleGrid}>
              {ROLES.filter(r => r.id !== 'thief' && !r.isExtraOption && isRoleAvailableInMode(r.id, gameMode) && selectedRoles.some(entry => entry.roleId === r.id && entry.count > 0)).map(r => (
                <TouchableOpacity
                  key={r.id}
                  style={[
                    styles.thiefRoleBtn,
                    { borderColor: getRoleTeam(r.id) === 'wolf' ? Colors.wolf : Colors.village },
                    (kind === 'chosen' ? thiefChosenRole : thiefUnusedRole) === r.id && { backgroundColor: (getRoleTeam(r.id) === 'wolf' ? Colors.wolf : Colors.village) + '30' },
                  ]}
                  onPress={() => kind === 'chosen'
                    ? setThiefChosenRole(prev => prev === r.id ? null : r.id)
                    : setThiefUnusedRole(prev => prev === r.id ? null : r.id)}
                >
                  <Text style={[styles.thiefRoleBtnText, { color: getRoleTeam(r.id) === 'wolf' ? Colors.wolf : Colors.village }]}>
                    {r.emoji} {r.name}
                  </Text>
                </TouchableOpacity>
              ))}
              </View>
            </View>
            ))}
          </>
        )}

        {/* 通用行動按鈕（排除已有特殊 UI 的腳色） */}
        {(canUseRoleSkill || roleId === 'werewolf') && roleId !== 'witch' && roleId !== 'seer' && roleId !== 'hunter' && roleId !== 'wolf_king' &&
         roleId !== 'blood_moon' && roleId !== 'bear_tamer' && roleId !== 'gravedigger' &&
         roleId !== 'sharpshooter' && roleId !== 'thief' && roleId !== 'explorer' && roleId !== 'mummy' && (
          <>
            {availableRoleActions.length > 0 && skillMembers.length === 0 && (
              <View style={[styles.infoCard, { borderColor: Colors.textMuted }]}>
                <Text style={[styles.infoCardBody, { color: Colors.textMuted }]}>請先選擇{roleConfig.memberHint.replace('點選', '').replace('是誰', '')}的位置，才能發動技能</Text>
              </View>
            )}
            {availableRoleActions.length > 0 && (skillMembers.length > 0 || roleId === 'werewolf') ? (
              <View style={styles.actionRow}>
                {availableRoleActions.map(def => {
                  const targets = actionTargets[def.key] ?? [];
                  const monkVoteCardLabel = monkVoteCard
                    ? `${monkVoteCard.player}號${gameMode === 'dual' ? (monkVoteCard.slot === 'upper' ? '上牌' : '下牌') : ''}`
                    : effectiveMonkVoteTarget !== undefined
                    ? `${effectiveMonkVoteTarget}號`
                    : '無有效票型';
                  return (
                    <TouchableOpacity
                      key={def.key}
                      accessibilityLabel={roleId === 'werewolf' ? '刀人' : undefined}
                      accessibilityRole={roleId === 'werewolf' ? 'checkbox' : 'button'}
                      aria-checked={roleId === 'werewolf' ? activeKey === def.key : undefined}
                      accessibilityState={roleId === 'werewolf' ? { disabled: !canUseRoleSkill } : undefined}
                      disabled={roleId === 'werewolf' && !canUseRoleSkill}
                      style={[styles.actionBtn, { borderColor: def.color }, activeKey === def.key && { backgroundColor: def.color + '30' }]}
                      onPress={() => {
                        const next = activeKey === def.key ? null : def.key;
                        const exclusiveKeys = getExclusiveNightControlKeys(roleId, def.key);
                        setActionTargets(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !exclusiveKeys.includes(key) || key === next)));
                        setSelectionError('');
                        if (roleId === 'werewolf' && next === null) setActionTargets({});
                        setActiveKey(next);
                      }}
                    >
                      <Text style={[styles.actionBtnText, { color: roleId === 'tengu' && def.key === 'kill' && tenguMaxKills === 0 ? Colors.textMuted : def.color }]}>
                        {roleId === 'tengu' && def.key === 'kill'
                          ? tenguMaxKills === 0 ? '⚡ 擊殺（本晚跳過）' : `⚡ 擊殺（最多${tenguMaxKills}人）`
                          : roleId === 'blind_swordsman' && def.key === 'monkstrike'
                          ? `🙏 依僧侶票擊殺：${monkVoteCardLabel}`
                          : roleId === 'werewolf' ? activeKey === def.key ? '刀人 ✓' : '刀人' : def.label}
                      </Text>
                      <Text style={styles.actionSubText}>回報：{getSkillReportLabel(def.skill)}</Text>
                      {roleId === 'tengu' && def.key === 'kill' && (
                        <Text style={styles.actionSubText}>
                          {tenguMaxKills === 1 ? '加入狼隊當晚：額外一刀；一般狼刀另於狼人回合選擇' : '額外一刀僅限首次加入狼隊當晚；一般狼刀於狼人回合選擇'}
                        </Text>
                      )}
                      {roleId === 'guard' && def.key === 'protect' && lastGuardProtect !== undefined && (
                        <Text style={styles.actionSubText}>⛔ {lastGuardProtect}號 本晚不可再守</Text>
                      )}
                      {roleId === 'crow' && def.key === 'surround' && (
                        <Text style={styles.actionSubText}>⛔ 烏鴉不可選自己</Text>
                      )}
                      {targets.length > 0 && (
                        <Text style={styles.actionSubText}>目標：{targets.map(n => `${n}號`).join(' / ')}</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : availableRoleActions.length === 0 ? (
              <Text style={styles.noActionText}>此腳色無夜間行動，確認後繼續</Text>
            ) : null}
            {roleId === 'fire_wolf' && actionTargets['burn']?.[0] !== undefined && (() => {
              const target = actionTargets['burn'][0];
              const targetRole = gameMode === 'dual'
                ? playerCardMap[target]?.[upperDeadPlayers.includes(target) ? 'lower' : 'upper']
                : getOriginalSingleRoleForPlayer(target);
              if (!isGodRole(targetRole)) return null;
              return (
                <View style={[styles.infoCard, { borderColor: Colors.danger }]}>
                  <Text style={[styles.infoCardTitle, { color: Colors.danger }]}>🔥 {target}號被燒成民了</Text>
                  <Text style={styles.infoCardBody}>該神職本晚技能立即失效；若已行動，先前行動會在確認後撤銷</Text>
                </View>
              );
            })()}
          </>
        )}


</NightPage>;
}
