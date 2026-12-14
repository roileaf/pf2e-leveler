jest.mock('../../../scripts/compendiums/catalog.js', () => ({
  getCompendiumKeysForCategory: jest.fn(() => ['pf2e.spells-srd']),
}));

import { clearSpellPickerCache, loadSpells, SpellPicker } from '../../../scripts/ui/spell-picker.js';
import { invalidateGuidanceCache } from '../../../scripts/access/content-guidance.js';

const PACK = 'pf2e.spells-srd';

function indexEntry(id, name, system) {
  return {
    _id: id,
    uuid: `Compendium.${PACK}.Item.${id}`,
    name,
    type: 'spell',
    img: `icons/${id}.webp`,
    system: {
      slug: id,
      publication: { title: 'Pathfinder Player Core', remaster: true },
      ...system,
      traits: { rarity: 'common', traditions: ['arcane'], value: [], ...system.traits },
    },
  };
}

function mockIndexPack(entries) {
  const pack = {
    collection: PACK,
    metadata: { packageName: 'pf2e' },
    getIndex: jest.fn(async () => entries),
    getDocuments: jest.fn(async () => {
      throw new Error('the spell picker must not build every document');
    }),
  };
  game.packs.get = jest.fn((key) => (key === PACK ? pack : null));
  return pack;
}

describe('spell picker reads compendium spells from the index', () => {
  beforeEach(() => {
    clearSpellPickerCache();
    invalidateGuidanceCache();
    game.items = [];
    game.user.isGM = true;
  });

  test('requests every field the picker and its callers read, without building documents', async () => {
    const pack = mockIndexPack([indexEntry('fear', 'Fear', { level: { value: 1 }, time: { value: '2' } })]);

    const spells = await loadSpells();

    expect(pack.getDocuments).not.toHaveBeenCalled();
    expect(pack.getIndex.mock.calls[0][0].fields).toEqual(expect.arrayContaining([
      'system.level.value',
      'system.traits',
      'system.ritual',
      'system.publication.title',
      'system.publication.remaster',
      'system.time.value',
      'system.defense',
      'system.area',
      'system.range.value',
      'system.target.value',
      'system.duration',
      'system.slug',
    ]));
    expect(spells[0]).toMatchObject({
      uuid: `Compendium.${PACK}.Item.fear`,
      slug: 'fear',
      sourcePack: PACK,
      sourcePackage: 'pf2e',
      publicationTitle: 'Pathfinder Player Core',
    });
  });

  test('rank, cantrip, focus and ritual categories come out of index data like the prepared document', async () => {
    mockIndexPack([
      indexEntry('shield', 'Shield', { level: { value: 1 }, traits: { value: ['cantrip'] } }),
      indexEntry('fireball', 'Fireball', { level: { value: 3 } }),
      indexEntry('force-bolt', 'Force Bolt', { level: { value: 1 }, traits: { value: ['focus'], traditions: [] } }),
      indexEntry('planar-binding', 'Planar Binding', { level: { value: 6 }, ritual: { primary: {} }, traits: { value: ['cantrip'], traditions: ['arcane'] } }),
    ]);

    const cantrips = new SpellPicker(createMockActor({ items: [] }), 'arcane', 0, jest.fn());
    await cantrips._prepareContext();
    expect(cantrips.allSpells.map((spell) => spell.slug)).toEqual(['shield']);

    const third = new SpellPicker(createMockActor({ items: [] }), 'arcane', 3, jest.fn(), { exactRank: true });
    const context = await third._prepareContext();
    expect(context.spells.map((spell) => [spell.name, spell.system.level.value])).toEqual([['Fireball', 3]]);

    const any = new SpellPicker(createMockActor({ items: [] }), 'any', -1, jest.fn());
    const anyContext = await any._prepareContext();
    expect(anyContext.categoryOptions.map((option) => option.value)).toEqual(['focus', 'ritual', 'spell']);
    // PF2e strips cantrip/focus/attack and traditions from rituals when it prepares them.
    const ritual = any.allSpells.find((spell) => spell.slug === 'planar-binding');
    expect(ritual.system.traits).toMatchObject({ value: [], traditions: [] });
  });

  test('applies the trait, defense and area changes PF2e makes while preparing a spell', async () => {
    const shared = indexEntry('ward', 'Ward', {
      level: { value: 2 },
      time: { value: ' 10 minutes ' },
      traits: { value: ['attack', 'manipulate'] },
      area: { value: 12 },
    });
    mockIndexPack([shared]);

    const [spell] = await loadSpells();

    expect(spell.system.traits.value).toEqual(['attack', 'exploration', 'manipulate']);
    expect(spell.system.time.value).toBe('10 minutes');
    expect(spell.system.defense).toEqual({ passive: { statistic: 'ac' }, save: null });
    expect(spell.system.area).toEqual({ value: 15, type: 'burst' });
    // The pack index is shared with the compendium browser and must stay untouched.
    expect(shared.system.traits.value).toEqual(['attack', 'manipulate']);
    expect(shared.system.area).toEqual({ value: 12 });

    const picker = new SpellPicker(createMockActor({ items: [] }), 'any', -1, jest.fn());
    await picker._prepareContext();
    picker.spellFilters.defenses = ['ac'];
    expect(picker._filterSpells().map((entry) => entry.slug)).toEqual(['ward']);
  });

  test('matches owned copies by compendium uuid, as the document sourceId getter did', async () => {
    const entry = indexEntry('module-fear', 'Module Fear', { level: { value: 1 } });
    entry._stats = { compendiumSource: 'Compendium.pf2e.spells-srd.Item.original' };
    mockIndexPack([entry]);
    const actor = createMockActor({
      items: [{
        type: 'spell',
        name: 'Renamed Fear',
        sourceId: entry.uuid,
        system: { slug: 'renamed-fear', level: { value: 1 } },
      }],
    });

    // A rank-2 slot, so only the identity keys (not the owned uuid:rank pair) can mark it taken.
    const picker = new SpellPicker(actor, 'arcane', 2, jest.fn(), { excludeOwnedByIdentity: true });
    const context = await picker._prepareContext();

    expect(context.spells[0]).toMatchObject({ uuid: entry.uuid, alreadyTaken: true });
  });

  test('onSelect gets the uuid, name, img, slug, rank and traits its callers store', async () => {
    mockIndexPack([indexEntry('fear', 'Fear', { level: { value: 1 }, traits: { value: ['emotion'] } })]);
    const onSelect = jest.fn();
    const picker = new SpellPicker(createMockActor({ items: [] }), 'arcane', 1, onSelect, { multiSelect: true });
    await picker._prepareContext();
    picker.close = jest.fn();

    picker._toggleSelectedSpell(`Compendium.${PACK}.Item.fear`);
    await picker._confirmSelection();

    const [[spell]] = onSelect.mock.calls[0];
    expect(spell).toMatchObject({
      uuid: `Compendium.${PACK}.Item.fear`,
      name: 'Fear',
      img: 'icons/fear.webp',
      slug: 'fear',
      type: 'spell',
      system: { level: { value: 1 }, traits: { value: ['emotion'], traditions: ['arcane'] } },
    });
  });
});
