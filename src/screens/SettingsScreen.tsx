import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MainTabParamList, RootStackParamList } from '../../App';
import { Colors } from '../theme/colors';
import {
  DEFAULT_RULE_OPTIONS,
  GameConfigSnapshot,
  GameMode,
  useGameStore,
} from '../store/gameStore';
import { APP_VERSION_DISPLAY } from '../version';
import { ROLES } from '../data/roles';

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Settings'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const summarizeRoles = (config: GameConfigSnapshot) =>
  config.selectedRoles
    .map(entry => `${ROLES.find(role => role.id === entry.roleId)?.name ?? entry.roleId}×${entry.count}`)
    .join('、');

export default function SettingsScreen() {
  const navigation = useNavigation<Nav>();
  const {
    gameMode,
    startNewGame,
    applyConfig,
    lastConfigs,
    savedConfigs,
    deleteSavedConfig,
    ruleOptions,
    setRuleOption,
    singleWinRule,
    setSingleWinRule,
    nightOrder,
    winResult,
  } = useGameStore();
  const gameInProgress = nightOrder.length > 0 && winResult === null;

  const openConfig = (mode: GameMode, config?: GameConfigSnapshot) => {
    if (gameInProgress) return;
    startNewGame(mode);
    if (config) applyConfig(config);
    navigation.navigate(config ? 'Setup' : 'Config');
  };

  const renderSaved = (mode: GameMode) => {
    const list = savedConfigs[mode] ?? [];
    if (list.length === 0) {
      return <Text style={styles.emptyText}>尚無{mode === 'dual' ? '雙身分' : '單身分'}儲存配置。可在角色設定頁儲存。</Text>;
    }
    return list.map((config, index) => (
      <View key={`${mode}-${index}-${config.name}`} style={styles.card}>
        <TouchableOpacity onPress={() => openConfig(mode, config)} activeOpacity={0.82}>
          <Text style={styles.cardTitle}>{config.name}</Text>
          <Text style={styles.cardMeta}>{config.playerCount} 人 · {summarizeRoles(config)}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => deleteSavedConfig(mode, index)} activeOpacity={0.82}>
          <Text style={styles.deleteText}>刪除</Text>
        </TouchableOpacity>
      </View>
    ));
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>設定</Text>
        <Text style={styles.subtitle}>模式、規則偏好與儲存配置都留在這台裝置。</Text>

        <Text style={styles.sectionTitle}>模式</Text>
        <View style={styles.segment}>
          {([
            ['single', '單身分'],
            ['dual', '雙身分'],
          ] as const).map(([value, label]) => (
            <TouchableOpacity
              key={value}
              style={[styles.segmentBtn, gameMode === value && styles.segmentBtnActive]}
              onPress={() => {
                if (gameInProgress) return;
                startNewGame(value);
              }}
              activeOpacity={0.82}
            >
              <Text style={[styles.segmentText, gameMode === value && styles.segmentTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.hint}>
          {gameInProgress
            ? '目前有進行中的對局，請先返回對局或從遊玩頁開新局後再切換模式。'
            : '切換模式會套用該模式的預設配置，之後可再從遊玩頁選板子。'}
        </Text>

        {gameMode === 'single' && (
          <>
            <Text style={styles.sectionTitle}>勝利條件</Text>
            <View style={styles.segment}>
              {([
                ['edge', '屠邊'],
                ['city', '屠城'],
              ] as const).map(([value, label]) => (
                <TouchableOpacity
                  key={value}
                  style={[styles.segmentBtn, singleWinRule === value && styles.segmentBtnActive]}
                  onPress={() => setSingleWinRule(value)}
                  activeOpacity={0.82}
                >
                  <Text style={[styles.segmentText, singleWinRule === value && styles.segmentTextActive]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        <Text style={styles.sectionTitle}>規則偏好</Text>
        <RuleToggle
          label="白痴翻牌後保留投票權"
          value={ruleOptions.idiotFlippedCanVote}
          defaultValue={DEFAULT_RULE_OPTIONS.idiotFlippedCanVote}
          onChange={value => setRuleOption('idiotFlippedCanVote', value)}
        />
        <RuleToggle
          label="屠邊時翻牌白痴仍算神職"
          value={ruleOptions.idiotFlippedCountsAsGod}
          defaultValue={DEFAULT_RULE_OPTIONS.idiotFlippedCountsAsGod}
          onChange={value => setRuleOption('idiotFlippedCountsAsGod', value)}
        />
        <RuleChoice
          label="石像鬼"
          value={ruleOptions.gargoyleMode}
          options={[
            ['official', '官方查驗'],
            ['ambush', '偷襲'],
          ]}
          onChange={value => setRuleOption('gargoyleMode', value)}
        />
        <RuleChoice
          label="血月使徒"
          value={ruleOptions.bloodMoonMode}
          options={[
            ['day_explode', '白天自爆'],
            ['night_delay', '夜晚延後公布'],
          ]}
          onChange={value => setRuleOption('bloodMoonMode', value)}
        />
        <RuleToggle
          label="獵魔人第二晚起才能狩獵"
          value={ruleOptions.witchHunterFromNight2}
          defaultValue={DEFAULT_RULE_OPTIONS.witchHunterFromNight2}
          onChange={value => setRuleOption('witchHunterFromNight2', value)}
        />
        <RuleToggle
          label="大灰狼可以自爆"
          value={ruleOptions.bigGrayWolfCanSelfDestruct}
          defaultValue={DEFAULT_RULE_OPTIONS.bigGrayWolfCanSelfDestruct}
          onChange={value => setRuleOption('bigGrayWolfCanSelfDestruct', value)}
        />
        <RuleToggle
          label="因攝夢死亡不能發動技能"
          value={ruleOptions.dreamwalkerDeathSealsSkills}
          defaultValue={DEFAULT_RULE_OPTIONS.dreamwalkerDeathSealsSkills}
          onChange={value => setRuleOption('dreamwalkerDeathSealsSkills', value)}
        />
        <RuleToggle
          label="每個號碼整局只能被魔術師換一次"
          value={ruleOptions.magicianSwapOncePerPlayer}
          defaultValue={DEFAULT_RULE_OPTIONS.magicianSwapOncePerPlayer}
          onChange={value => setRuleOption('magicianSwapOncePerPlayer', value)}
        />
        <RuleChoice
          label="機械狼學守衛後的毒藥"
          value={ruleOptions.mechWolfGuardPoisonMode}
          options={[
            ['block', '擋下'],
            ['reflect', '反彈'],
          ]}
          onChange={value => setRuleOption('mechWolfGuardPoisonMode', value)}
        />

        <Text style={styles.sectionTitle}>上一輪配置</Text>
        {(['single', 'dual'] as const).map(mode => {
          const last = lastConfigs[mode];
          return (
            <TouchableOpacity
              key={mode}
              style={styles.card}
              onPress={() => last && openConfig(mode, last)}
              activeOpacity={0.82}
              disabled={!last}
            >
              <Text style={styles.cardTitle}>{mode === 'dual' ? '雙身分上一輪' : '單身分上一輪'}</Text>
              <Text style={styles.cardMeta}>{last ? `${last.name} · ${last.playerCount} 人` : '開始一局後會自動記錄'}</Text>
            </TouchableOpacity>
          );
        })}

        <Text style={styles.sectionTitle}>儲存配置</Text>
        {renderSaved('single')}
        {renderSaved('dual')}

        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => {
            if (gameInProgress) return;
            navigation.navigate('Config');
          }}
          activeOpacity={0.85}
        >
          <Text style={styles.secondaryBtnText}>前往選擇配置</Text>
        </TouchableOpacity>

        <Text style={styles.footer}>本機儲存 · 無須登入 · {APP_VERSION_DISPLAY}</Text>
      </ScrollView>
    </View>
  );
}

function RuleToggle({
  label, value, defaultValue, onChange,
}: {
  label: string;
  value: boolean;
  defaultValue: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.ruleCard}>
      <Text style={styles.ruleLabel}>{label}{value === defaultValue ? '（預設）' : ''}</Text>
      <View style={styles.segment}>
        {([
          [true, '開'],
          [false, '關'],
        ] as const).map(([next, text]) => (
          <TouchableOpacity
            key={text}
            style={[styles.segmentBtn, value === next && styles.segmentBtnActive]}
            onPress={() => onChange(next)}
            activeOpacity={0.82}
          >
            <Text style={[styles.segmentText, value === next && styles.segmentTextActive]}>{text}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function RuleChoice<T extends string>({
  label, value, options, onChange,
}: {
  label: string;
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.ruleCard}>
      <Text style={styles.ruleLabel}>{label}</Text>
      <View style={styles.segment}>
        {options.map(([next, text]) => (
          <TouchableOpacity
            key={next}
            style={[styles.segmentBtn, value === next && styles.segmentBtnActive]}
            onPress={() => onChange(next)}
            activeOpacity={0.82}
          >
            <Text style={[styles.segmentText, value === next && styles.segmentTextActive]}>{text}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 28, gap: 10 },
  title: { color: Colors.text, fontSize: 32, fontWeight: '800' },
  subtitle: { color: Colors.textDim, fontSize: 14, lineHeight: 20 },
  sectionTitle: { color: Colors.text, fontSize: 15, fontWeight: '800', marginTop: 8 },
  hint: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 },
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
  segmentText: { color: Colors.textDim, fontSize: 14, fontWeight: '700' },
  segmentTextActive: { color: Colors.text },
  ruleCard: { gap: 8 },
  ruleLabel: { color: Colors.textDim, fontSize: 13 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    padding: 14,
    gap: 6,
  },
  cardTitle: { color: Colors.text, fontSize: 15, fontWeight: '800' },
  cardMeta: { color: Colors.textDim, fontSize: 12, lineHeight: 18 },
  deleteText: { color: Colors.danger, fontSize: 13, fontWeight: '700' },
  emptyText: { color: Colors.textMuted, fontSize: 13, lineHeight: 18 },
  secondaryBtn: {
    marginTop: 6,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
  },
  secondaryBtnText: { color: Colors.text, fontSize: 15, fontWeight: '800' },
  footer: { color: Colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 8 },
});
