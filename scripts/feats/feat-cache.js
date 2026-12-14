import { MODULE_ID } from '../constants.js';
import { warn } from '../utils/logger.js';
import {
  discoverCompendiumsByCategory,
  getCompendiumKeysForCategory,
} from '../compendiums/catalog.js';
import {
  getAllowedCompendiumKeysForCurrentUser,
  isRarityAllowedForCurrentUser,
} from '../access/player-content.js';
import { loadPackEntries, resolvePackDocument } from '../compendiums/pack-entries.js';

// Every system field the feat filters, prerequisite checks, content guidance and the picker
// template read off a cached feat. Rules, choice sets and grants are read from the full document,
// which the picker resolves once a feat is chosen (resolveFeatDocument).
export const FEAT_INDEX_FIELDS = [
  'system.level.value',
  'system.traits',
  'system.category',
  'system.onlyLevel1',
  'system.maxTakable',
  'system.prerequisites.value',
  'system.publication',
  'system.description.value',
  'system.description.gm',
];

// Source annotations a chosen feat keeps once it is resolved to its document.
const FEAT_ENTRY_ANNOTATIONS = ['sourcePack', 'sourcePackage', 'sourcePackageLabel', 'publicationTitle'];

let cachedFeats = null;
const indexEntries = new WeakSet();
const RAW_FEAT_DISCOVERY_STORAGE_KEY = `${MODULE_ID}.raw-feat-pack-discovery`;

export async function loadFeats() {
  if (cachedFeats) return cachedFeats;

  const keys = await getAdditionalCompendiumKeys();
  const [featGroups, worldFeats] = await Promise.all([
    Promise.all(keys.map((key) => loadCompendiumFeats(key))),
    loadWorldFeats(),
  ]);
  const allFeats = dedupeByUuid([...featGroups.flat(), ...worldFeats]);

  cachedFeats = allFeats;
  return cachedFeats;
}

async function getAdditionalCompendiumKeys() {
  const configuredKeys = Array.isArray(game.settings.get(MODULE_ID, 'customCompendiums')?.feats)
    ? game.settings.get(MODULE_ID, 'customCompendiums').feats
    : [];
  const baseKeys = getCompendiumKeysForCategory('feats');
  const discovered = await discoverCompendiumsByCategory().catch(() => null);
  const officialDiscoveredKeys = (discovered?.feats ?? [])
    .filter((pack) => pack?.packageName === game.system?.id)
    .map((pack) => pack.key)
    .filter(Boolean);
  const rawDiscoveredKeys = await discoverRawFeatPackKeys();
  if (configuredKeys.length > 0) {
    // Once the GM picks feat packs, only the system's own packs are added on top of that choice.
    const systemPrefix = `${game.system?.id}.`;
    const officialRawKeys = rawDiscoveredKeys.filter((key) => key.startsWith(systemPrefix));
    return filterAllowedFeatCompendiumKeys([
      ...new Set([...baseKeys, ...officialDiscoveredKeys, ...officialRawKeys]),
    ]);
  }

  const discoveredKeys = (discovered?.feats ?? []).map((pack) => pack.key).filter(Boolean);
  return filterAllowedFeatCompendiumKeys([
    ...new Set([...baseKeys, ...officialDiscoveredKeys, ...discoveredKeys, ...rawDiscoveredKeys]),
  ]);
}

function filterAllowedFeatCompendiumKeys(keys) {
  return getAllowedCompendiumKeysForCurrentUser('feats', [], keys);
}

async function discoverRawFeatPackKeys() {
  const packs = getAllPacks();
  const cachedKeys = getStoredRawFeatPackKeys(packs);
  if (cachedKeys) return cachedKeys;
  const keys = [];
  for (const pack of packs) {
    if (!isItemPack(pack)) continue;
    const key = pack.collection ?? pack.metadata?.id ?? '';
    if (!key) continue;
    const index = await getPackIndex(pack).catch(() => []);
    if (index.some((entry) => isFeatIndexEntry(entry))) keys.push(key);
  }
  storeRawFeatPackKeys(packs, keys);
  return keys;
}

function getStoredRawFeatPackKeys(packs) {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(RAW_FEAT_DISCOVERY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.signature !== buildRawFeatPackSignature(packs)) return null;
    return Array.isArray(parsed.keys)
      ? parsed.keys.filter((key) => typeof key === 'string' && key.length > 0)
      : null;
  } catch {
    return null;
  }
}

function storeRawFeatPackKeys(packs, keys) {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(
      RAW_FEAT_DISCOVERY_STORAGE_KEY,
      JSON.stringify({
        signature: buildRawFeatPackSignature(packs),
        keys,
      }),
    );
  } catch {
    // Ignore storage failures; cache discovery can always fall back to a fresh scan.
  }
}

function buildRawFeatPackSignature(packs) {
  return packs
    .filter((pack) => isItemPack(pack))
    .map(
      (pack) =>
        `${pack.collection ?? pack.metadata?.id ?? ''}:${pack.metadata?.packageName ?? pack.metadata?.package ?? ''}`,
    )
    .sort()
    .join('|');
}

function getStorage() {
  if (typeof globalThis?.localStorage?.getItem === 'function') return globalThis.localStorage;
  return null;
}

async function getPackIndex(pack) {
  if (!pack) return [];
  if (typeof pack.getIndex === 'function') {
    const index = await pack.getIndex({ fields: ['type', 'system.category'] }).catch(() => null);
    if (index) return Array.from(index);
  }
  return Array.from(pack.index ?? []);
}

function getAllPacks() {
  if (!game.packs) return [];
  if (typeof game.packs.values === 'function') return [...game.packs.values()];
  if (Array.isArray(game.packs.contents)) return [...game.packs.contents];
  if (Array.isArray(game.packs)) return [...game.packs];
  return [];
}

function isItemPack(pack) {
  return (
    pack?.documentName === 'Item' ||
    pack?.metadata?.type === 'Item' ||
    pack?.metadata?.documentName === 'Item'
  );
}

function isFeatIndexEntry(entry) {
  return isEligibleFeatDocument(entry);
}

function isEligibleFeatDocument(item) {
  const type = String(item?.type ?? item?.system?.type ?? '').toLowerCase();
  const rawCategory = item?.system?.category ?? item?.category;
  const category = String(
    (typeof rawCategory === 'object' && rawCategory !== null ? rawCategory.value : rawCategory) ??
      '',
  ).toLowerCase();
  return (
    type === 'feat' &&
    !['classfeature', 'class-feature', 'ancestryfeature', 'ancestry-feature'].includes(category)
  );
}

async function loadCompendiumFeats(key) {
  const compendium = game.packs.get(key);
  if (!compendium) {
    warn(`Compendium not found: ${key}`);
    return [];
  }
  try {
    // loadPackEntries falls back to real documents for a pack without an index api.
    const fromIndex = typeof compendium.getIndex === 'function';
    const entries = await loadPackEntries(compendium, FEAT_INDEX_FIELDS);
    const sourcePackage = compendium.metadata?.packageName ?? compendium.metadata?.package ?? '';
    const sourcePackageLabel = getSourceOwnerLabel(sourcePackage);
    const feats = entries
      .map((entry) => (fromIndex ? prepareFeatIndexEntry(entry) : entry))
      .filter((item) => {
        const category = String(
          item.system.category?.value ?? item.system.category ?? '',
        ).toLowerCase();
        return (
          item.type === 'feat' &&
          !['classfeature', 'class-feature', 'ancestryfeature', 'ancestry-feature'].includes(
            category,
          )
        );
      })
      .filter((item) => isRarityAllowedForCurrentUser(item.system?.traits?.rarity ?? 'common'))
      .map((item) => {
        item.sourcePack = key;
        item.sourcePackage = sourcePackage || key;
        item.sourcePackageLabel = sourcePackageLabel || key;
        if (fromIndex) indexEntries.add(item);
        return item;
      });
    return feats;
  } catch (err) {
    warn(`Failed to load compendium ${key}: ${err.message}`);
    return [];
  }
}

// Index data is raw pack source: no schema defaults (most feats have no maxTakable, meaning 1)
// and none of FeatPF2e#prepareBaseData's trait/category adjustments. Rebuild what the filters
// read so an entry matches what the prepared document reported. The nested system objects belong
// to pack.index, so they are copied rather than mutated.
function prepareFeatIndexEntry(entry) {
  const source = entry.system ?? {};
  const traits = {
    ...source.traits,
    value: [...(source.traits?.value ?? [])],
    rarity: source.traits?.rarity ?? 'common',
    otherTags: [...(source.traits?.otherTags ?? [])],
  };
  const system = {
    ...source,
    level: { ...source.level, value: source.level?.value ?? 1 },
    traits,
    category: source.category ?? 'bonus',
    onlyLevel1: source.onlyLevel1 ?? false,
    maxTakable: source.maxTakable === undefined ? 1 : source.maxTakable,
    prerequisites: { ...source.prerequisites, value: source.prerequisites?.value ?? [] },
  };

  const value = traits.value;
  if (system.category === 'general' && !value.includes('general')) value.push('general');
  if (system.category === 'skill') {
    if (!value.includes('skill')) value.push('skill');
    if (!value.includes('general') && !value.includes('archetype')) value.push('general');
  }
  if (value.includes('dedication')) {
    system.category = 'class';
    if (!value.includes('archetype')) value.push('archetype');
  }
  if (value.includes('lineage')) system.onlyLevel1 = true;
  if (system.onlyLevel1) system.maxTakable = 1;

  return { ...entry, system };
}

// Cached compendium feats are index entries. Code that stores or applies a chosen feat reads its
// rules, choice sets and grants, so the picker hands it the full document instead.
export async function resolveFeatDocument(feat) {
  if (!indexEntries.has(feat)) return feat;
  const document = await resolvePackDocument(feat);
  if (!document || document === feat) return feat;
  for (const key of FEAT_ENTRY_ANNOTATIONS) {
    if (feat[key] !== undefined) document[key] = feat[key];
  }
  return document;
}

function loadWorldFeats() {
  const sourcePackage = 'world';
  const sourcePackageLabel = getWorldSourceLabel();

  return getAllWorldItems()
    .filter((item) => isEligibleFeatDocument(item))
    .filter((item) => isRarityAllowedForCurrentUser(item.system?.traits?.rarity ?? 'common'))
    .map((item) => {
      item.sourcePack = item.sourcePack ?? null;
      item.sourcePackage = item.sourcePackage ?? sourcePackage;
      item.sourcePackageLabel = item.sourcePackageLabel ?? sourcePackageLabel;
      return item;
    });
}

function dedupeByUuid(items) {
  const seen = new Set();
  return items.filter((item) => {
    const uuid = item?.uuid ?? item?.id ?? null;
    if (!uuid || seen.has(uuid)) return false;
    seen.add(uuid);
    return true;
  });
}

export function getCachedFeats() {
  return cachedFeats ?? [];
}

export function invalidateCache() {
  cachedFeats = null;
}

function getAllWorldItems() {
  if (!game.items) return [];
  if (Array.isArray(game.items)) return [...game.items];
  if (Array.isArray(game.items.contents)) return [...game.items.contents];
  if (typeof game.items.filter === 'function') return game.items.filter(() => true);
  return Array.from(game.items);
}

function getSourceOwnerLabel(packageKey) {
  if (!packageKey) return '';
  if (game.system?.id === packageKey)
    return compactSourceOwnerLabel(game.system.title ?? packageKey);
  return compactSourceOwnerLabel(game.modules?.get?.(packageKey)?.title ?? packageKey);
}

function getWorldSourceLabel() {
  return compactSourceOwnerLabel(game.world?.title ?? 'World');
}

function compactSourceOwnerLabel(label) {
  let text = String(label ?? '').trim();
  if (!text) return '';
  if (/^pathfinder second edition$/i.test(text)) return 'PF2E';
  text = text.replace(/\s+for\s+Pathfinder\s+2e\s+by\s+Roll\s+For\s+Combat$/i, '');
  text = text.replace(/\s+by\s+Roll\s+For\s+Combat$/i, '');
  return text;
}
