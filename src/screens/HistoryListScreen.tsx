import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import ConfirmModal from '../components/ConfirmModal';
import {
  GameHistoryRecord,
  MAX_GAME_HISTORY_RECORDS,
  clearGameHistory,
  deleteGameHistoryRecord,
  formatSavedAt,
  loadGameHistory,
  modeText,
  sheriffRuleText,
  winnerText,
} from '../store/gameHistory';
import { Colors } from '../theme/colors';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function HistoryListScreen() {
  const navigation = useNavigation<Nav>();
  const [records, setRecords] = useState<GameHistoryRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const reload = useCallback(() => {
    let active = true;
    loadGameHistory().then(next => {
      if (!active) return;
      setRecords(next);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(reload);

  const pending = records.find(record => record.id === pendingDeleteId) ?? null;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>紀錄</Text>
        <Text style={styles.subtitle}>
          分出勝負會自動儲存。紀錄只留在這台裝置，開新局不會刪除。最多保留最近 {MAX_GAME_HISTORY_RECORDS} 筆。
        </Text>

        {loaded && records.length === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>尚無歷史對局</Text>
            <Text style={styles.emptyText}>結束一局，或在夜晚／白天按 ⌂ 選擇儲存後，紀錄會出現在這裡。</Text>
          </View>
        )}

        {records.map(record => {
          const tone = record.winner === 'wolf'
            ? Colors.wolf
            : record.winner === 'village'
              ? Colors.village
              : Colors.neutral;
          const result = record.outcome === 'abandoned' ? '未完成' : winnerText(record.winner);
          return (
            <View key={record.id} style={styles.card}>
              <TouchableOpacity
                style={styles.cardBody}
                onPress={() => navigation.navigate('HistoryDetail', { id: record.id })}
                activeOpacity={0.8}
              >
                <View style={styles.cardHeader}>
                  <Text style={styles.date}>{formatSavedAt(record.savedAt)}</Text>
                  <Text style={[styles.result, { color: tone }]}>{result}</Text>
                </View>
                <Text style={styles.name}>{record.configName || '未命名配置'}</Text>
                <Text style={styles.meta}>
                  {modeText(record.mode)} · {record.playerCount} 人 · {record.nightCount} 晚 · {sheriffRuleText(record.sheriffExplosionRule)}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => setPendingDeleteId(record.id)}
                activeOpacity={0.8}
              >
                <Text style={styles.deleteText}>刪除</Text>
              </TouchableOpacity>
            </View>
          );
        })}

        {records.length > 0 && (
          <TouchableOpacity style={styles.clearButton} onPress={() => setConfirmClear(true)} activeOpacity={0.82}>
            <Text style={styles.clearText}>清除全部</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <ConfirmModal
        visible={pending !== null}
        title="刪除這筆對局？"
        message={pending ? `${formatSavedAt(pending.savedAt)}　${pending.configName || '未命名配置'}\n刪除後無法復原。` : ''}
        confirmLabel="刪除"
        confirmTone="danger"
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => {
          const id = pendingDeleteId;
          setPendingDeleteId(null);
          if (!id) return;
          void deleteGameHistoryRecord(id).then(setRecords);
        }}
      />
      <ConfirmModal
        visible={confirmClear}
        title="清除全部歷史對局？"
        message="會刪掉這台裝置上的全部歷史對局，無法復原。進行中的這一局不受影響。"
        confirmLabel="清除全部"
        confirmTone="danger"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          void clearGameHistory().then(setRecords);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 18, gap: 12 },
  title: { color: Colors.text, fontSize: 32, fontWeight: '800' },
  subtitle: { color: Colors.textDim, fontSize: 13, lineHeight: 20 },
  emptyCard: {
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    backgroundColor: Colors.surface,
    borderRadius: 10,
    padding: 14,
    gap: 6,
  },
  emptyTitle: { color: Colors.textDim, fontSize: 15, fontWeight: 'bold' },
  emptyText: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 },
  card: {
    position: 'relative',
    borderWidth: 1.5,
    borderColor: Colors.surfaceLight,
    backgroundColor: Colors.surface,
    borderRadius: 10,
    overflow: 'hidden',
  },
  cardBody: { padding: 14, paddingRight: 64, gap: 6 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  date: { color: Colors.textDim, fontSize: 12 },
  result: { fontSize: 14, fontWeight: 'bold' },
  name: { color: Colors.text, fontSize: 16, fontWeight: 'bold' },
  meta: { color: Colors.textDim, fontSize: 12 },
  deleteButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    minWidth: 48,
    height: 34,
    borderWidth: 1,
    borderColor: Colors.danger,
    borderRadius: 6,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { color: Colors.danger, fontSize: 12, fontWeight: 'bold' },
  clearButton: {
    marginTop: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.danger,
    paddingVertical: 12,
    alignItems: 'center',
  },
  clearText: { color: Colors.danger, fontSize: 14, fontWeight: 'bold' },
});
