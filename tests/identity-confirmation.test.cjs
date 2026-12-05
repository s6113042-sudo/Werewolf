require('./load-typescript.cjs');
const assert = require('node:assert/strict');
const { test, beforeEach, afterEach } = require('node:test');
const { ROLES, getRole } = require('../src/data/roles.ts');
const { getIdentityConfirmations, canConfirmActiveCard } = require('../src/game/identityConfirmation.ts');
const { useGameStore } = require('../src/store/gameStore.ts');
const original = new Map(ROLES.map(role => [role.id, role.identityConfirmations]));
const roles = [{ roleId: 'seer', count: 1 }, { roleId: 'werewolf', count: 1 }, { roleId: 'guard', count: 1 }, { roleId: 'villager', count: 2 }];
const definition = () => ({ id: 'test_identity', title: '測試用提前確認', schedule: { maxTimes: 1 },
  steps: [{ id: 'wake', kind: 'role_positions', prompt: '分別確認角色', categories: ['god', 'wolf'] }],
});
const context = (night = 1, history = []) => ({ gameMode: 'dual', currentNight: night, selectedRoles: roles, history });
function enable(def = definition()) { getRole('seer').identityConfirmations = [def]; }
function pending() { return getIdentityConfirmations(context())[0]; }
function answers() { return Object.fromEntries(pending().tasks.map(task => [task.id, task.roleId === 'seer' ? [1] : task.roleId === 'werewolf' ? [2] : [3]])); }
beforeEach(() => {
  useGameStore.getState().resetGameProgress();
  useGameStore.setState({ gameMode: 'dual', currentNight: 1, currentStep: 0, nightOrder: ['seer'], playerCount: 5,
    selectedRoles: roles, playerCardMap: {}, roleMembersMap: {}, nightHistory: [], nightActions: [],
  });
});
afterEach(() => { for (const role of ROLES) {
  if (original.get(role.id) === undefined) delete role.identityConfirmations;
  else role.identityConfirmations = original.get(role.id);
} });

test('ordinary roles skip special confirmation while vampire has its own requirement', () => {
  assert.deepEqual(getIdentityConfirmations(context()), []);
  assert.equal(getRole('vampire').identityConfirmations.length, 1);
});
test('only configured applicable source roles create confirmation requirements', () => {
  enable();
  assert.equal(pending().sourceRoleId, 'seer');
  assert.deepEqual(pending().tasks.map(task => task.roleId), ['seer', 'werewolf', 'guard']);
  assert.deepEqual(getIdentityConfirmations({ ...context(), selectedRoles: [{ roleId: 'villager', count: 5 }] }), []);
  getRole('spirit_wolf').identityConfirmations = [definition()];
  assert.deepEqual(getIdentityConfirmations({ ...context(), selectedRoles: [{ roleId: 'spirit_wolf', count: 1 }] }), []);
});
test('once-only, recurring, delayed and limited schedules are independent', () => {
  enable();
  const history = [{ key: 'seer:test_identity', sourceRoleId: 'seer', night: 1, answers: {} }];
  assert.deepEqual(getIdentityConfirmations(context(1, history)), []);
  assert.deepEqual(getIdentityConfirmations(context(2, history)), []);
  enable({ ...definition(), schedule: { maxTimes: 2, firstNight: 2, everyNights: 2 } });
  assert.equal(getIdentityConfirmations(context(1)).length, 0);
  assert.equal(getIdentityConfirmations(context(2)).length, 1);
  assert.equal(getIdentityConfirmations(context(3)).length, 0);
  assert.equal(getIdentityConfirmations(context(4, [{ ...history[0], night: 2 }])).length, 1);
  assert.equal(getIdentityConfirmations(context(6, [{ ...history[0], night: 2 }, { ...history[0], night: 4 }])).length, 0);
  enable({ ...definition(), schedule: { maxTimes: null } });
  assert.equal(getIdentityConfirmations(context(2, history)).length, 1);
});
test('mode-specific schedules support single once and dual every night with default fallback', () => {
  enable({ ...definition(), scheduleByMode: { dual: { maxTimes: null } } });
  const history = [{ key: 'seer:test_identity', sourceRoleId: 'seer', night: 1, answers: {} }];
  assert.equal(getIdentityConfirmations({ ...context(2, history), gameMode: 'single' }).length, 0);
  assert.equal(getIdentityConfirmations(context(2, history)).length, 1);
  assert.equal(getIdentityConfirmations(context(1, history)).length, 0);
  enable({ ...definition(), scheduleByMode: { single: { maxTimes: 2, firstNight: 2, everyNights: 2 } } });
  assert.equal(getIdentityConfirmations({ ...context(1), gameMode: 'single' }).length, 0);
  assert.equal(getIdentityConfirmations({ ...context(2), gameMode: 'single' }).length, 1);
  assert.equal(getIdentityConfirmations({ ...context(3), gameMode: 'single' }).length, 0);
  assert.equal(getIdentityConfirmations(context(2, history)).length, 0);
});
test('different methods and source requirements retain their own completion records', () => {
  enable({ ...definition(), steps: [{ id: 'manual', kind: 'acknowledge', prompt: '確認主持人資訊' }] });
  getRole('guard').identityConfirmations = [{ ...definition(), steps: [{ id: 'one', kind: 'role_positions', prompt: '確認', roleIds: ['werewolf'] }] }];
  assert.equal(getIdentityConfirmations(context()).length, 2);
  assert.equal(useGameStore.getState().confirmSpecialIdentity('seer:test_identity', { manual: [] }), true);
  const history = useGameStore.getState().identityConfirmationHistory;
  assert.deepEqual(getIdentityConfirmations(context(1, history)).map(item => item.sourceRoleId), ['guard']);
});
test('confirmation writes active identities but no night actions, resources or night step advance', () => {
  enable();
  assert.equal(useGameStore.getState().recordAction({ roleId: 'seer', members: [1], checkTarget: 2 }), false);
  assert.equal(useGameStore.getState().confirmSpecialIdentity(pending().key, answers()), true);
  const state = useGameStore.getState();
  assert.equal(state.playerCardMap[1].upper, 'seer');
  assert.equal(state.playerCardMap[2].upper, 'werewolf');
  assert.equal(state.playerCardMap[3].upper, 'guard');
  assert.deepEqual(state.nightActions, []);
  assert.deepEqual(state.nightHistory, []);
  assert.equal(state.currentStep, 0);
  assert.equal(state.saveUsed, false);
  assert.equal(state.poisonUsed, false);
  assert.equal(state.sharpshooterUsed, false);
  assert.deepEqual(getIdentityConfirmations(context(2, state.identityConfirmationHistory)), []);
  assert.equal(state.recordAction({ roleId: 'seer', members: [1], checkTarget: 2 }), true);
});
test('inactive lower cards, fully dead players and conflicting assignments are rejected atomically', () => {
  assert.equal(canConfirmActiveCard('sharpshooter', 1, 'dual', {}, [], []), false);
  assert.equal(canConfirmActiveCard('sharpshooter', 1, 'dual', {}, [1], []), true);
  assert.equal(canConfirmActiveCard('seer', 1, 'dual', {}, [], [1]), false);
  enable();
  const invalid = answers();
  invalid['wake:werewolf'] = [1];
  assert.equal(useGameStore.getState().confirmSpecialIdentity(pending().key, invalid), false);
  assert.deepEqual(useGameStore.getState().playerCardMap, {});
  assert.deepEqual(useGameStore.getState().identityConfirmationHistory, []);
  assert.equal(useGameStore.getState().confirmSpecialIdentity(pending().key, {}), false);
});
test('completed confirmation rewinds with identities and can run again; restarting resets counts', () => {
  enable();
  useGameStore.getState().captureNightStepSnapshot(0);
  assert.equal(useGameStore.getState().confirmSpecialIdentity(pending().key, answers()), true);
  useGameStore.getState().rewindNightStep(0);
  assert.deepEqual(useGameStore.getState().playerCardMap, {});
  assert.deepEqual(useGameStore.getState().identityConfirmationHistory, []);
  assert.equal(useGameStore.getState().confirmSpecialIdentity(pending().key, answers()), true);
  useGameStore.getState().resetGameProgress();
  assert.deepEqual(useGameStore.getState().identityConfirmationHistory, []);
});
test('same role on an inactive lower card is never registered by this stage', () => {
  enable();
  useGameStore.setState({ playerCardMap: { 1: { upper: 'villager', lower: 'seer' } } });
  const invalid = answers();
  assert.equal(useGameStore.getState().confirmSpecialIdentity(pending().key, invalid), false);
  assert.equal(useGameStore.getState().playerCardMap[1].upper, 'villager');
  useGameStore.setState({ upperDeadPlayers: [1] });
  assert.equal(useGameStore.getState().confirmSpecialIdentity(pending().key, answers()), true);
  assert.equal(useGameStore.getState().playerCardMap[1].upper, 'villager');
  assert.equal(useGameStore.getState().playerCardMap[1].lower, 'seer');
});
