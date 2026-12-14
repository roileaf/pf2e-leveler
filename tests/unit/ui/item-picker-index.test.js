import { invalidateItemCache, ItemPicker, loadItems } from '../../../scripts/ui/item-picker.js';

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

const INDEX = [
  {
    _id: 'sword',
    uuid: 'Compendium.pf2e.equipment-srd.Item.sword',
    name: 'Longsword',
    img: 'sword.webp',
    type: 'weapon',
    system: {
      slug: 'longsword',
      level: { value: 0 },
      price: { value: { gp: 1 }, per: 1 },
      category: 'martial',
      group: 'sword',
      publication: { title: 'Pathfinder Player Core', remaster: true },
      traits: { rarity: 'common', value: ['versatile-p'] },
    },
  },
  {
    _id: 'arrows',
    uuid: 'Compendium.pf2e.equipment-srd.Item.arrows',
    name: 'Arrows',
    img: 'arrows.webp',
    type: 'ammo',
    system: {
      slug: 'arrows',
      level: { value: 0 },
      price: { value: { sp: 1 }, per: 10 },
      publication: { title: 'Pathfinder Core Rulebook', remaster: false },
      traits: { rarity: 'uncommon', value: [] },
    },
  },
  { _id: 'fireball', uuid: 'Compendium.pf2e.equipment-srd.Item.fireball', name: 'Fireball', type: 'spell', system: {} },
];

describe('item picker reads the compendium index', () => {
  let getIndex;
  let getDocuments;

  beforeEach(() => {
    invalidateItemCache();
    game.items = [];
    getIndex = jest.fn(async () => INDEX.map((entry) => ({ ...entry })));
    getDocuments = jest.fn(async () => []);
    game.packs.get = jest.fn((key) => (key === 'pf2e.equipment-srd'
      ? { collection: key, metadata: { packageName: 'pf2e' }, getIndex, getDocuments }
      : null));
  });

  afterEach(() => {
    invalidateItemCache();
  });

  test('loads equipment from the index with every field the picker and its callers read', async () => {
    const items = await loadItems();

    expect(getDocuments).not.toHaveBeenCalled();
    expect(getIndex).toHaveBeenCalledTimes(1);
    expect(getIndex.mock.calls[0][0].fields).toEqual(expect.arrayContaining([
      'system.traits',
      'system.level.value',
      'system.price',
      'system.category',
      'system.group',
      'system.publication',
      'system.runes',
      'system.slug',
    ]));
    expect(items.map((item) => item.uuid)).toEqual([
      'Compendium.pf2e.equipment-srd.Item.sword',
      'Compendium.pf2e.equipment-srd.Item.arrows',
    ]);
    expect(items[0]).toMatchObject({
      slug: 'longsword',
      sourcePack: 'pf2e.equipment-srd',
      sourcePackage: 'pf2e',
      publicationTitle: 'Pathfinder Player Core',
    });
  });

  test('renders rows, filters and remaster state from index entries', async () => {
    const picker = new ItemPicker({ name: 'Actor' }, jest.fn(), { items: await loadItems() });
    picker._getCategoryOptions();
    picker._getWeaponFilterOptions();

    const sword = picker._toTemplateItem(picker.allItems[0]);
    const arrows = picker._toTemplateItem(picker.allItems[1]);
    expect(sword).toMatchObject({
      rarity: 'common',
      priceLabel: '1 gp',
      itemLevel: 0,
      category: 'weapon',
      traits: ['versatile-p'],
      equipmentTags: ['Martial Weapon', 'Sword'],
    });
    expect(arrows).toMatchObject({ rarity: 'uncommon', priceLabel: '1 sp / 10', category: 'ammunition' });

    picker.remasterOnly = true;
    expect(picker._filterItems().map((item) => item.name)).toEqual(['Longsword']);
  });

  test('shows the magical trait PF2e derives from a weapon\'s runes', async () => {
    getIndex.mockResolvedValueOnce([{
      _id: 'flaming',
      name: 'Flaming Longsword',
      type: 'weapon',
      system: { traits: { value: ['versatile-p'] }, category: 'martial', group: 'sword', runes: { potency: 1, striking: 1, property: ['flaming'] } },
    }]);

    const [entry] = await loadItems();
    const picker = new ItemPicker({ name: 'Actor' }, jest.fn(), { items: [entry] });

    expect(picker._toTemplateItem(entry).traits).toEqual(['magical', 'versatile-p']);
  });

  test('hands callers an entry carrying the data they store', async () => {
    const onSelect = jest.fn();
    const picker = new ItemPicker({ name: 'Actor' }, onSelect, { items: await loadItems() });
    picker.close = jest.fn();
    picker.element = document.createElement('div');
    picker.element.innerHTML = '<div data-uuid="Compendium.pf2e.equipment-srd.Item.arrows"><button data-action="selectItem"></button></div>';

    picker._onRender();
    picker.element.querySelector('[data-action="selectItem"]').click();
    await flushPromises();

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({
      uuid: 'Compendium.pf2e.equipment-srd.Item.arrows',
      name: 'Arrows',
      img: 'arrows.webp',
      type: 'ammo',
      system: expect.objectContaining({ price: { value: { sp: 1 }, per: 10 }, level: { value: 0 } }),
    }));
  });

  test('previewing an entry opens the full document sheet', async () => {
    const render = jest.fn();
    const originalFromUuid = global.fromUuid;
    global.fromUuid = jest.fn(async (uuid) => ({ uuid, sheet: { render } }));
    try {
      const picker = new ItemPicker({ name: 'Actor' }, jest.fn(), { items: await loadItems() });
      picker.element = document.createElement('div');
      picker.element.innerHTML = '<div data-uuid="Compendium.pf2e.equipment-srd.Item.sword"><a data-action="viewItem"></a></div>';

      picker._onRender();
      picker.element.querySelector('[data-action="viewItem"]').click();
      await flushPromises();

      expect(global.fromUuid).toHaveBeenCalledWith('Compendium.pf2e.equipment-srd.Item.sword');
      expect(render).toHaveBeenCalledWith(true);
    } finally {
      global.fromUuid = originalFromUuid;
    }
  });
});
