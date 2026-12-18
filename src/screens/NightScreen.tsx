import {prepareGameFlow} from '../game/unifiedFlow';
import { useHostHeader } from '../components/useHostHeader';
import NightPage from '../components/NightPage';
import { nightStyles as styles } from '../theme/nightStyles';
import { getIlluminated, getCircus, getWolfKnifeTargetError } from '../game/newRoles';
import NewRoleNightScreen from './NewRoleNightScreen';
import { isNewRole, roleMechanic } from '../data/roles';
﻿import React, { useState, useEffect, useRef } from 'react';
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
  useGameStore, actionCard, historyForCard, identityAt, getSpiritWolfState,
  NightAction,
  computeNightDeaths,
  getMagicSwap,
  applyMagicSwapTarget,
  getMechWolfState,
  getMechWolfCampCheckOverrides,
  getMechWolfSkillForRole,
  getExactCheckDisplayedRole,
  getEffectiveDreamwalkerTarget,
  getActiveNightRoleMembers,
  canAssignNightRolePosition,
  isRoleWolfForCampCheck,
  getWolfNightParticipants,
  getInPlayRoleEntries,
  isSpiritWolfMimicTargetAllowed,
  getNightActionError,
  hasUsedNightSkill,
  getNightDeathAbilityStatus,
  getActiveRoleAtPhaseStart,
  getGravediggerLowerInfo,
  getGravediggerSingleInfo,
  getMagicianSwappedPlayers,
  getTricksterSwappedPlayers,
  getMaskPreviousTargets,
  getDanceFloor,
  canBigGrayWolfPierce,
  getEvilKnightPlayers,
  isEvilKnightReflectConsumed,
  getLastWolfBeautyCharmTarget,
  getNightDeathCauseMap,
  shouldIgnoreWolfBeautyMartyrEdgeWin,
  hasWolfBeautyMartyrGoodDeath,
  computeFortuneTellerLock,
  getFortuneTellerLockedPlayers,
  isFortuneTellerUsed,
  canFortuneTellerUse,
  isFortuneTellerLockTargetAllowed,
  getBlackMarketState, getBlackMarketStepCards,
  getLuckyNightSkill,
  isBlackMarketTradeFailed,
  BLACK_MARKET_GIFT_LABELS,
  BlackMarketGift,
  isBigGrayWolfPierceUsed,
  getTenguKillAllowance,
  getNightmareTargets,
  getPreviousNightmareTarget,
  isNightmareCancelingWolfKnife,
  hasWolfElderDied,
  isWolfYoungerJoinedWolf,
  isWolfYoungerSoloKnifeNight,
  getWolfYoungerCampCheckOverrides,
  computeWinResult,
  projectDeathState,
  WinResult,
  withActorCards, isSameSkillCard, getCardSkillFlags, getCardSkillLocks, getNightStepActors, getPreviousSkillTargets, getConsecutiveInputTargets,
} from '../store/gameStore';
import PlayerButton, { RoleInfo } from '../components/PlayerButton';
import HeaderMenuButton from '../components/HeaderMenuButton';
import ConfirmModal from '../components/ConfirmModal';
import { getNightSkipConfirm, SkipConfirm } from '../utils/skipConfirm';
import { archiveCurrentGame } from '../store/gameHistory';
import PhaseAmbience from '../components/PhaseAmbience';
import PhaseTransition from '../components/PhaseTransition';
import NarrationCard from '../components/NarrationCard';
import { getNightNarration, NarrationStage, NIGHT_END_LINE } from '../utils/nightNarration';
import SpecialIdentityScreen from './SpecialIdentityScreen';
import { getIdentityConfirmations } from '../game/identityConfirmation';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Night'>;

// ── 行動按鈕設定（女巫/預言家/獵人/血月/白狼王/訓熊師/守墓人/神射手/盜賊 單獨處理） ──
interface ActionDef { key: string; label: string; maxTargets: number; color: string; }
const ROLE_CONFIG: Record<string, { memberHint: string; actions: ActionDef[] }> = {
  cupid:       { memberHint: '點選丘比特是誰',      actions: [{ key: 'link',         label: '💘 連結戀人（選2人）', maxTargets: 2, color: Colors.warning }] },
  dreamwalker: { memberHint: '點選攝夢人是誰',      actions: [{ key: 'dreamprotect', label: '💤 保護',             maxTargets: 1, color: '#2196f3' }] },
  guard:       { memberHint: '點選守衛是誰',        actions: [{ key: 'protect',      label: '🛡️ 守護',            maxTargets: 1, color: '#2196f3' }] },
  crow:        { memberHint: '點選烏鴉是誰',        actions: [{ key: 'surround',     label: '🐦‍⬛ 環繞（次日不可被投票）', maxTargets: 1, color: '#607d8b' }] },
  nightmare:   { memberHint: '點選夢魘是誰',      actions: [{ key: 'fear', label: '😱 恐懼（可空過）', maxTargets: 1, color: '#673ab7' }] },
  wolf_elder:  { memberHint: '點選狼兄是誰',      actions: [] },
  wolf_younger:{ memberHint: '點選狼弟是誰',      actions: [{ key: 'youngerkill', label: '🐺 覺醒刀（可空過）', maxTargets: 1, color: Colors.primary }] },
  werewolf:    { memberHint: '點選本局所有狼人',    actions: [{ key: 'kill',         label: '🔪 刀人',            maxTargets: 1, color: Colors.primary }] },
  shapeshifter:{ memberHint: '點選變形怪是誰（與狼人同時睜眼）', actions: [] },
  wolf_king:   { memberHint: '點選狼王是誰',        actions: [] },
  evil_knight: { memberHint: '點選惡靈騎士是誰',    actions: [] },
  wolf_beauty: { memberHint: '點選狼美人是誰',      actions: [{ key: 'charm',        label: '💋 魅惑（1人）',      maxTargets: 1, color: '#e91e63' }] },
  black_wolf_king: { memberHint: '點選黑狼王是誰',  actions: [] },
  tengu:       { memberHint: '點選天狗是誰',        actions: [{ key: 'kill',         label: '⚡ 擊殺',            maxTargets: 1, color: Colors.wolf }] },
  gargoyle:    { memberHint: '點選石像鬼是誰',      actions: [{ key: 'ambush',       label: '🗿 偷襲神職',         maxTargets: 1, color: '#795548' }] },
  anubis:      { memberHint: '點選阿努比斯是誰',    actions: [{ key: 'scale',        label: '⚖️ 天秤（選2人）',   maxTargets: 2, color: '#ff9800' }] },
  fortune_teller: { memberHint: '點選占卜師是誰',   actions: [{ key: 'fortunelock',  label: '🔭 神算（選1人，可空過）', maxTargets: 1, color: '#00acc1' }] },
  seer:        { memberHint: '點選預言家是誰',      actions: [] },
  medium:      { memberHint: '點選通靈師是誰',      actions: [{ key: 'mediumcheck', label: '🪞 查驗具體身分', maxTargets: 1, color: '#7e57c2' }] },
  witch_hunter:{ memberHint: '點選獵魔人是誰',      actions: [{ key: 'hunt',         label: '🗡️ 狩獵',            maxTargets: 1, color: Colors.village }] },
  witch:       { memberHint: '點選女巫是誰',        actions: [] },
  magician:    { memberHint: '點選魔術師是誰',      actions: [{ key: 'swap',         label: '🎩 互換目標（選2人）',maxTargets: 2, color: '#9c27b0' }] },
  trickster:   { memberHint: '點選詭術師是誰',      actions: [{ key: 'trickswap',    label: '🃏 交換號碼（選2人，可空過）', maxTargets: 2, color: '#e91e63' }] },
  white_wolf:  { memberHint: '點選白狼王是誰',      actions: [] },
  hunter:      { memberHint: '點選獵人是誰',        actions: [] },
  blood_moon:  { memberHint: '點選血月使徒是誰',    actions: [] },
  bear_tamer:  { memberHint: '點選訓熊師是誰',      actions: [] },
  gravedigger: { memberHint: '點選守墓人是誰',      actions: [] },
  sharpshooter:{ memberHint: '點選神射手是誰',      actions: [] },
  thief:       { memberHint: '點選盜賊是誰',        actions: [] },
  frankenstein:{ memberHint: '點選科學怪人是誰',   actions: [] },
  wild_child:  { memberHint: '點選野孩子是誰',      actions: [] },
  bishop:      { memberHint: '點選主教是誰',        actions: [] },
  idiot:       { memberHint: '點選白痴是誰',        actions: [] },
  knight:      { memberHint: '點選騎士是誰',        actions: [] },
  old_rogue:   { memberHint: '點選老流氓是誰',      actions: [] },
  golden_baby: { memberHint: '點選金寶寶是誰',      actions: [] },
  spirit_wolf: { memberHint: '選擇靈狼玩家', actions: [
    { key: 'mimic', label: '👻 模仿出局者', maxTargets: 1, color: Colors.wolf },
    { key: 'spiritkill', label: '🔪 靈狼刀', maxTargets: 1, color: Colors.primary },
    { key: 'spiritcheck', label: '🔮 模仿查驗', maxTargets: 1, color: '#9c27b0' },
    { key: 'spiritsave', label: '💊 靈狼解藥', maxTargets: 1, color: Colors.village },
    { key: 'spiritpoison', label: '☠️ 靈狼毒藥', maxTargets: 1, color: Colors.danger },
  ] },
  mech_wolf: { memberHint: '選擇機械狼玩家', actions: [
    { key: 'mechlearn', label: '🤖 學習身分（整局一次）', maxTargets: 1, color: Colors.wolf },
    { key: 'mechcheck', label: '🔮 機械查驗', maxTargets: 1, color: '#9c27b0' },
    { key: 'mechprotect', label: '🛡️ 機械守護', maxTargets: 1, color: Colors.village },
    { key: 'mechpoison', label: '☠️ 機械毒藥', maxTargets: 1, color: Colors.danger },
    { key: 'mechkill', label: '🔪 穿盾刀', maxTargets: 1, color: Colors.primary },
  ] },
  hidden_wolf: { memberHint: '選擇隱狼玩家', actions: [] },
  mask: { memberHint: '選擇假面玩家', actions: [
    { key: 'maskcheck', label: '🔍 詢問是否在舞池（可空過）', maxTargets: 1, color: '#9c27b0' },
    { key: 'maskgive', label: '👹 給予面具（可空過、可給自己）', maxTargets: 1, color: Colors.wolf },
  ] },
  shaman: { memberHint: '選擇薩滿玩家', actions: [{ key: 'shaman', label: '🪬 指定目標', maxTargets: 1, color: Colors.village }] },
  slave_trader: { memberHint: '選擇奴隸販子玩家', actions: [{ key: 'enslave', label: '⛓️ 奴役', maxTargets: 1, color: Colors.warning }] },
  big_gray_wolf: { memberHint: '選擇大灰狼玩家', actions: [
    { key: 'graykill', label: '🐺 追刀（整局一次）', maxTargets: 1, color: Colors.primary },
  ] },
  fire_wolf: { memberHint: '選擇火狼玩家', actions: [
    { key: 'burn', label: '🔥 燒成平民', maxTargets: 1, color: Colors.wolf },
    { key: 'firekill', label: '🔪 代替狼刀', maxTargets: 1, color: Colors.primary },
  ] },
  blind_swordsman: { memberHint: '選擇盲人武士玩家', actions: [
    { key: 'monkstrike', label: '🙏 依僧侶票擊殺', maxTargets: 0, color: Colors.warning },
    { key: 'swordkill', label: '🗡️ 自行擊殺', maxTargets: 1, color: Colors.danger },
  ] },
  monk: { memberHint: '選擇僧侶玩家', actions: [] },
  dancer: { memberHint: '點選舞者是誰', actions: [
    { key: 'dance', label: '💃 舞池（必選 3 人）', maxTargets: 3, color: Colors.warning },
  ] },
  explorer: { memberHint: '選擇探險家玩家', actions: [] },
  mummy: { memberHint: '選擇木乃伊玩家', actions: [] },
  black_market: { memberHint: '點選黑市商人是誰', actions: [
    { key: 'bmgift', label: '💰 送出禮物（選1人，可空過）', maxTargets: 1, color: Colors.warning },
    { key: 'luckycheck', label: '🔍 幸運兒查驗（可空過）', maxTargets: 1, color: '#9c27b0' },
    { key: 'luckypoison', label: '☠️ 幸運兒毒藥（整局一瓶，可空過）', maxTargets: 1, color: Colors.danger },
  ] },
};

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
    nightActions, nightHistory: allNightHistory, checkedPlayers,
    roleMembersMap, deadPlayers, upperDeadPlayers, playerCardMap,
    winResult, idiotFlippedPlayers, ruleOptions, bloodMoonSealedNight,
    lastDayExileInfo, lastDayExiledRoleId, anubisScaledPlayers, anubisScaledCards, cupidLovers,
    goldenBabyConfig, goldenBabyPlayers, monkVoteTarget, monkVoteCard, fireWolfBurnedPlayers, fireWolfBurnedCards, fireWolfBurnRecords, slaveTraderSlaves, deathRecords,
    dancerUsedPlayers,

    recordAction, captureNightStepSnapshot, nextStep, prevStep, rewindNightStep, restoreDayCommitSnapshot, finishNight, resetNight, resetGameProgress, setRoleMembers, transformThief, setGoldenBabyPlayers,
  } = useGameStore();
  const leaveRef = useRef<{ win: WinResult | null; isDone: boolean }>({ win: null, isDone: false });
  const requestLeaveRef = useRef<() => void>(() => {});
  const leavingRef = useRef(false);
  const [leavePrompt, setLeavePrompt] = useState(false);
  const inPlayRoles = getInPlayRoleEntries(selectedRoles, nightActions, allNightHistory);
  const [skipConfirm, setSkipConfirm] = useState<SkipConfirm | null>(null);

  const isDualMode = gameMode === 'dual';
  const { width } = useWindowDimensions();

  const totalPlayers = playerCount;
  const playerNums = Array.from({ length: totalPlayers }, (_, i) => i + 1);
  const isAnubisScaledTargetLocked = (num: number): boolean => {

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
  // ── 黑市商人 ──
  const [blackMarketGift, setBlackMarketGift] = useState<BlackMarketGift | null>(null);

  // ── 上帝台詞階段（睜眼 / 行動 / 閉眼），換角色時回到睜眼 ──
  const [narrationStage, setNarrationStage] = useState<NarrationStage>('wake');
  useEffect(() => { setNarrationStage('wake'); }, [currentStep]);
  // 剛進入夜晚（第一位角色）才顯示「天黑請閉眼」轉場
  const showNightEntry = useRef(currentStep === 0).current;

  const isDone = currentStep >= nightOrder.length;
  const roleId = nightOrder[currentStep];
  const role = ROLES.find(r => r.id === roleId);
  const roleOccurrence=nightOrder.slice(0,currentStep).filter(id=>id===roleId).length;
  const positionCandidates=[...new Set([...(roleMembersMap[roleId]??[]),...members])].sort((a,b)=>a-b);
  const previewMembers=getActiveNightRoleMembers(roleId,positionCandidates,gameMode,roleMembersMap,playerCardMap,upperDeadPlayers,deadPlayers);
  const blackOwner=roleId==='black_market'?getBlackMarketStepCards(roleId,previewMembers,allNightHistory,currentNight,gameMode,upperDeadPlayers,deadPlayers)[roleOccurrence]:undefined;
  const previewPlayer=blackOwner?.player??(roleId==='black_market'?undefined:getNightStepActors(roleId,gameMode,previewMembers,nightActions.slice(0,currentStep))[0]);
  const previewCard=blackOwner??(previewPlayer===undefined?undefined:identityAt(roleId,previewPlayer,gameMode,upperDeadPlayers));
  const nightHistory=historyForCard(allNightHistory,previewCard);
  const previewAction=withActorCards({roleId,members:previewPlayer===undefined?[]:[previewPlayer],ownerCard:previewCard},gameMode,upperDeadPlayers);
  const cardFlags=getCardSkillFlags(previewAction,[...allNightHistory.filter(r=>r.nightNumber<currentNight).flatMap(r=>r.actions),...nightActions.slice(0,currentStep)]);
  const {saveUsed=false,poisonUsed=false,sharpshooterUsed=false,fireWolfUsed=false,spiritWolfSaveUsed=false,spiritWolfPoisonUsed=false}=cardFlags;
  const spiritWolfMimic=getSpiritWolfState(allNightHistory,currentNight,previewCard);
  const mummySealedRoles=getCardSkillLocks(previewAction,allNightHistory.filter(r=>r.nightNumber<currentNight),nightActions.slice(0,currentStep),upperDeadPlayers).roleKinds;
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
  const isBloodMoonSealedNight =
    ruleOptions.bloodMoonMode === 'day_explode' &&
    bloodMoonSealedNight === currentNight;
  const sealedByBloodMoon = isBloodMoonSealedNight && role?.sideCategory === 'god';
  const roleConfig = ROLE_CONFIG[roleId] ?? { memberHint: role ? `點選${role.name}是誰` : '確認後繼續', actions: [] };
  const spiritMimicReady = spiritWolfMimic !== null && currentNight >= spiritWolfMimic.availableNight;
  const spiritAllowedActionKeys = (() => {
    if (roleId !== 'spirit_wolf') return null;
    if (!spiritWolfMimic) return new Set(['mimic']);
    if (!spiritMimicReady) return new Set<string>();
    const mimicRole = ROLES.find(r => r.id === spiritWolfMimic.roleId);
    if (mimicRole?.team === 'wolf') return new Set(['spiritkill']);
    if (spiritWolfMimic.roleId === 'seer') return new Set(['spiritcheck']);
    if (spiritWolfMimic.roleId === 'witch') {
      return new Set([
        ...(!spiritWolfSaveUsed ? ['spiritsave'] : []),
        ...(!spiritWolfPoisonUsed ? ['spiritpoison'] : []),
      ]);
    }
    return new Set<string>();
  })();
  // 機械狼：依歷史夜晚推算學習狀態；學習當晚只能學習，下一晚起才能用學到的技能
  const mechState = getMechWolfState(allNightHistory,currentNight,previewCard);
  const mechAllowedActionKeys = (() => {
    if (roleId !== 'mech_wolf') return null;
    if (mechState.learnNight === undefined) return new Set(['mechlearn']);
    switch (mechState.skill) {
      case 'check_camp':
      case 'check_exact':
        return new Set(['mechcheck']);
      case 'protect':
        return new Set(['mechprotect']);
      case 'poison':
        return new Set(mechState.poisonUsed ? [] : ['mechpoison']);
      case 'pierce_kill':
        return new Set(mechState.pierceUsed ? [] : ['mechkill']);
      default:
        return new Set<string>();
    }
  })();
  const mechLearnedRoleDef = mechState.learnedRole ? ROLES.find(r => r.id === mechState.learnedRole) : undefined;
  const witchHunterNight1Blocked =
    roleId === 'witch_hunter' &&
    ruleOptions.witchHunterFromNight2 &&
    currentNight <= 1;
  const magicianLockedPlayers =
    roleId === 'magician' && ruleOptions.magicianSwapOncePerPlayer
      ? getCardSkillLocks(previewAction,allNightHistory.filter(r=>r.nightNumber<currentNight),[],upperDeadPlayers).targets
      : [];
  // 詭術師：已換過的號碼整局不可再換（只算詭術師自己的交換）
  const tricksterLockedPlayers = roleId === 'trickster' ? getCardSkillLocks(previewAction,allNightHistory.filter(r=>r.nightNumber<currentNight),[],upperDeadPlayers).targets : [];
  // 舞者：每名玩家整局只能進一次舞池；不能空舞（可選目標 ≥3 時必須選滿 3 人）
  const dancerLockedPlayers = roleId === 'dancer' ? dancerUsedPlayers : [];
  const dancerEligiblePlayers = roleId === 'dancer'
    ? playerNums.filter(num => !deadPlayers.includes(num) && !dancerUsedPlayers.includes(num))
    : [];
  // 大灰狼：追刀第二夜起、整局一次
  const bigGrayCanPierce = roleId === 'big_gray_wolf' && canBigGrayWolfPierce(nightHistory, currentNight);
  const bigGrayPierceUsed = roleId === 'big_gray_wolf' && isBigGrayWolfPierceUsed(nightHistory, currentNight);
  // 假面：第二晚起才有技能（首夜只確認位置）；不能連續兩晚查驗／給同一人面具
  const maskPreviousTargets = roleId === 'mask' ? getMaskPreviousTargets(nightHistory, currentNight) : {};
  const maskNight1Blocked = roleId === 'mask' && currentNight <= 1;
  // 舞者：第一晚只確認身分，不能進舞池（與假面、大灰狼、獵魔人相同，不自動跳過）
  const dancerNight1Blocked = roleId === 'dancer' && currentNight <= 1;
  // 占卜師：神算第一夜起、整局一次
  const fortuneTellerCanUse = roleId === 'fortune_teller' && canFortuneTellerUse(nightHistory, currentNight);
  const fortuneTellerUsed = roleId === 'fortune_teller' && isFortuneTellerUsed(nightHistory, currentNight);
  const baseAvailableRoleActions = roleId === 'fire_wolf'
    ? roleConfig.actions.filter(action => !fireWolfUsed && action.key === 'burn')
    : roleId === 'big_gray_wolf'
    ? (bigGrayCanPierce ? roleConfig.actions : [])
    : roleId === 'fortune_teller'
    ? (fortuneTellerCanUse ? roleConfig.actions : [])
    : roleId === 'wolf_younger'
    ? (isWolfYoungerSoloKnifeNight(nightHistory, roleMembersMap, deadPlayers) ? roleConfig.actions : [])
    : witchHunterNight1Blocked
    ? roleConfig.actions.filter(action => action.key !== 'hunt')
    : (maskNight1Blocked || dancerNight1Blocked)
    ? []
    : roleId === 'gargoyle' && ruleOptions.gargoyleMode === 'official'
    ? [{ key: 'gargoylecheck', label: '🗿 查驗具體身分', maxTargets: 1, color: '#795548' }]
    : roleConfig.actions;
  const maxMembers = roleId === 'golden_baby'
    ? goldenBabyConfig.max
    : inPlayRoles.find(r => r.roleId === roleId)?.count ?? (roleId === 'werewolf' ? 0 : 1);
  const currentMagicSwap = getMagicSwap(effectiveNightActions);
  // 本晚舞池（舞者在假面之前行動；舞者尚未加入 App 時永遠是空的）
  const danceFloor = getDanceFloor(effectiveNightActions);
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
  const wolfYoungerJoined = isWolfYoungerJoinedWolf(nightHistory, roleMembersMap, deadPlayers);
  const wolfYoungerDormant = !hasWolfElderDied(roleMembersMap, deadPlayers);
  const wolfYoungerSoloKnife =
    roleId === 'wolf_younger' &&
    isWolfYoungerSoloKnifeNight(nightHistory, roleMembersMap, deadPlayers);
  const previousNightmareTarget = getPreviousNightmareTarget(nightHistory, currentNight);
  const currentNightmareTargets = getNightmareTargets(effectiveNightActions);
  // 夢魘恐懼神職 → 該神職本晚技能失效（夢魘順序 -1，一定先於所有神職記錄）
  const sealedByNightmare =
    role?.sideCategory === 'god' &&
    previewPlayer !== undefined &&
    currentNightmareTargets.includes(previewPlayer);
  // 被夢魘恐懼的靈狼／機械狼 → 學到的神技能本晚失效（查驗、守護、毒藥、解藥）；
  // 自己的刀（靈狼刀、穿盾刀）與學習／模仿不受影響（Leo 2026-12-10）
  const sealedLearnedSkillByNightmare =
    (roleId === 'spirit_wolf' || roleId === 'mech_wolf') &&
    previewPlayer !== undefined &&
    currentNightmareTargets.includes(previewPlayer);
  const knownWolfNightParticipants = roleId === 'werewolf'
    ? getWolfNightParticipants(
        gameMode,
        roleMembersMap,
        playerCardMap,
        upperDeadPlayers,
        deadPlayers,
        { selectedRoles, fireWolfUsed, nightHistory, currentNight, nightActions, gargoyleMode: ruleOptions.gargoyleMode, wolfYoungerJoined: isWolfYoungerJoinedWolf(nightHistory, roleMembersMap, deadPlayers) },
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

  const independentCardStep = roleId !== 'werewolf' && roleId !== 'golden_baby';
  const actingMembers = roleId==='black_market' ? (blackOwner && activeMembers.includes(blackOwner.player) && blackOwner.slot===identityAt(roleId,blackOwner.player,gameMode,upperDeadPlayers).slot ? [blackOwner.player] : []) : getNightStepActors(roleId, gameMode, activeMembers, nightActions.slice(0, currentStep));
  const skillMembersRaw = roleId === 'werewolf' ? wolfNightParticipants : actingMembers;
  const burnedByFireWolf = skillMembersRaw.some(isBurnedByFireWolf);
  const skillMembers = skillMembersRaw.filter(player => !isBurnedByFireWolf(player));
  const currentSkillCard = withActorCards({ roleId, members: skillMembers, ownerCard:previewCard }, gameMode, upperDeadPlayers);
  const cardSkillLocks = getCardSkillLocks(currentSkillCard, nightHistory.filter(record => record.nightNumber < currentNight), nightActions.slice(0, currentStep), upperDeadPlayers);
  const lockedMummyKinds = cardSkillLocks.roleKinds;
  const skillUsedFlags=getCardSkillFlags(currentSkillCard,[...allNightHistory.filter(r=>r.nightNumber<currentNight).flatMap(r=>r.actions),...nightActions.slice(0,currentStep)]);
  let availableRoleActions = getNightControls(roleId, {
    night: currentNight, mimic: spiritWolfMimic, usedFlags: skillUsedFlags,
  }).map(control => roleId === 'gargoyle' && ruleOptions.gargoyleMode === 'official' ? { ...control, key: 'gargoylecheck', label: '查驗具體身分', skill: { ...control.skill, targets: { ...control.skill.targets, selectable: 'other_players' as const } } } : control).concat(roleId === 'black_market' ? roleConfig.actions.map(control => ({ ...control, skill: { ...getRoleSkill('seer', 'seer.check')!, binding: undefined, input: { type: 'players' as const, min: 1, max: control.maxTargets }, targets: { life: 'living' as const, selectable: 'players' as const, repeat: 'allowed' as const } } })) : []).filter(action => (!mechAllowedActionKeys || mechAllowedActionKeys.has(action.key)) && (!witchHunterNight1Blocked || action.key !== 'hunt') && (roleId !== 'big_gray_wolf' || bigGrayCanPierce));
  if (sealedLearnedSkillByNightmare) {
    availableRoleActions = availableRoleActions.filter(action =>
      !['spiritcheck', 'spiritsave', 'spiritpoison', 'mechcheck', 'mechprotect', 'mechpoison'].includes(action.key),
    );
  }
  availableRoleActions = availableRoleActions.filter(action =>
    (!['fortune_teller','wolf_younger','mask','dancer','fire_wolf'].includes(roleId) || baseAvailableRoleActions.some(a=>a.key===action.key)) &&
    (!spiritAllowedActionKeys || spiritAllowedActionKeys.has(action.key)));
  const singleUseNightSkillUsed = hasUsedNightSkill(roleId, nightHistory, currentNight, currentSkillCard);
  const canUseRoleSkill = skillMembers.length > 0 && !sealedByMummy && !sealedByBloodMoon && !singleUseNightSkillUsed && !sealedByNightmare;
  const dancerNeedThree =
    roleId === 'dancer' && canUseRoleSkill && !dancerNight1Blocked && dancerEligiblePlayers.length >= 3;
  const dancerTargetCount = (actionTargets['dance'] ?? []).length;
  const dancerIncomplete = dancerNeedThree && dancerTargetCount < 3;
  const dancerSkillUnavailable =
    roleId === 'dancer' && canUseRoleSkill && !dancerNight1Blocked && dancerEligiblePlayers.length < 3;

  // ── 狼美人：不可魅惑自己、不可連續兩晚魅惑同一人 ──
  const lastWolfBeautyCharmTarget = roleId === 'wolf_beauty'
    ? getLastWolfBeautyCharmTarget(nightHistory, currentNight)
    : undefined;
  const isWolfBeautyCharmDisabled = (num: number): boolean =>
    roleId === 'wolf_beauty' &&
    activeKey === 'charm' &&
    (activeMembers.includes(num) || num === lastWolfBeautyCharmTarget);

  // ── 惡靈騎士 ──
  const evilKnightPlayersTonight = getEvilKnightPlayers(
    gameMode,
    roleMembersMap,
    playerCardMap,
    upperDeadPlayers,
    deadPlayers,
  );
  // 本晚是否已記錄過反傷（夜晚順序較早者先記錄 → 天然實作「只反傷較早的一人」）
  const evilKnightReflectRecordedThisNight = effectiveNightActions.some(
    a => a.evilKnightReflected === true && a.evilKnightReflectTarget !== undefined,
  );
  // 守衛守護惡靈騎士不會壓住反傷（Leo 2026-12-10 確認：守衛是神職，對惡靈騎士
  // 用技能會被反傷；機械狼學守衛是狼隊，不會反傷也不壓制）。
  // 反傷只要被標記發動就算消耗，即使觸發者被攝夢／科學怪人擋下也一樣。
  const evilKnightReflectConsumed = isEvilKnightReflectConsumed(
    nightHistory,
    currentNight,
    {
      gameMode,
      roleMembersMap,
      playerCardMap,
      upperDeadPlayers,
      deadPlayers,
      fireWolfBurnRecords,
      gargoyleMode: ruleOptions.gargoyleMode,
      evilKnightReflectUnlimited: ruleOptions.evilKnightReflectUnlimited,
    },
    cupidLovers,
  );
  const evilKnightReflectAvailable =
    !evilKnightReflectRecordedThisNight &&
    (ruleOptions.evilKnightReflectUnlimited || !evilKnightReflectConsumed);

  /**
   * 標記反傷。
   * rawTarget＝技能指向的原始位置（Leo 決定：判定身分時【不】套用魔術師交換）；
   * actor＝技能使用者位置。存入的 evilKnightReflectTarget 後續結算不可再套 magicSwap。
   */
  const markEvilKnightReflect = (
    action: NightAction,
    rawTarget: number | undefined,
    actor: number | undefined,
  ): void => {
    if (rawTarget === undefined || actor === undefined) return;
    if (actor === rawTarget) return;
    if (!evilKnightPlayersTonight.includes(rawTarget)) return;
    if (!evilKnightReflectAvailable) return;
    action.evilKnightReflected = true;
    action.evilKnightReflectTarget = actor;
  };

  // 惡靈騎士不能自刀（狼刀步驟禁止選他）
  const isEvilKnightSelfKillDisabled = (num: number): boolean =>
    roleId === 'werewolf' && activeKey === 'kill' && evilKnightPlayersTonight.includes(num);

  // ── 死亡技能（槍）角色：獵人／狼王／黑狼王 ──
  const isDeathGunRole =
    roleId === 'hunter' || roleId === 'wolf_king' || roleId === 'black_wolf_king';
  const deathGunRoleName =
    roleId === 'black_wolf_king' ? '黑狼王' : roleId === 'wolf_king' ? '狼王' : '獵人';

  // ── 黑市商人／幸運兒 ──
  const blackMarketState = getBlackMarketState(allNightHistory,currentNight,false,previewCard);
  const blackMarketGiftGiven = blackMarketState.giftNight !== undefined;
  const luckyNightSkill = roleId === 'black_market'
    ? getLuckyNightSkill(blackMarketState,currentNight,deadPlayers,gameMode,upperDeadPlayers)
    : null;
  // 商人還能送禮物：本人存活可行動、整局還沒送過
  const blackMarketCanGive = roleId === 'black_market' && canUseRoleSkill && !blackMarketGiftGiven;
  // 幸運兒還有技能時，這一步不能直接當成跳過
  const blackMarketStepActive = blackMarketCanGive || luckyNightSkill !== null;
  const hasSelectedRolePosition =
    rolePositionKnown || selectedRoleMembers.length > 0 || (roleId === 'werewolf' && wolfNightParticipants.length > 0);
  const shapeshifterMembers = roleMembersMap['shapeshifter'] ?? [];
  // 預言家查驗：依 active card 判斷（上牌存活→上牌，上牌死→下牌），野孩子視為狼；隱狼顯示好人
  const wolfCheckPlayers = (() => {
    const result = new Set<number>();
    if (isDualMode) {
      for (const num of playerNums) {
        if (deadPlayers.includes(num)) continue;
        const cards = playerCardMap[num];
        if (cards) {
          const activeRole = upperDeadPlayers.includes(num) ? cards.lower : cards.upper;
          if (isRoleWolfForCampCheck(activeRole)) result.add(num);
        }
      }
    } else {
      for (const [rid, ms] of Object.entries(roleMembersMap)) {
        // 狼兄仍在 → 狼弟陣營查驗顯示好人（金水）
        if (rid === 'wolf_younger' && !hasWolfElderDied(roleMembersMap, deadPlayers)) continue;
        if (isRoleWolfForCampCheck(rid)) {
          for (const m of (ms ?? [])) result.add(m);
        }
      }
      // 狼弟覺醒後（狼兄已死）才顯示為狼：補回
      if (hasWolfElderDied(roleMembersMap, deadPlayers)) {
        for (const m of (roleMembersMap['wolf_younger'] ?? [])) result.add(m);
      }
      // 機械狼學習生效後，被陣營查驗時顯示所學身分的陣營（學獵人 → 好人）
      for (const [player, isWolf] of Object.entries(getMechWolfCampCheckOverrides(allNightHistory, currentNight, roleMembersMap))) {
        if (isWolf) result.add(Number(player)); else result.delete(Number(player));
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
        ruleOptions.gargoyleMode,
      )
    : [];
  const sharpshooterWillDie =
    roleId === 'sharpshooter' &&
    activeMembers.some(member => provisionalNightDeaths.includes(member));

  const witchIsInGame = selectedRoles.some(entry => entry.roleId === 'witch' && entry.count > 0);
  const witchHasActed = effectiveNightActions.some(action => action.roleId === 'witch');
  const deathAbilityStatusPending =
    isDeathGunRole &&
    skillMembers.length > 0 &&
    !sealedByMummy &&
    !sealedByBloodMoon &&
    witchIsInGame &&
    !witchHasActed;
  const deathAbilityStatuses = isDeathGunRole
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
          ruleOptions.dreamwalkerDeathSealsSkills,
          isBloodMoonSealedNight,
        ),
      }))
    : [];

  // 守衛：上一晚守護的目標（不可連續守同一人）
  const lastGuardProtect = (() => {
    const prevNight = nightHistory[nightHistory.length - 1];
    if (!prevNight) return undefined;
    return getConsecutiveInputTargets(getRoleSkill('guard', 'guard.protect')!, prevNight.actions.find(a => isSameSkillCard(a, currentSkillCard)), prevNight.actions, effectiveNightActions, playerCount, upperDeadPlayers)[0];
  })();

  // 今晚狼人的刀人目標（給女巫用）
  const collectiveKillTarget =
    effectiveNightActions.find(a => a.roleId === 'werewolf' || a.roleId === 'wolf_king' || a.roleId === 'black_wolf_king')?.killTarget;
  const tenguKillTarget =
    effectiveNightActions.find(a => a.roleId === 'tengu')?.tenguKillTargets?.[0];
  // 夢魘恐懼到狼人 → 集體狼刀落空，女巫看不到集體刀口；天狗刀不受空刀影響，仍可見
  const rawWolfKillTarget = isNightmareCancelingWolfKnife(
    effectiveNightActions, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers,
  )
    ? tenguKillTarget
    : (collectiveKillTarget ?? tenguKillTarget);
  const wolfKillTarget = isFortuneTellerLockTargetAllowed(effectiveNightActions, rawWolfKillTarget)
    ? rawWolfKillTarget
    : undefined;
  const shamanKnifeTarget = effectiveNightActions.find(a => a.roleId === 'shaman' && a.shamanMode === 'knife')?.shamanTarget;
  const fortuneTellerLockedPlayers = getFortuneTellerLockedPlayers(effectiveNightActions);
  const fortuneTellerAliveLockedPlayers = fortuneTellerLockedPlayers?.filter(p => !deadPlayers.includes(p)) ?? [];
  const hasFortuneTellerLockConstraint = fortuneTellerAliveLockedPlayers.length > 0;
  const isFortuneTellerKillRestrictedStep =
    (roleId === 'werewolf' && activeKey === 'kill') ||
    (roleId === 'tengu' && activeKey === 'kill') ||
    (roleId === 'spirit_wolf' && activeKey === 'spiritkill') ||
    (roleId === 'fire_wolf' && activeKey === 'firekill') ||
    (roleId === 'mech_wolf' && activeKey === 'mechkill') ||
    (roleId === 'big_gray_wolf' && activeKey === 'graykill') ||
    (roleId === 'wolf_younger' && activeKey === 'youngerkill') ||
    (roleId === 'gargoyle' && activeKey === 'ambush');
  // 狼刀步驟（集體刀、天狗、靈狼、火狼、機械狼、大灰狼、狼弟覺醒刀）：夢魘不能成為目標
  const isWolfKnifeStep =
    (roleId === 'werewolf' && activeKey === 'kill') ||
    (roleId === 'tengu' && activeKey === 'kill') ||
    (roleId === 'spirit_wolf' && activeKey === 'spiritkill') ||
    (roleId === 'fire_wolf' && activeKey === 'firekill') ||
    (roleId === 'mech_wolf' && activeKey === 'mechkill') ||
    (roleId === 'big_gray_wolf' && activeKey === 'graykill') ||
    (roleId === 'wolf_younger' && activeKey === 'youngerkill');
  const isBlockedByFortuneTellerLock = (num: number) =>
    isFortuneTellerKillRestrictedStep &&
    hasFortuneTellerLockConstraint &&
    !fortuneTellerAliveLockedPlayers.includes(num);
  const fortuneTellerPreviewLock =
    roleId === 'fortune_teller' && actionTargets['fortunelock']?.[0] !== undefined
      ? computeFortuneTellerLock(actionTargets['fortunelock'][0], deadPlayers, playerCount)
      : [];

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
  // 大灰狼：得知其他存活狼人（狼隊）的號碼
  const bigGrayWolfTeamNumbers = roleId === 'big_gray_wolf'
    ? playerNums.filter(num => {
        if (deadPlayers.includes(num)) return false;
        const activeRole = getEffectiveRoleForPlayer(num);
        return activeRole !== undefined && activeRole !== 'big_gray_wolf' && ROLES.find(r => r.id === activeRole)?.team === 'wolf';
      })
    : [];
  // 隱狼：開局起得知其他存活狼人號碼（不含自己；狼隊看不到隱狼）
  const hiddenWolfTeamNumbers = roleId === 'hidden_wolf'
    ? playerNums.filter(num => {
        if (deadPlayers.includes(num) || activeMembers.includes(num)) return false;
        const activeRole = getEffectiveRoleForPlayer(num);
        return activeRole !== undefined && activeRole !== 'hidden_wolf' && ROLES.find(r => r.id === activeRole)?.team === 'wolf';
      })
    : [];
  const isGodRole = (rid: string | undefined) => {
    if (!rid || rid === 'villager' || rid === 'wild_child' || rid === 'golden_baby') return false;
    const def = ROLES.find(r => r.id === rid);
    return def?.team === 'village';
  };
  const wolfRoleIds = new Set(ROLES.filter(r => r.team === 'wolf').map(r => r.id));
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
    if (!explorer || sealedByMummy || sealedByBloodMoon) return 'unknown';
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

  useEffect(() => {
    navigation.setOptions({
      title: `第 ${currentNight} 晚`,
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
          { selectedRoles, fireWolfUsed, nightHistory, currentNight, nightActions, gargoyleMode: ruleOptions.gargoyleMode, wolfYoungerJoined: isWolfYoungerJoinedWolf(nightHistory, roleMembersMap, deadPlayers) },
        )
      : activeSavedMembers;
    const savedRoleCanAct = savedSkillMembers.length > 0;
    const savedNeedsMoreKnownRolePositions = savedMembers.length < maxMembers;

    const autoSkip = roleId === 'hidden_wolf' && currentNight > 1;
    const roleStillInPlay = roleId === 'werewolf' || getInPlayRoleEntries(selectedRoles, nightActions, nightHistory).some(entry => entry.roleId === roleId);
    if (!roleStillInPlay || autoSkip || shouldSkipNightConfirmation(roleId, currentNight, gameMode)) {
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
    setBlackMarketGift(null);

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
    if (roleId === 'black_market') {
      const bm = getBlackMarketState(allNightHistory,currentNight,false,previewCard);
      const luckySkill = getLuckyNightSkill(bm,currentNight,deadPlayers,gameMode,upperDeadPlayers);
      if (luckySkill === 'check') setActiveKey('luckycheck');
      else if (luckySkill === 'poison') setActiveKey('luckypoison');
      else if (bm.giftNight !== undefined) setActiveKey(null);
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
      const luckyActionKey = activeKey === 'luckycheck' || activeKey === 'luckypoison';
      if (!canUseRoleSkill && !(roleId === 'black_market' && luckyActionKey && luckyNightSkill !== null)) return;
      const def = availableRoleActions.find(a => a.key === activeKey);
      if (!def || def.maxTargets === 0) return;
      // 烏鴉不可環繞自己（members 是本步驟已點選的烏鴉玩家）
      if (roleId === 'crow' && activeKey === 'surround' && members.includes(num)) return;
      // 攝夢人不可保護自己
      if (roleId === 'dreamwalker' && activeKey === 'dreamprotect' && activeMembers.includes(num)) return;
      // 獵魔人不可狩獵自己
      if (roleId === 'witch_hunter' && activeKey === 'hunt' && activeMembers.includes(num)) return;
      // 石像鬼（官方模式）不可查驗自己
      if (roleId === 'gargoyle' && activeKey === 'gargoylecheck' && activeMembers.includes(num)) return;
      // 通靈師不可查驗自己
      if (roleId === 'medium' && activeKey === 'mediumcheck' && activeMembers.includes(num)) return;
      // 魔術師：已換過的號碼整局不可再換
      if (roleId === 'magician' && activeKey === 'swap' && magicianLockedPlayers.includes(num)) return;
      // 詭術師：已換過的號碼整局不可再換
      if (roleId === 'trickster' && activeKey === 'trickswap' && tricksterLockedPlayers.includes(num)) return;
      // 狼美人：不可魅惑自己、不可魅惑上一晚同一人
      if (isWolfBeautyCharmDisabled(num)) return;
      // 惡靈騎士不能自刀
      if (isEvilKnightSelfKillDisabled(num)) return;
      // 舞者：整局進過舞池的玩家不可再進舞池
      if (roleId === 'dancer' && activeKey === 'dance' && dancerLockedPlayers.includes(num)) return;
      // 夢魘：不可恐懼自己、不可連續兩晚恐懼同一人
      if (
        roleId === 'nightmare' && activeKey === 'fear' &&
        (activeMembers.includes(num) || num === previousNightmareTarget)
      ) return;
      // 夢魘不能成為任何狼刀目標（集體刀、天狗、靈狼、火狼、機械狼、大灰狼、狼弟覺醒刀）
      if (
        isWolfKnifeStep &&
        getEffectiveRoleForPlayer(num) === 'nightmare'
      ) return;
      // 守衛不可連續守同一人
      if (roleId === 'guard' && activeKey === 'protect' && num === lastGuardProtect) return;
      // 假面：不能連續兩晚查驗同一人／給同一人面具（面具可給自己）
      if (roleId === 'mask' && activeKey === 'maskcheck' && num === maskPreviousTargets.checkTarget) return;
      if (roleId === 'mask' && activeKey === 'maskgive' && num === maskPreviousTargets.maskTarget) return;
      // 機械狼：不可學習自己；機械守護不可連續守同一人
      if (roleId === 'mech_wolf' && activeKey === 'mechlearn' && activeMembers.includes(num)) return;
      if (roleId === 'mech_wolf' && activeKey === 'mechprotect' && num === mechState.lastProtectTarget) return;
      // 黑市商人不可把禮物給自己
      if (roleId === 'black_market' && activeKey === 'bmgift' && activeMembers.includes(num)) return;
      // 阿努比斯：已上過天平且仍存活的角色牌不可再選
      if (roleId === 'anubis' && activeKey === 'scale' && isAnubisScaledTargetLocked(num)) return;
      const previousAction = [...nightHistory].reverse().find(record => record.nightNumber < currentNight)?.actions.find(action => isSameSkillCard(action, currentSkillCard));
      if (getSkillTargetError(def.skill, num, {
        actors: skillMembers, deadPlayers, playerCount,
        previousTargets: def.skill.targets.repeat === 'not_consecutive' ? getConsecutiveInputTargets(def.skill, previousAction, [...nightHistory].reverse().find(r => r.nightNumber < currentNight)?.actions ?? [], effectiveNightActions, playerCount, upperDeadPlayers) : getPreviousSkillTargets(def.skill, previousAction, upperDeadPlayers),
        lockedTargets: def.skill.targets.repeat === 'once_per_card' ? playerNums.filter(isAnubisScaledTargetLocked) : undefined,
      })) return;
      // 占卜師神算鎖定圈：純刀人步驟只能選鎖定圈內的存活玩家
      if (isBlockedByFortuneTellerLock(num)) return;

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

  // 幸運兒（查驗／毒藥）的行動：魔術師交換後判定查驗結果（與預言家相同的陣營查驗）
  const applyLuckyNightSkill = (action: NightAction) => {
    if (luckyNightSkill === 'check') {
      const target = actionTargets['luckycheck']?.[0];
      if (target !== undefined) {
        action.luckyCheckTarget = target;
        action.luckyCheckResult = wolfCheckPlayers.includes(target) ? 'wolf' : 'good';
      }
    } else if (luckyNightSkill === 'poison') {
      const target = actionTargets['luckypoison']?.[0];
      if (target !== undefined) {
        action.luckyPoisonTarget = target;
        action.luckyPoisonUser = blackMarketState.luckyPlayer;
      }
    }
  };

  // ── 完成此步驟 ──
  const handleNext = () => {
    if (requiredActionError) return;
    captureNightStepSnapshot(currentStep);
    // 舞者不能空舞：可選目標 ≥3 人時一定要選滿 3 人
    if (roleId === 'dancer' && dancerNeedThree && (actionTargets['dance'] ?? []).length < 3) {
      return;
    }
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
      const skippedAction: NightAction = {
        roleId, ownerCard:previewCard,
        members: (sealedByMummy || sealedByBloodMoon) ? skillMembers : [],
        processedPlayers: actingMembers,
        invalidatedByFireWolf: burnedByFireWolf,
        invalidatedPlayers: burnedByFireWolf ? skillMembersRaw.filter(isBurnedByFireWolf) : undefined,
      };
      // 商人已死或被封印，但幸運兒還有技能 → 仍記錄幸運兒的行動
      if (roleId === 'black_market' && luckyNightSkill !== null) applyLuckyNightSkill(skippedAction);
      recordAction(skippedAction);
      nextStep();
      return;
    }

    const action: NightAction = { ...getNightSkillActionValues(roleId, actionTargets), ownerCard:previewCard, roleId, members: skillMembers } as NightAction;
    switch (roleId) {
      case 'witch':
        action.witchChoice = witchChoice ?? undefined;
        if (witchChoice === 'save' && wolfKillTarget !== undefined) action.saveTarget = wolfKillTarget;
        if (witchChoice === 'poison' && poisonTarget !== undefined) action.poisonTarget = poisonTarget;
        // 女巫毒惡靈騎士 → 女巫被反傷（女巫順序 20 早於預言家／通靈師 24）
        if (witchChoice === 'poison' && poisonTarget !== undefined) {
          markEvilKnightReflect(action, poisonTarget, action.members[0]);
        }
        break;
      case 'seer':
        action.checkTarget = seerCheckTarget;
        action.checkResult = autoCheckResult;
        // 預言家查驗惡靈騎士：仍然得到查驗結果，但查驗者被反傷
        markEvilKnightReflect(action, seerCheckTarget, action.members[0]);
        break;
      case 'blood_moon':
        if (ruleOptions.bloodMoonMode === 'night_delay') {
          action.bloodMoonActivated = bloodMoonActivated;
        }
        break;
      case 'gargoyle':
        if (ruleOptions.gargoyleMode === 'official') {
          const target = actionTargets['gargoylecheck']?.[0];
          if (target !== undefined) {
            const effectiveTarget = applyMagicSwapTarget(target, currentMagicSwap);
            action.gargoyleCheckTarget = target;
            action.gargoyleCheckRole = effectiveTarget !== undefined
              ? getExactCheckDisplayedRole(effectiveTarget, getEffectiveRoleForPlayer(effectiveTarget), allNightHistory, currentNight, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers)
              : undefined;
          }
        } else {
          action.gargoyleTarget = actionTargets['ambush']?.[0];
        }
        break;
      case 'medium': {
        const target = actionTargets['mediumcheck']?.[0];
        if (target !== undefined) {
          const effectiveTarget = applyMagicSwapTarget(target, currentMagicSwap);
          action.mediumCheckTarget = target;
          action.mediumCheckRole = effectiveTarget !== undefined
            ? getExactCheckDisplayedRole(effectiveTarget, getEffectiveRoleForPlayer(effectiveTarget), allNightHistory, currentNight, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers)
            : undefined;
        }
        // 通靈師查驗惡靈騎士：仍然得到查驗結果，但查驗者被反傷
        markEvilKnightReflect(action, target, action.members[0]);
        break;
      }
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
        // 奴隸販子是神職，奴役惡靈騎士會被反傷（Leo 2026-12-10 確認）；
        // 替死仍會救這次反傷死亡（最終死最早的奴隸），反傷次數照樣消耗。
        if (action.slaveTarget !== undefined) {
          markEvilKnightReflect(action, action.slaveTarget, action.members[0]);
        }
        break;
      case 'spirit_wolf':
        if (action.spiritWolfCheckTarget !== undefined) {
          action.spiritWolfCheckRole = getExactCheckDisplayedRole(
            action.spiritWolfCheckTarget,
            getEffectiveRoleForPlayer(action.spiritWolfCheckTarget),
            allNightHistory, currentNight, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers,
          );
          // 靈狼模仿預言家查驗惡靈騎士 → 靈狼被反傷（Leo 2026-12-10 確認）
          markEvilKnightReflect(action, action.spiritWolfCheckTarget, action.members[0]);
        }
        if (action.spiritWolfPoisonTarget !== undefined) {
          // 靈狼模仿女巫毒惡靈騎士 → 靈狼被反傷
          markEvilKnightReflect(action, action.spiritWolfPoisonTarget, action.members[0]);
        }
        action.spiritWolfMimicRole = spiritWolfMimic?.availableNight !== undefined && spiritWolfMimic.availableNight <= currentNight
          ? spiritWolfMimic.roleId
          : undefined;
        break;
      case 'mech_wolf': {
        const learnTarget = actionTargets['mechlearn']?.[0];
        if (learnTarget !== undefined && mechState.learnNight === undefined) {
          const effectiveLearnTarget = applyMagicSwapTarget(learnTarget, currentMagicSwap) ?? learnTarget;
          action.mechWolfLearnTarget = learnTarget;
          action.mechWolfLearnRole = getEffectiveRoleForPlayer(effectiveLearnTarget) ?? 'villager';
        }
        action.mechWolfActiveRole = mechState.activeRole;
        const checkTarget = actionTargets['mechcheck']?.[0];
        if (checkTarget !== undefined) {
          const effectiveCheckTarget = applyMagicSwapTarget(checkTarget, currentMagicSwap) ?? checkTarget;
          action.mechWolfCheckTarget = checkTarget;
          // 機械狼學預言家／通靈師查驗惡靈騎士 → 機械狼被反傷（Leo 2026-12-10 確認）
          if (mechState.skill === 'check_camp' || mechState.skill === 'check_exact') {
            markEvilKnightReflect(action, checkTarget, action.members[0]);
          }
          if (mechState.skill === 'check_exact') {
            action.mechWolfCheckRole = getExactCheckDisplayedRole(effectiveCheckTarget, getEffectiveRoleForPlayer(effectiveCheckTarget), allNightHistory, currentNight, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers);
          } else {
            action.mechWolfCheckResult = wolfCheckPlayers.includes(effectiveCheckTarget) ? 'wolf' : 'good';
          }
        }
        action.mechWolfProtectTarget = actionTargets['mechprotect']?.[0];
        if (action.mechWolfProtectTarget !== undefined) {
          action.mechWolfReflectPoison = ruleOptions.mechWolfGuardPoisonMode === 'reflect';
        }
        action.mechWolfPoisonTarget = actionTargets['mechpoison']?.[0];
        if (action.mechWolfPoisonTarget !== undefined) {
          // 機械狼（學女巫）毒惡靈騎士 → 該機械狼被反傷
          markEvilKnightReflect(action, action.mechWolfPoisonTarget, action.members[0]);
        }
        action.mechWolfKillTarget = actionTargets['mechkill']?.[0];
        break;
      }
      case 'fire_wolf':
        break;
      case 'big_gray_wolf':
        action.bigGrayWolfKillTarget = bigGrayCanPierce ? actionTargets['graykill']?.[0] : undefined;
        break;
      case 'nightmare':
        action.nightmareTarget = actionTargets['fear']?.[0];
        break;
      case 'wolf_younger':
        action.wolfYoungerKillTarget = wolfYoungerSoloKnife
          ? actionTargets['youngerkill']?.[0]
          : undefined;
        // 標記覺醒夜：只有這晚的行動才算「狼弟已行動」（空過也算，覺醒刀作廢）；
        // 狼兄在世時每晚的身分確認不標記，否則覺醒夜永遠不會出現
        if (wolfYoungerSoloKnife) action.wolfYoungerAwakeningNight = true;
        break;
      case 'fortune_teller': {
        const target = fortuneTellerCanUse ? actionTargets['fortunelock']?.[0] : undefined;
        if (target !== undefined && !deadPlayers.includes(target)) {
          action.fortuneTellerTarget = target;
          action.fortuneTellerLockedPlayers = computeFortuneTellerLock(target, deadPlayers, playerCount);
        }
        break;
      }
      case 'black_market': {
        const giftTarget = blackMarketCanGive && blackMarketGift !== null ? actionTargets['bmgift']?.[0] : undefined;
        if (giftTarget !== undefined && blackMarketGift !== null && !skillMembers.includes(giftTarget)) {
          action.blackMarketGift = blackMarketGift;
          action.blackMarketTarget = giftTarget;
          action.blackMarketTradeFailed = isBlackMarketTradeFailed(
            giftTarget,
            gameMode,
            roleMembersMap,
            playerCardMap,
            upperDeadPlayers,
            fireWolfBurnRecords,
          );
        }
        applyLuckyNightSkill(action);
        // 幸運兒毒藥指向惡靈騎士 → 幸運兒被反傷。送禮（bmgift）本身【不】觸發反傷。
        if (action.luckyPoisonTarget !== undefined) {
          markEvilKnightReflect(action, action.luckyPoisonTarget, blackMarketState.luckyPlayer);
        }
        break;
      }
      case 'blind_swordsman':
        action.blindSwordsmanMode = activeKey === 'monkstrike' ? 'monk_vote' : activeKey === 'swordkill' ? 'kill' : undefined;
        action.blindSwordsmanTarget =
          action.blindSwordsmanMode === 'monk_vote'
            ? effectiveMonkVoteTarget
            : actionTargets['swordkill']?.[0];
        break;
      case 'dancer': {
        // 第一晚不能進舞池，即使誤選也不記錄
        const targets = dancerNight1Blocked ? [] : (actionTargets['dance'] ?? []);
        if (targets.length === 3) action.dancerTargets = targets;
        break;
      }
      case 'tengu': {
        const kills = actionTargets['kill'] ?? [];
        if (kills.length > 0) action.tenguKillTargets = kills;
        break;
      }
      case 'mask': {
        const checkTarget = maskNight1Blocked ? undefined : actionTargets['maskcheck']?.[0];
        if (checkTarget !== undefined) {
          action.maskCheckTarget = checkTarget;
          action.maskCheckInPool = danceFloor.includes(checkTarget);
        }
        action.maskTarget = maskNight1Blocked ? undefined : actionTargets['maskgive']?.[0];
        break;
      }
      default:
        action.killTarget        = actionTargets['kill']?.[0];
        action.protectTarget     = actionTargets['protect']?.[0];
        action.dreamwalkerTarget = actionTargets['dreamprotect']?.[0];
        action.surroundTarget    = actionTargets['surround']?.[0];
        action.gargoyleTarget    = actionTargets['ambush']?.[0];
        action.witchHunterTarget = actionTargets['hunt']?.[0];
        if ((actionTargets['link'] ?? []).length === 2) action.linkTargets = actionTargets['link'];
        if ((actionTargets['scale'] ?? []).length === 2) action.anubisTargets = actionTargets['scale'] as [number, number];
        if (roleId === 'magician' && (actionTargets['swap'] ?? []).length === 2)
          action.magicianSwap = actionTargets['swap'] as [number, number];
        if (roleId === 'trickster' && (actionTargets['trickswap'] ?? []).length === 2)
          action.tricksterSwap = actionTargets['trickswap'] as [number, number];
        // 獵魔人指向惡靈騎士 → 他夜間仍不會死，獵魔人被反傷
        if (roleId === 'witch_hunter') {
          markEvilKnightReflect(action, action.witchHunterTarget, action.members[0]);
        }
        // 守衛是神職，守護惡靈騎士會被反傷（Leo 2026-12-10 確認）；守護不壓住反傷
        if (roleId === 'guard') {
          markEvilKnightReflect(action, action.protectTarget, action.members[0]);
        }
        // 攝夢人是神職，保護惡靈騎士會被反傷、攝夢人會死（Leo 2026-12-10 確認）；
        // 反傷先觸發，但他對惡靈騎士的保護那晚仍然生效（結算時不因攝夢人死亡而取消）。
        if (roleId === 'dreamwalker') {
          markEvilKnightReflect(action, action.dreamwalkerTarget, action.members[0]);
        }
        if (roleId === 'wolf_beauty') {
          action.wolfBeautyTarget = actionTargets['charm']?.[0];
        }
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
    // 夢魘：自己與上一晚恐懼目標不可選
    if (
      roleId === 'nightmare' && activeKey === 'fear' &&
      (activeMembers.includes(num) || num === previousNightmareTarget)
    ) return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 夢魘不可成為任何狼刀目標
    if (
      isWolfKnifeStep &&
      getEffectiveRoleForPlayer(num) === 'nightmare'
    ) return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 守衛不可守上一晚同一人 → 灰暗禁止
    if (roleId === 'guard' && activeKey === 'protect' && num === lastGuardProtect)
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 假面不可連續兩晚選同一人 → 灰暗禁止
    if (roleId === 'mask' && (
      (activeKey === 'maskcheck' && num === maskPreviousTargets.checkTarget) ||
      (activeKey === 'maskgive' && num === maskPreviousTargets.maskTarget)
    ))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 烏鴉不可選自己 → 灰暗禁止
    if (roleId === 'crow' && activeKey === 'surround' && skillMembers.includes(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 攝夢人不可選自己 → 灰暗禁止
    if (roleId === 'dreamwalker' && activeKey === 'dreamprotect' && activeMembers.includes(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 獵魔人不可選自己 → 灰暗禁止
    if (roleId === 'witch_hunter' && activeKey === 'hunt' && activeMembers.includes(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 魔術師：已換過號碼 → 灰暗禁止
    if (roleId === 'magician' && activeKey === 'swap' && magicianLockedPlayers.includes(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 詭術師：已換過號碼 → 灰暗禁止
    if (roleId === 'trickster' && activeKey === 'trickswap' && tricksterLockedPlayers.includes(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 狼美人不可魅惑自己／上一晚同一人、惡靈騎士不可自刀 → 灰暗禁止
    if (isWolfBeautyCharmDisabled(num) || isEvilKnightSelfKillDisabled(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 舞者：整局進過舞池 → 灰暗禁止
    if (roleId === 'dancer' && activeKey === 'dance' && dancerLockedPlayers.includes(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    // 阿努比斯：已上過天平且仍存活的角色牌禁止再選 → 灰暗禁止
    if (roleId === 'anubis' && activeKey === 'scale' && isAnubisScaledTargetLocked(num))
      return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
    if (isBlockedByFortuneTellerLock(num)) return { bg: Colors.textMuted + '20', border: Colors.textMuted, textColor: Colors.textMuted };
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
    if (roleId !== 'fortune_teller' && fortuneTellerLockedPlayers?.includes(num))
      return { bg: '#00acc118', border: '#00acc1', textColor: Colors.text };
    if (roleId === 'fortune_teller' && fortuneTellerPreviewLock.includes(num))
      return { bg: '#00acc120', border: '#00acc1', textColor: Colors.text };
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
        if (key === 'gargoylecheck') return '查';
        if (key === 'hunt')         return '獵';
        if (key === 'scale')        return idx === 0 ? '❶' : '❷';
        if (key === 'charm')        return '魅';
        if (key === 'dance')        return idx === 0 ? '❶' : idx === 1 ? '❷' : '❸';
        if (key === 'swap')         return idx === 0 ? 'A' : 'B';
        if (key === 'explode')      return '爆';
        if (key === 'maskcheck')    return '問';
        if (key === 'maskgive')     return '面';
        if (key === 'fortunelock')  return '算';
        if (key === 'fear')         return '魘';
        if (key === 'youngerkill')  return '醒';
      }
    }
    if ((!rolePositionKnown && members.includes(num)) || pendingRolePlayers.includes(num)) return '★';
    if (roleId !== 'fortune_teller' && fortuneTellerLockedPlayers?.includes(num)) return '鎖';
    if (roleId === 'fortune_teller' && fortuneTellerPreviewLock.includes(num)) return '鎖';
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
    if (sealedByNightmare) return '😱 被夢魘恐懼，本晚技能失效';
    if (sealedLearnedSkillByNightmare) return '😱 被夢魘恐懼，學到的神技能本晚失效（自己的刀仍可用）';
    if (roleId === 'nightmare') {
      if (activeKey === 'fear') return '😱 點選要恐懼的玩家（可空過）';
      return roleConfig.memberHint;
    }
    if (roleId === 'wolf_elder') {
      return currentNight <= 1 ? '🐺 首夜：與狼弟互相確認身分' : '🐺 入狼隊（與狼隊一起刀人）';
    }
    if (roleId === 'wolf_younger') {
      if (wolfYoungerDormant) return '🐺 尚無狼兄死亡：不參加狼隊討論與刀人';
      return wolfYoungerSoloKnife ? '🐺 覺醒：可使用一次覺醒刀（可空過）' : '🐺 已入隊，與狼隊一起刀人';
    }
    if (!hasSelectedRolePosition) return '請先選擇至少一名角色位置';
    if (sealedByBloodMoon) return '🌑 血月封印';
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
    if (isDeathGunRole) {
      if (members.length > 0) {
        return deathAbilityStatusPending
          ? '女巫尚未行動，狀態仍待確認'
          : `確認狀態後告知${deathGunRoleName}，完成繼續`;
      }
      return roleConfig.memberHint;
    }
    if (roleId === 'wolf_beauty') {
      return activeKey === 'charm'
        ? '💋 點選魅惑目標（不可選自己、不可連續兩晚同一人）'
        : roleConfig.memberHint;
    }
    if (roleId === 'evil_knight') {
      return '💀 確認位置後繼續（夜間免疫狼刀與毒藥）';
    }
    if (roleId === 'blood_moon') {
      if (ruleOptions.bloodMoonMode === 'day_explode') {
        return '🌑 官方規則：白天自爆發動，確認位置後繼續';
      }
      return bloodMoonActivated ? '🌑 技能已發動' : '選擇是否發動技能';
    }
    if (roleId === 'bear_tamer')   return bearTamerResult === 'growl' ? '🐻 熊叫了！' : bearTamerResult === 'silent' ? '🔕 熊沒有叫' : '主持人確認鄰座結果後記錄';
    if (roleId === 'gravedigger')  return isDualMode ? '🪦 向守墓人告知下牌資訊' : '🪦 向守墓人告知昨日放逐陣營';
    if (roleId === 'sharpshooter') return sharpshooterDeclared ? '🎯 技能已發動' : '選擇是否發動技能';
    if (roleId === 'dancer') {
      if (dancerNight1Blocked) return '首夜舞者沒有技能（第二晚起），只需確認身分後繼續';
      if (dancerSkillUnavailable) return '💃 符合條件的存活玩家不足 3 人，本晚跳過';
      return dancerIncomplete
        ? `💃 必選 3 人進入舞池（已選 ${dancerTargetCount}/3）`
        : '💃 已選滿舞池 3 人';
    }
    if (roleId === 'thief') {
      const r = ROLES.find(x => x.id === thiefChosenRole);
      return r ? `已選：${r.emoji} ${r.name}` : '選擇盜賊拿走的角色牌';
    }
    if (activeKey === null) return roleConfig.memberHint;
    const def = availableRoleActions.find(a => a.key === activeKey);
    return def ? `↑ 點選${def.label.replace(/^.+?\s/, '')}目標` : roleConfig.memberHint;
  };

  // ── 守墓人：昨日放逐資訊 ──
  const gravediggerInfo = isDualMode
    ? getGravediggerLowerInfo(lastDayExileInfo, playerCardMap, deadPlayers)
    : getGravediggerSingleInfo(lastDayExileInfo, lastDayExiledRoleId, roleMembersMap);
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
        ruleOptions.gargoyleMode,
      )
    : [];
  const previewNightDeathState = projectDeathState(
    gameMode,
    deadPlayers,
    upperDeadPlayers,
    previewNightDeaths,
  );
  const displayedWinResult = winResult;
  leaveRef.current = { win: displayedWinResult, isDone };

  const goHome = () => navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));
  const leaveToHome = () => {
    resetGameProgress();
    useGameStore.setState({ nightOrder: [] });
    goHome();
  };
  const archiveDisplayedWin = async () => {
    const win = leaveRef.current.win;
    if (!win) return;
    const shouldCommitNight = leaveRef.current.isDone && !useGameStore.getState().winResult;
    if (shouldCommitNight) finishNight();
    await archiveCurrentGame({
      outcome: 'win',
      winner: win.winner,
      winReason: win.reason,
    });
    if (shouldCommitNight) resetNight();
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
        await archiveDisplayedWin();
        leaveToHome();
      });
      return;
    }
    setLeavePrompt(true);
  };
  const leaveModal = (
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
          await archiveCurrentGame({ outcome: 'abandoned' });
          leaveToHome();
        });
      }}
    />
  );

  // ── 完成夜晚畫面 ──
  if (isDone) {
    return (
      <View style={styles.doneContainer}>
        <Text style={styles.doneEmoji}>🌙</Text>
        <Text style={[styles.doneTitle, displayedWinResult && { marginBottom: 40 }]}>夜晚行動完成</Text>
        {!displayedWinResult && <Text style={styles.noActionText}>🎙️ {NIGHT_END_LINE}</Text>}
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
              runLeave(async () => {
                await archiveDisplayedWin();
                goHome();
              });
              return;
            }
            finishNight();
            const state=useGameStore.getState();
            state.setDualFlow(prepareGameFlow(state),false);
            navigation.navigate('Day');
          }}
        >
          <Text style={styles.doneBtnText}>{displayedWinResult ? '遊戲已結束，回首頁' : '☀️ 進入白天 →'}</Text>
        </TouchableOpacity>
        {leaveModal}
      </View>
    );
  }

  if (!role) return leaveModal;

  const progress = (currentStep / nightOrder.length) * 100;
  const isLastStep = currentStep === nightOrder.length - 1;
  const seerCheckTarget = actionTargets['check']?.[0];
  const effectiveSeerCheckTarget = applyMagicSwapTarget(seerCheckTarget, currentMagicSwap);
  const gargoyleCheckTarget = actionTargets['gargoylecheck']?.[0];
  const effectiveGargoyleCheckTarget = applyMagicSwapTarget(gargoyleCheckTarget, currentMagicSwap);
  const gargoyleCheckRoleId = effectiveGargoyleCheckTarget !== undefined
    ? getExactCheckDisplayedRole(effectiveGargoyleCheckTarget, getEffectiveRoleForPlayer(effectiveGargoyleCheckTarget), allNightHistory, currentNight, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers)
    : undefined;
  const gargoyleCheckRoleDef = gargoyleCheckRoleId
    ? ROLES.find(r => r.id === gargoyleCheckRoleId)
    : undefined;
  const mediumCheckTarget = actionTargets['mediumcheck']?.[0];
  const effectiveMediumCheckTarget = applyMagicSwapTarget(mediumCheckTarget, currentMagicSwap);
  const mediumCheckRoleId = effectiveMediumCheckTarget !== undefined
    ? getExactCheckDisplayedRole(effectiveMediumCheckTarget, getEffectiveRoleForPlayer(effectiveMediumCheckTarget), allNightHistory, currentNight, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers)
    : undefined;
  const mediumCheckRoleDef = mediumCheckRoleId
    ? ROLES.find(r => r.id === mediumCheckRoleId)
    : undefined;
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
    actorCards: currentSkillCard.actorCards, ownerCard:previewCard,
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
  }, canUseRoleSkill && !dancerNight1Blocked && !maskNight1Blocked && !dancerSkillUnavailable, sharpshooterWillDie, {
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
  const narration = getNightNarration(roleId, {
    isFirstStep: currentStep === 0,
    skillUnavailable: !canUseRoleSkill && !(roleId === 'black_market' && luckyNightSkill !== null) && (sealedByMummy || sealedByBloodMoon || burnedByFireWolf || hasSelectedRolePosition),
    wolfKillTarget,
    saveUsed,
    poisonUsed,
    witchSelfSaveBlocked,
    seerTarget: seerCheckTarget,
    seerResult: autoCheckResult,
    gargoyleMode: ruleOptions.gargoyleMode,
    gargoyleTarget: gargoyleCheckTarget,
    gargoyleRoleName: gargoyleCheckRoleDef?.name,
    mediumTarget: mediumCheckTarget,
    mediumRoleName: mediumCheckRoleDef?.name,
    witchHunterBlocked: witchHunterNight1Blocked,
    magicianSwapOnce: ruleOptions.magicianSwapOncePerPlayer,
    deathAbilityStatuses,
    deathAbilityPending: deathAbilityStatusPending,
    mechWolfGun: roleId === 'mech_wolf' && getMechWolfSkillForRole(mechState.activeRole) === 'gun',
    gravediggerInfo,
    hasLastExile: lastDayExileInfo !== null && lastDayExileInfo !== undefined,
  });

  const requestNext = () => {
    if (displayedWinResult) {runLeave(async()=>{await archiveDisplayedWin();goHome();});return;}
    const skip=roleId==='golden_baby'?null:getNightSkipConfirm({roleId,canUseRoleSkill,
      availableActionKeys:availableRoleActions.filter(a=>!(roleId==='tengu' && a.key==='kill' && tenguMaxKills===0)).map(a=>a.key),
      selectedTargetCounts:Object.fromEntries(Object.entries(actionTargets).map(([k,v])=>[k,v.length])),
      blindSwordsmanMonkStrike:activeKey==='monkstrike',witch:{choice:witchChoice,canSave,canPoison},seerCheckTarget,
      bloodMoon:{nightDelayMode:ruleOptions.bloodMoonMode==='night_delay',activated:bloodMoonActivated},sharpshooterDeclared,
      thiefChosen:thiefChosenRole!==null,mummySelected:mummySelectedRole!==null,
      blackMarket:{canGive:blackMarketCanGive,giftChosen:blackMarketGift!==null,giftTarget:actionTargets.bmgift?.[0],luckySkill:luckyNightSkill,
        luckyTarget:luckyNightSkill==='check'?actionTargets.luckycheck?.[0]:luckyNightSkill==='poison'?actionTargets.luckypoison?.[0]:undefined}});
    if(skip){setSkipConfirm(skip);return;}handleNext();
  };
  return <NightPage overlay={<>{leaveModal}{showNightEntry && <PhaseTransition phase="night" />}<ConfirmModal visible={skipConfirm!==null} title={skipConfirm?.title??''} message={skipConfirm?.message??''} confirmLabel="確定空過" onCancel={()=>setSkipConfirm(null)} onConfirm={()=>{setSkipConfirm(null);handleNext();}} /></>} progress={progress} banner={<>      {displayedWinResult && (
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
          <Text style={styles.stepBadge}>🌙 {currentStep + 1}/{nightOrder.length}</Text>
        </View>

</>} players={<>
        {roleId !== 'fortune_teller' && fortuneTellerLockedPlayers && fortuneTellerLockedPlayers.length > 0 && (
          <View style={[styles.infoCard, { borderColor: '#00acc1', padding: 6, marginBottom: 6 }]}>
            <Text style={[styles.infoCardBody, { color: '#00acc1', fontWeight: 'bold' }]}>
              🔭 占卜師鎖定：{fortuneTellerLockedPlayers.map(n => `${n}號`).join('、')}（狼人陣營今晚只能殺這幾位）
            </Text>
          </View>
        )}

        <View style={styles.grid}>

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
            const dreamwalkerSelfDisabled =
              roleId === 'dreamwalker' &&
              activeKey === 'dreamprotect' &&
              activeMembers.includes(num);
            const witchHunterSelfDisabled =
              roleId === 'witch_hunter' &&
              activeKey === 'hunt' &&
              activeMembers.includes(num);
            const gargoyleSelfDisabled =
              roleId === 'gargoyle' &&
              activeKey === 'gargoylecheck' &&
              activeMembers.includes(num);
            const magicianSwappedDisabled =
              roleId === 'magician' &&
              activeKey === 'swap' &&
              magicianLockedPlayers.includes(num);
            const tricksterSwappedDisabled =
              roleId === 'trickster' &&
              activeKey === 'trickswap' &&
              tricksterLockedPlayers.includes(num);
            const charmDisabled = isWolfBeautyCharmDisabled(num);
            const selfKillDisabled = isEvilKnightSelfKillDisabled(num);
            const blackMarketSelfDisabled =
              roleId === 'black_market' && activeKey === 'bmgift' && activeMembers.includes(num);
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
                disabled={isBlockedByFortuneTellerLock(num) || (roleId === 'dancer' && activeKey === 'dance' && dancerLockedPlayers.includes(num)) || positionUnavailable || dreamwalkerSelfDisabled || witchHunterSelfDisabled || gargoyleSelfDisabled || magicianSwappedDisabled || tricksterSwappedDisabled || charmDisabled || selfKillDisabled || blackMarketSelfDisabled || (roleId === 'spirit_wolf' && activeKey === 'mimic' && !isSpiritWolfMimicTargetAllowed(num, deadPlayers, deathRecords, roleMembersMap))}
                onPress={() => togglePlayer(num)}
              />
            );
          })}
        </View>
</>} footer={<>{(selectionError || requiredActionError) && <Text accessibilityRole="alert" style={[styles.noActionText, { color: Colors.warning }]}>{selectionError || requiredActionError}</Text>}<TouchableOpacity
          style={[styles.nextBtn, (goldenBabyCountInvalid || !!requiredActionError) && styles.nextBtnDisabled]}
          onPress={requestNext}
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
        <NarrationCard
          stage={narrationStage}
          lines={narration.stages[narrationStage]}
          onAdvance={() => setNarrationStage(p => (p === 'wake' ? 'action' : 'close'))}
        />
        {!canUseRoleSkill && !(roleId === 'black_market' && luckyNightSkill !== null) && (
          <View style={[styles.infoCard, { borderColor: sealedByMummy || sealedByBloodMoon || burnedByFireWolf ? Colors.warning : Colors.textMuted }]}>
            <Text style={[styles.infoCardTitle, { color: sealedByMummy || sealedByBloodMoon || burnedByFireWolf ? Colors.warning : Colors.textMuted }]}>
              {sealedByBloodMoon ? '🌑 血月封印' : sealedByMummy ? '🪦 被封印' : sealedByNightmare ? '😱 被夢魘恐懼' : burnedByFireWolf ? '🔥 被燒成民了' : hasSelectedRolePosition ? '⏭️ 場上無活躍角色' : '📍 尚未確認角色位置'}
            </Text>
            <Text style={styles.infoCardBody}>
              {sealedByBloodMoon
                ? '血月使徒自爆，今晚神職技能失效'
                : sealedByMummy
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

        {/* 獵人／狼王／黑狼王死亡技能狀態 */}
        {skillMembers.length > 0 && isDeathGunRole && (
          deathAbilityStatusPending ? (
            <View style={[styles.infoCard, { borderColor: Colors.warning }]}>
              <Text style={[styles.infoCardTitle, { color: Colors.warning }]}>⏳ 女巫尚未行動</Text>
              <Text style={styles.infoCardBody}>請先完成女巫回合，才能確認白天是否可發動死亡技能</Text>
            </View>
          ) : (
            <>
              {deathAbilityStatuses.map(({ player, status }) => {
                const isHunter = roleId === 'hunter';
                const isBlackWolfKing = roleId === 'black_wolf_king';
                // 黑狼王用「開槍」，只有狼王用「帶人」。
                const canShoot = isHunter || isBlackWolfKing;
                if (status === 'poisoned') {
                  return (
                    <View key={player} style={[styles.infoCard, { borderColor: Colors.danger }]}>
                      <Text style={[styles.infoCardTitle, { color: Colors.danger }]}>❌ {player}號無法發動技能</Text>
                      <Text style={styles.infoCardBody}>{canShoot ? '無法開槍' : '無法發動帶人'}</Text>
                    </View>
                  );
                }
                if (status === 'sealed') {
                  return (
                    <View key={player} style={[styles.infoCard, { borderColor: Colors.textMuted }]}>
                      <Text style={[styles.infoCardTitle, { color: Colors.textMuted }]}>
                        {sealedByBloodMoon
                          ? `🌑 血月封印：${player}號不可發動`
                          : sealedByMummy
                          ? `木乃伊封印：${player}號不可發動`
                          : `💤 封印：${player}號不可發動`}
                      </Text>
                      <Text style={styles.infoCardBody}>
                        {sealedByBloodMoon
                          ? '血月使徒自爆，今晚神職技能失效'
                          : sealedByMummy
                          ? (canShoot ? `${deathGunRoleName}不可開槍` : `${deathGunRoleName}不可帶人`)
                          : '因攝夢或狼美人殉情死亡，不能發動技能'}
                      </Text>
                    </View>
                  );
                }
                return (
                  <View key={player} style={[styles.infoCard, { borderColor: Colors.village }]}>
                    <Text style={[styles.infoCardTitle, { color: Colors.village }]}>✅ {player}號可以發動技能</Text>
                    <Text style={styles.infoCardBody}>{canShoot ? '可以開槍' : '可以發動帶人'}</Text>
                  </View>
                );
              })}
            </>
          )
        )}

        {roleId === 'black_wolf_king' && (
          <View style={[styles.infoCard, { borderColor: Colors.wolf }]}>
            <Text style={[styles.infoCardTitle, { color: Colors.wolf }]}>🖤 黑狼王</Text>
            <Text style={styles.infoCardBody}>
              隨狼隊行動並參與狼刀。死亡時可開槍帶走一名玩家（被女巫毒死不能開槍；因攝夢人死亡預設不能開槍；因狼美人殉情死亡不能開槍）。開槍不能選自己；不能自爆。
            </Text>
          </View>
        )}

        {roleId === 'wolf_beauty' && (
          <View style={[styles.infoCard, { borderColor: '#e91e63' }]}>
            <Text style={[styles.infoCardTitle, { color: '#e91e63' }]}>
              {lastWolfBeautyCharmTarget !== undefined
                ? `💋 上一晚魅惑：${lastWolfBeautyCharmTarget}號（本晚不可再魅惑）`
                : '💋 狼美人'}
            </Text>
            <Text style={styles.infoCardBody}>
              已隨狼隊選完刀口，現在魅惑一人。你出局時被魅惑者殉情（守衛、女巫解藥擋不住），殉情者不能開槍／帶人。可自刀、不能自爆。
            </Text>
          </View>
        )}

        {roleId === 'evil_knight' && (
          <View style={[styles.infoCard, { borderColor: Colors.wolf }]}>
            <Text style={[styles.infoCardTitle, { color: Colors.wolf }]}>💀 惡靈騎士</Text>
            <Text style={styles.infoCardBody}>
              夜間免疫所有狼刀與毒藥（毒藥被浪費）；薩滿刀、神射手擊殺、盲人武士擊殺、獵人／幸運兒夜槍仍可殺死他。
              {evilKnightReflectAvailable
                ? ` 神職對他用技能（女巫毒、預言家／通靈師查驗、守衛守護、獵魔人狩獵、奴隸販子奴役、靈狼／機械狼學到的神職技能）會反傷該名玩家（${ruleOptions.evilKnightReflectUnlimited ? '本場不限次數' : '本局還有一次額度'}）。`
                : ' 反傷已消耗，本局只剩夜間免疫狼刀與毒藥。'}
              黑市商人送禮不觸發反傷。不能自刀、不能自爆。
            </Text>
          </View>
        )}

        {/* 血月使徒專用 */}
        {canUseRoleSkill && roleId === 'blood_moon' && (
          ruleOptions.bloodMoonMode === 'day_explode' ? (
            <View style={[styles.infoCard, { borderColor: Colors.wolf }]}>
              <Text style={[styles.infoCardTitle, { color: Colors.wolf }]}>🌑 官方規則</Text>
              <Text style={styles.infoCardBody}>官方規則：血月使徒於白天自爆發動，自爆後當晚所有神職技能封印</Text>
            </View>
          ) : (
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
          )
        )}

        {/* 夢魘專用 */}
        {roleId === 'nightmare' && (
          <View style={[styles.infoCard, { borderColor: '#673ab7' }]}>
            <Text style={[styles.infoCardTitle, { color: '#673ab7' }]}>😱 恐懼效果</Text>
            <Text style={styles.infoCardBody}>
              被恐懼的神職本晚技能失效；被恐懼的獵人若當夜死亡，白天不能開槍；被恐懼的是狼人 → 本晚狼隊空刀（女巫看不到刀口）。恐懼完成後再與狼隊一起選刀。不能自爆、不能自刀、不能連續兩晚恐懼同一人。
              {previousNightmareTarget !== undefined ? ` ⛔ ${previousNightmareTarget}號（上一晚）不可再恐懼` : ''}
            </Text>
          </View>
        )}

        {/* 狼兄／狼弟 */}
        {roleId === 'wolf_elder' && (
          <View style={[styles.infoCard, { borderColor: Colors.wolf }]}>
            <Text style={[styles.infoCardTitle, { color: Colors.wolf }]}>🐺 狼兄</Text>
            <Text style={styles.infoCardBody}>
              {currentNight <= 1
                ? '首夜與狼弟互相確認身分（不可討論），之後入狼隊一起刀人。'
                : '與狼隊一起確認今晚刀口。'}
              可自刀、不能自爆；預言家查驗顯示狼人。
            </Text>
          </View>
        )}
        {roleId === 'wolf_younger' && (
          <View style={[styles.infoCard, { borderColor: wolfYoungerSoloKnife ? Colors.primary : Colors.wolf }]}>
            <Text style={[styles.infoCardTitle, { color: wolfYoungerSoloKnife ? Colors.primary : Colors.wolf }]}>
              🐺 狼弟{wolfYoungerSoloKnife ? '（覺醒）' : ''}
            </Text>
            <Text style={styles.infoCardBody}>
              {wolfYoungerDormant
                ? '狼兄仍在場：不參加狼隊討論與集體刀；預言家查驗顯示好人（金水）。'
                : wolfYoungerSoloKnife
                ? '已有狼兄出局，本晚所有存活狼弟各自覺醒：可使用一次單獨覺醒刀（可空過；女巫解藥可救，但會穿守衛的盾）。'
                : '已入隊，與狼隊一起刀人；陣營查驗顯示狼人。'}
              可自刀、不能自爆。
            </Text>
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
            {!lastDayExileInfo ? (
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
                  {isDualMode
                    ? `${lastDayExileInfo.player}號被票逐上牌；只公布下牌陣營，不公布角色`
                    : `${lastDayExileInfo.player}號昨日被票逐；只公布陣營，不公布角色`}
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
                getExactCheckDisplayedRole(actionTargets['spiritcheck'][0], getEffectiveRoleForPlayer(actionTargets['spiritcheck'][0]), allNightHistory, currentNight, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers)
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

        {/* 黑市商人／幸運兒 */}
        {roleId === 'black_market' && (
          <>
            {blackMarketGiftGiven && (
              <View style={[styles.infoCard, { borderColor: blackMarketState.failed ? Colors.danger : Colors.village }]}>
                <Text style={[styles.infoCardTitle, { color: blackMarketState.failed ? Colors.danger : Colors.village }]}>
                  💰 第 {blackMarketState.giftNight} 晚已送出「{blackMarketState.gift ? BLACK_MARKET_GIFT_LABELS[blackMarketState.gift] : ''}」給 {blackMarketState.luckyPlayer}號
                  {blackMarketState.failed ? '（交易失敗：對方是狼人）' : '（幸運兒）'}
                </Text>
                {!blackMarketState.failed && blackMarketState.gift === 'gun' && (
                  <Text style={styles.infoCardBody}>幸運兒持有獵槍：死亡時可開槍，被毒殺則不能開槍。</Text>
                )}
                {!blackMarketState.failed && blackMarketState.gift === 'poison' && blackMarketState.luckyPoisonUsedBefore && (
                  <Text style={styles.infoCardBody}>幸運兒的毒藥已用掉。</Text>
                )}
                {!blackMarketState.failed && luckyNightSkill === null && blackMarketState.luckyPlayer !== undefined && deadPlayers.includes(blackMarketState.luckyPlayer) && (
                  <Text style={styles.infoCardBody}>幸運兒已出局。</Text>
                )}
              </View>
            )}
            {blackMarketCanGive && (
              <>
                <Text style={styles.noActionText}>整局一次：選擇一種禮物，再點選一名玩家（不能給自己；可以先不送）</Text>
                <View style={styles.actionRow}>
                  {(['check', 'poison', 'gun'] as BlackMarketGift[]).map(gift => (
                    <TouchableOpacity
                      key={gift}
                      style={[styles.actionBtn, { borderColor: Colors.warning }, blackMarketGift === gift && { backgroundColor: Colors.warning + '30' }]}
                      onPress={() => {
                        setBlackMarketGift(p => p === gift ? null : gift);
                        setActiveKey('bmgift');
                      }}
                    >
                      <Text style={[styles.actionBtnText, { color: Colors.warning }]}>
                        {gift === 'check' ? '🔍 查驗' : gift === 'poison' ? '☠️ 毒藥' : '🔫 獵槍'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {blackMarketGift !== null && (
                  <View style={[styles.infoCard, { borderColor: Colors.warning }]}>
                    <Text style={styles.infoCardBody}>
                      禮物：{BLACK_MARKET_GIFT_LABELS[blackMarketGift]}
                      {(actionTargets['bmgift']?.[0] !== undefined) ? `　對象：${actionTargets['bmgift'][0]}號` : '　請點選要送的玩家'}
                    </Text>
                    <Text style={styles.infoCardBody}>
                      {blackMarketGift === 'gun' ? '獵槍：當天白天就可以用（被毒殺不能開槍）。' : '下一晚起才能用，可以空過。'}
                    </Text>
                  </View>
                )}
              </>
            )}
            {!blackMarketGiftGiven && !blackMarketCanGive && (
              <View style={[styles.infoCard, { borderColor: Colors.textMuted }]}>
                <Text style={styles.infoCardBody}>黑市商人本晚不能送禮物，而且還沒送出過禮物。</Text>
              </View>
            )}
            {luckyNightSkill !== null && (
              <>
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { borderColor: luckyNightSkill === 'check' ? '#9c27b0' : Colors.danger }, activeKey === (luckyNightSkill === 'check' ? 'luckycheck' : 'luckypoison') && { backgroundColor: (luckyNightSkill === 'check' ? '#9c27b0' : Colors.danger) + '30' }]}
                    onPress={() => {
                      const key = luckyNightSkill === 'check' ? 'luckycheck' : 'luckypoison';
                      setActiveKey(p => p === key ? null : key);
                    }}
                  >
                    <Text style={[styles.actionBtnText, { color: luckyNightSkill === 'check' ? '#9c27b0' : Colors.danger }]}>
                      {luckyNightSkill === 'check' ? `🔍 ${blackMarketState.luckyPlayer}號幸運兒查驗（可空過）` : `☠️ ${blackMarketState.luckyPlayer}號幸運兒毒藥（整局一瓶，可空過）`}
                    </Text>
                  </TouchableOpacity>
                </View>
                {luckyNightSkill === 'check' && actionTargets['luckycheck']?.[0] !== undefined && (() => {
                  const target = actionTargets['luckycheck'][0];
                  const isWolf = wolfCheckPlayers.includes(target);
                  return (
                    <View style={[styles.checkResultCard, { borderColor: isWolf ? Colors.wolf : Colors.village }]}>
                      <Text style={[styles.checkResultText, { color: isWolf ? Colors.wolf : Colors.village }]}>
                        幸運兒查驗結果：{target}號 → {isWolf ? '狼人陣營 🐺' : '好人陣營 ✅'}
                      </Text>
                    </View>
                  );
                })()}
                {luckyNightSkill === 'poison' && actionTargets['luckypoison']?.[0] !== undefined && (
                  <View style={styles.infoCard}>
                    <Text style={styles.infoCardBody}>幸運兒毒殺：{actionTargets['luckypoison'][0]}號</Text>
                  </View>
                )}
              </>
            )}
          </>
        )}

        {/* 通用行動按鈕（排除已有特殊 UI 的腳色） */}
        {(canUseRoleSkill || roleId === 'werewolf') && roleId !== 'witch' && roleId !== 'seer' && roleId !== 'hunter' && roleId !== 'wolf_king' && roleId !== 'black_wolf_king' &&
         roleId !== 'blood_moon' && roleId !== 'bear_tamer' && roleId !== 'gravedigger' &&
         roleId !== 'sharpshooter' && roleId !== 'thief' && roleId !== 'explorer' && roleId !== 'mummy' &&
         roleId !== 'black_market' && (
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
                      {roleId === 'mask' && def.key === 'maskcheck' && maskPreviousTargets.checkTarget !== undefined && (
                        <Text style={styles.actionSubText}>⛔ {maskPreviousTargets.checkTarget}號 本晚不可再查驗</Text>
                      )}
                      {roleId === 'mask' && def.key === 'maskgive' && maskPreviousTargets.maskTarget !== undefined && (
                        <Text style={styles.actionSubText}>⛔ {maskPreviousTargets.maskTarget}號 本晚不可再給面具</Text>
                      )}
                      {roleId === 'crow' && def.key === 'surround' && (
                        <Text style={styles.actionSubText}>⛔ 烏鴉不可選自己</Text>
                      )}
                      {roleId === 'dreamwalker' && def.key === 'dreamprotect' && (
                        <Text style={styles.actionSubText}>⛔ 攝夢人不可選自己</Text>
                      )}
                      {roleId === 'witch_hunter' && def.key === 'hunt' && (
                        <Text style={styles.actionSubText}>⛔ 獵魔人不可選自己</Text>
                      )}
                      {roleId === 'gargoyle' && def.key === 'gargoylecheck' && (
                        <Text style={styles.actionSubText}>⛔ 石像鬼不可查驗自己</Text>
                      )}
                      {roleId === 'mech_wolf' && def.key === 'mechlearn' && (
                        <Text style={styles.actionSubText}>⛔ 不可學習自己；學到的技能下一晚起生效</Text>
                      )}
                      {roleId === 'mech_wolf' && def.key === 'mechprotect' && (
                        <Text style={styles.actionSubText}>
                          {mechState.lastProtectTarget !== undefined ? `⛔ ${mechState.lastProtectTarget}號 本晚不可再守；` : ''}
                          {ruleOptions.mechWolfGuardPoisonMode === 'reflect' ? '女巫毒藥會反彈給女巫' : '可擋下女巫毒藥'}
                        </Text>
                      )}
                      {roleId === 'mech_wolf' && def.key === 'mechkill' && (
                        <Text style={styles.actionSubText}>整局一次，無視守衛，女巫看不到也救不了</Text>
                      )}
                      {roleId === 'magician' && def.key === 'swap' && ruleOptions.magicianSwapOncePerPlayer && (
                        <Text style={styles.actionSubText}>
                          {magicianLockedPlayers.length > 0
                            ? `⛔ 已被換過的號碼不能再換（${magicianLockedPlayers.join('、')}號）`
                            : '⛔ 已被換過的號碼不能再換'}
                        </Text>
                      )}
                      {roleId === 'werewolf' && def.key === 'kill' && (
                        <Text style={styles.actionSubText}>⛔ 惡靈騎士不能自刀</Text>
                      )}
                      {roleId === 'trickster' && def.key === 'trickswap' && (
                        <Text style={styles.actionSubText}>
                          {tricksterLockedPlayers.length > 0
                            ? `每晚都可以空過；⛔ 已被換過的號碼不能再換（${tricksterLockedPlayers.join('、')}號）`
                            : '每晚都可以空過'}
                        </Text>
                      )}
                      {targets.length > 0 && (
                        <Text style={styles.actionSubText}>目標：{targets.map(n => `${n}號`).join(' / ')}</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : availableRoleActions.length === 0 ? (
              <Text style={styles.noActionText}>
                {witchHunterNight1Blocked
                  ? '第一晚不能狩獵（第二晚起）'
                  : roleId === 'big_gray_wolf'
                  ? (bigGrayPierceUsed ? '追刀已用完，確認後繼續' : '首夜不能追刀（第二夜起），確認後繼續')
                  : roleId === 'fortune_teller'
                  ? (fortuneTellerUsed ? '神算技能已用完，確認後繼續' : '目前無法使用神算，確認後繼續')
                  : roleId === 'hidden_wolf'
                  ? '隱狼只需確認身分與狼隊號碼，不能刀人'
                  : maskNight1Blocked
                  ? '首夜假面沒有技能（第二晚起），只需確認身分後繼續'
                  : dancerNight1Blocked
                  ? '首夜舞者沒有技能（第二晚起），只需確認身分後繼續'
                  : '此角色無夜間行動，確認後繼續'}
              </Text>
            ) : null}
            {roleId === 'mech_wolf' && (() => {
              const learnTarget = actionTargets['mechlearn']?.[0];
              const checkTarget = actionTargets['mechcheck']?.[0];
              const roleLabel = (id?: string) => {
                const def = id ? ROLES.find(r => r.id === id) : undefined;
                return def ? `${def.emoji} ${def.name}` : '未知';
              };
              const effectiveOf = (target: number) => applyMagicSwapTarget(target, currentMagicSwap) ?? target;
              return (
                <>
                  {mechState.learnNight !== undefined && (
                    <View style={[styles.infoCard, { borderColor: Colors.wolf }]}>
                      <Text style={[styles.infoCardTitle, { color: Colors.wolf }]}>
                        🤖 第 {mechState.learnNight} 晚已學習 {mechState.learnTarget}號：{mechLearnedRoleDef ? `${mechLearnedRoleDef.emoji} ${mechLearnedRoleDef.name}` : '未知'}
                      </Text>
                      <Text style={styles.infoCardBody}>
                        {mechState.skill === 'check_camp' ? '每晚可查驗一名玩家陣營'
                          : mechState.skill === 'check_exact' ? '每晚可查驗一名玩家具體身分'
                          : mechState.skill === 'protect' ? '每晚可守護一名玩家（擋狼刀；不可連續守同一人）'
                          : mechState.skill === 'poison' ? (mechState.poisonUsed ? '毒藥已用完' : '有一瓶毒藥（沒有解藥）')
                          : mechState.skill === 'pierce_kill' ? (mechState.pierceUsed ? '穿盾刀已用完' : '有一次穿盾刀')
                          : mechState.skill === 'gun' ? '死亡時可開槍帶走一名玩家（被毒死不能開槍），夜間無動作'
                          : '學到的身分沒有可用技能'}
                      </Text>
                    </View>
                  )}
                  {learnTarget !== undefined && (
                    <View style={[styles.checkResultCard, { borderColor: Colors.wolf }]}>
                      <Text style={[styles.checkResultText, { color: Colors.text }]}>
                        學習結果：{learnTarget}號 → {roleLabel(getEffectiveRoleForPlayer(effectiveOf(learnTarget)) ?? 'villager')}（下一晚生效）
                      </Text>
                    </View>
                  )}
                  {checkTarget !== undefined && (
                    <View style={[styles.checkResultCard, { borderColor: '#9c27b0' }]}>
                      <Text style={[styles.checkResultText, { color: Colors.text }]}>
                        查驗結果：{checkTarget}號 → {mechState.skill === 'check_exact'
                          ? roleLabel(getExactCheckDisplayedRole(effectiveOf(checkTarget), getEffectiveRoleForPlayer(effectiveOf(checkTarget)), allNightHistory, currentNight, gameMode, roleMembersMap, playerCardMap, upperDeadPlayers))
                          : (wolfCheckPlayers.includes(effectiveOf(checkTarget)) ? '狼人 🐺' : '好人 ✅')}
                      </Text>
                    </View>
                  )}
                </>
              );
            })()}
            {roleId === 'mask' && !maskNight1Blocked && (() => {
              const checkTarget = actionTargets['maskcheck']?.[0];
              const giveTarget = actionTargets['maskgive']?.[0];
              return (
                <>
                  <View style={[styles.infoCard, { borderColor: Colors.wolf }]}>
                    <Text style={[styles.infoCardTitle, { color: Colors.wolf }]}>
                      👹 本晚舞池：{danceFloor.length > 0 ? danceFloor.map(n => `${n}號`).join('、') : '沒有舞池'}
                    </Text>
                    <Text style={styles.infoCardBody}>
                      單獨睜眼，不入狼隊、不可自爆；面具只翻轉目標在舞池裡的陣營判定，不影響預言家／通靈師查驗。免疫女巫毒藥。
                    </Text>
                  </View>
                  {checkTarget !== undefined && (
                    <View style={[styles.checkResultCard, { borderColor: '#9c27b0' }]}>
                      <Text style={[styles.checkResultText, { color: Colors.text }]}>
                        詢問結果：{checkTarget}號 {danceFloor.includes(checkTarget) ? '在' : '不在'}舞池
                      </Text>
                    </View>
                  )}
                  {giveTarget !== undefined && danceFloor.includes(giveTarget) && (
                    <View style={[styles.infoCard, { borderColor: Colors.warning }]}>
                      <Text style={styles.infoCardBody}>
                        {giveTarget}號在舞池 → 面具生效，他在舞池裡的陣營判定翻轉
                      </Text>
                    </View>
                  )}
                </>
              );
            })()}
            {roleId === 'hidden_wolf' && (
              <View style={[styles.infoCard, { borderColor: Colors.wolf }]}>
                <Text style={[styles.infoCardTitle, { color: Colors.wolf }]}>
                  🫥 狼隊號碼：{hiddenWolfTeamNumbers.length > 0 ? hiddenWolfTeamNumbers.map(n => `${n}號`).join('、') : '目前沒有其他存活的狼人'}
                </Text>
                <Text style={styles.infoCardBody}>
                  開局起即可看到狼隊友；他們不會知道你是隱狼。全程沒有刀，也不能自爆。場上只剩隱狼時，狼人陣營失敗。
                </Text>
              </View>
            )}
            {roleId === 'dancer' && !dancerNight1Blocked && (
              <View style={[styles.infoCard, { borderColor: dancerIncomplete ? Colors.danger : Colors.warning }]}>
                <Text style={[styles.infoCardTitle, { color: dancerIncomplete ? Colors.danger : Colors.warning }]}>
                  💃 舞池：{dancerTargetCount}/3{dancerSkillUnavailable ? '（不足 3 人，本晚跳過）' : '（不能空舞）'}
                </Text>
                <Text style={styles.infoCardBody}>
                  可選玩家：{dancerEligiblePlayers.length > 0 ? dancerEligiblePlayers.map(n => `${n}號`).join('、') : '無'}
                  {dancerLockedPlayers.length > 0 ? `（已進過舞池：${dancerLockedPlayers.map(n => `${n}號`).join('、')}）` : ''}
                  {' '}舞池陣營不同時，人數較少的陣營全部死亡，守衛與解藥救不了；三人同陣營則無人死。舞者自己在舞池時，舞池三人免疫狼刀；舞者本人免疫女巫毒藥。
                </Text>
              </View>
            )}
            {roleId === 'gargoyle' && ruleOptions.gargoyleMode === 'official' && gargoyleCheckTarget !== undefined && (
              <View style={[styles.checkResultCard, { borderColor: '#795548' }]}>
                <Text style={[styles.checkResultText, { color: Colors.text }]}>
                  查驗結果：{gargoyleCheckTarget}號 → {gargoyleCheckRoleDef ? `${gargoyleCheckRoleDef.emoji} ${gargoyleCheckRoleDef.name}` : '未知'}
                </Text>
              </View>
            )}
            {roleId === 'medium' && mediumCheckTarget !== undefined && (
              <View style={[styles.checkResultCard, { borderColor: '#7e57c2' }]}>
                <Text style={[styles.checkResultText, { color: Colors.text }]}>
                  查驗結果：{mediumCheckTarget}號 → {mediumCheckRoleDef ? `${mediumCheckRoleDef.emoji} ${mediumCheckRoleDef.name}` : '未知'}
                </Text>
              </View>
            )}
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
            {roleId === 'fortune_teller' && fortuneTellerPreviewLock.length > 0 && (
              <View style={[styles.checkResultCard, { borderColor: '#00acc1' }]}>
                <Text style={[styles.checkResultText, { color: '#00acc1' }]}>
                  🔭 今晚鎖定：{fortuneTellerPreviewLock.map(n => `${n}號`).join('、')}
                </Text>
              </View>
            )}
            {roleId === 'big_gray_wolf' && (
              <View style={[styles.infoCard, { borderColor: Colors.wolf }]}>
                <Text style={[styles.infoCardTitle, { color: Colors.wolf }]}>
                  🐺 狼隊號碼：{bigGrayWolfTeamNumbers.length > 0 ? bigGrayWolfTeamNumbers.map(n => `${n}號`).join('、') : '沒有其他存活的狼人'}
                </Text>
                <Text style={styles.infoCardBody}>
                  {currentNight <= 1
                    ? '首夜：請與小狼互相確認身分後閉眼（只認人，不能交談）。'
                    : '單獨睜眼，只告知狼隊號碼，不互通訊息。'}
                  {bigGrayCanPierce ? ' 追刀整局一次，女巫看不到刀口，守衛可守。' : ''}
                </Text>
              </View>
            )}
          </>
        )}


</NightPage>;

}
