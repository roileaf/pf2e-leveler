import { findPlannedChoiceSelection } from '../../../scripts/apply/planned-choice-selection.js';

const AIR_GATE = 'Compendium.pf2e.classfeatures.Item.airgate';
const WHIRLING_IMPULSE = 'Compendium.pf2e.feats-srd.Item.whirl';

const gatesThreshold = {
  name: "Gate's Threshold",
  type: 'feat',
  flags: { core: { sourceId: 'Compendium.pf2e.classfeatures.Item.threshold' } },
  system: {
    slug: 'gates-threshold',
    level: { value: 5 },
    rules: [
      { key: 'ChoiceSet', rollOption: 'kinetic-gate:first-threshold', choices: [{ value: 'expand' }, { value: 'fork' }] },
      { key: 'ChoiceSet', flag: 'element', choices: [] },
      { key: 'ChoiceSet', flag: 'elementFork', choices: [] },
      { key: 'GrantItem', uuid: '{item|flags.system.rulesSelections.elementFork}' },
    ],
  },
};

const airGate = {
  name: 'Air Gate',
  type: 'feat',
  _stats: { compendiumSource: AIR_GATE },
  system: {
    slug: 'air-gate',
    level: { value: 1 },
    rules: [{ key: 'ChoiceSet', flag: 'impulseOne', choices: { filter: ['item:trait:impulse'] } }],
  },
};

function planWith(levels) {
  return { levels };
}

const forkPlan = planWith({
  5: {
    classFeatureChoices: {
      'gates-threshold': {
        'kinetic-gate:first-threshold': { value: 'fork' },
        elementFork: { value: AIR_GATE, label: 'Air Gate' },
        impulseOne: { value: WHIRLING_IMPULSE },
      },
    },
  },
});

describe('findPlannedChoiceSelection', () => {
  test('finds a planned class feature choice by the rule flag the planner stored', () => {
    const [, , forkRule] = gatesThreshold.system.rules;
    expect(findPlannedChoiceSelection({ plan: forkPlan, actorLevel: 5, itemSource: gatesThreshold, ruleSource: forkRule }))
      .toBe(AIR_GATE);
  });

  test('matches the key the planner stores for a name with an apostrophe', () => {
    const plan = planWith({ 5: { classFeatureChoices: { 'gate-s-threshold': { elementFork: { value: AIR_GATE } } } } });
    const [, , forkRule] = gatesThreshold.system.rules;
    expect(findPlannedChoiceSelection({ plan, actorLevel: 5, itemSource: gatesThreshold, ruleSource: forkRule }))
      .toBe(AIR_GATE);
  });

  test('keys a flagless ChoiceSet by its roll option', () => {
    const [firstRule] = gatesThreshold.system.rules;
    expect(findPlannedChoiceSelection({ plan: forkPlan, actorLevel: 5, itemSource: gatesThreshold, ruleSource: firstRule }))
      .toBe('fork');
  });

  test('finds choices for an item granted by a planned selection (the gate picked at the threshold)', () => {
    const [impulseRule] = airGate.system.rules;
    expect(findPlannedChoiceSelection({ plan: forkPlan, actorLevel: 5, itemSource: airGate, ruleSource: impulseRule }))
      .toBe(WHIRLING_IMPULSE);
  });

  test('ignores levels the actor has not reached', () => {
    const [, , forkRule] = gatesThreshold.system.rules;
    expect(findPlannedChoiceSelection({ plan: forkPlan, actorLevel: 4, itemSource: gatesThreshold, ruleSource: forkRule }))
      .toBeNull();
  });

  test('prefers the plan for the level the feature is gained at over a later one', () => {
    const plan = planWith({
      5: { classFeatureChoices: { 'gates-threshold': { element: { value: 'fire' } } } },
      9: { classFeatureChoices: { 'gates-threshold': { element: { value: 'water' } } } },
    });
    const [, elementRule] = gatesThreshold.system.rules;
    const atLevel = (level) => ({ ...gatesThreshold, system: { ...gatesThreshold.system, level: { value: level } } });

    expect(findPlannedChoiceSelection({ plan, actorLevel: 9, itemSource: atLevel(5), ruleSource: elementRule })).toBe('fire');
    expect(findPlannedChoiceSelection({ plan, actorLevel: 9, itemSource: atLevel(9), ruleSource: elementRule })).toBe('water');
    expect(findPlannedChoiceSelection({ plan, actorLevel: 9, itemSource: atLevel(1), ruleSource: elementRule })).toBe('water');
  });

  test('returns null for unrelated items and missing plans', () => {
    const other = { name: 'Other', system: { slug: 'other', rules: [{ key: 'ChoiceSet', flag: 'element' }] } };
    expect(findPlannedChoiceSelection({ plan: forkPlan, actorLevel: 5, itemSource: other, ruleSource: other.system.rules[0] })).toBeNull();
    expect(findPlannedChoiceSelection({ plan: null, actorLevel: 5, itemSource: gatesThreshold, ruleSource: gatesThreshold.system.rules[1] })).toBeNull();
  });
});
