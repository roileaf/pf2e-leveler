import { getClassSelectionData } from './creation-model.js';

const REPLACED_BY_SYSTEM = new Set(['ancestry', 'heritage', 'background', 'class', 'deity']);

/** Items an earlier run of character creation left on the sheet. A new run adds to them, it never replaces them. */
export function findExistingCreationItems(actor, data) {
  const picked = getPickedUuids(data);
  return [...(actor?.items ?? [])].filter((item) => {
    if (REPLACED_BY_SYSTEM.has(item.type) || isGranted(item)) return false;
    return isLevelOneFeat(item) || picked.has(getSourceId(item));
  });
}

function getPickedUuids(data) {
  const spellLists = [data.spells, data.dualSpells, data.curriculumSpells, data.dualCurriculumSpells];
  const classPicks = ['class', 'dualClass'].flatMap((target) => {
    const { tactics, ikons, kineticImpulses } = getClassSelectionData(data, target);
    return [tactics, ikons, kineticImpulses];
  });
  const entries = [
    ...spellLists.flatMap((list) => [list?.cantrips, list?.rank1]),
    ...classPicks,
    data.kineticImpulses,
    data.equipment,
    data.permanentItems,
  ].flatMap((list) => list ?? []);
  return new Set(entries.map((entry) => entry?.uuid).filter(Boolean));
}

// Covers feats that are no longer picked: those stay on the sheet next to the new choice.
function isLevelOneFeat(item) {
  return item.type === 'feat' && /-1$/.test(String(item.system?.location ?? ''));
}

function isGranted(item) {
  return !!(item.flags?.pf2e?.grantedBy ?? item.flags?.system?.grantedBy);
}

function getSourceId(item) {
  return item.sourceId ?? item.flags?.core?.sourceId ?? item._stats?.compendiumSource ?? null;
}
