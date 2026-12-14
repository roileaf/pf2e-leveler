// A pack index entry is raw source data. For weapons, PF2e's WeaponPF2e#prepareBaseData derives
// values pickers read: an "unarmed" trait, a default 10-foot range for thrown and ranged-group
// weapons, no range for melee weapons that are only thrown-N, and a "magical" trait for weapons
// whose runes make them magical (90 items in the pf2e equipment pack).

const RANGED_GROUPS = new Set(['bomb', 'bow', 'crossbow', 'firearm', 'sling']);
const MAGIC_TRAITS = new Set(['magical', 'arcane', 'divine', 'occult', 'primal']);

export const WEAPON_INDEX_FIELDS = ['system.category', 'system.group', 'system.range', 'system.runes', 'system.traits'];

// Returns the entry untouched, or a copy with a new `system`: the nested data is shared with pack.index.
export function withPreparedWeaponData(entry) {
  if (entry?.type !== 'weapon' || !entry.system) return entry;
  const { system } = entry;
  const sourceTraits = system.traits?.value ?? [];
  const traits = [...sourceTraits];
  const sourceRange = system.range ?? null;
  let range = sourceRange;

  if (system.category === 'unarmed' && !traits.includes('unarmed')) traits.push('unarmed');
  const throwable = RANGED_GROUPS.has(system.group) || traits.includes('combination') || traits.includes('thrown');
  if (throwable) range ??= 10;
  else if (traits.some((trait) => /^thrown-\d{1,3}$/.test(trait))) range = null;
  if (!traits.some((trait) => MAGIC_TRAITS.has(trait)) && hasMagicalRunes(system.runes, traits)) traits.push('magical');

  const traitsChanged = traits.length !== sourceTraits.length;
  if (!traitsChanged && range === sourceRange) return entry;
  return {
    ...entry,
    system: {
      ...system,
      range,
      traits: traitsChanged ? { ...system.traits, value: traits.sort() } : system.traits,
    },
  };
}

function hasMagicalRunes(runes, traits) {
  if (!runes) return false;
  // Tech weapons and consumable weapons ignore fundamental runes.
  const ignoresFundamentals = traits.some((trait) => trait === 'tech' || trait === 'analog' || trait === 'consumable');
  const fundamental = !ignoresFundamentals && (Number(runes.potency) > 0 || Number(runes.striking) > 0);
  return fundamental || (Array.isArray(runes.property) && runes.property.length > 0);
}
