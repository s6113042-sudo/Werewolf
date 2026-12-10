import React from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { Colors } from '../theme/colors';

export default function NightPage({ progress, header, players, banner, children, footer, overlay }: {
  progress: number; header: React.ReactNode; players: React.ReactNode;
  overlay?: React.ReactNode; banner?: React.ReactNode; children: React.ReactNode; footer: React.ReactNode;
}) {
  return <View style={styles.container}>
    <View style={styles.progressBar}><View style={[styles.progressFill, { width: `${progress}%` }]} /></View>
    {banner}
    <View style={styles.topHalf}>{header}<ScrollView testID="night-player-grid" contentContainerStyle={styles.players}>{players}</ScrollView></View>
    <View style={styles.actions}>
      <ScrollView style={styles.actionScroll} contentContainerStyle={styles.bottomHalf}>{children}</ScrollView>
      <View style={styles.footer}>{footer}</View>
    </View>
    {overlay}
  </View>;
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  progressBar: { height: 3, backgroundColor: Colors.surfaceLight }, progressFill: { height: '100%', backgroundColor: Colors.primary },
  topHalf: { flex: 1, paddingHorizontal: 16, paddingTop: 8 }, players: { paddingBottom: 8 },
  actions: { flexShrink: 1, maxHeight: '46%', borderTopWidth: 1, borderTopColor: Colors.surfaceLight, backgroundColor: Colors.surface },
  actionScroll: { flexGrow: 0, flexShrink: 1 }, bottomHalf: { padding: 12, paddingBottom: 8, gap: 8 },
  footer: { paddingHorizontal: 12, paddingBottom: 20, flexShrink: 0 },
});
