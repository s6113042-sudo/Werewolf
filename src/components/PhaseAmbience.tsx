import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../theme/colors';

interface Props {
  phase: 'night' | 'day';
}

// 純裝飾：絕對定位、不攔截點擊、不影響其他元件排版
export default function PhaseAmbience({ phase }: Props) {
  if (phase === 'night') {
    return (
      <View pointerEvents="none" style={styles.fill}>
        <View style={styles.nightTint} />
        <View style={styles.moonHalo} />
        <View style={styles.moon} />
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={styles.fill}>
      {[90, 130, 170, 210].map(h => (
        <View key={h} style={[styles.dayBand, { height: h }]} />
      ))}
      <View style={styles.sunHalo} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  nightTint: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: Colors.nightBackground },
  moonHalo: {
    position: 'absolute',
    top: -90,
    right: -70,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: Colors.moonGlow,
    opacity: 0.07,
    boxShadow: `0 0 90px 60px ${Colors.moonGlow}`,
  },
  moon: {
    position: 'absolute',
    top: -30,
    right: -10,
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: Colors.moonGlow,
    opacity: 0.1,
  },
  dayBand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.dayTop,
    opacity: 0.2,
  },
  sunHalo: {
    position: 'absolute',
    top: -110,
    right: -80,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: Colors.sunGlow,
    opacity: 0.08,
    boxShadow: `0 0 100px 60px ${Colors.sunGlow}`,
  },
});
