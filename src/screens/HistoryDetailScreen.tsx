import React, { useCallback, useState } from 'react';
import { Modal, Platform, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import ConfirmModal from '../components/ConfirmModal';
import {
  GameHistoryRecord,
  deleteGameHistoryRecord,
  formatGameHistoryRecord,
  formatRoleId,
  formatRuleOptionsSummary,
  formatSavedAt,
  loadGameHistory,
  modeText,
  sheriffRuleText,
  winnerText,
} from '../store/gameHistory';
import { Colors } from '../theme/colors';

type Nav = NativeStackNavigationProp<RootStackParamList, 'HistoryDetail'>;
type Route = RouteProp<RootStackParamList, 'HistoryDetail'>;

function isShareCancel(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'name' in error && (error as { name: string }).name === 'AbortError';
}

export default function HistoryDetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const [record, setRecord] = useState<GameHistoryRecord | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareText, setShareText] = useState<string | null>(null);

  const reload = useCallback(() => {
    let active = true;
    loadGameHistory().then(records => {
      if (!active) return;
      setRecord(records.find(item => item.id === route.params.id) ?? null);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [route.params.id]);

  useFocusEffect(reload);

  const shareRecord = async () => {
    if (!record) return;
    const message = formatGameHistoryRecord(record);
    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(message);
          setShareText('已複製對局紀錄，可貼到其他地方分享。');
          return;
        }
      } catch {
        // 瀏覽器拒絕剪貼簿時改顯示文字。
      }
      setShareText(message);
      return;
    }
    try {
      await Share.share({ message, title: '狼人殺對局紀錄' });
    } catch (error) {
      if (isShareCancel(error)) return;
    }
  };

  if (!loaded) {
    return (
      <View style={styles.container}>
        <Text style={styles.empty}>讀取中…</Text>
      </View>
    );
  }

  if (!record) {
    return (
      <View style={styles.container}>
        <Text style={styles.empty}>找不到這筆對局</Text>
      </View>
    );
  }

  const tone = record.winner === 'wolf'
    ? Colors.wolf
    : record.winner === 'village'
      ? Colors.village
      : Colors.neutral;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.hero, { borderColor: tone }]}>
          <Text style={[styles.heroResult, { color: tone }]}>
            {record.outcome === 'abandoned' ? '未完成' : winnerText(record.winner)}
          </Text>
          <Text style={styles.heroReason}>{record.winReason || (record.outcome === 'abandoned' ? '主持人中途儲存' : '無原因')}</Text>
          <Text style={styles.heroDate}>{formatSavedAt(record.savedAt)}</Text>
        </View>

        <View style={styles.card}>
          <Meta label="模式" value={modeText(record.mode)} />
          <Meta label="配置" value={record.configName || '未命名'} />
          <Meta label="人數" value={`${record.playerCount} 人`} />
          <Meta label="警徽" value={sheriffRuleText(record.sheriffExplosionRule)} />
          {(() => {
            const summary = formatRuleOptionsSummary(record.ruleOptions, record.seats);
            return summary ? <Meta label="規則選項" value={summary} /> : null;
          })()}
          <Meta label="夜晚數" value={`${record.nightCount} 晚`} />
        </View>

        <Text style={styles.section}>座位身分</Text>
        <View style={styles.card}>
          {record.seats.length === 0 && <Text style={styles.dim}>沒有座位資料</Text>}
          {record.seats.map(seat => (
            <Text key={seat.player} style={styles.line}>
              {record.mode === 'dual'
                ? `${seat.player}號　上：${formatRoleId(seat.upperRoleId)}　下：${formatRoleId(seat.lowerRoleId)}`
                : `${seat.player}號　${formatRoleId(seat.roleId)}`}
            </Text>
          ))}
        </View>

        <Text style={styles.section}>死亡紀錄</Text>
        <View style={styles.card}>
          {record.deathRecords.length === 0 && <Text style={styles.dim}>沒有死亡紀錄</Text>}
          {record.deathRecords.map((death, index) => (
            <Text key={`${death.night}-${death.timing}-${death.player}-${index}`} style={styles.line}>
              {`第${death.night}${death.timing === 'night' ? '晚' : '天'}　${death.player}號　${death.cause}`}
            </Text>
          ))}
        </View>

        <Text style={styles.section}>完整日誌</Text>
        <View style={styles.card}>
          {record.gameLog.length === 0 && <Text style={styles.dim}>沒有日誌</Text>}
          {record.gameLog.map(entry => (
            <Text key={entry.id} style={styles.logLine}>
              <Text style={styles.logPhase}>{`第${entry.night}晚 ${entry.phase}`}</Text>
              {`\n${entry.text}`}
            </Text>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.shareButton} onPress={() => { void shareRecord(); }} activeOpacity={0.82}>
          <Text style={styles.shareText}>分享文字</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.deleteButton} onPress={() => setConfirmDelete(true)} activeOpacity={0.82}>
          <Text style={styles.deleteText}>刪除這筆</Text>
        </TouchableOpacity>
      </View>

      <ConfirmModal
        visible={confirmDelete}
        title="刪除這筆對局？"
        message="刪除後無法復原。"
        confirmLabel="刪除"
        confirmTone="danger"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteGameHistoryRecord(record.id).then(() => navigation.goBack());
        }}
      />

      <Modal visible={shareText !== null} transparent animationType="fade" onRequestClose={() => setShareText(null)}>
        <View style={styles.shareBackdrop}>
          <View style={styles.sharePanel}>
            <Text style={styles.shareTitle}>分享對局紀錄</Text>
            <Text style={styles.shareHint}>
              {shareText?.startsWith('已複製')
                ? '已放到剪貼簿，也可以再選取下面的文字。'
                : '這個環境沒有系統分享功能，可以選取下面的文字複製。'}
            </Text>
            <ScrollView style={styles.shareScroll}>
              <Text selectable style={styles.shareBody}>{shareText}</Text>
            </ScrollView>
            <TouchableOpacity style={styles.shareButton} onPress={() => setShareText(null)} activeOpacity={0.82}>
              <Text style={styles.shareText}>關閉</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 10, paddingBottom: 24 },
  empty: { color: Colors.textDim, textAlign: 'center', marginTop: 48, fontSize: 15 },
  hero: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    gap: 6,
    alignItems: 'center',
  },
  heroResult: { fontSize: 22, fontWeight: 'bold' },
  heroReason: { color: Colors.text, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  heroDate: { color: Colors.textDim, fontSize: 12 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    padding: 12,
    gap: 8,
  },
  section: { color: Colors.text, fontSize: 16, fontWeight: 'bold', marginTop: 6 },
  line: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  dim: { color: Colors.textDim, fontSize: 13 },
  logLine: { color: Colors.text, fontSize: 13, lineHeight: 19 },
  logPhase: { color: Colors.primary, fontSize: 12, fontWeight: 'bold' },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  metaLabel: { color: Colors.textDim, fontSize: 13 },
  metaValue: { color: Colors.text, fontSize: 14, fontWeight: 'bold', flexShrink: 1, textAlign: 'right' },
  footer: {
    padding: 16,
    paddingBottom: 28,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceLight,
    backgroundColor: Colors.background,
  },
  shareButton: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  shareText: { color: Colors.text, fontSize: 16, fontWeight: 'bold' },
  deleteButton: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.danger,
    paddingVertical: 12,
    alignItems: 'center',
  },
  deleteText: { color: Colors.danger, fontSize: 15, fontWeight: 'bold' },
  shareBackdrop: {
    flex: 1,
    backgroundColor: '#00000099',
    justifyContent: 'center',
    padding: 18,
  },
  sharePanel: {
    maxHeight: '80%',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    padding: 14,
    gap: 10,
  },
  shareTitle: { color: Colors.text, fontSize: 16, fontWeight: 'bold' },
  shareHint: { color: Colors.textDim, fontSize: 12, lineHeight: 18 },
  shareScroll: { maxHeight: 360 },
  shareBody: { color: Colors.text, fontSize: 13, lineHeight: 20 },
});
