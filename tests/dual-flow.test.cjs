require('./load-typescript.cjs');
const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');
const { useGameStore, getWolfNightParticipants } = require('../src/store/gameStore.ts');
const { ROLES, getRoleSkill } = require('../src/data/roles.ts');
const { createDualFlow, advanceDualStage, resolveNight, activeCard, cardRole, livingPlayers,
  deathProjection, answerChoice, choiceTargets, useDaySkill, votePlayer, electSheriff,
  voteTargets, recordMonkVote, registerActiveRole, buildNightAgenda } = require('../src/game/dualFlow.ts');

function fixture(overrides = {}) {
  const cards = overrides.cards ?? {
    1: { upper: 'hunter', lower: 'seer' }, 2: { upper: 'werewolf', lower: 'villager' },
    3: { upper: 'villager', lower: 'werewolf' }, 4: { upper: 'guard', lower: 'villager' },
    5: { upper: 'villager', lower: 'villager' }, 6: { upper: 'villager', lower: 'villager' },
  };
  const counts = new Map();
  for (const pair of Object.values(cards)) for (const role of Object.values(pair)) counts.set(role, (counts.get(role) ?? 0) + 1);
  const members = {};
  for (const [text, pair] of Object.entries(cards)) for (const role of Object.values(pair)) members[role] = [...new Set([...(members[role] ?? []), Number(text)])];
  return createDualFlow({ night: 1, playerCount: Object.keys(cards).length, selectedRoles: [...counts].map(([roleId, count]) => ({ roleId, count })),
    cards, members, upperDead: [], dead: [], actions: [], history: [], goldenBabies: [5], burns: [],
    sheriff: null, usedSkills: [], bishops: [], sheriffExplosionRule: 'none', sheriffExplosionCount: 0, sheriffBadgeDestroyed: false,
    ...overrides,
  });
}
function passChoices(flow) {
  let guard = 0;
  while (flow.pending.length && !flow.winner) {
    assert.ok(guard++ < 100, 'death choices must terminate');
    const choice = flow.pending[0];
    flow = answerChoice(flow, choice.kind === 'bishop' ? choiceTargets(flow, choice)[0] ?? null : null);
  }
  return flow;
}
function morning(flow) {
  flow = advanceDualStage(flow); // sheriff -> night result
  flow = advanceDualStage(flow); // settle, or fake announcement
  flow = passChoices(flow);
  if (flow.stage === 'night_results') flow = advanceDualStage(flow);
  assert.equal(flow.stage, 'day_switch');
  return advanceDualStage(flow);
}
beforeEach(() => useGameStore.getState().resetGameProgress());

test('night deaths stay deferred through election and lower cards activate only at the switch', () => {
  let flow = fixture({ actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }] });
  assert.equal(flow.stage, 'sheriff');
  assert.equal(flow.deaths.length, 0);
  assert.equal(cardRole(flow, activeCard(flow, 1)), 'hunter');
  flow = advanceDualStage(flow);
  flow = advanceDualStage(flow);
  assert.equal(flow.pending[0].kind, 'hunter');
  assert.equal(cardRole(flow, activeCard(flow, 1)), 'hunter');
  assert.equal(advanceDualStage(flow), flow, 'cannot switch with unresolved choices');
  flow = answerChoice(flow, null);
  flow = advanceDualStage(flow);
  assert.equal(cardRole(flow, activeCard(flow, 1)), 'hunter');
  flow = advanceDualStage(flow);
  assert.equal(flow.stage, 'speech');
  assert.equal(cardRole(flow, activeCard(flow, 1)), 'seer');
});

test('a victory from the death batch stops a dead hunter from shooting', () => {
  let flow = fixture({ cards: { 1: { upper: 'villager', lower: 'hunter' }, 2: { upper: 'werewolf', lower: 'villager' } }, upperDead: [1], goldenBabies: [1], actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }] });
  flow = resolveNight(flow);
  assert.equal(flow.winner.winner, 'wolf');
  assert.deepEqual(flow.pending, []);
  assert.equal(flow.stage, 'ended');
  assert.equal(answerChoice(flow, 2), flow);
});

test('simultaneous hunter choices resolve as a batch, never by selection order', () => {
  const cards = { 1: { upper: 'villager', lower: 'hunter' }, 2: { upper: 'villager', lower: 'hunter' }, 3: { upper: 'villager', lower: 'werewolf' }, 4: { upper: 'villager', lower: 'villager' } };
  const start = fixture({ cards, upperDead: [1,2,3,4], goldenBabies: [4], actions: [{ roleId: 'werewolf', members: [3], killTarget: 1 }, { roleId: 'witch', members: [4], poisonTarget: 2 }] });
  let a = resolveNight(start);
  assert.equal(a.pending.length, 1, 'poisoned hunter cannot shoot');
  // Use two independent wolf knife sources to produce two shootable hunters.
  let both = fixture({ cards, upperDead: [1,2,3,4], goldenBabies: [4], actions: [{ roleId: 'werewolf', members: [3], killTarget: 1 }, { roleId: 'tengu', members: [3], tenguKillTargets: [2] }] });
  both = resolveNight(both);
  assert.equal(both.pending.length, 2);
  a = answerChoice(both, 3);
  assert.equal(a.deaths.length, 2, 'first shot is held until all same-batch choices are submitted');
  a = answerChoice(a, 4);
  let b = answerChoice(answerChoice(both, 4), 3);
  assert.equal(a.winner.winner, 'wolf');
  assert.deepEqual(a.winner, b.winner);
  assert.deepEqual(deathProjection(a), deathProjection(b));
});

test('day self-destruction supersedes the same card pending night death without killing its lower card', () => {
  let flow = fixture({ actions: [{ roleId: 'werewolf', members: [2], killTarget: 2 }] });
  flow = useDaySkill(flow, 2, 'self_destruct');
  assert.equal(flow.deaths[0].timing, 'day');
  flow = passChoices(flow);
  flow = advanceDualStage(flow);
  assert.equal(flow.deaths.filter(death => death.timing === 'night').length, 0);
  assert.equal(flow.winner, null);
  flow = advanceDualStage(flow);
  flow = advanceDualStage(flow);
  assert.equal(flow.stage, 'night_switch');
  assert.equal(activeCard(flow, 2).slot, 'upper');
  flow = advanceDualStage(flow);
  assert.equal(activeCard(flow, 2).slot, 'lower');
  assert.ok(livingPlayers(flow).includes(2));
});

test('blood moon fake result performs no death resolution; true results have an extra day switch', () => {
  let flow = fixture({ actions: [{ roleId: 'blood_moon', members: [2], bloodMoonActivated: true }, { roleId: 'werewolf', members: [2], killTarget: 1 }] });
  flow = morning(flow);
  assert.equal(flow.stage, 'speech');
  assert.equal(flow.deaths.length, 0);
  assert.equal(flow.nightResolved, false);
  assert.equal(activeCard(flow, 1).slot, 'upper');
  flow = advanceDualStage(flow);
  flow = votePlayer(flow, null);
  assert.equal(flow.stage, 'blood_results');
  flow = advanceDualStage(flow);
  assert.equal(flow.pending[0].kind, 'hunter');
  flow = answerChoice(flow, null);
  flow = advanceDualStage(flow);
  assert.equal(flow.stage, 'blood_switch');
  assert.equal(activeCard(flow, 1).slot, 'upper');
  flow = advanceDualStage(flow);
  assert.equal(activeCard(flow, 1).slot, 'lower');
  assert.equal(flow.stage, 'night_switch');
  flow = advanceDualStage(flow);
  assert.equal(flow.stage, 'next_night');
});

test('blood moon respects day priority for every cause, including a voted hunter and a knight duel', () => {
  let flow = fixture({ actions: [{ roleId: 'blood_moon', members: [2], bloodMoonActivated: true }, { roleId: 'werewolf', members: [2], killTarget: 1 }] });
  flow = advanceDualStage(morning(flow));
  flow = votePlayer(flow, 1);
  assert.equal(flow.pending[0].timing, 'day');
  flow = answerChoice(flow, null);
  flow = advanceDualStage(flow);
  assert.equal(flow.deaths.length, 1);
  assert.equal(flow.deaths[0].timing, 'day');
  assert.deepEqual(flow.pending, []);
});

test('night hunter shots respect swaps, dream protection and passive immunity but not guard-only shields', () => {
  const actions = [{ roleId: 'werewolf', members: [2], killTarget: 1 }, { roleId: 'guard', members: [4], protectTarget: 3 }];
  let flow = resolveNight(fixture({ actions }));
  flow = answerChoice(flow, 3);
  assert.ok(flow.deaths.some(death => death.player === 3), 'guard cannot stop a hunter bullet');
  flow = resolveNight(fixture({ actions: [...actions, { roleId: 'dreamwalker', members: [4], dreamwalkerTarget: 3 }] }));
  flow = answerChoice(flow, 3);
  assert.ok(!flow.deaths.some(death => death.player === 3));
  flow = resolveNight(fixture({ actions: [...actions, { roleId: 'magician', members: [4], magicianSwap: [3, 6] }] }));
  flow = answerChoice(flow, 3);
  assert.ok(flow.deaths.some(death => death.player === 6));
  assert.ok(!flow.deaths.some(death => death.player === 3));
});

test('a dormant lower wolf neither meets nor grants a knife before activation', () => {
  const cards = { 1: { upper: 'villager', lower: 'werewolf' }, 2: { upper: 'werewolf', lower: 'villager' } };
  assert.deepEqual(getWolfNightParticipants('dual', {}, cards, [], []), [2]);
  assert.deepEqual(getWolfNightParticipants('dual', {}, cards, [1], []), [1,2]);
});

test('card-specific death skills, passive immunity and mandatory targets match all available role metadata', () => {
  for (const role of ROLES) for (const skill of role.skills) {
    assert.ok(skill.execution, skill.id);
    assert.equal(typeof skill.resolutionPriority, 'number', skill.id);
    if (skill.execution === 'death') assert.ok(['before_win', 'after_win'].includes(skill.deathTiming), skill.id);
  }
  assert.equal(getRoleSkill('dreamwalker', 'dreamwalker.chain').deathTiming, 'before_win');
  assert.equal(getRoleSkill('hunter', 'hunter.shoot').deathTiming, 'after_win');
  const agenda = buildNightAgenda([{ roleId: 'witch', members: [1], poisonTarget: 2 }, { roleId: 'magician', members: [3], magicianSwap: [2,4] }, { roleId: 'guard', members: [4], protectTarget: 2 }]);
  assert.deepEqual(agenda.map(task => task.priority), [20,30]);
  assert.equal(getRoleSkill('magician', 'magician.swap').execution, 'immediate');
});

test('guard blocks wolf knives only; skill knives and poison have their declared interaction types', () => {
  const cases = [
    ['werewolf', { killTarget: 1 }, 'seer', false],
    ['tengu', { tenguKillTargets: [1] }, 'seer', false],
    ['gargoyle', { gargoyleTarget: 1 }, 'seer', true],
    ['anubis', { anubisTargets: [1, 2] }, 'seer', true],
    ['witch_hunter', { witchHunterTarget: 1 }, 'werewolf', true],
    ['blind_swordsman', { blindSwordsmanMode: 'kill', blindSwordsmanTarget: 1 }, 'seer', true],
    ['witch', { poisonTarget: 1 }, 'seer', true],
  ];
  for (const [roleId, fields, victimRole, dies] of cases) {
    const cards = { 1: { upper: victimRole, lower: 'villager' }, 2: { upper: 'werewolf', lower: 'werewolf' }, 3: { upper: 'guard', lower: 'villager' }, 4: { upper: roleId, lower: 'villager' }, 5: { upper: 'villager', lower: 'villager' } };
    const flow = resolveNight(fixture({ cards, goldenBabies: [5], actions: [{ roleId: 'guard', members: [3], protectTarget: 1 }, { roleId, members: [4], ...fields }] }));
    assert.equal(flow.deaths.some(death => death.player === 1), dies, roleId);
  }
});

test('dream protection and scientist immunity stop each applicable source, while a dormant scientist does not', () => {
  for (const defense of ['dreamwalker', 'frankenstein', 'dormant']) {
    for (const [roleId, fields] of [['werewolf', { killTarget: 1 }], ['witch', { poisonTarget: 1 }], ['blind_swordsman', { blindSwordsmanMode: 'kill', blindSwordsmanTarget: 1 }]]) {
      const cards = { 1: { upper: defense === 'frankenstein' ? 'frankenstein' : 'seer', lower: 'frankenstein' }, 2: { upper: 'werewolf', lower: 'werewolf' }, 3: { upper: 'dreamwalker', lower: 'villager' }, 4: { upper: roleId, lower: 'villager' }, 5: { upper: 'villager', lower: 'villager' } };
      const actions = [{ roleId, members: [4], ...fields }, ...(defense === 'dreamwalker' ? [{ roleId: 'dreamwalker', members: [3], dreamwalkerTarget: 1 }] : [])];
      const flow = resolveNight(fixture({ cards, goldenBabies: [5], actions }));
      assert.equal(flow.deaths.some(death => death.player === 1), defense === 'dormant', `${roleId}/${defense}`);
    }
  }
});

test('night before-win dream chains resolve fully before hunter choices, and never on day deaths', () => {
  const cards = { 1: { upper: 'dreamwalker', lower: 'villager' }, 2: { upper: 'werewolf', lower: 'werewolf' }, 3: { upper: 'hunter', lower: 'villager' }, 4: { upper: 'villager', lower: 'villager' } };
  const actions = [{ roleId: 'werewolf', members: [2], killTarget: 1 }, { roleId: 'dreamwalker', members: [1], dreamwalkerTarget: 3 }];
  const flow = resolveNight(fixture({ cards, actions, goldenBabies: [4] }));
  assert.deepEqual(flow.deaths.map(death => death.player), [1, 3]);
  assert.equal(flow.pending[0].player, 3);
  let day = fixture({ cards, actions: [...actions, { roleId: 'blood_moon', members: [2], bloodMoonActivated: true }], goldenBabies: [4] });
  day = advanceDualStage(morning(day));
  day = votePlayer(day, 1);
  assert.deepEqual(day.deaths.map(death => death.player), [1]);
  assert.equal(day.pending.length, 0);
});

test('mummy suppresses sealed night death skills, but its seal does not persist into the day', () => {
  const actions = [{ roleId: 'mummy', members: [4], mummySealedRole: 'hunter' }, { roleId: 'werewolf', members: [2], killTarget: 1 }];
  let flow = resolveNight(fixture({ actions }));
  assert.equal(flow.pending.length, 0);
  flow = fixture({ actions: [...actions, { roleId: 'blood_moon', members: [2], bloodMoonActivated: true }] });
  flow = advanceDualStage(morning(flow));
  flow = votePlayer(flow, 1);
  assert.equal(flow.pending[0].kind, 'hunter');
  assert.equal(flow.pending[0].timing, 'day');
});

test('bishop inheritance and knight resources remain independent for duplicate cards', () => {
  let flow = fixture({ cards: { 1: { upper: 'bishop', lower: 'villager' }, 2: { upper: 'werewolf', lower: 'werewolf' }, 3: { upper: 'bishop', lower: 'knight' }, 4: { upper: 'knight', lower: 'villager' }, 5: { upper: 'villager', lower: 'villager' } }, actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }, { roleId: 'tengu', members: [2], tenguKillTargets: [3] }], goldenBabies: [5] });
  flow = resolveNight(flow);
  assert.equal(flow.pending.filter(choice => choice.kind === 'bishop').length, 2);
  flow = answerChoice(flow, 4);
  flow = answerChoice(flow, 5);
  assert.deepEqual(flow.bishops.map(bishop => bishop.player).sort(), [4,5]);
  flow = advanceDualStage(advanceDualStage(advanceDualStage(flow)));
  // The two dead bishops activate their lower cards only at the explicit switch.
  assert.equal(activeCard(flow, 3).slot, 'lower');
  const knight = useDaySkill(flow, 3, 'knight', 1);
  assert.ok(knight.usedSkills.includes('knight.duel:3:lower'));
  assert.ok(!knight.usedSkills.includes('knight.duel:4:upper'));
});

test('old rogue stage restrictions, idiot flip, crow card scope and monk vote records match their rules', () => {
  const cards = { 1: { upper: 'old_rogue', lower: 'villager' }, 2: { upper: 'werewolf', lower: 'werewolf' }, 3: { upper: 'idiot', lower: 'villager' }, 4: { upper: 'monk', lower: 'villager' }, 5: { upper: 'villager', lower: 'villager' } };
  let flow = fixture({ cards, goldenBabies: [5], actions: [{ roleId: 'crow', members: [2], surroundTarget: 3 }] });
  assert.equal(useDaySkill(flow, 1, 'self_destruct'), flow);
  flow = morning(flow);
  assert.ok(!voteTargets(flow).includes(3));
  flow = advanceDualStage(flow);
  flow = recordMonkVote(flow, 1);
  assert.deepEqual(flow.monkVoteCard, { player: 1, slot: 'upper' });
  assert.equal(useDaySkill(flow, 1, 'self_destruct'), flow);
  let idiot = advanceDualStage(morning(fixture({ cards, goldenBabies: [5] })));
  idiot = votePlayer(idiot, 3);
  assert.ok(!idiot.deaths.some(death => death.player === 3));
  assert.ok(idiot.usedSkills.includes('idiot.flip:3:upper'));
});

test('commit, in-day undo and day-to-night rollback restore the exact settlement state', () => {
  let flow = morning(fixture({ actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }] }));
  useGameStore.setState({ gameMode: 'dual', currentNight: 1, dualFlow: flow, dualFlowUndo: [], playerCardMap: flow.context.cards });
  const previous = JSON.parse(JSON.stringify(flow));
  flow = advanceDualStage(flow);
  useGameStore.getState().setDualFlow(flow);
  useGameStore.getState().undoDualFlow();
  assert.deepEqual(useGameStore.getState().dualFlow, previous);
  flow = advanceDualStage(previous);
  flow = votePlayer(flow, null);
  flow = advanceDualStage(flow);
  assert.equal(flow.stage, 'next_night');
  useGameStore.getState().setDualFlow(flow);
  assert.equal(useGameStore.getState().commitDualFlow(), true);
  assert.equal(useGameStore.getState().currentNight, 2);
  assert.equal(useGameStore.getState().dualFlow, null);
  assert.ok(useGameStore.getState().upperDeadPlayers.includes(1));
  assert.equal(useGameStore.getState().restoreDayCommitSnapshot(), true);
  assert.equal(useGameStore.getState().currentNight, 1);
  assert.equal(useGameStore.getState().dualFlow.stage, 'next_night');
});

test('night preparation is stored without applying deaths or declaring a winner', () => {
  const flow = fixture({ actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }] });
  useGameStore.setState({ gameMode: 'dual', playerCount: flow.context.playerCount, currentNight: 1,
    selectedRoles: flow.context.selectedRoles, playerCardMap: flow.context.cards, roleMembersMap: flow.context.members,
    nightActions: flow.context.actions, goldenBabyPlayers: [5],
  });
  const record = useGameStore.getState().finishNight();
  assert.deepEqual(record.settlement.primaryDeaths, [1]);
  assert.deepEqual(useGameStore.getState().upperDeadPlayers, []);
  assert.deepEqual(useGameStore.getState().deadPlayers, []);
  assert.equal(useGameStore.getState().winResult, null);
});

test('fire wolf immediate burn follows the already-active swap exactly once', () => {
  const cards = { 1: { upper: 'fire_wolf', lower: 'villager' }, 2: { upper: 'seer', lower: 'villager' }, 3: { upper: 'guard', lower: 'villager' }, 4: { upper: 'magician', lower: 'villager' } };
  useGameStore.setState({ gameMode: 'dual', playerCount: 4, playerCardMap: cards, roleMembersMap: { fire_wolf: [1], seer: [2], guard: [3], magician: [4] },
    currentStep: 1, nightActions: [{ roleId: 'magician', members: [4], magicianSwap: [2,3] }],
  });
  assert.equal(useGameStore.getState().recordAction({ roleId: 'fire_wolf', members: [1], fireWolfTarget: 2 }), true);
  assert.equal(useGameStore.getState().nightActions[1].fireWolfTarget, 3);
  assert.equal(useGameStore.getState().nightActions[1].immediateTargetsResolved, true);
  assert.deepEqual(useGameStore.getState().fireWolfBurnedCards, [{ player: 3, slot: 'upper' }]);
});

test('unknown active roles block settlement until the host records a valid configured card', () => {
  const full = fixture();
  let flow = fixture({ selectedRoles: full.context.selectedRoles, cards: { ...full.context.cards, 1: { lower: 'seer' } }, actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }] });
  assert.equal(resolveNight(flow), flow);
  assert.equal(registerActiveRole(flow, 1, 'sharpshooter'), flow);
  assert.equal(registerActiveRole(flow, 1, 'not_a_role'), flow);
  flow = registerActiveRole(flow, 1, 'hunter');
  flow = resolveNight(flow);
  assert.equal(flow.pending[0].kind, 'hunter');
});

test('a day-dead dreamwalker cannot create a suppressed night-death carry when blood moon resolves', () => {
  const cards = { 1: { upper: 'dreamwalker', lower: 'villager' }, 2: { upper: 'blood_moon', lower: 'werewolf' }, 3: { upper: 'hunter', lower: 'villager' }, 4: { upper: 'villager', lower: 'villager' } };
  let flow = fixture({ cards, goldenBabies: [4], actions: [{ roleId: 'blood_moon', members: [2], bloodMoonActivated: true }, { roleId: 'werewolf', members: [2], killTarget: 1 }, { roleId: 'dreamwalker', members: [1], dreamwalkerTarget: 3 }] });
  flow = votePlayer(advanceDualStage(morning(flow)), 1);
  flow = advanceDualStage(flow);
  assert.equal(flow.nightResolved, true);
  assert.deepEqual(flow.deaths.map(death => [death.player, death.timing]), [[1, 'day']]);
  assert.equal(flow.pending.length, 0);
});

test('sharpshooter executes only after a non-winning death batch and its shots do not bypass dream protection', () => {
  const cards = { 1: { upper: 'villager', lower: 'sharpshooter' }, 2: { upper: 'werewolf', lower: 'werewolf' }, 3: { upper: 'dreamwalker', lower: 'villager' }, 4: { upper: 'villager', lower: 'villager' } };
  let flow = fixture({ cards, upperDead: [1], goldenBabies: [4], actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }, { roleId: 'sharpshooter', members: [1], sharpshooterDeclared: true, sharpshooterTarget: 4 }, { roleId: 'dreamwalker', members: [3], dreamwalkerTarget: 4 }] });
  flow = resolveNight(flow);
  assert.ok(!flow.deaths.some(death => death.player === 4));
  flow = fixture({ cards, upperDead: [1], goldenBabies: [1], actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }, { roleId: 'sharpshooter', members: [1], sharpshooterDeclared: true, sharpshooterTarget: 2 }] });
  flow = resolveNight(flow);
  assert.equal(flow.winner.winner, 'wolf');
  assert.ok(!flow.deaths.some(death => death.player === 2));
});

test('inherited bishop ability is sealed by bishop kind, not by its current holders other role', () => {
  const bishops = [{ id: 'bishop.transfer:6:upper', player: 1, slot: 'upper' }];
  let flow = fixture({ bishops, actions: [{ roleId: 'mummy', members: [4], mummySealedRole: 'bishop' }, { roleId: 'werewolf', members: [2], killTarget: 1 }] });
  flow = resolveNight(flow);
  assert.ok(flow.pending.some(choice => choice.kind === 'hunter'));
  assert.ok(!flow.pending.some(choice => choice.kind === 'bishop'));
});

test('exhaustive small night interaction matrix never activates or kills dormant lower cards', () => {
  const defenses = [null, 'guard', 'dreamwalker'];
  for (let knife = 1; knife <= 6; knife++) for (let poison = 1; poison <= 6; poison++) for (const defense of defenses) {
    const actions = [{ roleId: 'werewolf', members: [2], killTarget: knife }, { roleId: 'witch', members: [4], poisonTarget: poison }];
    if (defense === 'guard') actions.push({ roleId: 'guard', members: [4], protectTarget: 1 });
    if (defense === 'dreamwalker') actions.push({ roleId: 'dreamwalker', members: [4], dreamwalkerTarget: 1 });
    let flow = resolveNight(fixture({ actions }));
    flow = passChoices(flow);
    assert.ok(flow.deaths.every(death => death.slot === 'upper'));
    assert.equal(new Set(flow.deaths.map(death => `${death.player}:${death.slot}`)).size, flow.deaths.length);
    assert.ok(Object.values(flow.activeSlots).every(slot => slot === 'upper'));
    assert.deepEqual(deathProjection(flow).deadPlayers, []);
    if (flow.winner) assert.equal(flow.pending.length, 0);
  }
});

test('white wolf brings a target only after a non-winning self-destruction; ordinary night death does not', () => {
  const cards = { 1: { upper: 'white_wolf', lower: 'villager' }, 2: { upper: 'werewolf', lower: 'werewolf' }, 3: { upper: 'villager', lower: 'villager' }, 4: { upper: 'villager', lower: 'villager' } };
  let flow = useDaySkill(fixture({ cards, goldenBabies: [4] }), 1, 'self_destruct');
  assert.equal(flow.pending[0].kind, 'white_wolf');
  flow = answerChoice(flow, 3);
  assert.ok(flow.deaths.some(death => death.player === 3 && death.timing === 'day'));
  flow = resolveNight(fixture({ cards, goldenBabies: [4], actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }] }));
  assert.ok(!flow.pending.some(choice => choice.kind === 'white_wolf'));
});

test('wolf king cannot shoot from self-destruction, but can shoot from an ordinary night knife', () => {
  const cards = { 1: { upper: 'wolf_king', lower: 'villager' }, 2: { upper: 'werewolf', lower: 'werewolf' }, 3: { upper: 'villager', lower: 'villager' }, 4: { upper: 'villager', lower: 'villager' } };
  let flow = useDaySkill(fixture({ cards, goldenBabies: [4] }), 1, 'self_destruct');
  assert.ok(!flow.pending.some(choice => choice.kind === 'wolf_king'));
  flow = resolveNight(fixture({ cards, goldenBabies: [4], actions: [{ roleId: 'werewolf', members: [2], killTarget: 1 }] }));
  assert.equal(flow.pending[0].kind, 'wolf_king');
});
