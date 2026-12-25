const fs = require('node:fs');
const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');
const ts = require('typescript');

// Compile the existing TS modules in memory; no app/runtime dependencies are changed.
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};

const {
  ROLES, shouldSkipNightConfirmation, getRole, getRoleTeam, isWolfCheckRole,
  isGodRoleId, isVillagerLikeRoleId, isRoleAvailableInMode, getForcedCardSlot,
  hasNightStep, canRoleSelfDestruct, selfDestructEndsDay,
} = require('../src/data/roles.ts');
const {
  getRoleSkill, getSkillInputError, getSkillGroupError, getNightControls,
  getNightSkillActionValues, isSkillSpent, canSkillTriggerAt,
} = require('../src/data/roles.ts');
const {
  getWolfNightParticipants, getNightActionError, hasUsedNightSkill, useGameStore,
  withActorCards, isSameSkillCard, getCardSkillFlags,
  projectDeathState, projectPhaseDeaths, getMagicSwap, applyMagicSwapTarget,
  getSkillCardKey, getNightStepActors, getCardSkillLocks, getDeathSkillTriggers,
  getActiveNightRoleMembers, canAssignNightRolePosition, computeWinResult,
  computeBearTamerResult, getFireWolfEffectiveRole,
  getTenguKillAllowance, isSpiritWolfMimicTargetAllowed, getInPlayRoleEntries, computeNightDeaths,
  resolveAutomaticDeathRounds, buildDeathCauseMap,
} = require('../src/store/gameStore.ts');

beforeEach(() => {
  useGameStore.getState().resetGameProgress();
  useGameStore.setState({ currentNight: 1, currentStep: 0, gameMode: 'single', nightActions: [], nightHistory: [] });
});

test('magician cannot reuse either previously exchanged card in single or dual mode', () => {
  for (const gameMode of ['single', 'dual']) {
    const previous = withActorCards({ roleId: 'magician', members: [1], magicianSwap: [2, 3] }, gameMode, []);
    useGameStore.setState({ gameMode, currentNight: 2, currentStep: 0, playerCount: 6, nightActions: [], upperDeadPlayers: [],
      roleMembersMap: { magician: [1] }, playerCardMap: { 1: { upper: 'magician' }, 2: { upper: 'villager', lower: 'seer' } },
      nightHistory: [{ nightNumber: 1, actions: [previous], summary: [] }],
    });
    assert.equal(useGameStore.getState().recordAction({ roleId: 'magician', members: [1], magicianSwap: [2, 4] }), false);
    assert.equal(useGameStore.getState().recordAction({ roleId: 'magician', members: [1], magicianSwap: [4, 3] }), false);
    assert.deepEqual(useGameStore.getState().nightActions, []);
    assert.equal(useGameStore.getState().recordAction({ roleId: 'magician', members: [1], magicianSwap: [4, 5] }), true);
  }
});

test('magician locks are per acting card and target card, and ignore another magician later redirect', () => {
  const previous = withActorCards({ roleId: 'magician', members: [1], magicianSwap: [2, 3] }, 'dual', []);
  const other = withActorCards({ roleId: 'magician', members: [4], magicianSwap: [3, 5] }, 'dual', []);
  const history = [{ nightNumber: 1, actions: [previous, other], summary: [] }];
  assert.deepEqual(getCardSkillLocks(previous, history, [], []).targets.sort(), [2,3]);
  assert.deepEqual(getCardSkillLocks(other, history, [], []).targets.sort(), [3,5]);
  assert.deepEqual(getCardSkillLocks(previous, history, [], [2]).targets, [3]);
  const newMagician = withActorCards({ roleId: 'magician', members: [1] }, 'dual', [1]);
  assert.deepEqual(getCardSkillLocks(newMagician, history, [], []).targets, []);
  useGameStore.setState({ gameMode: 'dual', currentNight: 2, currentStep: 0, playerCount: 6,
    upperDeadPlayers: [2], nightActions: [], nightHistory: history, roleMembersMap: { magician: [1,4] },
    playerCardMap: { 1: { upper: 'magician' }, 2: { upper: 'villager', lower: 'seer' } },
  });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'magician', members: [1], magicianSwap: [2, 6] }), true);
});

test('rewinding an exchange releases its target-card locks', () => {
  useGameStore.setState({ gameMode: 'dual', currentNight: 1, currentStep: 0, playerCount: 6,
    nightOrder: ['magician', 'werewolf'], playerCardMap: { 1: { upper: 'magician' } }, roleMembersMap: { magician: [1] },
  });
  useGameStore.getState().captureNightStepSnapshot(0);
  assert.equal(useGameStore.getState().recordAction({ roleId: 'magician', members: [1], magicianSwap: [2, 3] }), true);
  const action = useGameStore.getState().nightActions[0];
  assert.deepEqual(getCardSkillLocks(action, [], useGameStore.getState().nightActions, []).targets, [2,3]);
  useGameStore.getState().rewindNightStep(0);
  assert.deepEqual(getCardSkillLocks(action, [], useGameStore.getState().nightActions, []).targets, []);
});

test('independent role steps move past spent cards and keep the remaining player separate', () => {
  const earlier = [{ roleId: 'witch', members: [], processedPlayers: [1] }];
  assert.deepEqual(getNightStepActors('witch', 'dual', [2, 1], earlier), [2]);
  assert.deepEqual(getNightStepActors('werewolf', 'dual', [2, 1], earlier), [2, 1]);
});

test('night and day commit distinguish the two cards and record each death phase', () => {
  useGameStore.setState({ gameMode: 'dual', playerCount: 4,
    playerCardMap: { 1: { upper: 'villager', lower: 'hunter' }, 2: { upper: 'werewolf', lower: 'werewolf' } },
    roleMembersMap: { werewolf: [2] }, selectedRoles: [{ roleId: 'werewolf', count: 2 }, { roleId: 'villager', count: 1 }, { roleId: 'hunter', count: 1 }],
    nightActions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }],
  });
  useGameStore.getState().endDay({ exiledPlayer: 1, nightChainDeaths: [1, 1], dayKills: [1, 1] });
  assert.ok(useGameStore.getState().deadPlayers.includes(1));
  assert.deepEqual(useGameStore.getState().deathRecords.filter(record => record.player === 1).map(record => [record.timing, record.cardSlot]), [['night', 'upper'], ['day', 'lower']]);
});

test('a flipped target card does not inherit the prior card consecutive-target restriction', () => {
  const previous = withActorCards({ roleId: 'guard', members: [1], protectTarget: 3 }, 'dual', []);
  const current = withActorCards({ roleId: 'guard', members: [1], protectTarget: 3 }, 'dual', [3]);
  assert.equal(getNightActionError(current, true, false, { gameMode: 'dual', selectedRoles: [], previousActions: [previous], upperDeadPlayers: [3] }), null);
  const previousDream = withActorCards({ roleId: 'dreamwalker', members: [1], dreamwalkerTarget: 3 }, 'dual', []);
  useGameStore.setState({ gameMode: 'dual', playerCount: 4, currentNight: 2,
    roleMembersMap: { dreamwalker: [1] }, playerCardMap: { 1: { upper: 'dreamwalker' }, 3: { upper: 'villager', lower: 'villager' } }, upperDeadPlayers: [3],
    nightHistory: [{ nightNumber: 1, actions: [previousDream], summary: [] }],
  });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'dreamwalker', members: [1], dreamwalkerTarget: 3 }), true);
  assert.equal(useGameStore.getState().nightActions[0].previousDreamwalkerTarget, null);
  assert.deepEqual(computeNightDeaths(useGameStore.getState().nightActions, {}, {}, [3], 3, null, 'dual'), []);
});

test('two witches consume separate potions through real store writes and rewind independently', () => {
  useGameStore.setState({ gameMode: 'dual', playerCount: 5, selectedRoles: [{ roleId: 'witch', count: 2 }],
    nightOrder: ['witch', 'witch'],
    roleMembersMap: { witch: [1, 2] }, playerCardMap: { 1: { upper: 'witch' }, 2: { upper: 'witch' } },
  });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'witch', members: [1], poisonTarget: 3 }), true);
  useGameStore.setState({ currentStep: 1 });
  useGameStore.getState().captureNightStepSnapshot(1);
  assert.equal(useGameStore.getState().recordAction({ roleId: 'witch', members: [2], poisonTarget: 4 }), true);
  assert.deepEqual(computeNightDeaths(useGameStore.getState().nightActions, {}, {}, [], undefined, null, 'dual').sort(), [3, 4]);
  useGameStore.getState().rewindNightStep(1);
  assert.equal(useGameStore.getState().nightActions.length, 1);
  assert.equal(getCardSkillFlags(withActorCards({ roleId: 'witch', members: [2] }, 'dual', []), useGameStore.getState().nightActions).poisonUsed, undefined);
});

test('day skill consumption and bishop inheritance are card-specific and undoable', () => {
  useGameStore.setState({ gameMode: 'dual', upperDeadPlayers: [] });
  useGameStore.getState().captureDayStepSnapshot(2);
  useGameStore.getState().setKnightUsed(true, 1);
  assert.ok(useGameStore.getState().usedDaySkillCards.includes(getSkillCardKey('knight.duel', 1, 'dual', [])));
  assert.ok(!useGameStore.getState().usedDaySkillCards.includes(getSkillCardKey('knight.duel', 2, 'dual', [])));
  assert.ok(!useGameStore.getState().usedDaySkillCards.includes(getSkillCardKey('knight.duel', 1, 'dual', [1])));
  useGameStore.getState().setBishopHolder(1, 'bishop.transfer:1:upper');
  useGameStore.getState().setBishopHolder(2, 'bishop.transfer:2:upper');
  useGameStore.getState().setBishopHolder(3, 'bishop.transfer:1:upper');
  assert.deepEqual(useGameStore.getState().bishopLineages.map(lineage => lineage.player).sort(), [2, 3]);
  useGameStore.getState().restoreDayStepSnapshot(2);
  assert.deepEqual(useGameStore.getState().usedDaySkillCards, []);
  assert.deepEqual(useGameStore.getState().bishopLineages, []);
});

test('mummy locks belong to its own card and anubis locks do not reach dormant lower cards', () => {
  const mummy = withActorCards({ roleId: 'mummy', members: [1], mummySealedRole: 'seer' }, 'dual', []);
  const other = withActorCards({ roleId: 'mummy', members: [2] }, 'dual', []);
  const scale = withActorCards({ roleId: 'anubis', members: [3], anubisTargets: [4, 5] }, 'dual', []);
  const history = [{ nightNumber: 1, actions: [mummy, scale], summary: [] }];
  assert.deepEqual(getCardSkillLocks(mummy, history, [], []).roleKinds, ['seer']);
  assert.deepEqual(getCardSkillLocks(other, history, [], []).roleKinds, []);
  assert.deepEqual(getCardSkillLocks(scale, history, [], [4]).targets, [5]);
});

test('dormant lower death skills and immunity cannot trigger on upper-card death', () => {
  const cards = { 1: { upper: 'villager', lower: 'hunter' }, 2: { upper: 'hunter', lower: 'villager' } };
  const actions = [{ roleId: 'witch', members: [3], poisonTarget: 1 }];
  assert.deepEqual(getDeathSkillTriggers([[1, 2]], 'night', actions, {}, cards, [], 'dual'), [{ player: 2, roleId: 'hunter' }]);
});

test('multiple lethal effects remove only the phase-start card, but day may hit the new lower card', () => {
  assert.deepEqual(projectDeathState('dual', [], [], [1, 1, 1]), { deadPlayers: [], upperDeadPlayers: [1] });
  assert.deepEqual(projectPhaseDeaths('dual', [], [], [1, 1], [1, 1]), { deadPlayers: [1], upperDeadPlayers: [] });
  const cards = { 1: { upper: 'villager', lower: 'hunter' }, 2: { upper: 'werewolf', lower: 'villager' } };
  const actions = [{ roleId: 'werewolf', members: [2], killTarget: 1 }, { roleId: 'witch', members: [3], poisonTarget: 1 }];
  const deaths = computeNightDeaths(actions, {}, cards, [], undefined, null, 'dual');
  assert.deepEqual(deaths, [1]);
  assert.deepEqual(projectDeathState('dual', [], [], deaths), { deadPlayers: [], upperDeadPlayers: [1] });
});

test('duplicate dual roles get independent steps, while the shared wolf knife stays one step', () => {
  useGameStore.setState({ gameMode: 'dual', selectedRoles: [{ roleId: 'witch', count: 2 }, { roleId: 'guard', count: 2 }, { roleId: 'werewolf', count: 3 }], goldenBabyConfig: { min: 0, max: 0 } });
  useGameStore.getState().initNightOrder();
  const order = useGameStore.getState().nightOrder;
  assert.equal(order.filter(id => id === 'witch').length, 2);
  assert.equal(order.filter(id => id === 'guard').length, 2);
  assert.equal(order.filter(id => id === 'werewolf').length, 1);
});

test('multiple witches and guards retain every independently selected target', () => {
  const actions = [
    { roleId: 'werewolf', members: [6], killTarget: 4 },
    { roleId: 'guard', members: [1], protectTarget: 4 },
    { roleId: 'guard', members: [2], protectTarget: 5 },
    { roleId: 'witch', members: [3], poisonTarget: 6 },
    { roleId: 'witch', members: [7], poisonTarget: 8 },
  ];
  assert.deepEqual(computeNightDeaths(actions, {}, {}, [], undefined, null, 'dual').sort((a,b)=>a-b), [6, 8]);
});

test('each dreamwalker protects and carries its own target without affecting a dormant lower card', () => {
  const cards = { 1: { upper: 'dreamwalker', lower: 'hunter' }, 2: { upper: 'dreamwalker', lower: 'villager' }, 3: { upper: 'villager', lower: 'frankenstein' }, 4: { upper: 'villager', lower: 'villager' } };
  const actions = [
    { roleId: 'dreamwalker', members: [1], dreamwalkerTarget: 3 },
    { roleId: 'dreamwalker', members: [2], dreamwalkerTarget: 4 },
    { roleId: 'werewolf', members: [5], killTarget: 1 },
    { roleId: 'witch', members: [6], poisonTarget: 4 },
  ];
  assert.deepEqual(computeNightDeaths(actions, {}, cards, [], undefined, null, 'dual').sort((a,b)=>a-b), [1, 3]);
  assert.deepEqual(resolveAutomaticDeathRounds([1], 'night', actions, {}, cards, [], [], undefined, null, 'dual'), [[1], [3]]);
  assert.deepEqual(projectDeathState('dual', [], [], [1, 3]), { deadPlayers: [], upperDeadPlayers: [1, 3] });
});

test('multiple magician swaps compose in night order', () => {
  const swap = getMagicSwap([{ roleId: 'magician', members: [1], magicianSwap: [3, 4] }, { roleId: 'magician', members: [2], magicianSwap: [4, 5] }]);
  assert.equal(applyMagicSwapTarget(3, swap), 5);
  assert.equal(applyMagicSwapTarget(4, swap), 3);
});

test('dual skill resources belong to the acting player and card slot', () => {
  const upper = withActorCards({ roleId: 'witch', members: [1], saveTarget: 3 }, 'dual', []);
  const lower = withActorCards({ roleId: 'witch', members: [1] }, 'dual', [1]);
  const anotherPlayer = withActorCards({ roleId: 'witch', members: [2] }, 'dual', []);
  assert.equal(isSameSkillCard(upper, lower), false);
  assert.equal(isSameSkillCard(upper, anotherPlayer), false);
  assert.equal(getCardSkillFlags(upper, [upper]).saveUsed, true);
  assert.equal(getCardSkillFlags(lower, [upper]).saveUsed, undefined);
  assert.equal(getCardSkillFlags(anotherPlayer, [upper]).saveUsed, undefined);
  assert.equal(getNightActionError({ ...lower, poisonTarget: 4 }, true, false, {
    gameMode: 'dual', selectedRoles: [], night: 1, actionsThisNight: [upper],
  }), null);
});

test('once-per-game skill history does not consume a different card', () => {
  const upper = withActorCards({ roleId: 'sharpshooter', members: [1], sharpshooterDeclared: true }, 'dual', []);
  const lower = withActorCards({ roleId: 'sharpshooter', members: [1] }, 'dual', [1]);
  const history = [{ nightNumber: 1, actions: [upper], summary: [] }];
  assert.equal(hasUsedNightSkill('sharpshooter', history, 2, upper), true);
  assert.equal(hasUsedNightSkill('sharpshooter', history, 2, lower), false);
});

test('consecutive guard targets are checked only against the same active card', () => {
  const previous = withActorCards({ roleId: 'guard', members: [1], protectTarget: 3 }, 'dual', []);
  const lower = withActorCards({ roleId: 'guard', members: [1], protectTarget: 3 }, 'dual', [1]);
  const context = { gameMode: 'dual', selectedRoles: [], previousActions: [previous] };
  assert.ok(getNightActionError(previous, true, false, context));
  assert.equal(getNightActionError(lower, true, false, context), null);
});

test('store records card identity, rejects inactive cards, and rewind restores resources', () => {
  useGameStore.setState({ gameMode: 'dual', playerCount: 4, currentStep: 0,
    roleMembersMap: { witch: [1] }, playerCardMap: { 1: { upper: 'witch', lower: 'witch' } },
    nightActions: [], nightHistory: [], upperDeadPlayers: [], deadPlayers: [],
  });
  useGameStore.getState().captureNightStepSnapshot(0);
  assert.equal(useGameStore.getState().recordAction({ roleId: 'witch', members: [1], saveTarget: 2 }), true);
  const upperAction = useGameStore.getState().nightActions[0];
  assert.equal(upperAction.actorCards[1], 'upper');
  useGameStore.getState().rewindNightStep(0);
  assert.equal(useGameStore.getState().saveUsed, false);
  assert.deepEqual(useGameStore.getState().nightActions, []);
  useGameStore.setState({ currentNight: 2, upperDeadPlayers: [1], saveUsed: true,
    nightHistory: [{ nightNumber: 1, actions: [upperAction], summary: [] }],
  });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'witch', members: [1], saveTarget: 2 }), true);
  assert.equal(useGameStore.getState().nightActions[0].actorCards[1], 'lower');
  useGameStore.setState({ playerCardMap: { 1: { upper: 'witch', lower: 'villager' } } });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'witch', members: [1], poisonTarget: 3 }), false);
});

test('every role declares complete skill metadata and valid exclusivity groups', () => {
  for (const role of ROLES) {
    assert.ok(Array.isArray(role.skills), role.id);
    assert.equal(new Set(role.skills.map(skill => skill.id)).size, role.skills.length);
    for (const skill of role.skills) {
      assert.ok(skill.phases.length && skill.report.length, skill.id);
      assert.equal(typeof skill.canSkip, 'boolean');
      assert.ok(skill.input.type && skill.targets.repeat && skill.usage.scope, skill.id);
      if (skill.activation === 'passive') assert.equal(skill.canSkip, false, skill.id);
    }
    for (const group of role.skillGroups ?? []) {
      assert.ok(group.skillIds.every(id => role.skills.some(skill => skill.id === id)));
    }
  }
});

test('witch resources are independent but mutually exclusive across the same night', () => {
  const save = getRoleSkill('witch', 'witch.save');
  const poison = getRoleSkill('witch', 'witch.poison');
  assert.equal(isSkillSpent(save, { usedFlags: { saveUsed: true } }), true);
  assert.equal(isSkillSpent(poison, { usedFlags: { saveUsed: true } }), false);
  assert.ok(getSkillGroupError('witch', { saveTarget: 2, poisonTarget: 3 }));
  assert.ok(getSkillGroupError('witch', { poisonTarget: 3 }, [{ saveTarget: 2 }]));
  assert.ok(getNightActionError({ roleId: 'witch', members: [1], poisonTarget: 3 }, true, false, {
    gameMode: 'single', selectedRoles: [], night: 1,
    actionsThisNight: [{ roleId: 'witch', members: [1], saveTarget: 2 }],
  }));
});

test('common skill validator enforces living, self and consecutive target rules', () => {
  assert.ok(getSkillInputError(getRoleSkill('guard', 'guard.protect'), 2, { previousTargets: [2] }));
  assert.equal(getSkillInputError(getRoleSkill('guard', 'guard.protect'), 1, { actors: [1] }), null);
  assert.ok(getSkillInputError(getRoleSkill('cupid', 'cupid.link'), [1, 2], { actors: [1] }));
  assert.ok(getSkillInputError(getRoleSkill('witch', 'witch.poison'), 2, { deadPlayers: [2] }));
  assert.ok(getNightActionError({ roleId: 'guard', members: [1], protectTarget: 2 }, true, false, {
    gameMode: 'single', selectedRoles: [], previousActions: [{ roleId: 'guard', members: [1], protectTarget: 2 }],
  }));
});

test('generated controls preserve incomplete pairs for validation and shared knives stay separate', () => {
  const action = getNightSkillActionValues('magician', { swap: [2] });
  assert.deepEqual(action.magicianSwap, [2]);
  assert.ok(getNightActionError({ ...action, roleId: 'magician', members: [1] }));
  assert.ok(getNightControls('werewolf', { night: 1 }).some(control => control.skill.shared));
  assert.ok(getNightControls('tengu', { night: 1 }).every(control => !control.skill.shared));
  assert.equal(canSkillTriggerAt('dreamwalker', 'dreamwalker.chain', 'day'), false);
  assert.equal(canSkillTriggerAt('dreamwalker', 'dreamwalker.chain', 'night'), true);
});

test('meeting excludes the five independent wolves and wild child', () => {
  const members = Object.fromEntries(ROLES.map((role, index) => [role.id, [index + 1]]));
  const expected = ROLES.flatMap((role, index) =>
    role.team === 'wolf' && role.wolfMeeting === 'meets' ? [index + 1] : []);
  assert.deepEqual(getWolfNightParticipants('single', members), expected);
  assert.deepEqual(getWolfNightParticipants('single', { werewolf: [1], spirit_wolf: [2] }, {}, [], [1]), []);
});

test('dual meeting uses only activated wolf cards, including shapeshifter', () => {
  const cards = {
    1: { upper: 'villager', lower: 'werewolf' },
    2: { upper: 'wolf_king', lower: 'villager' },
    3: { upper: 'werewolf', lower: 'werewolf' },
    4: { upper: 'spirit_wolf', lower: 'fire_wolf' },
    5: { upper: 'villager', lower: 'shapeshifter' },
  };
  assert.deepEqual(getWolfNightParticipants('dual', {}, cards, [2, 3], [3]), []);
  assert.deepEqual(getWolfNightParticipants('dual', {}, cards, [1, 2, 3, 5], [3]), [1, 5]);
});

test('first-night confirmations skip only in single mode after night one', () => {
  for (const role of ['thief', 'bear_tamer', 'bishop', 'old_rogue', 'idiot', 'wild_child', 'knight']) {
    assert.equal(shouldSkipNightConfirmation(role, 1, 'single'), false);
    assert.equal(shouldSkipNightConfirmation(role, 2, 'single'), true);
    assert.equal(shouldSkipNightConfirmation(role, 2, 'dual'), false);
  }
  assert.equal(shouldSkipNightConfirmation('dreamwalker', 2, 'single'), false);
});

test('mandatory actions cannot pass or submit duplicate lovers', () => {
  for (const roleId of ['thief', 'cupid', 'dreamwalker']) {
    assert.ok(getNightActionError({ roleId, members: [1] }));
  }
  for (const linkTargets of [[2, 2], [2, 3, 2]]) {
    assert.ok(getNightActionError({ roleId: 'cupid', members: [1], linkTargets }));
  }
  assert.equal(getNightActionError({ roleId: 'cupid', members: [1], linkTargets: [2, 3] }), null);
  assert.equal(getNightActionError({ roleId: 'dreamwalker', members: [1], dreamwalkerTarget: 2 }), null);
  assert.equal(getNightActionError({ roleId: 'thief', members: [1], thiefRole: 'seer', thiefUnusedRole: 'villager' }), null);
});

test('other-player skills reject self targets before magic swaps', () => {
  for (const [roleId, field] of [['dreamwalker', 'dreamwalkerTarget'], ['witch', 'poisonTarget'], ['witch', 'saveTarget'], ['slave_trader', 'slaveTarget'], ['crow', 'surroundTarget']]) {
    assert.ok(getNightActionError({ roleId, members: [1], [field]: 1 }));
  }
  assert.ok(getNightActionError({ roleId: 'cupid', members: [1], linkTargets: [1, 2] }));
  assert.equal(getNightActionError({ roleId: 'guard', members: [1], protectTarget: 1 }), null);
});

test('dead, absent, or sealed mandatory actors may skip', () => {
  assert.equal(getNightActionError({ roleId: 'dreamwalker', members: [] }), null);
  assert.equal(getNightActionError({ roleId: 'dreamwalker', members: [1] }, false), null);
  assert.equal(getNightActionError({ roleId: 'guard', members: [1] }), null);
});

test('store rejects invalid input without recording or consuming potions', () => {
  const store = useGameStore.getState();
  assert.equal(store.recordAction({ roleId: 'witch', members: [1], poisonTarget: 1 }), false);
  assert.equal(store.recordAction({ roleId: 'cupid', members: [1] }), false);
  assert.deepEqual(useGameStore.getState().nightActions, []);
  assert.equal(useGameStore.getState().poisonUsed, false);
  assert.equal(store.recordAction({ roleId: 'witch', members: [1], poisonTarget: 2 }), true);
  assert.equal(useGameStore.getState().poisonUsed, true);
});

test('cupid cannot replace lovers on a later night, but same-night edits remain possible', () => {
  const record = { nightNumber: 1, actions: [{ roleId: 'cupid', members: [1], linkTargets: [2, 3] }], summary: [] };
  assert.equal(hasUsedNightSkill('cupid', [record], 1), false);
  assert.equal(hasUsedNightSkill('cupid', [record], 2), true);
  useGameStore.setState({ currentNight: 2, nightHistory: [record], cupidLovers: [2, 3] });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'cupid', members: [1], linkTargets: [4, 5] }), true);
  assert.deepEqual(useGameStore.getState().cupidLovers, [2, 3]);
  assert.equal(useGameStore.getState().nightActions[0].linkTargets, undefined);
});

test('sealed mandatory skill records a skip and never applies its target', () => {
  useGameStore.setState({ currentStep: 1, roleMembersMap: { mummy: [4], cupid: [1] }, nightActions: [{ roleId: 'mummy', members: [4], mummySealedRole: 'cupid' }] });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'cupid', members: [1], linkTargets: [2, 3] }), true);
  assert.equal(useGameStore.getState().cupidLovers, null);
  assert.equal(useGameStore.getState().nightActions[1].linkTargets, undefined);
});

test('later single-mode confirmation keeps passive bear members', () => {
  useGameStore.setState({ currentNight: 2 });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'bear_tamer', members: [1] }), true);
  assert.deepEqual(useGameStore.getState().nightActions[0].members, [1]);
  assert.equal(useGameStore.getState().recordAction({ roleId: 'thief', members: [2] }), true);
});

test('every role has explicit common fields and a unique ID', () => {
  assert.equal(new Set(ROLES.map(role => role.id)).size, ROLES.length);
  for (const role of ROLES) {
    for (const key of ['team', 'sideCategory', 'seerResult', 'selfDestruct', 'wolfMeeting', 'nightStep', 'victoryAffiliation', 'dualIdentity', 'isExtraOption']) {
      assert.notEqual(role[key], undefined, `${role.id}.${key}`);
    }
    assert.equal(typeof role.defaultOrder, 'number');
  }
});

test('wild child check result stays separate from team and elimination category', () => {
  assert.equal(getRoleTeam('wild_child'), 'village');
  assert.equal(isWolfCheckRole('wild_child'), true);
  assert.equal(isGodRoleId('wild_child'), false);
  assert.equal(isVillagerLikeRoleId('wild_child'), true);
  assert.equal(canRoleSelfDestruct('wild_child'), false);
  assert.equal(computeBearTamerResult([1], { bear_tamer: [1], wild_child: [2] }, {}, [], [], 4), 'growl');
});

test('golden baby is a villager marker, not an extra ordinary role card', () => {
  assert.equal(getRole('golden_baby').sideCategory, 'villager');
  assert.equal(getRole('golden_baby').isExtraOption, true);
  assert.equal(isGodRoleId('golden_baby'), false);
  assert.equal(isVillagerLikeRoleId('golden_baby'), false);
  assert.equal(getRole('golden_baby').victoryAffiliation, 'special');
});

test('self destruct reads its own field instead of assuming the team', () => {
  assert.equal(canRoleSelfDestruct('werewolf'), true);
  assert.equal(selfDestructEndsDay('werewolf'), true);
  assert.equal(canRoleSelfDestruct('old_rogue'), true);
  assert.equal(selfDestructEndsDay('old_rogue'), false);
  for (const role of ['seer', 'unknown', undefined]) {
    assert.equal(canRoleSelfDestruct(role), false);
    assert.equal(selfDestructEndsDay(role), false);
  }
});

test('meeting follows its field, so a known location alone does not join shared knife', () => {
  const role = getRole('werewolf');
  const original = role.wolfMeeting;
  try {
    role.wolfMeeting = 'known_to_wolves';
    assert.deepEqual(getWolfNightParticipants('single', { werewolf: [1] }), []);
  } finally { role.wolfMeeting = original; }
});

test('single-only restrictions apply to state writes and night action eligibility', () => {
  useGameStore.setState({ gameMode: 'dual' });
  for (const roleId of ['spirit_wolf', 'shaman', 'slave_trader']) {
    assert.equal(isRoleAvailableInMode(roleId, 'single'), true);
    assert.equal(isRoleAvailableInMode(roleId, 'dual'), false);
    useGameStore.getState().setRoleMembers(roleId, [1]);
    useGameStore.getState().setPlayerCardRole(1, 'upper', roleId);
    assert.equal(useGameStore.getState().roleMembersMap[roleId], undefined);
    assert.deepEqual(getActiveNightRoleMembers(roleId, [1], 'dual'), []);
    assert.equal(canAssignNightRolePosition(roleId, 1, 'dual'), false);
  }
  assert.equal(useGameStore.getState().playerCardMap[1], undefined);
});

test('forced card slots are shared by assignment and active role detection', () => {
  useGameStore.setState({ gameMode: 'dual' });
  assert.equal(getForcedCardSlot('thief'), 'upper');
  assert.equal(getForcedCardSlot('shapeshifter'), 'lower');
  assert.equal(getForcedCardSlot('sharpshooter'), 'lower');
  useGameStore.getState().setRoleMembers('sharpshooter', [1]);
  assert.equal(useGameStore.getState().playerCardMap[1].lower, 'sharpshooter');
  assert.deepEqual(getActiveNightRoleMembers('sharpshooter', [1], 'dual', {}, {}, []), []);
  assert.deepEqual(getActiveNightRoleMembers('sharpshooter', [1], 'dual', {}, {}, [1]), [1]);
  useGameStore.getState().setPlayerCardRole(2, 'upper', 'sharpshooter');
  assert.equal(useGameStore.getState().playerCardMap[2], undefined);
});

test('night order uses role data and mode restrictions', () => {
  useGameStore.setState({ gameMode: 'dual', goldenBabyConfig: { min: 0, max: 0 }, selectedRoles: [
    { roleId: 'villager', count: 1 }, { roleId: 'seer', count: 1 },
    { roleId: 'spirit_wolf', count: 1 }, { roleId: 'guard', count: 1 },
  ] });
  useGameStore.getState().initNightOrder();
  assert.deepEqual(useGameStore.getState().nightOrder, ['guard', 'seer']);
  assert.equal(hasNightStep('villager'), false);
  assert.equal(hasNightStep('idiot'), true);
});

test('thief transformation and fire wolf effects resolve actual role before reading metadata', () => {
  assert.equal(getRole('thief').team, 'conditional');
  assert.equal(getRole('thief').sideCategory, 'conditional');
  useGameStore.getState().setRoleMembers('thief', [1]);
  useGameStore.getState().transformThief([1], 'werewolf');
  assert.deepEqual(getWolfNightParticipants('single', useGameStore.getState().roleMembersMap), [1]);
  assert.equal(getRoleTeam(useGameStore.getState().playerCardMap[1].upper), 'wolf');
  const burntRole = getFireWolfEffectiveRole(2, 'seer', 'single', [], [
    { player: 2, slot: 'single', originalRoleId: 'seer', night: 1, step: 1 },
  ]);
  assert.equal(isGodRoleId(burntRole), false);
  assert.equal(isVillagerLikeRoleId(burntRole), true);
});

test('victory uses god/villager categories and does not invent special wins', () => {
  const game = {
    gameMode: 'single', singleWinRule: 'side',
    selectedRoles: ['werewolf', 'seer', 'wild_child', 'golden_baby', 'cupid'].map(roleId => ({ roleId, count: 1 })),
    roleMembersMap: { werewolf: [1], seer: [2], wild_child: [3], golden_baby: [4], cupid: [5] },
    deadPlayers: [2], upperDeadPlayers: [], playerCardMap: {}, goldenBabyPlayers: [4],
  };
  // 預言家死亡、丘比特存活時，丘比特在屠邊計算中算神職，因此尚未狼人屠邊勝
  assert.equal(computeWinResult(game), null);
  assert.equal(computeWinResult({ ...game, deadPlayers: [2, 5] }).winner, 'wolf');
  assert.equal(computeWinResult({ ...game, deadPlayers: [4, 5] }), null);
  const thiefGame = { ...game, deadPlayers: [2, 5], selectedRoles: [...game.selectedRoles, { roleId: 'thief', count: 1 }], roleMembersMap: { ...game.roleMembersMap, thief: [6] } };
  assert.equal(computeWinResult(thiefGame), null);
});

test('thief requires both cards, rejects ignoring a wolf, and permits two cards of the same role', () => {
  assert.ok(getNightActionError({ roleId: 'thief', members: [1], thiefRole: 'seer' }));
  assert.ok(getNightActionError({ roleId: 'thief', members: [1], thiefRole: 'seer', thiefUnusedRole: 'werewolf' }));
  const action = { roleId: 'thief', members: [1], thiefRole: 'werewolf', thiefUnusedRole: 'werewolf' };
  assert.equal(getNightActionError(action, true, false, { gameMode: 'single', selectedRoles: [{ roleId: 'werewolf', count: 2 }] }), null);
  assert.ok(getNightActionError(action, true, false, { gameMode: 'single', selectedRoles: [{ roleId: 'werewolf', count: 1 }] }));
});

test('thief discarded cards leave the win counts without modifying the original configuration', () => {
  const selectedRoles = [{ roleId: 'thief', count: 1 }, { roleId: 'werewolf', count: 2 }, { roleId: 'seer', count: 1 }, { roleId: 'villager', count: 1 }];
  const action = { roleId: 'thief', members: [1], thiefRole: 'werewolf', thiefUnusedRole: 'werewolf' };
  const history = [{ nightNumber: 1, actions: [action], summary: [] }];
  assert.deepEqual(getInPlayRoleEntries(selectedRoles, [action], history), [{ roleId: 'werewolf', count: 1 }, { roleId: 'seer', count: 1 }, { roleId: 'villager', count: 1 }]);
  assert.equal(selectedRoles[1].count, 2);
  assert.equal(computeWinResult({ gameMode: 'single', singleWinRule: 'edge', selectedRoles, nightActions: [action], nightHistory: history,
    roleMembersMap: { thief: [], werewolf: [1], seer: [2], villager: [3] }, playerCardMap: {}, deadPlayers: [1], upperDeadPlayers: [], goldenBabyPlayers: [] }).winner, 'village');
  assert.equal(computeWinResult({ gameMode: 'dual', singleWinRule: 'edge', selectedRoles, nightHistory: history,
    roleMembersMap: {}, playerCardMap: { 1: { upper: 'werewolf', lower: 'villager' } }, deadPlayers: [], upperDeadPlayers: [1], goldenBabyPlayers: [] }).winner, 'village');
});

test('partial pair selections and activated skills without targets are rejected', () => {
  for (const action of [
    { roleId: 'magician', members: [1], magicianSwap: [2] },
    { roleId: 'anubis', members: [1], anubisTargets: [2] },
    { roleId: 'witch', members: [1], witchChoice: 'poison' },
    { roleId: 'blind_swordsman', members: [1], blindSwordsmanMode: 'kill' },
  ]) {
    assert.ok(getNightActionError(action));
    assert.equal(useGameStore.getState().recordAction(action), false);
  }
  assert.ok(getNightActionError({ roleId: 'sharpshooter', members: [1], sharpshooterDeclared: true }, true, true));
  assert.equal(getNightActionError({ roleId: 'magician', members: [1] }), null);
  assert.equal(getNightActionError({ roleId: 'anubis', members: [1], anubisTargets: [2, 3] }), null);
});

test('tengu joins the shared knife and gets exactly one extra joining-night knife', () => {
  const selectedRoles = [{ roleId: 'tengu', count: 1 }, { roleId: 'werewolf', count: 1 }];
  const roleMembersMap = { tengu: [1], werewolf: [2] };
  const game = { gameMode: 'single', selectedRoles, roleMembersMap, playerCardMap: {}, upperDeadPlayers: [], deadPlayers: [2], actingTenguPlayers: [1], currentNight: 2 };
  assert.equal(getTenguKillAllowance(game), 1);
  assert.deepEqual(getWolfNightParticipants('single', roleMembersMap, {}, [], [2], { selectedRoles }), [1]);
  useGameStore.setState({ ...game, currentStep: 0 });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'tengu', members: [1], tenguKillTargets: [3] }), true);
  useGameStore.setState({ currentStep: 1 });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'werewolf', members: [1], killTarget: 4 }), true);
  const record = useGameStore.getState().finishNight();
  assert.deepEqual(new Set(computeNightDeaths(record.actions, roleMembersMap)), new Set([3, 4]));
  assert.equal(getTenguKillAllowance({ ...game, currentNight: 3, nightHistory: [record] }), 0);
  assert.deepEqual(getWolfNightParticipants('single', roleMembersMap, {}, [], [2], { selectedRoles, currentNight: 3, nightHistory: [record] }), [1]);
});

test('unknown wolf positions cannot trigger all-teammates-dead entry', () => {
  const selectedRoles = [{ roleId: 'tengu', count: 1 }, { roleId: 'werewolf', count: 2 }];
  const members = { tengu: [1], werewolf: [2] };
  assert.deepEqual(getWolfNightParticipants('single', members, {}, [], [2], { selectedRoles }), []);
  assert.equal(getTenguKillAllowance({ gameMode: 'single', selectedRoles, roleMembersMap: members, playerCardMap: {}, upperDeadPlayers: [], deadPlayers: [2], actingTenguPlayers: [1] }), 0);
});

test('fire wolf joins after spending its skill even if the target was not a god', () => {
  const selectedRoles = [{ roleId: 'fire_wolf', count: 1 }, { roleId: 'werewolf', count: 1 }];
  const members = { fire_wolf: [1], werewolf: [2], villager: [3] };
  assert.deepEqual(getWolfNightParticipants('single', members, {}, [], [], { selectedRoles }), [2]);
  useGameStore.setState({ selectedRoles, roleMembersMap: members });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'fire_wolf', members: [1], fireWolfTarget: 3 }), true);
  assert.deepEqual(getWolfNightParticipants('single', members, {}, [], [], { selectedRoles, fireWolfUsed: useGameStore.getState().fireWolfUsed }), [1, 2]);
});

test('spirit wolf joins after teammates die but cannot mimic exploded wolves or living players', () => {
  const selectedRoles = [{ roleId: 'spirit_wolf', count: 1 }, { roleId: 'werewolf', count: 1 }];
  const members = { spirit_wolf: [1], werewolf: [2], seer: [3] };
  const deaths = [{ night: 1, timing: 'day', player: 2, cause: '警上自爆' }, { night: 1, timing: 'night', player: 3, cause: '狼刀' }];
  assert.equal(isSpiritWolfMimicTargetAllowed(2, [2, 3], deaths, members), false);
  assert.equal(isSpiritWolfMimicTargetAllowed(3, [2, 3], deaths, members), true);
  assert.equal(isSpiritWolfMimicTargetAllowed(3, [2], deaths, members), false);
  assert.deepEqual(getWolfNightParticipants('single', members, {}, [], [2], { selectedRoles }), [1]);
  useGameStore.setState({ selectedRoles, roleMembersMap: members, deadPlayers: [2, 3], deathRecords: deaths });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'spirit_wolf', members: [1], spiritWolfMimicTarget: 2 }), false);
  assert.equal(useGameStore.getState().recordAction({ roleId: 'spirit_wolf', members: [1], spiritWolfMimicTarget: 3 }), true);
});

test('shared knife step exists even without an ordinary werewolf card', () => {
  useGameStore.setState({ gameMode: 'single', selectedRoles: [{ roleId: 'gargoyle', count: 1 }] });
  useGameStore.getState().initNightOrder();
  assert.deepEqual(useGameStore.getState().nightOrder, ['gargoyle', 'werewolf']);
});

test('rewinding a joining step restores the unused tengu bonus', () => {
  const selectedRoles = [{ roleId: 'tengu', count: 1 }, { roleId: 'werewolf', count: 1 }];
  useGameStore.setState({ selectedRoles, nightOrder: ['tengu', 'werewolf'], roleMembersMap: { tengu: [1], werewolf: [2] }, deadPlayers: [2], currentNight: 2 });
  useGameStore.getState().captureNightStepSnapshot(0);
  useGameStore.getState().recordAction({ roleId: 'tengu', members: [1], tenguKillTargets: [3] });
  useGameStore.getState().finishNight();
  useGameStore.getState().rewindNightStep(0);
  assert.deepEqual(useGameStore.getState().nightHistory, []);
  assert.deepEqual(useGameStore.getState().nightActions, []);
});

test('thief selection, discarded deck and transformed role all rewind together', () => {
  const selectedRoles = [{ roleId: 'thief', count: 1 }, { roleId: 'werewolf', count: 2 }, { roleId: 'villager', count: 2 }];
  useGameStore.setState({ selectedRoles, nightOrder: ['thief', 'werewolf'], roleMembersMap: { thief: [1] }, playerCardMap: { 1: { upper: 'thief' } } });
  useGameStore.getState().captureNightStepSnapshot(0);
  assert.equal(useGameStore.getState().recordAction({ roleId: 'thief', members: [1], thiefRole: 'werewolf', thiefUnusedRole: 'werewolf' }), true);
  useGameStore.getState().transformThief([1], 'werewolf');
  const record = useGameStore.getState().finishNight();
  assert.equal(record.actions[0].thiefUnusedRole, 'werewolf');
  assert.equal(getInPlayRoleEntries(selectedRoles, record.actions, [record]).find(role => role.roleId === 'werewolf').count, 1);
  assert.equal(useGameStore.getState().playerCardMap[1].upper, 'werewolf');
  useGameStore.getState().rewindNightStep(0);
  assert.equal(useGameStore.getState().playerCardMap[1].upper, 'thief');
  assert.deepEqual(getInPlayRoleEntries(selectedRoles, useGameStore.getState().nightActions, useGameStore.getState().nightHistory), selectedRoles);
});

test('a living lower wolf card blocks dual tengu entry until that card also dies', () => {
  const selectedRoles = [{ roleId: 'tengu', count: 1 }, { roleId: 'werewolf', count: 2 }];
  const cards = { 1: { upper: 'tengu', lower: 'villager' }, 2: { upper: 'werewolf', lower: 'werewolf' } };
  assert.deepEqual(getWolfNightParticipants('dual', {}, cards, [2], [], { selectedRoles }), [2]);
  assert.deepEqual(getWolfNightParticipants('dual', {}, cards, [], [2], { selectedRoles }), [1]);
});

test('dreamwalker carries only on night deaths, including delayed night announcements', () => {
  const actions = [{ roleId: 'dreamwalker', members: [1], dreamwalkerTarget: 2 }];
  const members = { dreamwalker: [1], villager: [2] };
  assert.deepEqual(resolveAutomaticDeathRounds([1], 'day', actions, members), [[1]]);
  assert.deepEqual(resolveAutomaticDeathRounds([1], 'night', actions, members), [[1], [2]]);
  assert.deepEqual(resolveAutomaticDeathRounds([1], 'night', [...actions, { roleId: 'blood_moon', members: [3], bloodMoonActivated: true }], members), [[1], [2]]);
  const cards = { 1: { upper: 'dreamwalker', lower: 'villager' }, 2: { upper: 'villager', lower: 'seer' } };
  assert.deepEqual(resolveAutomaticDeathRounds([1], 'day', actions, members, cards, [], [], undefined, null, 'dual'), [[1]]);
});

test('daytime lover chains remain, without being mislabeled as dreamwalker carry', () => {
  const actions = [{ roleId: 'dreamwalker', members: [1], dreamwalkerTarget: 2 }];
  const members = { dreamwalker: [1], villager: [2] };
  const rounds = resolveAutomaticDeathRounds([1], 'day', actions, members, {}, [], [], undefined, [1, 2]);
  assert.deepEqual(rounds, [[1], [2]]);
  const causes = buildDeathCauseMap(rounds, { 1: '放逐' }, actions, members, {}, [], [1, 2], 'single', [], 'day');
  assert.match(causes[2], /戀人殉情/);
  assert.doesNotMatch(causes[2], /攝夢人/);
});

test('cupid is restricted to single-identity mode and single_only visible count is 23', () => {
  assert.equal(getRole('cupid')?.dualIdentity, 'single_only');
  assert.equal(isRoleAvailableInMode('cupid', 'dual'), false);
  assert.equal(isRoleAvailableInMode('cupid', 'single'), true);
  assert.equal(ROLES.filter(r => !r.hiddenFromSetup && r.dualIdentity === 'single_only').length, 23);
});

test('loading a dual config drops roles that are now single-only, such as cupid', () => {
  const base = { name: '舊雙身分配置', playerCount: 6, goldenBabyConfig: { min: 0, max: 0 }, singleWinRule: 'edge' };
  useGameStore.getState().applyConfig({ ...base, mode: 'dual', selectedRoles: [{ roleId: 'cupid', count: 1 }, { roleId: 'werewolf', count: 3 }, { roleId: 'villager', count: 8 }] });
  assert.equal(useGameStore.getState().selectedRoles.some(r => r.roleId === 'cupid'), false);
  assert.equal(useGameStore.getState().selectedRoles.find(r => r.roleId === 'werewolf')?.count, 3);
  useGameStore.getState().applyConfig({ ...base, mode: 'single', selectedRoles: [{ roleId: 'cupid', count: 1 }, { roleId: 'werewolf', count: 2 }, { roleId: 'villager', count: 6 }] });
  assert.equal(useGameStore.getState().selectedRoles.find(r => r.roleId === 'cupid')?.count, 1);
});
