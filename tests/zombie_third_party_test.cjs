const test = require('node:test');
const assert = require('node:assert/strict');
require('./load-typescript.cjs');

const {
  ROLES,
  getRole,
  isRoleAvailableInMode,
  isWolfCheckRole,
} = require('../src/data/roles.ts');
const {
  useGameStore,
  computeWinResult,
  computeNightDeaths,
  getNightActionError,
  getZombieInfectedPlayers,
  getFortuneTellerLockedPlayers,
} = require('../src/store/gameStore.ts');
const {
  configurationError,
} = require('../src/game/newRoles.ts');
const {
  getNightSkipConfirm,
} = require('../src/utils/skipConfirm.ts');
const {
  getNightNarration,
} = require('../src/utils/nightNarration.ts');
const {
  winnerText,
  buildGameHistoryRecord,
  parseGameHistoryPayload,
} = require('../src/store/gameHistory.ts');

test('zombie role metadata: defaultOrder 15, single_only, max 1, good seer/dancer camp, helper step 16', () => {
  const zombie = getRole('zombie');
  assert.ok(zombie);
  assert.equal(zombie.defaultOrder, 15);
  assert.equal(zombie.dualIdentity, 'single_only');
  assert.equal(isRoleAvailableInMode('zombie', 'single'), true);
  assert.equal(isRoleAvailableInMode('zombie', 'dual'), false);
  assert.equal(zombie.team, 'neutral');
  assert.equal(zombie.sideCategory, 'conditional');
  assert.equal(zombie.seerResult, 'good');
  assert.equal(isWolfCheckRole('zombie'), false);
  assert.equal(zombie.hiddenFromSetup, undefined);

  const helper = getRole('zombie_infected');
  assert.ok(helper);
  assert.equal(helper.hiddenFromSetup, true);
  assert.equal(helper.defaultOrder, 16);

  assert.equal(ROLES.filter(r => !r.hiddenFromSetup).length, 64);

  // 最多 1 隻
  const twoZombies = [
    { roleId: 'zombie', count: 2 },
    { roleId: 'werewolf', count: 1 },
    { roleId: 'villager', count: 2 },
  ];
  assert.equal(configurationError(twoZombies, 5, 'single'), '殭屍最多一張');

  // store addRole 也不會超過 1 隻
  useGameStore.getState().resetGameProgress();
  useGameStore.setState({ gameMode: 'single', selectedRoles: [{ roleId: 'zombie', count: 1 }] });
  useGameStore.getState().addRole('zombie');
  assert.equal(useGameStore.getState().selectedRoles.find(r => r.roleId === 'zombie')?.count, 1);
});

test('initNightOrder places zombie (15) followed immediately by zombie_infected (16)', () => {
  useGameStore.getState().resetGameProgress();
  useGameStore.getState().setPlayerCount(6);
  useGameStore.setState({
    gameMode: 'single',
    selectedRoles: [
      { roleId: 'cupid', count: 1 },
      { roleId: 'zombie', count: 1 },
      { roleId: 'werewolf', count: 2 },
      { roleId: 'seer', count: 1 },
      { roleId: 'villager', count: 1 },
    ],
  });
  useGameStore.getState().initNightOrder();
  const order = useGameStore.getState().nightOrder;
  const cupidIdx = order.indexOf('cupid');
  const zombieIdx = order.indexOf('zombie');
  const infectedIdx = order.indexOf('zombie_infected');
  assert.ok(cupidIdx >= 0);
  assert.ok(zombieIdx > cupidIdx);
  assert.equal(infectedIdx, zombieIdx + 1);
});

test('zombie infection rules: 0-2 targets, cannot self-infect, skip confirm, repeatable, ignores swap/lock/protections', () => {
  const ctx = {
    gameMode: 'single',
    selectedRoles: [
      { roleId: 'zombie', count: 1 },
      { roleId: 'werewolf', count: 1 },
      { roleId: 'seer', count: 1 },
      { roleId: 'villager', count: 3 },
    ],
    deadPlayers: [],
    playerCount: 6,
    upperDeadPlayers: [],
  };

  // 0, 1, 2 人都合法；3 人或選自己不合法
  assert.equal(getNightActionError({ roleId: 'zombie', members: [1], zombieTargets: [] }, true, false, ctx), null);
  assert.equal(getNightActionError({ roleId: 'zombie', members: [1], zombieTargets: [2] }, true, false, ctx), null);
  assert.equal(getNightActionError({ roleId: 'zombie', members: [1], zombieTargets: [2, 3] }, true, false, ctx), null);
  assert.ok(getNightActionError({ roleId: 'zombie', members: [1], zombieTargets: [1] }, true, false, ctx));
  assert.ok(getNightActionError({ roleId: 'zombie', members: [1], zombieTargets: [2, 3, 4] }, true, false, ctx));

  // 空過確認：0 人需確認，>=1 人不需確認
  const skip0 = getNightSkipConfirm({
    roleId: 'zombie',
    canUseRoleSkill: true,
    availableActionKeys: ['infect'],
    selectedTargetCounts: { infect: 0 },
  });
  assert.ok(skip0 && skip0.message.includes('0 人'));
  const skip1 = getNightSkipConfirm({
    roleId: 'zombie',
    canUseRoleSkill: true,
    availableActionKeys: ['infect'],
    selectedTargetCounts: { infect: 1 },
  });
  assert.equal(skip1, null);

  // 不受魔術師交換、占卜師鎖定、守衛／解藥／攝夢人／薩滿盾影響
  const night1Actions = [
    { roleId: 'zombie', members: [1], zombieTargets: [2, 3] },
    { roleId: 'magician', members: [4], magicianSwap: [2, 5] },
    { roleId: 'fortune_teller', members: [5], fortuneTellerTarget: 4, fortuneTellerLockedPlayers: [3, 4, 5] },
    { roleId: 'guard', members: [6], protectTarget: 2 },
    { roleId: 'dreamwalker', members: [4], dreamwalkerTarget: 3 },
  ];
  assert.deepEqual(getFortuneTellerLockedPlayers(night1Actions), [3, 4, 5]);
  // 感染名單仍是原本的 2, 3（未受魔術師 2<->5 交換、也未受鎖定或保護影響）
  assert.deepEqual(getZombieInfectedPlayers([], night1Actions), [2, 3]);

  // 跨夜保存與重複感染（無副作用）
  const history = [{ nightNumber: 1, actions: night1Actions, summary: [] }];
  const night2Actions = [
    { roleId: 'zombie', members: [1], zombieTargets: [3, 4] },
  ];
  assert.deepEqual(getZombieInfectedPlayers(history, night2Actions), [2, 3, 4]);
});

test('zombie counts as good in dancer dance floor and can be killed by wolf/poison/gun', () => {
  // 舞池陣營判定：殭屍 + 2 狼 → 1 好人 vs 2 狼 → 少數方（殭屍）死亡
  const roleMembersMap = {
    dancer: [1],
    zombie: [2],
    werewolf: [3, 4],
    villager: [5, 6],
  };
  const danceActions = [
    { roleId: 'dancer', members: [1], dancerTargets: [2, 3, 4] },
  ];
  const danceDeaths = computeNightDeaths(
    danceActions,
    roleMembersMap,
    {},
    [],
    undefined,
    null,
    'single',
    true,
    [],
    [],
  );
  assert.deepEqual(danceDeaths, [2]);

  // 可被狼刀、毒藥殺死
  const wolfKillZombie = computeNightDeaths(
    [{ roleId: 'werewolf', members: [3], killTarget: 2 }],
    roleMembersMap,
    {},
    [],
    undefined,
    null,
    'single',
    true,
  );
  assert.deepEqual(wolfKillZombie, [2]);

  const poisonZombie = computeNightDeaths(
    [{ roleId: 'witch', members: [5], witchChoice: 'poison', poisonTarget: 2 }],
    { ...roleMembersMap, witch: [5] },
    {},
    [],
    undefined,
    null,
    'single',
    true,
  );
  assert.deepEqual(poisonZombie, [2]);
});

test('zombie does not occupy wolf/god/villager slots in 屠邊', () => {
  const selectedRoles = [
    { roleId: 'zombie', count: 1 },
    { roleId: 'werewolf', count: 1 },
    { roleId: 'seer', count: 1 },
    { roleId: 'villager', count: 1 },
  ];
  const roleMembersMap = { zombie: [1], werewolf: [2], seer: [3], villager: [4] };
  // 預言家死、殭屍與平民活 → 狼人屠邊勝（殭屍不算神職也不算平民）
  const res = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles,
    roleMembersMap,
    deadPlayers: [3],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  });
  assert.equal(res?.winner, 'wolf');
});

test('cupid counts as god in 屠邊 calculation (single identity)', () => {
  const selectedRoles = [
    { roleId: 'werewolf', count: 1 },
    { roleId: 'seer', count: 1 },
    { roleId: 'cupid', count: 1 },
    { roleId: 'villager', count: 2 },
  ];
  const roleMembersMap = { werewolf: [1], seer: [2], cupid: [3], villager: [4, 5] };

  // 預言家死、丘比特存活 → 仍有神職存活，狼人未勝
  assert.equal(computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles,
    roleMembersMap,
    deadPlayers: [2],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  }), null);

  // 預言家與丘比特都死 → 所有神職死亡，狼人勝
  assert.equal(computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles,
    roleMembersMap,
    deadPlayers: [2, 3],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  })?.winner, 'wolf');
});

test('human-wolf lover third party win: member dead ok, zombie excluded, double wolf lovers do not form third party', () => {
  const selectedRoles = [
    { roleId: 'cupid', count: 1 },
    { roleId: 'werewolf', count: 2 },
    { roleId: 'seer', count: 1 },
    { roleId: 'villager', count: 2 },
  ];
  const roleMembersMap = { cupid: [1], werewolf: [2, 3], seer: [4], villager: [5, 6] };

  // 1. 丘比特(1) + 狼(2) + 好人(5)，其他人全死 → 第三方勝
  const res1 = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles,
    roleMembersMap,
    cupidLovers: [2, 5],
    deadPlayers: [3, 4, 6],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  });
  assert.equal(res1?.winner, 'third_party');

  // 2. 成員可以已死：丘比特(1)已死，剩雙戀人(2, 5)（需尚有其他神職或此例預言家也死會先觸發狼勝，故讓神職4存活？不行，4在場外）
  // 改用：戀人為 狼(2) + 神職(4)，丘比特(1)已死，其他平民(5,6)與狼(3)已死 → 神職(4)仍活所以狼未屠邊，僅剩(2,4)屬於第三方 → 第三方勝
  // 2. 成員可以已死：丘比特(1)已死，剩雙戀人(2, 4)（屠城模式下神職 4 存活故狼未勝）→ 第三方勝
  const res2 = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'city',
    selectedRoles,
    roleMembersMap,
    cupidLovers: [2, 4],
    deadPlayers: [1, 3, 5, 6],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  });
  assert.equal(res2?.winner, 'third_party');
  // 成員已死仍可觸發第三方勝，但勝者名單只列存活者（丘比特 1 已死，不列入）
  assert.match(res2?.reason ?? '', /2號、4號/);
  assert.doesNotMatch(res2?.reason ?? '', /1號/);

  // 3. 雙戀人死剩丘比特(1)（屠城模式下僅剩丘比特1人存活，方案 A 第三方在好人一般勝之前 → 第三方勝）
  const res3 = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'city',
    selectedRoles,
    roleMembersMap,
    cupidLovers: [2, 5],
    deadPlayers: [2, 3, 4, 5, 6],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  });
  assert.equal(res3?.winner, 'third_party');
  // 雙戀人 2、5 已死，勝者名單只列存活的丘比特 1
  assert.match(res3?.reason ?? '', /1號/);
  assert.doesNotMatch(res3?.reason ?? '', /2號|5號/);

  // 4. 殭屍 + 狼人也是人狼戀；若第三方勝，勝者排除殭屍
  const zombieLoverRoles = [
    { roleId: 'cupid', count: 1 },
    { roleId: 'werewolf', count: 1 },
    { roleId: 'zombie', count: 1 },
    { roleId: 'seer', count: 1 },
    { roleId: 'villager', count: 1 },
  ];
  const zombieLoverMembers = { cupid: [1], werewolf: [2], zombie: [3], seer: [4], villager: [5] };
  const res4 = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'city',
    selectedRoles: zombieLoverRoles,
    roleMembersMap: zombieLoverMembers,
    cupidLovers: [2, 3],
    // 1, 2, 3 存活；4, 5 已死；且 2 尚未被感染（所以殭屍未勝）
    deadPlayers: [4, 5],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  });
  assert.equal(res4?.winner, 'third_party');
  assert.match(res4?.reason ?? '', /1號、2號/);
  assert.match(res4?.reason ?? '', /殭屍排除在外/);

  // 5. 雙狼戀人不形成第三方：狼(2) + 狼(3)，場外皆死（剩 1, 2, 3）→ 不判 third_party（此例觸發狼人屠邊平民勝）
  const res5 = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles,
    roleMembersMap,
    cupidLovers: [2, 3],
    deadPlayers: [4, 5, 6],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  });
  assert.notEqual(res5?.winner, 'third_party');
  assert.equal(res5?.winner, 'wolf');
});

test('Scheme A victory priority: zombie > wolf > human-wolf third party > sun_knight > good normal', () => {
  // 1. 殭屍 vs 狼人同時達成：殭屍勝
  const roles1 = [
    { roleId: 'zombie', count: 1 },
    { roleId: 'werewolf', count: 1 },
    { roleId: 'seer', count: 1 },
    { roleId: 'villager', count: 1 },
  ];
  const members1 = { zombie: [1], werewolf: [2], seer: [3], villager: [4] };
  const night1 = [{ roleId: 'zombie', members: [1], zombieTargets: [2] }];
  // 3, 4 都死（狼人屠邊達成），但存活的 1(殭屍), 2(狼) 全被感染且殭屍存活 → 殭屍勝優先於狼人勝
  const p1 = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles: roles1,
    roleMembersMap: members1,
    nightActions: night1,
    deadPlayers: [3, 4],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  });
  assert.equal(p1?.winner, 'zombie');

  // 2. 殭屍 vs 人狼戀第三方同時達成：殭屍勝
  const roles2 = [
    { roleId: 'cupid', count: 1 },
    { roleId: 'werewolf', count: 1 },
    { roleId: 'zombie', count: 1 },
    { roleId: 'villager', count: 1 },
  ];
  const members2 = { cupid: [1], werewolf: [2], zombie: [3], villager: [4] };
  const night2 = [{ roleId: 'zombie', members: [3], zombieTargets: [1, 2] }];
  const p2 = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles: roles2,
    roleMembersMap: members2,
    nightActions: night2,
    cupidLovers: [2, 3],
    deadPlayers: [4],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  });
  assert.equal(p2?.winner, 'zombie');

  // 3. 狼人 vs 人狼戀第三方同時達成：狼人勝（例如神職與丘比特已死，剩狼戀人+平民戀人）
  const roles3 = [
    { roleId: 'cupid', count: 1 },
    { roleId: 'werewolf', count: 1 },
    { roleId: 'villager', count: 2 },
  ];
  const members3 = { cupid: [1], werewolf: [2], villager: [3, 4] };
  // 丘比特(1)死 → 所有神職死亡（狼人屠邊勝）；同時場上只剩 (2, 3) 屬於人狼戀組 → 方案 A 狼人勝優先於第三方
  const p3 = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles: roles3,
    roleMembersMap: members3,
    cupidLovers: [2, 3],
    deadPlayers: [1, 4],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
  });
  assert.equal(p3?.winner, 'wolf');

  // 4. 人狼戀第三方 vs 太陽騎士特殊勝利同時達成：第三方勝
  const roles4 = [
    { roleId: 'cupid', count: 1 },
    { roleId: 'werewolf', count: 1 },
    { roleId: 'sun_knight', count: 1 },
    { roleId: 'villager', count: 1 },
  ];
  const members4 = { cupid: [1], werewolf: [2], sun_knight: [3], villager: [4] };
  // 3(太陽騎士)死；存活為 1(丘比特), 2(狼), 4(平民)，且 1、4 皆有耀斑（所有存活非狼都有耀斑 → 太陽騎士特殊勝）
  // 同時僅剩 (1, 2, 4) 屬於人狼戀第三方且未觸發狼人屠邊 → 方案 A 第三方優先於太陽騎士特殊勝
  const p4 = computeWinResult({
    gameMode: 'single',
    singleWinRule: 'edge',
    selectedRoles: roles4,
    roleMembersMap: members4,
    cupidLovers: [2, 4],
    deadPlayers: [3],
    upperDeadPlayers: [],
    playerCardMap: {},
    goldenBabyPlayers: [],
    boardState: { flares: [1, 4], weak: [], marked: [], pressure: {} },
  });
  assert.equal(p4?.winner, 'third_party');
});

test('nightNarration and gameHistory support zombie and third_party', () => {
  const zn = getNightNarration('zombie');
  assert.equal(zn.roleName, '殭屍');
  assert.match(zn.stages.wake[0], /殭屍請睜眼/);
  assert.match(zn.stages.action[0], /0 到 2 名/);

  const zin = getNightNarration('zombie_infected');
  assert.match(zin.stages.wake[0], /已被感染的玩家請睜眼/);
  assert.match(zin.stages.close[0], /已被感染的玩家請閉眼/);

  assert.equal(winnerText('zombie'), '殭屍勝利');
  assert.equal(winnerText('third_party'), '第三方勝利');

  const record = buildGameHistoryRecord(
    {
      gameMode: 'single',
      playerCount: 5,
      configName: '殭屍局',
      sheriffExplosionRule: 'none',
      currentNight: 2,
      currentStep: 0,
      nightActions: [],
      nightHistory: [],
      roleMembersMap: { zombie: [1], werewolf: [2], seer: [3], villager: [4, 5] },
      playerCardMap: {},
      upperDeadPlayers: [],
      cupidLovers: null,
      slaveTraderSlaves: [],
      fireWolfBurnRecords: [],
      winResult: { winner: 'zombie', reason: '殭屍勝利：所有存活玩家皆已被感染' },
      gameLog: [],
      deathRecords: [],
    },
    { outcome: 'win' },
  );
  assert.equal(record.winner, 'zombie');
  assert.match(record.winReason ?? '', /殭屍勝利/);
});

test('saved history reloads zombie and third_party winners instead of undecided', () => {
  const loaded = parseGameHistoryPayload(JSON.stringify({
    version: 1,
    records: [
      { id: 'z', mode: 'single', outcome: 'win', winner: 'zombie', winReason: '殭屍勝利：所有存活玩家皆已被感染', playerCount: 5, nightCount: 2 },
      { id: 't', mode: 'single', outcome: 'win', winner: 'third_party', winReason: '人狼戀第三方勝利：場上僅剩人狼戀第三方（2號、4號獲勝）', playerCount: 6, nightCount: 3 },
      { id: 'legacy-z', mode: 'single', winner: 'zombie', winReason: '殭屍勝利', playerCount: 5, nightCount: 2 },
      { id: 'w', mode: 'single', outcome: 'win', winner: 'wolf', winReason: '屠邊', playerCount: 6, nightCount: 1 },
      { id: 'x', mode: 'single', outcome: 'win', winner: 'unknown_team', playerCount: 6, nightCount: 1 },
      { id: 'a', mode: 'single', outcome: 'abandoned', winner: 'zombie', playerCount: 5, nightCount: 1 },
    ],
  }));
  const byId = Object.fromEntries(loaded.map(r => [r.id, r]));
  assert.equal(byId.z.winner, 'zombie');
  assert.equal(byId.z.outcome, 'win');
  assert.equal(winnerText(byId.z.winner), '殭屍勝利');
  assert.equal(byId.t.winner, 'third_party');
  assert.equal(winnerText(byId.t.winner), '第三方勝利');
  // 沒有 outcome 欄位的舊格式，依 winner 推回 win
  assert.equal(byId['legacy-z'].winner, 'zombie');
  assert.equal(byId['legacy-z'].outcome, 'win');
  assert.equal(byId.w.winner, 'wolf');
  assert.equal(byId.x.winner, null);
  // 未完成的紀錄不保留勝者
  assert.equal(byId.a.winner, null);
});
