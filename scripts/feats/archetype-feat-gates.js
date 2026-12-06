// Some archetype feats have no prerequisite text in PF2e data (Unfettering Strike, Snow Step): the
// archetype they belong to is only recorded by the page of the Archetypes journal that lists them.
// That page also names the gate: the archetype's dedication, or for archetype artifacts (Gelid
// Shard, Ursine Avenger Hood), which have no dedication, the artifact item itself.
export const ARCHETYPES_JOURNAL_UUID = 'Compendium.pf2e.journals.JournalEntry.vx5FGEG34AxI2dow';

const ITEM_REFERENCE_PATTERN = /@(?:UUID|Embed)\[(Compendium\.[^\]\s]+?\.Item\.[A-Za-z0-9]+)[^\]]*\](?:\{([^}]*)\})?/gu;
const ARTIFACT_HEADING_PATTERN = /<h[1-6]\b[^>]*>\s*@UUID\[(Compendium\.[^\]\s]+?\.Item\.[A-Za-z0-9]+)\]\{([^}]+)\}/gu;

export async function loadArchetypeFeatGates(feats, { documentResolver = (uuid) => fromUuid(uuid) } = {}) {
  const journal = await Promise.resolve()
    .then(() => documentResolver(ARCHETYPES_JOURNAL_UUID))
    .catch(() => null);
  return buildArchetypeFeatGates(getJournalPages(journal), feats);
}

export function buildArchetypeFeatGates(pages, feats) {
  const featsByUuid = new Map();
  for (const feat of feats ?? []) {
    for (const key of getSourceKeys(feat)) {
      if (!featsByUuid.has(key)) featsByUuid.set(key, feat);
    }
  }

  const gates = new Map();
  for (const page of pages ?? []) {
    const html = String(page?.text?.content ?? page?.system?.text?.content ?? '');
    const references = [...html.matchAll(ITEM_REFERENCE_PATTERN)].map(([, uuid, label]) => ({
      uuid,
      label: label?.trim() ?? '',
      feat: featsByUuid.get(uuid) ?? null,
    }));

    const dedications = uniqueBySlug(references.filter(isDedicationReference).map((reference) => ({
      slug: reference.feat?.slug ?? slugify(reference.label),
      name: reference.feat?.name ?? reference.label,
    })));
    const artifacts = dedications.length > 0 ? [] : getArtifacts(html);
    if (dedications.length === 0 && artifacts.length === 0) continue;

    const gate = { archetype: page?.name ?? '', dedications, artifacts };
    for (const { uuid, feat } of references) {
      if (!feat || isDedication(feat) || !getTraits(feat).includes('archetype')) continue;
      if (!gates.has(uuid)) gates.set(uuid, []);
      if (!gates.get(uuid).includes(gate)) gates.get(uuid).push(gate);
    }
  }
  return gates;
}

// Returns null when the feat isn't gated this way, so its own prerequisites decide alone.
export function checkArchetypeFeatGate(feat, gates, { dedications = new Set(), ownedItems = [] } = {}) {
  if (!gates?.size || isDedication(feat) || !getTraits(feat).includes('archetype')) return null;
  if (statesDedicationPrerequisite(feat)) return null;

  const featGates = getSourceKeys(feat).map((key) => gates.get(key)).find(Boolean);
  if (!featGates) return null;

  const ownedItemKeys = new Set(ownedItems.flatMap((item) => [...getSourceKeys(item), getItemSlug(item)]));
  const met = featGates.some((gate) =>
    gate.dedications.some((dedication) => dedications.has(dedication.slug))
    || gate.artifacts.some((artifact) => ownedItemKeys.has(artifact.uuid) || ownedItemKeys.has(artifact.slug)));

  const requirements = featGates.flatMap((gate) => [
    ...gate.dedications.map((dedication) => dedication.name),
    ...gate.artifacts.map((artifact) =>
      game.i18n.format('PF2E_LEVELER.FEAT_PICKER.ARCHETYPE_ARTIFACT_REQUIREMENT', { artifact: artifact.name })),
  ]);
  return { met, text: formatAlternatives([...new Set(requirements)]) };
}

function getJournalPages(journal) {
  const pages = journal?.pages;
  if (Array.isArray(pages)) return pages;
  if (Array.isArray(pages?.contents)) return pages.contents;
  return [];
}

function isDedicationReference(reference) {
  if (reference.feat) return isDedication(reference.feat);
  return reference.uuid.includes('.feats-srd.') && /\bDedication$/u.test(reference.label);
}

function getArtifacts(html) {
  return uniqueBySlug([...html.matchAll(ARTIFACT_HEADING_PATTERN)]
    .filter(([, uuid]) => uuid.includes('.equipment-srd.'))
    .map(([, uuid, name]) => ({ uuid, name: name.trim(), slug: slugify(name) })));
}

function statesDedicationPrerequisite(feat) {
  return (feat?.system?.prerequisites?.value ?? [])
    .some((entry) => /\bdedication\b/iu.test(String(entry?.value ?? entry ?? '')));
}

function isDedication(feat) {
  return getTraits(feat).includes('dedication');
}

function getTraits(feat) {
  return (feat?.system?.traits?.value ?? []).map((trait) => String(trait).toLowerCase());
}

function getSourceKeys(document) {
  return [
    document?.uuid,
    document?.sourceId,
    document?.flags?.core?.sourceId,
    document?._stats?.compendiumSource,
  ].filter(Boolean);
}

function getItemSlug(item) {
  return item?.slug ?? item?.system?.slug ?? slugify(item?.name);
}

function uniqueBySlug(entries) {
  return [...new Map(entries.filter((entry) => entry.slug).map((entry) => [entry.slug, entry])).values()];
}

function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/['’]/gu, '')
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-|-$/gu, '');
}

function formatAlternatives(values) {
  if (values.length <= 1) return values[0] ?? '';
  return new Intl.ListFormat(game.i18n.lang || undefined, { type: 'disjunction' }).format(values);
}
