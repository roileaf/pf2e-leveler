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
    const firstThreshold = { key: 'ChoiceSet', flag: 'gatesThreshold', rollOption: 'kinetic-gate:first-threshold', choices: [{ value: 'expand' }, { value: 'fork' }], selection: 'fork' };
    const elementFork = { key: 'ChoiceSet', flag: 'elementFork', choices: { filter: ['item:tag:kineticist-kinetic-gate'] }, selection: 'Compendium.pf2e.classfeatures.Item.water-gate' };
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

  describe('when PF2e created the feature without its choice', () => {
    const HYPER_BOOSTERS = 'Compendium.pf2e.classfeatures.Item.hyper-boosters';
    const DENSE_PLATING = 'Compendium.pf2e.classfeatures.Item.dense-plating';

    function makePlan(value = HYPER_BOOSTERS) {
      return { levels: { 7: { classFeatureChoices: { 'breakthrough-innovation': { breakthroughModification: { value, label: 'Hyper Boosters' } } } } } };
    }

    // Mimics how PF2e builds rules from an item: an answered ChoiceSet feeds the grant that follows it.
    function makeLiveItem(source, calls) {
      const item = { id: source._id, type: source.type, name: source.name, slug: 'breakthrough-innovation', system: source.system, flags: source.flags, _source: source };
      item.toObject = () => JSON.parse(JSON.stringify(source));
      item.rules = source.system.rules.map((rule, sourceIndex) => ({
        key: rule.key,
        flag: rule.flag,
        sourceIndex,
        preselectChoices: rule.preselectChoices,
        resolveInjectedProperties: (value) => value.replace('{chosen}', source.system.rules[0].selection),
        preCreate: jest.fn(async (params) => {
          calls.push(`${rule.key}:${rule.flag}`);
          if (rule.key !== 'GrantItem') return;
          const uuid = source.system.rules.find((entry) => entry.flag === rule.flag && entry.key === 'ChoiceSet')?.selection ?? rule.uuid;
          params.pendingItems.push({ _id: 'granted', uuid, flags: { pf2e: { grantedBy: { id: source._id } } }, system: { rules: [{ key: 'ChoiceSet', flag: 'element' }] } });
          params.itemSource.flags.pf2e.itemGrants = { ...params.itemSource.flags.pf2e.itemGrants, [rule.flag]: { id: 'granted', onDelete: 'detach' } };
        }),
      }));
      return item;
    }

    function makeActor({ selection, itemGrants = {}, extraRules = [] } = {}) {
      const calls = [];
      const choice = { key: 'ChoiceSet', flag: 'breakthroughModification', ...(selection ? { selection } : { ignored: true }) };
      const source = {
        _id: 'breakthrough',
        type: 'feat',
        name: 'Breakthrough Innovation',
        flags: { pf2e: { itemGrants } },
        system: {
          category: 'classfeature',
          level: { value: 7, taken: 7 },
          rules: [choice, { key: 'GrantItem', flag: 'breakthroughModification', uuid: '{item|flags.system.rulesSelections.breakthroughModification}' }, ...extraRules],
        },
      };
      const order = [];
      return {
        calls,
        order,
        items: [makeLiveItem(source, calls)],
        clone: jest.fn(({ items }) => {
          const live = items.map((entry) => makeLiveItem(entry, calls));
          return { items: { get: (id) => live.find((entry) => entry.id === id) } };
        }),
        updateEmbeddedDocuments: jest.fn(async () => { order.push('update'); }),
        createEmbeddedDocuments: jest.fn(async () => { order.push('create'); }),
      };
    }

    test('answers the choice and creates the item it grants', async () => {
      const actor = makeActor();

      const applied = await applyClassFeatureChoices(actor, makePlan(), 7);

      const [, [update]] = actor.updateEmbeddedDocuments.mock.calls[0];
      expect(update._id).toBe('breakthrough');
      expect(update['system.rules'][0]).toEqual({ key: 'ChoiceSet', flag: 'breakthroughModification', selection: HYPER_BOOSTERS });
      expect(update['flags.pf2e.rulesSelections']).toEqual({ breakthroughModification: HYPER_BOOSTERS });
      expect(update['flags.pf2e.itemGrants']).toEqual({ breakthroughModification: { id: 'granted', onDelete: 'detach' } });
      expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [expect.objectContaining({ uuid: HYPER_BOOSTERS })], { keepId: true });
      expect(actor.order).toEqual(['update', 'create']);
      expect(applied[0].choiceLabels).toEqual({ breakthroughModification: 'Hyper Boosters' });
    });

    test('hands a choice down to the item it grants', async () => {
      const actor = makeActor({ extraRules: [{ key: 'GrantItem', flag: 'portal', uuid: 'portal', preselectChoices: { element: '{chosen}' } }] });

      await applyClassFeatureChoices(actor, makePlan('fire'), 7);

      const [, granted] = actor.createEmbeddedDocuments.mock.calls[0];
      expect(granted.map((item) => item.system.rules[0].selection)).toEqual([undefined, 'fire']);
    });

    test('leaves a feature alone when its choice was already made', async () => {
      const actor = makeActor({ selection: HYPER_BOOSTERS, itemGrants: { breakthroughModification: { id: 'owned' } } });

      const applied = await applyClassFeatureChoices(actor, makePlan(), 7);

      expect(actor.calls).toEqual([]);
      expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
      expect(applied).toHaveLength(1);
    });

    test('does not report a planned choice PF2e already has another answer for', async () => {
      const actor = makeActor({ selection: DENSE_PLATING, itemGrants: { breakthroughModification: { id: 'owned' } } });

      expect(await applyClassFeatureChoices(actor, makePlan(), 7)).toEqual([]);
      expect(actor.updateEmbeddedDocuments).not.toHaveBeenCalled();
    });

    test('does not repeat choices and grants the feature already has', async () => {
      const actor = makeActor({
        itemGrants: { other: { id: 'owned' } },
        extraRules: [{ key: 'ChoiceSet', flag: 'other', selection: 'x' }, { key: 'GrantItem', flag: 'other', uuid: 'x' }],
      });

      await applyClassFeatureChoices(actor, makePlan(), 7);

      expect(actor.calls).toEqual(['ChoiceSet:breakthroughModification', 'GrantItem:breakthroughModification']);
    });
  });
});
