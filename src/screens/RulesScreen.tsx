import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Colors } from '../theme/colors';
import { ROLE_CATEGORY_LABELS, ROLES, RoleDefinition, isRoleAvailableInMode } from '../data/roles';
import RoleInfoModal from '../components/RoleInfoModal';
import { getRoleRuleGroups } from '../utils/roleInfoNotes';
import { DEFAULT_RULE_OPTIONS, useGameStore } from '../store/gameStore';

type Filter = 'all' | 'wolf' | 'god' | 'villager' | 'other';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'wolf', label: '狼人' },
  { key: 'god', label: '神職' },
  { key: 'villager', label: '平民' },
  { key: 'other', label: '其他' },
];

const CATALOG = ROLES.filter(role => !role.hiddenFromSetup);

function matchesFilter(role: RoleDefinition, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'wolf') return role.sideCategory === 'wolf' || role.team === 'wolf';
  if (filter === 'god') return role.sideCategory === 'god';
  if (filter === 'villager') return role.sideCategory === 'villager';
  return role.sideCategory === 'conditional' || role.team === 'neutral' || role.isExtraOption;
}

export default function RulesScreen() {
  const { gameMode, ruleOptions, singleWinRule } = useGameStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [infoRoleId, setInfoRoleId] = useState<string | null>(null);

  const roles = useMemo(() => {
    const needle = query.trim();
    return CATALOG.filter(role => {
      if (!matchesFilter(role, filter)) return false;
      if (!needle) return true;
      return role.name.includes(needle) || role.description.includes(needle);
    }).sort((a, b) => {
      if (!needle) return 0;
      const aName = a.name.includes(needle) ? 0 : 1;
      const bName = b.name.includes(needle) ? 0 : 1;
      return aName - bName;
    });
  }, [filter, query]);

  const infoRole = infoRoleId ? ROLES.find(role => role.id === infoRoleId) ?? null : null;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>規則</Text>
        <Text style={styles.subtitle}>搜尋角色與規則說明。點卡片可看完整技能與可調選項。</Text>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="搜尋角色或規則"
          placeholderTextColor={Colors.textMuted}
          style={styles.search}
        />

        <View style={styles.filterRow}>
          {FILTERS.map(item => (
            <TouchableOpacity
              key={item.key}
              style={[styles.filterChip, filter === item.key && styles.filterChipActive]}
              onPress={() => setFilter(item.key)}
              activeOpacity={0.82}
            >
              <Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.count}>{roles.length} 個角色</Text>

        {roles.map(role => (
          <TouchableOpacity
            key={role.id}
            style={styles.card}
            onPress={() => setInfoRoleId(role.id)}
            activeOpacity={0.82}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{role.name}</Text>
              <Text style={styles.cardMeta}>{ROLE_CATEGORY_LABELS[role.sideCategory]}</Text>
            </View>
            <Text style={styles.cardBody} numberOfLines={3}>{role.description}</Text>
            {!isRoleAvailableInMode(role.id, 'dual') && (
              <Text style={styles.limit}>單身分限定</Text>
            )}
          </TouchableOpacity>
        ))}

        {roles.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>找不到符合的角色</Text>
            <Text style={styles.emptyText}>換個關鍵字，或改選其他分類。</Text>
          </View>
        )}
      </ScrollView>

      <RoleInfoModal
        role={infoRole}
        visible={infoRole !== null}
        ruleGroups={infoRole ? getRoleRuleGroups(infoRole.id, ruleOptions ?? DEFAULT_RULE_OPTIONS, gameMode, singleWinRule) : []}
        onClose={() => setInfoRoleId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 28, gap: 10 },
  title: { color: Colors.text, fontSize: 32, fontWeight: '800' },
  subtitle: { color: Colors.textDim, fontSize: 14, lineHeight: 20 },
  search: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    color: Colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterChip: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
  },
  filterChipActive: { backgroundColor: Colors.selectedCard, borderColor: Colors.shell },
  filterText: { color: Colors.textDim, fontSize: 13, fontWeight: '700' },
  filterTextActive: { color: Colors.text },
  count: { color: Colors.textMuted, fontSize: 12 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    padding: 14,
    gap: 6,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  cardTitle: { color: Colors.text, fontSize: 16, fontWeight: '800', flex: 1 },
  cardMeta: { color: Colors.shell, fontSize: 12, fontWeight: '700' },
  cardBody: { color: Colors.textDim, fontSize: 13, lineHeight: 19 },
  limit: { color: Colors.warning, fontSize: 12, fontWeight: '700' },
  empty: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    gap: 6,
  },
  emptyTitle: { color: Colors.text, fontSize: 15, fontWeight: '800' },
  emptyText: { color: Colors.textDim, fontSize: 13 },
});
