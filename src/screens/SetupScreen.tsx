import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { Colors } from '../theme/colors';
import { ROLES } from '../data/roles';
import { useGameStore } from '../store/gameStore';
import RoleInfoModal from '../components/RoleInfoModal';
import { getRoleRuleGroups } from '../utils/roleInfoNotes';

const WINDOW_HEIGHT = Dimensions.get('window').height;
const DETAIL_BODY_MAX_HEIGHT = Math.max(160, Math.min(280, Math.round(WINDOW_HEIGHT * 0.32)));

type Nav = NativeStackNavigationProp<RootStackParamList, 'Setup'>;
type Tab = 'wolf' | 'special' | 'villager';

const TAB_CONFIG: { key: Tab; label: string; color: string }[] = [
  { key: 'wolf', label: '狼人', color: Colors.wolf },
  { key: 'special', label: '神職', color: Colors.warning },
  { key: 'villager', label: '平民', color: Colors.village },
];

const VILLAGER_IDS = new Set(['villager', 'wild_child']);
const EXTRA_OPTION_IDS = new Set(['golden_baby']);
const SINGLE_ONLY_ROLE_IDS = new Set(['spirit_wolf', 'shaman', 'slave_trader', 'mech_wolf', 'fortune_teller', 'mask', 'dancer', 'wolf_elder', 'wolf_younger']);

const TAB_ROLES: Record<Tab, typeof ROLES> = {
  wolf: ROLES.filter(r => r.team === 'wolf'),
  special: ROLES.filter(r => r.team !== 'wolf' && !VILLAGER_IDS.has(r.id) && !EXTRA_OPTION_IDS.has(r.id)),
  villager: ROLES.filter(r => VILLAGER_IDS.has(r.id)),
};

const clampCount = (value: string, fallback: number) => {
  const parsed = Number(value.replace(/[^\d]/g, ''));
  return Number.isFinite(parsed) ? parsed : fallback;
};

export default function SetupScreen() {
  const navigation = useNavigation<Nav>();
  const {
    gameMode,
    playerCount,
    selectedRoles,
    goldenBabyConfig,
    singleWinRule,
    sheriffExplosionRule,
    ruleOptions,
    configName,
    addRole,
    removeRole,
    initNightOrder,
    setPlayerCount,
    setGoldenBabyConfig,
    setSingleWinRule,
    setSheriffExplosionRule,
    badgeEnabled,
    setBadgeEnabled,
    setRuleOption,
    setConfigName,
    saveCurrentConfig,
  } = useGameStore();
  const [activeTab, setActiveTab] = useState<Tab>('wolf');
  const [infoRoleId, setInfoRoleId] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const insets = useSafeAreaInsets();
  // 底欄是排在清單下方的一般版面，不是浮在清單上，所以清單只要在最後一列下方留空隙。
  // 安全區 padding 加在底欄本身，避免系統手勢條擋住按鈕。
  const footerBottomPad = Math.max(18, insets.bottom);
  const listBottomPad = 16;

  const getCount = (roleId: string) =>
    selectedRoles.find(r => r.roleId === roleId)?.count ?? 0;

  const roleCardCount = selectedRoles.reduce((sum, r) => sum + r.count, 0);
  const thiefExtraCards = getCount('thief') > 0 ? 2 : 0;
  const baseRequiredCards = playerCount * (gameMode === 'dual' ? 2 : 1);
  const requiredCards = baseRequiredCards + thiefExtraCards;
  const missingCards = Math.max(0, requiredCards - roleCardCount);
  const goldenRangeValid = gameMode === 'single' || goldenBabyConfig.min <= goldenBabyConfig.max;
  const canNext = playerCount >= 4 && roleCardCount === requiredCards && goldenRangeValid;


  const setGoldenMin = (text: string) => {
    const min = clampCount(text, goldenBabyConfig.min);
    setGoldenBabyConfig({ min, max: goldenBabyConfig.max });
  };

  const setGoldenMax = (text: string) => {
    const max = clampCount(text, goldenBabyConfig.max);
    setGoldenBabyConfig({ min: goldenBabyConfig.min, max });
  };

  const handleNext = () => {
    if (!canNext) return;
    initNightOrder();
    navigation.navigate('Order');
  };

  const roles = TAB_ROLES[activeTab].filter(role => gameMode === 'single' || !SINGLE_ONLY_ROLE_IDS.has(role.id));
  const activeColor = TAB_CONFIG.find(t => t.key === activeTab)!.color;
  const pickedRoles = selectedRoles
    .filter(r => r.count > 0)
    .map(r => ({ def: ROLES.find(d => d.id === r.roleId), count: r.count }))
    .filter((r): r is { def: (typeof ROLES)[number]; count: number } => Boolean(r.def));
  const infoRole = infoRoleId ? ROLES.find(r => r.id === infoRoleId) ?? null : null;

  return (
    <View style={styles.container}>
      <View style={styles.setupPanel}>
        <TouchableOpacity
          style={styles.detailToggle}
          onPress={() => setShowDetails(prev => !prev)}
          activeOpacity={0.75}
        >
          <Text style={styles.detailToggleText}>詳細設置</Text>
          <Text style={styles.detailToggleMeta}>{showDetails ? '收起' : '展開'}</Text>
        </TouchableOpacity>

        {showDetails && (
          <ScrollView
            style={styles.detailBody}
            contentContainerStyle={styles.detailBodyContent}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
          >
            <View style={styles.configNameBox}>
              <Text style={styles.fieldLabel}>配置名稱</Text>
              <TextInput
                value={configName}
                onChangeText={setConfigName}
                style={styles.input}
                placeholder="輸入配置名稱"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.fieldRow}>
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>玩家人數</Text>
                <TextInput
                  value={String(playerCount)}
                  onChangeText={text => setPlayerCount(clampCount(text, playerCount))}
                  keyboardType="number-pad"
                  style={styles.input}
                  maxLength={2}
                />
              </View>
              <View style={styles.ruleBox}>
                <Text style={styles.ruleText}>
                  {gameMode === 'dual' ? '雙身分：玩家人數 x 2' : '單身分：玩家人數'}
                  {thiefExtraCards > 0 ? '，盜賊額外 +2 張' : ''}
                </Text>
              </View>
            </View>

            {gameMode === 'single' && (
              <View style={styles.winRuleBox}>
                <Text style={styles.fieldLabel}>勝利條件</Text>
                <View style={styles.winRuleRow}>
                  <TouchableOpacity
                    style={[styles.winRuleBtn, singleWinRule === 'edge' && styles.winRuleBtnActive]}
                    onPress={() => setSingleWinRule('edge')}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.winRuleText, singleWinRule === 'edge' && styles.winRuleTextActive]}>屠邊</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.winRuleBtn, singleWinRule === 'city' && styles.winRuleBtnActive]}
                    onPress={() => setSingleWinRule('city')}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.winRuleText, singleWinRule === 'city' && styles.winRuleTextActive]}>屠城</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.winRuleHint}>
                  {singleWinRule === 'edge'
                    ? '神職或平民全滅時狼人勝利；狼人全滅時好人勝利'
                    : '好人全滅時狼人勝利；狼人全滅時好人勝利'}
                </Text>
              </View>
            )}

            <View style={styles.winRuleBox}>
              <Text style={styles.fieldLabel}>本場是否有警徽</Text>
              <View style={styles.winRuleRow}>
                {([
                  [true, '有警徽'],
                  [false, '沒有警徽'],
                ] as const).map(([value, label]) => (
                  <TouchableOpacity
                    key={label}
                    style={[styles.winRuleBtn, badgeEnabled === value && styles.winRuleBtnActive]}
                    onPress={() => setBadgeEnabled(value)}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.winRuleText, badgeEnabled === value && styles.winRuleTextActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.winRuleHint}>
                預設：10 人以上有警徽，少於 10 人沒有警徽；可手動切換。沒有警徽時，本局不競選警長，也不會吞、撕毀或移交警徽。
              </Text>
            </View>

            {badgeEnabled && (
            <View style={styles.winRuleBox}>
              <Text style={styles.fieldLabel}>警長競選自爆</Text>
              <View style={styles.winRuleRow}>
                {([
                  ['none', '不吞'],
                  ['single', '單爆吞警徽'],
                  ['double', '雙爆吞警徽'],
                ] as const).map(([rule, label]) => (
                  <TouchableOpacity
                    key={rule}
                    style={[styles.winRuleBtn, sheriffExplosionRule === rule && styles.winRuleBtnActive]}
                    onPress={() => setSheriffExplosionRule(rule)}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.winRuleText, sheriffExplosionRule === rule && styles.winRuleTextActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            )}

            {(getCount('idiot') > 0 ||
              getCount('gargoyle') > 0 ||
              getCount('blood_moon') > 0 ||
              getCount('witch_hunter') > 0 ||
              getCount('dreamwalker') > 0 ||
              getCount('magician') > 0 ||
              getCount('mech_wolf') > 0 ||
              getCount('big_gray_wolf') > 0) && (
              <View style={styles.winRuleBox}>
                <Text style={styles.fieldLabel}>進階規則</Text>

                {getCount('idiot') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>白痴｜翻牌後投票權</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        [false, '不能投票（預設）'],
                        [true, '保留投票權'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={String(val)}
                          style={[styles.winRuleBtn, ruleOptions.idiotFlippedCanVote === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('idiotFlippedCanVote', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.idiotFlippedCanVote === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {gameMode === 'single' && singleWinRule === 'edge' && (
                      <>
                        <Text style={styles.winRuleHint}>白痴｜追刀（屠邊時翻牌白痴算神職）</Text>
                        <View style={styles.winRuleRow}>
                          {([
                            [false, '否（預設）'],
                            [true, '是'],
                          ] as const).map(([val, label]) => (
                            <TouchableOpacity
                              key={String(val)}
                              style={[styles.winRuleBtn, ruleOptions.idiotFlippedCountsAsGod === val && styles.winRuleBtnActive]}
                              onPress={() => setRuleOption('idiotFlippedCountsAsGod', val)}
                              activeOpacity={0.75}
                            >
                              <Text style={[styles.winRuleText, ruleOptions.idiotFlippedCountsAsGod === val && styles.winRuleTextActive]}>
                                {label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </>
                    )}
                  </>
                )}

                {getCount('gargoyle') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>石像鬼</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        ['official', '官方：查驗具體身分（預設）'],
                        ['ambush', '偷襲：打中神職即死亡'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={val}
                          style={[styles.winRuleBtn, ruleOptions.gargoyleMode === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('gargoyleMode', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.gargoyleMode === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {getCount('blood_moon') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>血月使徒</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        ['day_explode', '官方：白天自爆後入夜封印神職（預設）'],
                        ['night_delay', '夜晚發動，延後公布死訊'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={val}
                          style={[styles.winRuleBtn, ruleOptions.bloodMoonMode === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('bloodMoonMode', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.bloodMoonMode === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {getCount('witch_hunter') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>獵魔人（不能選自己）</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        [false, '第一晚就能狩獵（預設）'],
                        [true, '第二晚起才能狩獵'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={String(val)}
                          style={[styles.winRuleBtn, ruleOptions.witchHunterFromNight2 === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('witchHunterFromNight2', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.witchHunterFromNight2 === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {getCount('dreamwalker') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>攝夢人</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        [true, '因攝夢死亡不能發動技能（預設）'],
                        [false, '仍可發動技能'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={String(val)}
                          style={[styles.winRuleBtn, ruleOptions.dreamwalkerDeathSealsSkills === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('dreamwalkerDeathSealsSkills', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.dreamwalkerDeathSealsSkills === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {getCount('big_gray_wolf') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>大灰狼｜自爆</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        [true, '可以自爆（預設）'],
                        [false, '不能自爆'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={String(val)}
                          style={[styles.winRuleBtn, ruleOptions.bigGrayWolfCanSelfDestruct === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('bigGrayWolfCanSelfDestruct', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.bigGrayWolfCanSelfDestruct === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {getCount('magician') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>魔術師</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        [true, '每個號碼整局只能被換一次（預設）'],
                        [false, '不限次數'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={String(val)}
                          style={[styles.winRuleBtn, ruleOptions.magicianSwapOncePerPlayer === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('magicianSwapOncePerPlayer', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.magicianSwapOncePerPlayer === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {getCount('mech_wolf') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>機械狼｜學守衛時遇到女巫毒藥</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        ['block', '擋毒（預設）'],
                        ['reflect', '反彈毒（女巫死亡）'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={val}
                          style={[styles.winRuleBtn, ruleOptions.mechWolfGuardPoisonMode === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('mechWolfGuardPoisonMode', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.mechWolfGuardPoisonMode === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {getCount('evil_knight') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>惡靈騎士｜反傷次數</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        [false, '整局一次（預設）'],
                        [true, '不限次數'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={String(val)}
                          style={[styles.winRuleBtn, ruleOptions.evilKnightReflectUnlimited === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('evilKnightReflectUnlimited', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.evilKnightReflectUnlimited === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text style={styles.winRuleHint}>惡靈騎士｜夜間獵人槍／幸運兒獵槍能否打死他</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        [true, '可以打死（預設）'],
                        [false, '打不死'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={String(val)}
                          style={[styles.winRuleBtn, ruleOptions.evilKnightNightGunLethal === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('evilKnightNightGunLethal', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.evilKnightNightGunLethal === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {getCount('wolf_beauty') > 0 && (
                  <>
                    <Text style={styles.winRuleHint}>狼美人｜最後一狼因殉情達成屠邊時，是否判狼勝（僅單身分）</Text>
                    <View style={styles.winRuleRow}>
                      {([
                        [true, '判狼勝（預設）'],
                        [false, '不判狼勝'],
                      ] as const).map(([val, label]) => (
                        <TouchableOpacity
                          key={String(val)}
                          style={[styles.winRuleBtn, ruleOptions.wolfBeautyLastWolfMartyrEdgeWin === val && styles.winRuleBtnActive]}
                          onPress={() => setRuleOption('wolfBeautyLastWolfMartyrEdgeWin', val)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.winRuleText, ruleOptions.wolfBeautyLastWolfMartyrEdgeWin === val && styles.winRuleTextActive]}>
                            {label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}
              </View>
            )}

            {gameMode === 'dual' && (
              <>
                <View style={styles.goldenBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>金寶寶人數範圍</Text>
                    <Text style={styles.goldenHint}>金寶寶不算角色牌，僅放入配置數量</Text>
                  </View>
                  <TextInput
                    value={String(goldenBabyConfig.min)}
                    onChangeText={setGoldenMin}
                    keyboardType="number-pad"
                    style={styles.smallInput}
                    maxLength={2}
                  />
                  <Text style={styles.rangeDash}>-</Text>
                  <TextInput
                    value={String(goldenBabyConfig.max)}
                    onChangeText={setGoldenMax}
                    keyboardType="number-pad"
                    style={styles.smallInput}
                    maxLength={2}
                  />
                </View>
                {!goldenRangeValid && <Text style={styles.errorText}>金寶寶範圍錯誤</Text>}
              </>
            )}
          </ScrollView>
        )}
      </View>

      <View style={styles.tabBar}>
        {TAB_CONFIG.map(tab => {
          const isActive = activeTab === tab.key;
          const tabRoles = TAB_ROLES[tab.key].filter(role => gameMode === 'single' || !SINGLE_ONLY_ROLE_IDS.has(role.id));
          const tabCount = tabRoles.reduce((sum, r) => sum + getCount(r.id), 0);
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, isActive && { borderBottomColor: tab.color }]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.7}
            >
              <Text style={[styles.tabLabel, isActive && { color: tab.color }]}>{tab.label}</Text>
              {tabCount > 0 && (
                <View style={[styles.tabBadge, { backgroundColor: tab.color }]}>
                  <Text style={styles.tabBadgeText}>{tabCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={[styles.list, { paddingBottom: listBottomPad }]}
        scrollIndicatorInsets={{ bottom: listBottomPad }}
      >
        {roles.map(role => {
          const count = getCount(role.id);
          return (
            <View key={role.id} style={[styles.row, count > 0 && { borderLeftColor: activeColor }]}>
              <TouchableOpacity
                style={styles.roleMain}
                onPress={() => setInfoRoleId(role.id)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`查看${role.name}說明`}
              >
                <View style={styles.emojiBtn}>
                  <Text style={styles.emoji}>{role.emoji}</Text>
                </View>

                <View style={styles.info}>
                  <View style={styles.nameRow}>
                    <Text style={styles.roleName}>{role.name}</Text>
                    <Text style={styles.infoMark}>ⓘ</Text>
                  </View>
                </View>
              </TouchableOpacity>

              <View style={styles.counter}>
                <TouchableOpacity
                  style={[styles.cBtn, count === 0 && styles.cBtnDisabled]}
                  onPress={() => removeRole(role.id)}
                  disabled={count === 0}
                >
                  <Text style={styles.cBtnText}>-</Text>
                </TouchableOpacity>
                <Text style={[styles.cNum, count > 0 && { color: activeColor }]}>{count}</Text>
                <TouchableOpacity style={styles.cBtn} onPress={() => addRole(role.id)}>
                  <Text style={styles.cBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: footerBottomPad }]}>
        {pickedRoles.length > 0 && (
          <View style={styles.summaryWrap}>
            {pickedRoles.map(({ def, count }) => {
              const c = def.team === 'wolf' ? Colors.wolf
                : def.team === 'village' ? Colors.village
                : Colors.neutral;
              return (
                <View key={def.id} style={[styles.chip, { borderColor: c }]}>
                  <Text style={[styles.chipName, { color: c }]}>{def.name}</Text>
                  <Text style={[styles.chipCount, { color: c }]}>x{count}</Text>
                </View>
              );
            })}
          </View>
        )}

        <View style={styles.footerBottom}>
          <TouchableOpacity style={styles.saveBtn} onPress={saveCurrentConfig}>
            <Text style={styles.saveBtnText}>儲存配置</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.nextBtn, !canNext && styles.nextBtnDisabled]}
            onPress={handleNext}
            disabled={!canNext}
          >
            <Text style={styles.nextBtnText}>（{roleCardCount}/{requiredCards}，繼續）</Text>
          </TouchableOpacity>
        </View>
      </View>

      <RoleInfoModal
        visible={infoRole !== null}
        role={infoRole}
        ruleGroups={
          infoRole
            ? getRoleRuleGroups(infoRole.id, ruleOptions, gameMode, singleWinRule)
            : []
        }
        onClose={() => setInfoRoleId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  setupPanel: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceLight,
    padding: 12,
    gap: 8,
    maxHeight: '46%',
    flexShrink: 1,
  },
  detailToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  detailToggleText: { color: Colors.text, fontSize: 14, fontWeight: 'bold' },
  detailToggleMeta: { color: Colors.primary, fontSize: 12, fontWeight: 'bold' },
  detailBody: {
    maxHeight: DETAIL_BODY_MAX_HEIGHT,
    flexGrow: 0,
    flexShrink: 1,
  },
  detailBodyContent: { gap: 8, paddingBottom: 4 },
  configNameBox: { gap: 4 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fieldBlock: { width: 92, gap: 4 },
  fieldLabel: { color: Colors.text, fontSize: 12, fontWeight: 'bold' },
  input: {
    backgroundColor: Colors.background,
    color: Colors.text,
    borderColor: Colors.surfaceLight,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 15,
    fontWeight: 'bold',
  },
  cardStatus: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    padding: 10,
  },
  statusMain: { color: Colors.primary, fontSize: 19, fontWeight: 'bold' },
  statusSub: { color: Colors.textDim, fontSize: 12, marginTop: 2 },
  ruleBox: { backgroundColor: Colors.background, borderRadius: 8, padding: 8 },
  ruleText: { color: Colors.textDim, fontSize: 12 },
  winRuleBox: {
    backgroundColor: Colors.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    padding: 10,
    gap: 8,
  },
  winRuleRow: { flexDirection: 'row', gap: 8 },
  winRuleBtn: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    paddingVertical: 9,
    alignItems: 'center',
  },
  winRuleBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(255, 193, 7, 0.12)',
  },
  winRuleText: { color: Colors.textDim, fontSize: 13, fontWeight: 'bold' },
  winRuleTextActive: { color: Colors.primary },
  winRuleHint: { color: Colors.textDim, fontSize: 11, lineHeight: 16 },
  goldenBox: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  goldenHint: { color: Colors.textDim, fontSize: 11, marginTop: 2 },
  smallInput: {
    width: 42,
    backgroundColor: Colors.background,
    color: '#ffd54f',
    borderColor: '#ffd54f',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 7,
    textAlign: 'center',
    fontWeight: 'bold',
  },
  rangeDash: { color: Colors.textDim, fontSize: 14 },
  errorText: { color: Colors.danger, fontSize: 12 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceLight,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabLabel: { color: Colors.textDim, fontSize: 14, fontWeight: 'bold' },
  tabBadge: {
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
    minWidth: 20,
    alignItems: 'center',
  },
  tabBadgeText: { color: Colors.background, fontSize: 11, fontWeight: 'bold' },
  scrollArea: { flex: 1, minHeight: 0 },
  list: { paddingBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceLight,
    gap: 10,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  roleMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  emojiBtn: { alignItems: 'center', width: 42 },
  infoMark: { color: Colors.textMuted, fontSize: 14, fontWeight: 'bold' },
  emoji: { fontSize: 26, textAlign: 'center' },
  info: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  roleName: { color: Colors.text, fontSize: 15, fontWeight: 'bold' },
  counter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cBtn: {
    width: 32,
    height: 32,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
  },
  cBtnDisabled: { opacity: 0.3 },
  cBtnText: { color: Colors.text, fontSize: 18, fontWeight: 'bold', lineHeight: 22 },
  cNum: { color: Colors.text, fontSize: 16, fontWeight: 'bold', minWidth: 22, textAlign: 'center' },
  footer: {
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceLight,
    paddingBottom: 18,
  },
  summaryWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 2,
  },
  chipName: { fontSize: 13, fontWeight: 'bold' },
  chipCount: { fontSize: 12, fontWeight: 'bold' },
  footerBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 8,
    gap: 10,
  },
  saveBtn: {
    borderWidth: 1.5,
    borderColor: Colors.surfaceLight,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  saveBtnText: { color: Colors.text, fontSize: 13, fontWeight: 'bold' },
  nextBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  nextBtnDisabled: { backgroundColor: Colors.textMuted },
  nextBtnText: { color: Colors.text, fontSize: 15, fontWeight: 'bold' },
  footerInfo: { color: Colors.textMuted, fontSize: 11, textAlign: 'center', marginTop: 6 },
});
