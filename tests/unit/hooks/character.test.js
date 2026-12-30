import { PLAN_APPLIED_OPTION } from '../../../scripts/constants.js';
import { registerCharacterHooks } from '../../../scripts/hooks/character.js';
import { promptApplyPlan } from '../../../scripts/apply/apply-manager.js';

jest.mock('../../../scripts/apply/apply-manager.js', () => ({ promptApplyPlan: jest.fn() }));

describe('level-up hook', () => {
  const plan = { levels: { 2: {}, 3: {} } };
  const update = { system: { details: { level: { value: 2 } } } };
  const original = global.Hooks;
  let hooks;

  beforeEach(() => {
    hooks = {};
    global.Hooks = { on: (name, callback) => { hooks[name] = callback; } };
    promptApplyPlan.mockClear();
    registerCharacterHooks();
  });

  afterEach(() => {
    global.Hooks = original;
  });

  const levelUp = async (options) => {
    const actor = { id: 'a', type: 'character', system: { details: { level: { value: 1 } } }, getFlag: () => plan };
    hooks.preUpdateActor(actor, update, options, game.user.id);
    hooks.updateActor(actor, update, options, game.user.id);
    await new Promise((resolve) => setTimeout(resolve, 0));
    return actor;
  };

  test('offers the plan when the level is raised on the sheet', async () => {
    const actor = await levelUp({});

    expect(promptApplyPlan).toHaveBeenCalledTimes(1);
    expect(promptApplyPlan).toHaveBeenCalledWith(actor, plan, 2, 1);
  });

  test('stays quiet when applying the plan raised the level', async () => {
    await levelUp({ [PLAN_APPLIED_OPTION]: true });

    expect(promptApplyPlan).not.toHaveBeenCalled();
  });
});
