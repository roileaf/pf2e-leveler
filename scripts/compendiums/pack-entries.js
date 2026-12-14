// Pickers list whole compendiums. Building every Item document (getDocuments) freezes the client
// for seconds and keeps thousands of prepared documents alive all session; the index with the
// fields a picker reads is plain data. Code that needs the real document (apply, rules, sheets)
// resolves it by uuid when a choice is made.

const BASE_FIELDS = ['type', 'img', 'flags', '_stats.compendiumSource', 'system.slug'];

export async function loadPackEntries(pack, fields = []) {
  if (!pack) return [];
  if (typeof pack.getIndex !== 'function') return Array.from((await pack.getDocuments?.()) ?? []);
  const index = await pack.getIndex({ fields: [...new Set([...BASE_FIELDS, ...fields])] });
  return Array.from(index, (entry) => toPackEntry(entry, pack));
}

// A fresh object per call: pickers annotate entries (sourcePack, guidance flags) and pack.index
// is shared with Foundry's compendium browser.
export function toPackEntry(entry, pack = null) {
  const system = entry?.system ?? {};
  const id = entry?._id ?? entry?.id ?? null;
  const uuid = entry?.uuid ?? (pack?.collection && id ? `Compendium.${pack.collection}.Item.${id}` : null);
  return {
    ...entry,
    id,
    uuid,
    slug: system.slug ?? entry?.slug ?? null,
    // PF2e's ItemPF2e#sourceId is the item's own uuid for anything inside a compendium.
    sourceId: uuid,
    system,
    flags: entry?.flags ?? {},
  };
}

export async function resolvePackDocument(entry) {
  const uuid = entry?.uuid;
  if (!uuid || typeof globalThis.fromUuid !== 'function') return entry;
  return (await globalThis.fromUuid(uuid).catch(() => null)) ?? entry;
}
