import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import ConfirmModal from '../components/ConfirmModal';
import { Colors } from '../theme/colors';
import { useGameStore, GameMode } from '../store/gameStore';
import { archiveCurrentGame, gameHasSavableProgress } from '../store/gameHistory';
import { APP_VERSION_DISPLAY } from '../version';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Home'>;

// 每次開啟 App 只提示一次「繼續上一局／開新局」
let launchResumePromptShown = false;

export default function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const {
    startNewGame, nightHistory, nightOrder, currentNight, winResult,
    gameLog, nightActions, roleMembersMap, playerCardMap, deathRecords,
  } = useGameStore();
  const [pendingMode, setPendingMode] = useState<GameMode | null>(null);
  const [hydrated, setHydrated] = useState(() => useGameStore.persist.hasHydrated());
  const [resumePrompt, setResumePrompt] = useState(false);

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

  const begin = (mode: GameMode) => {
    setPendingMode(null);
    startNewGame(mode);
    navigation.navigate('Config');
  };

  const handleStart = (mode: GameMode) => {
    if (hasProgress && winResult === null) {
      setPendingMode(mode);
      return;
    }
    begin(mode);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.wolf}>🐺</Text>
      <Text style={styles.title}>狼人殺主持輔助</Text>
      <Text style={styles.subtitle}>協助主持人引導夜晚流程</Text>

      <View style={styles.buttons}>
        <TouchableOpacity style={styles.btn} onPress={() => handleStart('single')}>
          <Text style={styles.btnLabel}>單身分</Text>
          <Text style={styles.btnSub}>每人一張身分牌</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.btn, styles.btnDual]} onPress={() => handleStart('dual')}>
          {/* 雙身分示意小圖示 */}
          <View style={styles.dualIcon}>
            <View style={styles.dualIconInner}>
              <View style={styles.dualDiagonal} />
              <Text style={styles.dualIconTop}>上</Text>
              <Text style={styles.dualIconBottom}>下</Text>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.btnLabel}>雙身分</Text>
            <Text style={styles.btnSub}>每人兩張身分牌，上下各一</Text>
          </View>
        </TouchableOpacity>

        {canContinue && (
          <TouchableOpacity
            style={[styles.btn, styles.btnContinue]}
            onPress={() => navigation.navigate(resumeScreen)}
          >
            <Text style={styles.btnLabel}>🌙 繼續第 {currentNight} {resumeScreen === 'Day' ? '天' : '晚'}</Text>
            <Text style={styles.btnSub}>延續上一局</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.btn, styles.btnHistory]}
          onPress={() => navigation.navigate('HistoryList')}
        >
          <Text style={styles.btnLabel}>歷史對局</Text>
          <Text style={styles.btnSub}>查看已儲存的對局</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.tip}>設定角色 → 調整夜晚順序 → 逐步引導行動 → 公布結果</Text>
      <Text style={styles.version}>{APP_VERSION_DISPLAY}</Text>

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
        visible={pendingMode !== null}
        title="進行中的對局尚未結束"
        message="要先把這一局存進歷史對局嗎？未完成的對局不會記勝負。"
        confirmLabel="儲存並開始"
        secondaryLabel="直接開始"
        onCancel={() => setPendingMode(null)}
        onSecondary={() => { if (pendingMode) begin(pendingMode); }}
        onConfirm={() => {
          const mode = pendingMode;
          if (!mode) return;
          void archiveCurrentGame({ outcome: 'abandoned' }).then(() => begin(mode));
        }}
      />
    </View>
  );
}

const DUAL_ICON_SIZE = 36;
const diagonalLen = Math.sqrt(2) * DUAL_ICON_SIZE;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  wolf: { fontSize: 80, marginBottom: 16 },
  title: { fontSize: 26, fontWeight: 'bold', color: Colors.text, marginBottom: 8 },
  subtitle: { fontSize: 15, color: Colors.textDim, marginBottom: 48 },

  buttons: { width: '100%', gap: 14 },

  btn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  btnDual: { backgroundColor: Colors.accent },
  btnContinue: { backgroundColor: Colors.surfaceLight },
  btnHistory: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
  },

  btnLabel: { color: Colors.text, fontSize: 17, fontWeight: 'bold' },
  btnSub: { color: Colors.text, fontSize: 12, opacity: 0.7, marginTop: 2 },

  // 雙身分示意圖示
  dualIcon: {
    width: DUAL_ICON_SIZE,
    height: DUAL_ICON_SIZE,
  },
  dualIconInner: {
    width: DUAL_ICON_SIZE,
    height: DUAL_ICON_SIZE,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.text,
    overflow: 'hidden',
  },
  dualDiagonal: {
    position: 'absolute',
    width: diagonalLen,
    height: 1.5,
    backgroundColor: Colors.text,
    top: DUAL_ICON_SIZE / 2 - 0.75,
    left: (DUAL_ICON_SIZE - diagonalLen) / 2,
    transform: [{ rotate: '-45deg' }],
  },
  dualIconTop: {
    position: 'absolute',
    top: 2,
    left: 3,
    fontSize: 9,
    color: Colors.text,
    fontWeight: 'bold',
  },
  dualIconBottom: {
    position: 'absolute',
    bottom: 2,
    right: 3,
    fontSize: 9,
    color: Colors.text,
    fontWeight: 'bold',
    opacity: 0.6,
  },

  tip: {
    color: Colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 48,
    lineHeight: 20,
  },
  version: {
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 16,
    opacity: 0.8,
  },
});
