import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../theme/colors';
import { ROLE_CATEGORY_LABELS, RoleDefinition, Team } from '../data/roles';
import { RoleRuleGroup } from '../utils/roleInfoNotes';

const TEAM_LABELS: Record<Team | 'conditional', string> = {
  wolf: '狼人陣營',
  village: '好人陣營',
  conditional: '依對局而定',
  neutral: '中立陣營',
};

const CATEGORY_COLORS = {
  conditional: Colors.textDim,
  wolf: Colors.wolf,
  god: Colors.warning,
  villager: Colors.village,
} as const;

const SINGLE_ONLY_ROLE_IDS = new Set(['spirit_wolf', 'shaman', 'slave_trader', 'mech_wolf', 'fortune_teller', 'mask', 'dancer', 'wolf_elder', 'wolf_younger']);

interface RoleInfoModalProps {
  role: RoleDefinition | null;
  visible: boolean;
  ruleGroups?: RoleRuleGroup[];
  onClose: () => void;
}

export default function RoleInfoModal({
  role,
  visible,
  ruleGroups = [],
  onClose,
}: RoleInfoModalProps) {
  const insets = useSafeAreaInsets();
  const categoryColor = role ? CATEGORY_COLORS[role.sideCategory] : Colors.textDim;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.root} pointerEvents="box-none">
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="關閉角色說明"
        />
        <View
          style={[styles.sheet, { paddingBottom: Math.max(16, insets.bottom + 8) }]}
          accessibilityViewIsModal
        >
          {role && (
            <>
              <View style={styles.handleWrap}>
                <View style={styles.handle} />
              </View>

              <View style={styles.header}>
                <Text style={styles.emoji}>{role.emoji}</Text>
                <View style={styles.headerText}>
                  <Text style={styles.name}>{role.name}</Text>
                  <View style={styles.chips}>
                    <View style={[styles.chip, { borderColor: categoryColor }]}>
                      <Text style={[styles.chipText, { color: categoryColor }]}>
                        {ROLE_CATEGORY_LABELS[role.sideCategory]}
                      </Text>
                    </View>
                    {(role.sideCategory !== 'wolf' || role.team !== 'wolf') && (
                      <View style={[styles.chip, { borderColor: teamChipColor(role.team) }]}>
                        <Text style={[styles.chipText, { color: teamChipColor(role.team) }]}>
                          {TEAM_LABELS[role.team]}
                        </Text>
                      </View>
                    )}
                    {SINGLE_ONLY_ROLE_IDS.has(role.id) && (
                      <View style={styles.limitChip}>
                        <Text style={styles.limitChipText}>單身分限定</Text>
                      </View>
                    )}
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel="關閉"
                  activeOpacity={0.8}
                >
                  <Text style={styles.closeText}>關閉</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.body}
                contentContainerStyle={styles.bodyContent}
                showsVerticalScrollIndicator
                keyboardShouldPersistTaps="handled"
              >
                <Text style={styles.section}>角色規則</Text>
                <Text style={styles.bodyText}>{role.description}</Text>

                {ruleGroups.length > 0 && (
                  <>
                    <Text style={styles.section}>規則版本</Text>
                    {ruleGroups.map(group => (
                      <View key={group.title} style={styles.group}>
                        <Text style={styles.groupTitle}>{group.title}</Text>
                        {group.variants.map(variant => (
                          <View
                            key={variant.id}
                            style={[
                              styles.variant,
                              variant.isSelected && styles.variantSelected,
                            ]}
                          >
                            <View style={styles.variantHead}>
                              <Text
                                style={[
                                  styles.variantLabel,
                                  variant.isSelected && styles.variantLabelSelected,
                                ]}
                              >
                                {variant.label}
                              </Text>
                              {variant.isDefault && (
                                <View style={[
                                  styles.defaultTag,
                                  variant.isSelected && styles.defaultTagOnSelected,
                                ]}>
                                  <Text style={[
                                    styles.defaultTagText,
                                    variant.isSelected && styles.defaultTagTextOnSelected,
                                  ]}>預設</Text>
                                </View>
                              )}
                            </View>
                            <Text
                              style={[
                                styles.variantExplain,
                                variant.isSelected && styles.variantExplainSelected,
                              ]}
                            >
                              {variant.explanation}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ))}
                  </>
                )}
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

function teamChipColor(team: Team | 'conditional'): string {
  if (team === 'wolf') return Colors.wolf;
  if (team === 'village') return Colors.village;
  return Colors.neutral;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#00000099',
  },
  sheet: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 430,
    maxHeight: '82%',
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    borderBottomWidth: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 8,
  },
  handleWrap: { alignItems: 'center', paddingVertical: 4 },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceLight,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceLight,
  },
  emoji: { fontSize: 36, lineHeight: 44, width: 48, textAlign: 'center' },
  headerText: { flex: 1, gap: 6, paddingTop: 2 },
  name: { color: Colors.text, fontSize: 20, fontWeight: 'bold' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  chipText: { fontSize: 12, fontWeight: 'bold' },
  limitChip: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  limitChipText: { color: Colors.textDim, fontSize: 12, fontWeight: 'bold' },
  closeBtn: {
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 2,
  },
  closeText: { color: Colors.textDim, fontSize: 13, fontWeight: 'bold' },
  body: { maxHeight: 440 },
  bodyContent: { gap: 8, paddingTop: 8, paddingBottom: 12 },
  section: { color: Colors.primary, fontSize: 12, fontWeight: 'bold', marginTop: 4 },
  bodyText: { color: Colors.text, fontSize: 14, lineHeight: 22 },
  group: { gap: 8, marginBottom: 4 },
  groupTitle: { color: Colors.textDim, fontSize: 13, fontWeight: 'bold' },
  variant: {
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    backgroundColor: Colors.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  variantSelected: {
    borderColor: Colors.warning,
    backgroundColor: '#2a1c0a',
  },
  variantHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  variantLabel: { color: Colors.text, fontSize: 14, fontWeight: 'bold', flexShrink: 1 },
  variantLabelSelected: { color: Colors.warning },
  variantExplain: { color: Colors.textDim, fontSize: 13, lineHeight: 19 },
  variantExplainSelected: { color: '#ffcc80' },
  defaultTag: {
    borderWidth: 1,
    borderColor: Colors.textMuted,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  defaultTagOnSelected: { borderColor: Colors.warning },
  defaultTagText: { color: Colors.textMuted, fontSize: 10, fontWeight: 'bold' },
  defaultTagTextOnSelected: { color: Colors.warning },
});
