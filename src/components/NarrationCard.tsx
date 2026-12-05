import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../theme/colors';
import { NarrationStage, STAGE_LABELS, STAGE_ORDER } from '../utils/nightNarration';

interface Props {
  stage: NarrationStage;
  lines: string[];
  onAdvance: () => void;
}

const ADVANCE_LABEL: Record<NarrationStage, string | null> = {
  wake: '開始行動 →',
  action: '行動完成，請閉眼 →',
  close: null,
};

export default function NarrationCard({ stage, lines, onAdvance }: Props) {
  const advanceLabel = ADVANCE_LABEL[stage];
  return (
    <View style={styles.card}>
      <View style={styles.stageRow}>
        <Text style={styles.heading}>🎙️ 上帝台詞</Text>
        <View style={styles.chips}>
          {STAGE_ORDER.map(s => (
            <Text key={s} style={[styles.chip, s === stage && styles.chipActive]}>
              {STAGE_LABELS[s]}
            </Text>
          ))}
        </View>
      </View>
      <View>
        {lines.map((line, i) => (
          <Text key={`${stage}-${i}`} style={styles.line}>{line}</Text>
        ))}
      </View>
      {advanceLabel !== null && (
        <TouchableOpacity style={styles.advanceBtn} onPress={onAdvance}>
          <Text style={styles.advanceText}>{advanceLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.nightSurface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primary + '66',
    padding: 12,
    gap: 8,
  },
  stageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: { color: Colors.textDim, fontSize: 12, fontWeight: 'bold' },
  chips: { flexDirection: 'row', gap: 6 },
  chip: {
    color: Colors.textDim,
    fontSize: 12,
    fontWeight: 'bold',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceLight,
  },
  chipActive: { backgroundColor: Colors.primary, color: Colors.text },
  line: { color: Colors.text, fontSize: 20, lineHeight: 28, fontWeight: '600' },
  advanceBtn: {
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.primary,
    paddingVertical: 9,
    alignItems: 'center',
  },
  advanceText: { color: Colors.primary, fontSize: 14, fontWeight: 'bold' },
});
