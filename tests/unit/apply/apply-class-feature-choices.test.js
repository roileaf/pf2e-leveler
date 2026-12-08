import { applyClassFeatureChoices } from '../../../scripts/apply/apply-class-feature-choices.js';

describe('applyClassFeatureChoices', () => {
  test('writes planned class feature choices to owned feature rulesSelections', async () => {
    const actor = {
      items: [{
        id: 'feature-1',
        type: 'classfeature',
        name: 'Blessing of the Devoted',
        slug: 'blessing-of-the-devoted',
        flags: { pf2e: { rulesSelections: { old: 'keep' } } },
        system: { level: { value: 3, taken: 3 } },
      }],
      updateEmbeddedDocuments: jest.fn(async () => []),
    };
    const plan = {
      levels: {
        3: {
          classFeatureChoices: {
            'blessing-of-the-devoted': {
              blessing: {
                value: 'Compendium.pf2e.classfeatures.Item.blessing-swiftness',
                label: 'Blessing of Swiftness',
                slug: 'blessing-of-swiftness',
              },
            },
          },
        },
      },
    };

    const applied = await applyClassFeatureChoices(actor, plan, 3);

    expect(actor.updateEmbeddedDocuments).toHaveBeenCalledWith('Item', [{
      _id: 'feature-1',
      'flags.pf2e.rulesSelections': {
        old: 'keep',
        blessing: 'Compendium.pf2e.classfeatures.Item.blessing-swiftness',
      },
    }]);
    expect(applied).toEqual([{
      uuid: 'blessing-of-the-devoted',
      name: 'Blessing of the Devoted',
      choices: {
        blessing: 'Compendium.pf2e.classfeatures.Item.blessing-swiftness',
      },
      choiceLabels: {
        blessing: 'Blessing of Swiftness',
      },
    }]);
  });

  test('stores a flagless choice under the flag PF2e gives the rule', async () => {
    const firstThreshold = { key: 'ChoiceSet', rollOption: 'kinetic-gate:first-threshold', choices: [{ value: 'expand' }, { value: 'fork' }] };
    const elementFork = { key: 'ChoiceSet', flag: 'elementFork', choices: { filter: ['item:tag:kineticist-kinetic-gate'] } };
    const actor = {
      items: [{
        id: 'threshold',
        type: 'feat',
        name: "Gate's Threshold",
        slug: 'gates-threshold',
        flags: { pf2e: { rulesSelections: {} } },
        system: { category: 'classfeature', level: { value: 5, taken: 5 }, rules: [firstThreshold, elementFork] },
        rules: [
          { key: 'ChoiceSet', flag: 'gatesThreshold', sourceIndex: 0 },
          { key: 'ChoiceSet', flag: 'elementFork', sourceIndex: 1 },
        ],
      }],
      updateEmbeddedDocuments: jest.fn(async () => []),
    };
    const plan = {
      levels: {
        5: {
          classFeatureChoices: {
            'gate-s-threshold': {
              'kinetic-gate:first-threshold': { value: 'fork', label: 'Fork the Path' },
              elementFork: { value: 'Compendium.pf2e.classfeatures.Item.water-gate', label: 'Water Gate' },
            },
          },
        },
      },
    };

    const [applied] = await applyClassFeatureChoices(actor, plan, 5);

    expect(applied.choiceLabels).toEqual({ gatesThreshold: 'Fork the Path', elementFork: 'Water Gate' });
    expect(actor.updateEmbeddedDocuments).toHaveBeenCalledWith('Item', [{
      _id: 'threshold',
      'flags.pf2e.rulesSelections': {
        gatesThreshold: 'fork',
        elementFork: 'Compendium.pf2e.classfeatures.Item.water-gate',
      },
    }]);
  });
});
