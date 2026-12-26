import { CharacterWizard } from '../../../scripts/ui/character-wizard/index.js';
import { activateCharacterWizardListeners } from '../../../scripts/ui/character-wizard/listeners.js';
import { setClass, setDualClass, setSubclass } from '../../../scripts/creation/creation-model.js';

jest.mock('../../../scripts/creation/creation-store.js', () => ({
  getCreationData: jest.fn(() => null),
  saveCreationData: jest.fn(),
  clearCreationData: jest.fn(),
}));

jest.mock('../../../scripts/creation/apply-creation.js', () => ({ applyCreation: jest.fn() }));

jest.mock('../../../scripts/utils/i18n.js', () => ({ localize: jest.fn((key) => key) }));

const FIRST_DOCTRINE = 'Compendium.pf2e.classfeatures.Item.xxkszluN9icAiTO4';

// Mirrors the Armor Proficiency feat as shipped by pf2e.
const ARMOR_PROFICIENCY = {
  uuid: 'armor-proficiency',
  name: 'Armor Proficiency',
  slug: 'armor-proficiency',
  type: 'feat',
  system: {
    rules: [
      {
        key: 'ChoiceSet',
        choices: [
          { label: 'Light', value: 'light', predicate: ['defense:light:rank:0'] },
          { label: 'Medium', value: 'medium', predicate: ['defense:medium:rank:0', { not: 'defense:light:rank:0' }] },
          { label: 'Heavy', value: 'heavy', predicate: [{ nor: ['defense:light:rank:0', 'defense:medium:rank:0'] }] },
        ],
      },
      {
        key: 'ActiveEffectLike',
        mode: 'upgrade',
        path: 'system.proficiencies.defenses.{item|flags.system.rulesSelections.armorProficiency}.rank',
        value: 'ternary(gte(@actor.level,13),2,1)',
      },
    ],
  },
};

const makeClass = (slug, light, medium, heavy) => ({
  uuid: `class-${slug}`,
  name: slug,
  slug,
  type: 'class',
  system: { defenses: { unarmored: 1, light, medium, heavy } },
});

const makeSubclass = (slug, system) => ({ uuid: `subclass-${slug}`, name: slug, slug, type: 'feat', system });

const DOCS = [
  ARMOR_PROFICIENCY,
  makeClass('wizard', 0, 0, 0),
  makeClass('cleric', 0, 0, 0),
  makeClass('rogue', 1, 0, 0),
  makeClass('ranger', 1, 1, 0),
  makeClass('fighter', 1, 1, 1),
  makeSubclass('ruffian', {
    subfeatures: { proficiencies: { medium: { rank: 1 } } },
    rules: [{
      key: 'ActiveEffectLike',
      mode: 'upgrade',
      path: 'system.proficiencies.defenses.medium.rank',
      predicate: ['feature:light-armor-expertise'],
      value: 2,
    }],
  }),
  makeSubclass('avenger', {
    rules: [{
      key: 'ActiveEffectLike',
      mode: 'upgrade',
      path: 'system.proficiencies.defenses.medium.rank',
      value: '@actor.system.proficiencies.defenses.light.rank',
    }],
  }),
  makeSubclass('warpriest', {
    rules: [{
      key: 'ActiveEffectLike',
      mode: 'override',
      path: 'flags.system.cleric',
      value: { firstDoctrine: FIRST_DOCTRINE },
    }],
  }),
  makeSubclass('battle-creed', {
    rules: [
      { key: 'GrantItem', uuid: 'initial-creed' },
      { key: 'GrantItem', uuid: 'final-creed', predicate: [{ gte: ['self:level', 19] }] },
    ],
  }),
  { uuid: FIRST_DOCTRINE, system: { subfeatures: { proficiencies: { light: { rank: 1 }, medium: { rank: 1 } } } } },
  { uuid: 'initial-creed', system: { subfeatures: { proficiencies: { light: { rank: 1 }, medium: { rank: 1 } } } } },
  { uuid: 'final-creed', system: { subfeatures: { proficiencies: { heavy: { rank: 3 } } } } },
];

const doc = (uuid) => DOCS.find((entry) => entry.uuid === uuid) ?? null;

function createWizard(classSlug, subclassSlug = null) {
  const wizard = new CharacterWizard(createMockActor({
    system: { details: { level: { value: 1 } }, proficiencies: { defenses: {} } },
  }));
  setClass(wizard.data, doc(`class-${classSlug}`));
  if (subclassSlug) setSubclass(wizard.data, doc(`subclass-${subclassSlug}`), null, [], [], [], [], null);
  return wizard;
}

async function offeredArmor(wizard) {
  const sets = await wizard._parseChoiceSets(ARMOR_PROFICIENCY.system.rules, {}, ARMOR_PROFICIENCY);
  return sets.flatMap((set) => set.options.map((option) => option.value));
}

describe('Armor Proficiency during character creation (#137)', () => {
  beforeEach(() => {
    global.fromUuid = jest.fn(async (uuid) => doc(uuid));
  });

  test.each([
    ['wizard', null, ['light']],
    ['rogue', null, ['medium']],
    ['ranger', null, ['heavy']],
    ['fighter', null, []],
    ['rogue', 'ruffian', ['heavy']],
    ['rogue', 'avenger', ['heavy']],
    ['cleric', 'warpriest', ['heavy']],
    ['cleric', 'battle-creed', ['heavy']],
  ])('%s (%s) is offered %j', async (classSlug, subclassSlug, expected) => {
    expect(await offeredArmor(createWizard(classSlug, subclassSlug))).toEqual(expected);
  });

  test('uses the best training of both classes for a dual-class character', async () => {
    const wizard = createWizard('wizard');
    setDualClass(wizard.data, doc('class-ranger'));

    expect(await offeredArmor(wizard)).toEqual(['heavy']);
  });

  test.each([
    ['selectSubclass', 'data-uuid="subclass-ruffian"'],
    ['clearSubclass', 'data-target="class"'],
  ])('%s re-evaluates feat choices', async (action, attributes) => {
    const wizard = createWizard('rogue');
    wizard._saveAndRender = jest.fn(async () => {});
    wizard._featChoiceDataDirty = false;
    const root = document.createElement('div');
    root.innerHTML = `<button data-action="${action}" ${attributes}></button>`;
    activateCharacterWizardListeners(wizard, root);

    root.querySelector('button').click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(wizard._saveAndRender).toHaveBeenCalled();
    expect(wizard._featChoiceDataDirty).toBe(true);
  });
});
