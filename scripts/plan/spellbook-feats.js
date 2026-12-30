import { ClassRegistry } from '../classes/registry.js';

const CANTRIP_EXPANSION_SLUGS = new Set([
  'cantrip-expansion',
]);
const CANTRIP_EXPANSION_COUNT = 2;

// Starfinder's version of the feat only says "add two cantrips to your repertoire", so a technomancer learns them.
const LEARNS_EXPANSION_CANTRIPS = new Set(['technomancer']);

export function getSpellbookBonusCantripSelectionCount(plan, level) {
  if (![plan?.classSlug, plan?.dualClassSlug].some((slug) => LEARNS_EXPANSION_CANTRIPS.has(slug))) return 0;

  const feats = getPlannedFeatsForLevel(plan, level);
  let total = 0;

  for (const feat of feats) {
    if (isCantripExpansionFeat(feat)) total += CANTRIP_EXPANSION_COUNT;
  }

  return total;
}

export function isCantripExpansionFeat(feat) {
  const slug = String(feat?.slug ?? '').trim().toLowerCase();
  if (CANTRIP_EXPANSION_SLUGS.has(slug)) return true;

  const name = String(feat?.name ?? '').trim().toLowerCase();
  return name === 'cantrip expansion';
}

/** The class a Cantrip Expansion feat works for; a dual-class character can have two that cast. */
export function getCantripExpansionClass(plan, feat, isDualClassFeat = false) {
  const slugs = [plan?.classSlug, plan?.dualClassSlug];
  if (isDualClassFeat) slugs.reverse();
  const casters = slugs.map((slug) => ClassRegistry.get(slug)).filter((classDef) => classDef?.spellcasting);
  const traits = Array.isArray(feat?.traits) ? feat.traits : feat?.system?.traits?.value ?? [];
  return casters.find((classDef) => traits.includes(classDef.slug)) ?? casters[0] ?? null;
}

/** "You can prepare two additional cantrips each day": more to prepare, nothing to pick. */
export function preparesExpansionCantrips(classDef) {
  return classDef?.spellcasting?.type === 'prepared' && !LEARNS_EXPANSION_CANTRIPS.has(classDef.slug);
}

export function getCantripExpansionSlotBonus(actor, plan, classDef) {
  if (!preparesExpansionCantrips(classDef)) return 0;
  const hasFeat = (actor?.items ?? []).some?.((item) =>
    item?.type === 'feat'
    && isCantripExpansionFeat({ slug: item.slug ?? item.system?.slug, name: item.name })
    && getCantripExpansionClass(plan, item, /dual_?class/iu.test(getItemLocation(item)))?.slug === classDef.slug);
  return hasFeat ? CANTRIP_EXPANSION_COUNT : 0;
}

export function isCantripSpell(spell) {
  return spell?.isCantrip === true || (spell?.system?.traits?.value ?? []).includes('cantrip');
}

function getItemLocation(item) {
  const location = item.system?.location;
  return String(location?.value ?? location ?? '');
}

function getPlannedFeatsForLevel(plan, level) {
  const levelData = plan?.levels?.[level];
  if (!levelData) return [];

  const featKeys = [
    'classFeats',
    'skillFeats',
    'generalFeats',
    'ancestryFeats',
    'archetypeFeats',
    'mythicFeats',
    'dualClassFeats',
    'customFeats',
  ];

  return featKeys.flatMap((key) => levelData[key] ?? []);
}
