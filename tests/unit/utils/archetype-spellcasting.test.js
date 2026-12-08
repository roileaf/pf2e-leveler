import { collectArchetypeSpellcastingConfigs } from '../../../scripts/utils/spellcasting-support.js';
import { ClassRegistry } from '../../../scripts/classes/registry.js';
import { MAGUS } from '../../../scripts/classes/magus.js';
import { DRUID } from '../../../scripts/classes/druid.js';
import { WITCH } from '../../../scripts/classes/witch.js';

const basicFeat = (classSlug, description) => ({
  name: `Basic ${classSlug[0].toUpperCase()}${classSlug.slice(1)} Spellcasting`,
  slug: `basic-${classSlug}-spellcasting`,
  takenLevel: 4,
  system: {
    traits: { value: ['archetype'] },
    description: { value: `<p>You gain the Basic Spellcasting Benefits. ${description}</p>` },
  },
});

const dedication = (classSlug) => ({
  name: `${classSlug[0].toUpperCase()}${classSlug.slice(1)} Dedication`,
  slug: `${classSlug}-dedication`,
  takenLevel: 2,
  system: { traits: { value: ['archetype', 'dedication', 'multiclass'] }, description: { value: '' } },
});

describe('archetype spells for a new slot rank', () => {
  beforeAll(() => {
    ClassRegistry.clear();
    ClassRegistry.register(MAGUS);
    ClassRegistry.register(DRUID);
    ClassRegistry.register(WITCH);
  });

  test('adds two spells per new rank when Basic Spellcasting says so', () => {
    const feats = [
      dedication('magus'),
      basicFeat('magus', 'Each time you gain a spell slot of a new rank from the magus archetype, add two common spells of that rank or lower to your spellbook.'),
    ];

    expect(collectArchetypeSpellcastingConfigs(feats, 4)[0].rankSelectionCounts).toEqual({ 1: 2 });
    expect(collectArchetypeSpellcastingConfigs(feats, 6)[0].rankSelectionCounts).toEqual({ 2: 2 });
  });

  test('keeps one spell per new rank when the feat does not say otherwise', () => {
    const feats = [dedication('druid'), basicFeat('druid', '')];

    expect(collectArchetypeSpellcastingConfigs(feats, 4)[0].rankSelectionCounts).toEqual({ 1: 1 });
  });

  test('does not read a witchwarper feat as a witch feat', () => {
    const feats = [{ ...dedication('witchwarper'), name: 'Witchwarper Dedication', slug: 'witchwarper-dedication' }];

    expect(collectArchetypeSpellcastingConfigs(feats, 2)).toEqual([]);
  });
});
