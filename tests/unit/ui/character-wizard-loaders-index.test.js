import {
  invalidateCharacterWizardCompendiumCaches,
  loadCompendium,
} from '../../../scripts/ui/character-wizard/loaders.js';
import { applyFeatGrantEntries } from '../../../scripts/apply/apply-feat-grants.js';

const INDEX = [
  {
    _id: 'bow',
    name: 'Shortbow',
    img: 'bow.webp',
    type: 'weapon',
    system: {
      slug: 'shortbow',
      publication: { title: 'Pathfinder Player Core' },
      description: { value: `<p>${'A bow. '.repeat(40)}</p>` },
      traits: { value: ['deadly-d10'], rarity: 'common', otherTags: [] },
      level: { value: 0 },
      category: 'martial',
      usage: { value: 'held-in-two-hands' },
      bulk: { value: 1 },
      range: 60,
      damage: { damageType: 'piercing', dice: 1, die: 'd6' },
    },
  },
  {
    _id: 'dagger',
    name: 'Dagger',
    type: 'weapon',
    system: {
      slug: 'dagger',
      traits: { value: ['thrown-10', 'magical'], rarity: 'uncommon' },
      level: { value: 0 },
      category: 'simple',
      range: 10,
      damage: { damageType: 'piercing', instances: [{ type: 'fire' }] },
    },
  },
  {
    _id: 'flaming-club',
    name: 'Flaming Club',
    type: 'weapon',
    system: {
      slug: 'flaming-club',
      traits: { value: [], rarity: 'common' },
      category: 'simple',
      group: 'club',
      range: null,
      runes: { potency: 0, striking: 0, property: ['flaming'] },
    },
  },
  {
    _id: 'harrow-deck',
    name: 'Harrow Deck',
    type: 'weapon',
    system: { slug: 'harrow-deck', traits: { value: ['thrown'] }, category: 'simple', group: 'dart', range: null },
  },
  {
    _id: 'acolyte',
    name: 'Acolyte',
    type: 'background',
    system: {
      slug: 'acolyte',
      trainedSkills: { value: ['religion'] },
      boosts: { 0: { value: ['int', 'wis'] }, 1: { value: ['str', 'dex', 'con', 'int', 'wis', 'cha'] } },
    },
  },
  {
    _id: 'fighter',
    name: 'Fighter',
    type: 'class',
    system: { slug: 'fighter', keyAbility: { value: ['str', 'dex'] } },
  },
  {
    _id: 'pharasma',
    name: 'Pharasma',
    type: 'deity',
    system: {
      slug: 'pharasma',
      font: ['heal'],
      sanctification: { modal: 'can', what: ['holy'] },
      domains: { primary: ['death'], alternate: ['time'] },
      skill: ['medicine'],
    },
  },
  {
    _id: 'elf-heritage',
    name: 'Ancient Elf',
    type: 'heritage',
    system: { slug: 'ancient-elf', ancestry: { slug: 'elf' }, traits: { value: ['elf'] } },
  },
  {
    _id: 'shield',
    name: 'Shield',
    type: 'spell',
    system: { slug: 'shield', traits: { value: ['cantrip'], traditions: ['arcane', 'divine'] }, level: { value: 1 } },
  },
];

function mockPack(key, index = INDEX) {
  const getIndex = jest.fn(async () => index.map((entry) => ({ ...entry })));
  const getDocuments = jest.fn(async () => []);
  const pack = { collection: key, metadata: { label: 'Test Pack', packageName: 'pf2e' }, getIndex, getDocuments };
  return { pack, getIndex, getDocuments };
}

describe('character wizard compendium loading from the index', () => {
  let mock;

  beforeEach(() => {
    invalidateCharacterWizardCompendiumCaches();
    mock = mockPack('pf2e.test-pack');
    game.packs.get = jest.fn((key) => (key === 'pf2e.test-pack' ? mock.pack : null));
  });

  test('requests every system path the entry mapping reads instead of building documents', async () => {
    await loadCompendium({}, 'pf2e.test-pack');

    expect(mock.getDocuments).not.toHaveBeenCalled();
    expect(mock.getIndex.mock.calls[0][0].fields).toEqual(expect.arrayContaining([
      'system.slug',
      'system.group',
      'system.runes',
      'system.publication.title',
      'system.description.value',
      'system.traits',
      'system.traditions',
      'system.level.value',
      'system.category',
      'system.ancestry.slug',
      'system.usage.value',
      'system.bulk.value',
      'system.range',
      'system.damage',
      'system.trainedSkills.value',
      'system.boosts',
      'system.font',
      'system.sanctification',
      'system.domains',
      'system.skill',
      'system.keyAbility',
    ]));
  });

  test('derives weapon, background, class, deity, heritage and spell data from index entries', async () => {
    const items = await loadCompendium({}, 'pf2e.test-pack');
    const byName = Object.fromEntries(items.map((item) => [item.name, item]));

    expect(items.map((item) => item.name)).toEqual(
      ['Acolyte', 'Ancient Elf', 'Dagger', 'Fighter', 'Flaming Club', 'Harrow Deck', 'Pharasma', 'Shield', 'Shortbow'],
    );
    // PF2e derives these while preparing a weapon document; the raw index entry lacks them.
    expect(byName['Flaming Club']).toMatchObject({ isMagical: true, traits: ['magical'], isRanged: false });
    expect(byName['Harrow Deck']).toMatchObject({ range: '10', isRanged: false });
    expect(byName.Shortbow).toMatchObject({
      uuid: 'Compendium.pf2e.test-pack.Item.bow',
      slug: 'shortbow',
      img: 'bow.webp',
      sourcePack: 'pf2e.test-pack',
      sourceLabel: 'Test Pack',
      publicationTitle: 'Pathfinder Player Core',
      category: 'martial',
      usage: 'held-in-two-hands',
      bulk: 1,
      range: '60',
      isRanged: true,
      damageTypes: ['piercing'],
      isMagical: false,
      rarity: 'common',
      level: 0,
    });
    expect(byName.Shortbow.description).toHaveLength(150);
    expect(byName.Dagger).toMatchObject({ isRanged: false, isMagical: true, rarity: 'uncommon', damageTypes: ['piercing', 'fire'] });
    expect(byName.Acolyte).toMatchObject({
      trainedSkills: ['religion'],
      boosts: ['int', 'wis', 'str', 'dex', 'con', 'int', 'wis', 'cha'],
      boostSets: [['int', 'wis'], ['str', 'dex', 'con', 'int', 'wis', 'cha']],
    });
    expect(byName.Fighter.keyAbility).toEqual(['str', 'dex']);
    expect(byName.Pharasma).toMatchObject({
      font: ['heal'],
      sanctification: { modal: 'can', what: ['holy'] },
      domains: { primary: ['death'], alternate: ['time'] },
      skill: 'medicine',
    });
    expect(byName['Ancient Elf']).toMatchObject({ ancestrySlug: 'elf', traits: ['elf'] });
    expect(byName.Shield).toMatchObject({ traditions: ['arcane', 'divine'], level: 1 });
  });

  test('shares one index read across wizard instances until the caches are invalidated', async () => {
    const first = await loadCompendium({}, 'pf2e.test-pack');
    const second = await loadCompendium({}, 'pf2e.test-pack');

    expect(second).toBe(first);
    expect(mock.getIndex).toHaveBeenCalledTimes(1);

    invalidateCharacterWizardCompendiumCaches();
    const third = await loadCompendium({}, 'pf2e.test-pack');

    expect(third).not.toBe(first);
    expect(mock.getIndex).toHaveBeenCalledTimes(2);
  });

  test('a failed index read is retried on the next load', async () => {
    mock.getIndex.mockRejectedValueOnce(new Error('offline'));

    await expect(loadCompendium({}, 'pf2e.test-pack')).rejects.toThrow('offline');
    await expect(loadCompendium({}, 'pf2e.test-pack')).resolves.toHaveLength(INDEX.length);
  });
});

describe('formula grants resolve against the equipment index', () => {
  test('match by slug without building equipment documents', async () => {
    const { pack, getIndex, getDocuments } = mockPack('pf2e.equipment-srd', [
      { _id: 'a', name: 'Alpha Elixir', type: 'consumable', system: { slug: 'alpha-elixir' } },
    ]);
    game.packs.get = jest.fn((key) => (key === 'pf2e.equipment-srd' ? pack : null));
    const actor = {
      system: { crafting: { formulas: [] } },
      items: [],
      update: jest.fn(async () => {}),
      createEmbeddedDocuments: jest.fn(),
    };

    const applied = await applyFeatGrantEntries(actor, [{ kind: 'formula', selections: [{ slug: 'alpha-elixir' }] }]);

    expect(applied.formulas.map((entry) => entry.uuid)).toEqual(['Compendium.pf2e.equipment-srd.Item.a']);
    expect(getIndex).toHaveBeenCalledTimes(1);
    expect(getDocuments).not.toHaveBeenCalled();
  });
});
