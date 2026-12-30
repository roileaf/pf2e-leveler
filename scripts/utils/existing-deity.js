import { getClassSelectionData } from '../creation/creation-model.js';

/**
 * The deity a character has apart from the one `sourceItem` itself brings in.
 * PF2e only lets a feat ask for a deity while there is none.
 */
export function getExistingDeity(wizard, sourceItem = null) {
  const items = Array.from(wizard?.actor?.items ?? []);
  const owned = items.filter((item) => item?.type === 'deity');
  const fromSource = owned.filter((deity) => isGrantedThrough(deity, sourceItem, items));
  const other = owned.find((deity) => !fromSource.includes(deity));
  if (other) return other;

  const ownPicks = new Set(fromSource.map(getSourceUuid));
  const data = wizard?.data;
  const picked = [data?.deity, data?.dualClass ? getClassSelectionData(data, 'dualClass').deity : null];
  return picked.find((deity) => deity && !ownPicks.has(getSourceUuid(deity))) ?? null;
}

function isGrantedThrough(item, sourceItem, items) {
  if (!sourceItem?.uuid) return false;
  const seen = new Set();
  let granter = getGranter(item, items);
  while (granter && !seen.has(granter)) {
    if (getSourceUuid(granter) === sourceItem.uuid) return true;
    seen.add(granter);
    granter = getGranter(granter, items);
  }
  return false;
}

function getGranter(item, items) {
  const id = (item?.flags?.pf2e?.grantedBy ?? item?.flags?.system?.grantedBy)?.id;
  return id ? items.find((entry) => (entry?.id ?? entry?._id) === id) : null;
}

function getSourceUuid(item) {
  return item?.sourceId ?? item?.flags?.core?.sourceId ?? item?._stats?.compendiumSource ?? item?.uuid ?? null;
}
