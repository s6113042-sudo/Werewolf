import { StyleSheet } from 'react-native';
import { Colors } from './colors';

export const nightStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  progressBar: { height: 3, backgroundColor: Colors.surfaceLight },
  progressFill: { height: '100%', backgroundColor: Colors.primary },
  activeWinCard: {
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 2,
    padding: 12,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    gap: 4,
  },
  activeWinTitle: { fontSize: 18, fontWeight: 'bold' },
  activeWinReason: { color: Colors.textDim, fontSize: 12, textAlign: 'center' },

  topHalf: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },
  roleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  roleEmoji: { fontSize: 26 },
  roleName: { color: Colors.text, fontSize: 15, fontWeight: 'bold' },
  modeLabel: { color: Colors.primary, fontSize: 11, marginTop: 1 },
  stepBadge: { color: Colors.textDim, fontSize: 12 },
  toolColumn: { alignItems: 'flex-end', gap: 4 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  playerBtn: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  playerNum: { fontSize: 17, fontWeight: 'bold' },
  playerTag: { fontSize: 9, fontWeight: 'bold', marginTop: 1 },
  deadBtn: { opacity: 0.35 },

  bottomHalf: {
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceLight,
    backgroundColor: Colors.surface,
    padding: 12,
    paddingBottom: 20,
    gap: 8,
  },

  witchInfo: { alignItems: 'center', paddingVertical: 4 },
  witchInfoText: { color: Colors.textDim, fontSize: 13 },

  actionRow: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 2,
    backgroundColor: Colors.surfaceLight,
    gap: 3,
  },
  actionBtnText: { fontWeight: 'bold', fontSize: 13, textAlign: 'center' },
  actionSubText: { color: Colors.textDim, fontSize: 11 },

  resultBtn: {
    flex: 1, borderRadius: 10, paddingVertical: 11,
    alignItems: 'center', borderWidth: 2, borderColor: Colors.surfaceLight, backgroundColor: Colors.surfaceLight,
  },
  resultBtnText: { color: Colors.text, fontWeight: 'bold', fontSize: 13 },

  checkResultCard: {
    borderRadius: 10, borderWidth: 2, padding: 10, alignItems: 'center',
  },
  checkResultText: { fontWeight: 'bold', fontSize: 14 },

  noActionText: { color: Colors.textDim, textAlign: 'center', fontSize: 13, paddingVertical: 8 },

  infoCard: {
    borderRadius: 10, borderWidth: 2, padding: 12, alignItems: 'center', gap: 4,
  },
  infoCardTitle: { fontWeight: 'bold', fontSize: 15 },
  infoCardBody: { color: Colors.textDim, fontSize: 13 },

  thiefRoleBtn: {
    borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10,
    borderWidth: 2, backgroundColor: Colors.surfaceLight,
  },
  thiefRoleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  thiefRoleBtnText: { fontSize: 12, fontWeight: 'bold' },

  nextBtn: { backgroundColor: Colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  nextBtnDisabled: { backgroundColor: Colors.textMuted, opacity: 0.6 },
  nextBtnText: { color: Colors.text, fontSize: 15, fontWeight: 'bold' },

  doneContainer: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center', padding: 32 },
  doneEmoji: { fontSize: 72, marginBottom: 16 },
  doneTitle: { fontSize: 24, fontWeight: 'bold', color: Colors.text, marginBottom: 40 },
  winCard: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
    alignItems: 'center',
    gap: 6,
  },
  winTitle: { fontSize: 22, fontWeight: 'bold' },
  winReason: { color: Colors.textDim, fontSize: 13, textAlign: 'center' },
  doneBtn: { backgroundColor: Colors.primary, borderRadius: 13, paddingVertical: 16, alignItems: 'center', width: '100%' },
  doneBtnText: { color: Colors.text, fontSize: 16, fontWeight: 'bold' },
});

