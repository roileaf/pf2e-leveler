import { registerPlannedChoicePreselect } from '../../../scripts/hooks/planned-choice-preselect.js';

const plan = {
  levels: {
    5: { classFeatureChoices: { 'gates-threshold': { element: { value: 'fire' } } } },
  },
};

function makeActor(level = 5) {
  return {
    type: 'character',
    system: { details: { level: { value: level } } },
    getFlag: jest.fn(() => plan),
  };
}

function makeChoiceSetClass() {
  return class ChoiceSet {
    constructor(actor) {
      this.actor = actor;
      this.selection = null;
      this.seenSelection = undefined;
    }

    async preCreate() {
      this.seenSelection = this.selection;
    }
  };
}

function createParams() {
  const ruleSource = { key: 'ChoiceSet', flag: 'element' };
  const itemSource = { name: "Gate's Threshold", system: { slug: 'gates-threshold', level: { value: 5 }, rules: [ruleSource] } };
  return { itemSource, ruleSource };
}

describe('registerPlannedChoicePreselect', () => {
  test('seeds the planned selection before PF2e decides whether to prompt', async () => {
    const ChoiceSet = makeChoiceSetClass();
    registerPlannedChoicePreselect(ChoiceSet);
    const rule = new ChoiceSet(makeActor());
    const params = createParams();

    await rule.preCreate(params);

    expect(rule.seenSelection).toBe('fire');
    expect(params.ruleSource.selection).toBe('fire');
  });

  test('uses the level being reached while PF2e grants features before the actor level changes', async () => {
    const ChoiceSet = makeChoiceSetClass();
    registerPlannedChoicePreselect(ChoiceSet);
    const rule = new ChoiceSet(makeActor(4));
    const params = createParams();
    params.itemSource.type = 'feat';
    params.itemSource.system.category = 'classfeature';
    params.pendingItems = [params.itemSource];

    await rule.preCreate(params);

    expect(rule.seenSelection).toBe('fire');
  });

  test('leaves an existing selection and unplanned rules alone', async () => {
    const ChoiceSet = makeChoiceSetClass();
    registerPlannedChoicePreselect(ChoiceSet);

    const chosen = new ChoiceSet(makeActor());
    chosen.selection = 'water';
    await chosen.preCreate(createParams());
    expect(chosen.seenSelection).toBe('water');

    const early = new ChoiceSet(makeActor(4));
    await early.preCreate(createParams());
    expect(early.seenSelection).toBeNull();
  });

  test('wraps only once and tolerates a missing ChoiceSet class', () => {
    const ChoiceSet = makeChoiceSetClass();
    registerPlannedChoicePreselect(ChoiceSet);
    const wrapped = ChoiceSet.prototype.preCreate;
    registerPlannedChoicePreselect(ChoiceSet);

    expect(ChoiceSet.prototype.preCreate).toBe(wrapped);
    expect(() => registerPlannedChoicePreselect(undefined)).not.toThrow();
  });
});
