import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MainTabParamList, RootStackParamList } from '../../App';
import ConfirmModal from '../components/ConfirmModal';
import { Colors } from '../theme/colors';
import { SINGLE_BOARDS } from '../data/boards';
import { ROLES } from '../data/roles';
import {
  DEFAULT_DUAL_CONFIG,
  DEFAULT_SINGLE_CONFIG,
  GameConfigSnapshot,
  GameMode,
  PRESET_12_STANDARD,
  useGameStore,
} from '../store/gameStore';
import { archiveCurrentGame, gameHasSavableProgress } from '../store/gameHistory';
import { APP_VERSION_DISPLAY } from '../version';

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Play'>,
  NativeStackNavigationProp<RootStackParamList>
>;

let launchResumePromptShown = false;

const PLAYER_COUNTS = [8, 9, 10, 11, 12, 13, 14, 15, 16];

const summarizeRoles = (config: GameConfigSnapshot) =>
  config.selectedRoles
    .map(entry => {
      const role = ROLES.find(r => r.id === entry.roleId);
      return `${role?.name ?? entry.roleId}×${entry.count}`;
    })
    .join('、');

export default function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const {
    startNewGame, nightHistory, nightOrder, currentNight, winResult,
    gameLog, nightActions, roleMembersMap, playerCardMap, deathRecords,
    applyConfig, setPlayerCount,
  } = useGameStore();
  const [mode, setMode] = useState<GameMode>('single');
  const [selectedName, setSelectedName] = useState(DEFAULT_SINGLE_CONFIG.name);
  const [playerCount, setPlayerCountDraft] = useState(DEFAULT_SINGLE_CONFIG.playerCount);
  const [pendingMode, setPendingMode] = useState<GameMode | null>(null);
  const [pendingQuick, setPendingQuick] = useState(false);
  const [hydrated, setHydrated] = useState(() => useGameStore.persist.hasHydrated());
  const [resumePrompt, setResumePrompt] = useState(false);

  const boards = useMemo(
    () => [DEFAULT_SINGLE_CONFIG, PRESET_12_STANDARD, ...SINGLE_BOARDS, DEFAULT_DUAL_CONFIG]
      .filter(board => board.mode === mode),
    [mode],
  );
  const allBoards = useMemo(
    () => [DEFAULT_SINGLE_CONFIG, PRESET_12_STANDARD, ...SINGLE_BOARDS, DEFAULT_DUAL_CONFIG],
    [],
  );
  const selectedBoard = allBoards.find(board => board.name === selectedName) ?? boards[0];

  useEffect(() => {
    const unsubscribe = useGameStore.persist.onFinishHydration(() => setHydrated(true));
    if (useGameStore.persist.hasHydrated()) setHydrated(true);
    return unsubscribe;
  }, []);

  const hasProgress = gameHasSavableProgress({
    gameLog, nightHistory, deathRecords, nightActions, roleMembersMap, playerCardMap,
  });
  const canContinue = nightOrder.length > 0 && winResult === null;
  const resumeScreen = nightHistory.some(record => record.nightNumber === currentNight) ? 'Day' : 'Night';

  useEffect(() => {
    if (!hydrated || launchResumePromptShown) return;
    launchResumePromptShown = true;
    if (canContinue) setResumePrompt(true);
  }, [hydrated, canContinue]);

  const switchMode = (next: GameMode) => {
    setMode(next);
    const nextBoard = next === 'dual' ? DEFAULT_DUAL_CONFIG : DEFAULT_SINGLE_CONFIG;
    setSelectedName(nextBoard.name);
    setPlayerCountDraft(nextBoard.playerCount);
  };

  const chooseBoard = (board: GameConfigSnapshot) => {
    setSelectedName(board.name);
    setPlayerCountDraft(board.playerCount);
  };

  const begin = (nextMode: GameMode) => {
    setPendingMode(null);
    setPendingQuick(false);
    startNewGame(nextMode);
    navigation.navigate('Config');
  };

  const beginQuick = () => {
    setPendingMode(null);
    setPendingQuick(false);
    startNewGame(selectedBoard.mode);
    applyConfig(selectedBoard);
    if (playerCount !== selectedBoard.playerCount) setPlayerCount(playerCount);
    navigation.navigate('Setup');
  };

  const handleStart = (nextMode: GameMode) => {
    if (hasProgress && winResult === null) {
      setPendingQuick(false);
      setPendingMode(nextMode);
      return;
    }
    begin(nextMode);
  };

  const handleQuickStart = () => {
    if (hasProgress && winResult === null) {
      setPendingMode(null);
      setPendingQuick(true);
      return;
    }
    beginQuick();
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>遊玩</Text>
        <Text style={styles.subtitle}>選身分、選板子，立刻開始主持。資料只存在這台裝置。</Text>

        {canContinue && (
          <TouchableOpacity
            style={styles.resumeCard}
            onPress={() => navigation.navigate(resumeScreen)}
            activeOpacity={0.82}
          >
            <View style={styles.resumeIcon}>
              <Text style={styles.resumeIconText}>局</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.resumeTitle}>返回對局</Text>
              <Text style={styles.resumeSub}>
                進行到第 {currentNight} {resumeScreen === 'Day' ? '天' : '晚'} · 點一下繼續主持
              </Text>
            </View>
          </TouchableOpacity>
        )}

        <View style={styles.segment}>
          {([
            ['single', '單身分'],
            ['dual', '雙身分'],
          ] as const).map(([value, label]) => (
            <TouchableOpacity
              key={value}
              style={[styles.segmentBtn, mode === value && styles.segmentBtnActive]}
              onPress={() => switchMode(value)}
              activeOpacity={0.82}
            >
              <Text style={[styles.segmentText, mode === value && styles.segmentTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.modeHint}>
          {mode === 'dual' ? '每人兩張身分牌，上下各一' : '每人一張身分牌'}
        </Text>

        <Text style={styles.sectionTitle}>預設板子</Text>
        <View style={styles.boardList}>
          {allBoards.map(board => {
            const selected = board.name === selectedBoard.name;
            return (
              <TouchableOpacity
                key={board.name}
                style={[styles.boardCard, selected && styles.boardCardActive]}
                onPress={() => {
                  setMode(board.mode);
                  chooseBoard(board);
                }}
                activeOpacity={0.82}
              >
                <View style={styles.boardHeader}>
                  <Text style={styles.boardName}>{board.name}</Text>
                  <Text style={styles.boardCount}>{board.playerCount} 人</Text>
                </View>
                <Text style={styles.boardSummary} numberOfLines={2}>{summarizeRoles(board)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>玩家人數</Text>
        <View style={styles.countRow}>
          {PLAYER_COUNTS.map(count => (
            <TouchableOpacity
              key={count}
              style={[styles.countChip, playerCount === count && styles.countChipActive]}
              onPress={() => setPlayerCountDraft(count)}
              activeOpacity={0.82}
            >
              <Text style={[styles.countChipText, playerCount === count && styles.countChipTextActive]}>
                {count}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {playerCount !== selectedBoard.playerCount && (
          <Text style={styles.countHint}>人數已改成 {playerCount} 人，進入角色設定後請把牌數調到相符。</Text>
        )}

        <TouchableOpacity style={styles.primaryBtn} onPress={handleQuickStart} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>快速開始</Text>
          <Text style={styles.primaryBtnSub}>套用「{selectedBoard.name}」並進入角色設定</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryBtn} onPress={() => handleStart(mode)} activeOpacity={0.85}>
          <Text style={styles.secondaryBtnText}>選擇配置</Text>
          <Text style={styles.secondaryBtnSub}>使用上一輪或已儲存的配置</Text>
        </TouchableOpacity>

        <Text style={styles.tip}>設定角色 → 調整夜晚順序 → 逐步引導行動 → 公布結果</Text>
        <Text style={styles.version}>{APP_VERSION_DISPLAY}</Text>
      </ScrollView>

      <ConfirmModal
        visible={resumePrompt}
        title="有一局尚未結束"
        message={`上一局進行到第 ${currentNight} ${resumeScreen === 'Day' ? '天' : '晚'}，已自動存檔。要繼續上一局，還是開新局？`}
        confirmLabel="繼續上一局"
        secondaryLabel="開新局"
        onCancel={() => setResumePrompt(false)}
        onSecondary={() => setResumePrompt(false)}
        onConfirm={() => {
          setResumePrompt(false);
          navigation.navigate(resumeScreen);
        }}
      />
      <ConfirmModal
        visible={pendingMode !== null || pendingQuick}
        title="進行中的對局尚未結束"
        message="要先把這一局存進歷史對局嗎？未完成的對局不會記勝負。"
        confirmLabel="儲存並開始"
        secondaryLabel="直接開始"
        onCancel={() => {
          setPendingMode(null);
          setPendingQuick(false);
        }}
        onSecondary={() => {
          if (pendingQuick) beginQuick();
          else if (pendingMode) begin(pendingMode);
        }}
        onConfirm={() => {
          const nextMode = pendingMode;
          const quick = pendingQuick;
          void archiveCurrentGame({ outcome: 'abandoned' }).then(() => {
            if (quick) beginQuick();
            else if (nextMode) begin(nextMode);
          });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 28, gap: 12 },
  title: { color: Colors.text, fontSize: 32, fontWeight: '800' },
  subtitle: { color: Colors.textDim, fontSize: 14, lineHeight: 20, marginBottom: 4 },
  resumeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    padding: 14,
  },
  resumeIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: Colors.selectedCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumeIconText: { color: Colors.text, fontWeight: '800' },
  resumeTitle: { color: Colors.text, fontSize: 16, fontWeight: '800' },
  resumeSub: { color: Colors.textDim, fontSize: 12, marginTop: 2 },
  segment: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
  },
  segmentBtn: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: Colors.selectedCard },
  segmentText: { color: Colors.textDim, fontSize: 15, fontWeight: '700' },
  segmentTextActive: { color: Colors.text },
  modeHint: { color: Colors.textMuted, fontSize: 12, marginTop: -4 },
  sectionTitle: { color: Colors.text, fontSize: 15, fontWeight: '800', marginTop: 6 },
  boardList: { gap: 10 },
  boardCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.surfaceLight,
    padding: 14,
    gap: 6,
  },
  boardCardActive: { borderColor: Colors.shell, backgroundColor: Colors.selectedCard },
  boardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  boardName: { color: Colors.text, fontSize: 16, fontWeight: '800', flex: 1 },
  boardCount: { color: Colors.shell, fontSize: 13, fontWeight: '800' },
  boardSummary: { color: Colors.textDim, fontSize: 12, lineHeight: 18 },
  countRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  countChip: {
    minWidth: 44,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    alignItems: 'center',
  },
  countChipActive: { backgroundColor: Colors.selectedCard, borderColor: Colors.shell },
  countChipText: { color: Colors.textDim, fontSize: 14, fontWeight: '800' },
  countChipTextActive: { color: Colors.text },
  countHint: { color: Colors.warning, fontSize: 12, lineHeight: 18 },
  primaryBtn: {
    backgroundColor: Colors.shell,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  primaryBtnText: { color: Colors.text, fontSize: 17, fontWeight: '800' },
  primaryBtnSub: { color: Colors.text, fontSize: 12, opacity: 0.82, marginTop: 3 },
  secondaryBtn: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
  },
  secondaryBtnText: { color: Colors.text, fontSize: 16, fontWeight: '800' },
  secondaryBtnSub: { color: Colors.textDim, fontSize: 12, marginTop: 3 },
  tip: { color: Colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  version: { color: Colors.textMuted, fontSize: 11, textAlign: 'center' },
});
