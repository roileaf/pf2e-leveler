import { parseChoiceSets } from '../../../scripts/ui/character-wizard/choice-sets.js';

jest.mock('../../../scripts/utils/i18n.js', () => ({
  localize: jest.fn((key) => key),
}));

const impulse = (name, level) => ({
  uuid: `Compendium.pf2e.feats-srd.Item.${name}`,
  name,
  slug: name,
  type: 'feat',
  category: 'class',
  level,
  traits: ['impulse', 'air'],
  otherTags: [],
  rarity: 'common',
});

const airGate = {
  uuid: 'Compendium.pf2e.classfeatures.Item.air-gate',
  name: 'Air Gate',
  slug: 'air-gate',
  system: { rules: [] },
};

const gateImpulseRule = {
  key: 'ChoiceSet',
  flag: 'impulseOne',
  prompt: 'Select an impulse feat',
  choices: {
    filter: ['item:trait:impulse', 'item:trait:air', { lte: ['item:level', 'parent:granter:level'] }],
    itemType: 'feat',
  },
};

function createWizard(level) {
  return {
    actor: { system: { details: { level: { value: level - 1 } } }, items: [] },
    choiceLevel: level,
    data: {},
    _compendiumCache: {},
    _loadCompendium: jest.fn(async (key) => (key !== 'pf2e.feats-srd' ? [] : [impulse('air-cushion', 1), impulse('thunderburst', 4), impulse('crowned-in-tempests-fury', 18)])),
    _getCachedDocument: jest.fn(async () => null),
  };
}

describe('ChoiceSet filters that reference the granting item', () => {
  test('limits a gate impulse to the level it is gained at', async () => {
    const [choiceSet] = await parseChoiceSets(createWizard(5), [gateImpulseRule], {}, airGate);

    expect(choiceSet.options.map((option) => option.slug)).toEqual(['air-cushion', 'thunderburst']);
  });

  test('falls back to the actor level when no planned level is given', async () => {
    const wizard = { ...createWizard(5), choiceLevel: undefined };
    wizard.actor.system.details.level.value = 1;

    const [choiceSet] = await parseChoiceSets(wizard, [gateImpulseRule], {}, airGate);

    expect(choiceSet.options.map((option) => option.slug)).toEqual(['air-cushion']);
  });
});
