import { withPreparedWeaponData } from '../../../scripts/compendiums/indexed-weapons.js';

const weapon = (system) => ({ uuid: 'Compendium.pf2e.equipment-srd.Item.w', name: 'W', type: 'weapon', system });

describe('withPreparedWeaponData', () => {
  test('adds the magical trait for property or fundamental runes, as weapon preparation does', () => {
    expect(withPreparedWeaponData(weapon({ traits: { value: ['agile'] }, runes: { property: ['flaming'] } })).system.traits.value)
      .toEqual(['agile', 'magical']);
    expect(withPreparedWeaponData(weapon({ traits: { value: [] }, runes: { potency: 1, striking: 0, property: [] } })).system.traits.value)
      .toEqual(['magical']);
  });

  test('leaves tradition-trait, tech and rune-less weapons alone', () => {
    const occult = weapon({ traits: { value: ['occult'] }, runes: { potency: 1, property: [] } });
    const tech = weapon({ traits: { value: ['tech'] }, runes: { potency: 2, striking: 1, property: [] } });
    const plain = weapon({ traits: { value: ['finesse'] }, runes: { potency: 0, striking: 0, property: [] } });
    expect(withPreparedWeaponData(occult)).toBe(occult);
    expect(withPreparedWeaponData(tech)).toBe(tech);
    expect(withPreparedWeaponData(plain)).toBe(plain);
  });

  test('derives range and the unarmed trait', () => {
    expect(withPreparedWeaponData(weapon({ traits: { value: ['thrown'] }, group: 'dart', range: null })).system.range).toBe(10);
    expect(withPreparedWeaponData(weapon({ traits: { value: [] }, group: 'bow', range: 60 })).system.range).toBe(60);
    expect(withPreparedWeaponData(weapon({ traits: { value: ['thrown-10'] }, group: 'knife', range: 10 })).system.range).toBeNull();
    expect(withPreparedWeaponData(weapon({ traits: { value: [] }, category: 'unarmed' })).system.traits.value).toEqual(['unarmed']);
  });

  test('never mutates the nested system shared with pack.index', () => {
    const system = { traits: { value: ['agile'], rarity: 'rare' }, runes: { property: ['flaming'] }, range: null };
    const entry = weapon(system);

    const prepared = withPreparedWeaponData(entry);

    expect(prepared).not.toBe(entry);
    expect(prepared.system.traits.rarity).toBe('rare');
    expect(system.traits.value).toEqual(['agile']);
    expect(entry.system).toBe(system);
  });

  test('ignores non-weapons', () => {
    const armor = { type: 'armor', system: { traits: { value: [] }, runes: { potency: 1 } } };
    expect(withPreparedWeaponData(armor)).toBe(armor);
  });
});
