import { ClassRegistry } from '../classes/registry.js';
import { SPELLBOOK_CLASSES, SUBCLASS_TAGS } from '../constants.js';
import { resolveSpellcastingTradition } from '../data/subclass-spells.js';
import { capitalize } from './pf2e-api.js';
import { getCompendiumPacksForCategory } from '../system-support/profiles.js';
import { inferSf2eSpellcastingTraditionFromItem, resolveSf2eSpellcastingTradition } from './sf2e-spellcasting.js';

const NUMBER_WORDS = new Map([
  ['one', 1],
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['five', 5],
  ['six', 6],
  ['seven', 7],
  ['eight', 8],
  ['nine', 9],
  ['ten', 10],
]);

export const FEAT_SPELLCASTING_METADATA_VERSION = 4;

// "Increase the spell slots you gain from wizard archetype feats by 1 for each spell rank other than your two
// highest". The names don't mention the class, and a planned feat has no description to read it from.
const BREADTH_FEATS = {
  'apparition-magic': { classSlug: 'animist' },
  'arcane-breadth': { classSlug: 'wizard' },
  'bloodline-breadth': { classSlug: 'sorcerer', addsSpellsKnown: true },
  'divine-breadth': { classSlug: 'cleric' },
  'expanded-connection': { classSlug: 'mystic', addsSpellsKnown: true },
  'mysterious-breadth': { classSlug: 'oracle', addsSpellsKnown: true },
  'occult-breadth': { classSlug: 'bard', addsSpellsKnown: true },
  'parallel-computing': { classSlug: 'technomancer', addsSpellsKnown: true },
  'patrons-breadth': { classSlug: 'witch' },
  'primal-breadth': { classSlug: 'druid' },
  'quantum-breadth': { classSlug: 'witchwarper', addsSpellsKnown: true },
};

// These dedications grant no spells: the Basic Spellcasting feat brings the cantrips too.
const CLASSES_CASTING_FROM_BASIC_FEAT = new Set(['summoner']);

export function isSpellTradition(value) {
  return /^(?:arcane|divine|occult|primal)$/.test(value);
}

export function classUsesPhysicalSpellbook(classSlug) {
  const normalized = String(classSlug ?? '').trim().toLowerCase();
  return normalized === 'wizard' || normalized === 'magus';
}

// Prepared casters without a spellbook (cleric, druid) prepare straight from their tradition's list,
// so every spell they pick at creation fills a slot.
export function preparesFromTraditionList(classDef) {
  return classDef?.spellcasting?.type === 'prepared' && !SPELLBOOK_CLASSES.includes(classDef.slug);
}

export function getSpellcastingClassSlugs() {
  return ClassRegistry.getAll()
    .filter((classDef) => classDef?.slug && classDef?.spellcasting)
    .map((classDef) => String(classDef.slug).toLowerCase());
}

export function normalizeSpellcastingDescription(value) {
  return String(value ?? '')
    .replace(/@UUID\[[^\]]+\]\{([^}]+)\}/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getAuthoredDescription(feat) {
  return feat?._source?.system?.description?.value
    ?? feat?.system?.description?.value
    ?? feat?.description
    ?? '';
}

function parseCountToken(token) {
  const normalized = String(token ?? '').trim().toLowerCase();
  if (!normalized) return null;
  if (/^\d+$/.test(normalized)) return Number(normalized);
  return NUMBER_WORDS.get(normalized) ?? null;
}

function resolveMetadataClassSlug(feat, description) {
  const traits = (feat?.system?.traits?.value ?? feat?.traits ?? []).map((trait) => String(trait).toLowerCase());
  const aliases = (feat?.aliases ?? []).map((alias) => String(alias).toLowerCase());
  const text = String(description ?? '').toLowerCase();

  const slugs = getSpellcastingClassSlugs();
  const direct = slugs.find((classSlug) => traits.includes(classSlug) || aliases.includes(`${classSlug}-dedication`)
    || text.includes(`counts as ${classSlug} dedication`) || text.includes(`counts as the ${classSlug} dedication`));
  if (direct) return direct;

  return findClassSlugsInName(feat)[0] ?? null;
}

// Multiclass feats (Wizard Dedication, Basic Wizard Spellcasting) carry no class trait, so the class comes
// from the name. Whole words only: a witchwarper feat is not a witch feat.
function findClassSlugsInName(feat) {
  const name = `${String(feat?.name ?? '')} ${String(feat?.slug ?? '')}`.toLowerCase();
  const breadthClass = BREADTH_FEATS[feat?.slug]?.classSlug;
  return getSpellcastingClassSlugs().filter((classSlug) => classSlug === breadthClass || new RegExp(`\\b${classSlug}\\b`).test(name));
}

function parseCantripGrant(description) {
  const normalized = String(description ?? '').toLowerCase();
  if (!normalized) return null;

  const patterns = [
    /spellbook with\s+(\w+)\s+(common|uncommon|rare|unique)?\s*(arcane|divine|occult|primal)?\s+cantrips?\s+of your choice/i,
    /gain(?:ing)?\s+(\w+)\s+(common|uncommon|rare|unique)?\s*(arcane|divine|occult|primal)?\s+cantrips?\s+of your choice/i,
    /learn(?:ing)?\s+(\w+)\s+(common|uncommon|rare|unique)?\s*(arcane|divine|occult|primal)?\s+cantrips?\s+of your choice/i,
    /(\w+)\s+(common|uncommon|rare|unique)?\s*(arcane|divine|occult|primal)?\s+cantrips?\s+of your choice/i,
  ];

  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (!match) continue;
    const count = parseCountToken(match[1]);
    if (!Number.isFinite(count)) continue;
    return {
      count,
      rarity: match[2] ? String(match[2]).toLowerCase() : null,
      tradition: match[3] ? String(match[3]).toLowerCase() : null,
    };
  }

  return null;
}

// "a spell repertoire with two common cantrips", "one standard psi cantrip"
function parseCantripsKnown(description) {
  const match = String(description ?? '').match(/\b(\w+)\s+(?:(?:common|standard|psi|arcane|divine|occult|primal)\s+)*cantrips?\b/i);
  return parseCountToken(match?.[1]);
}

// A witch dedication learns two cantrips but prepares one; a wizard dedication learns four and prepares two.
function parsePreparedCantrips(description) {
  const match = String(description ?? '').match(/\bprepare (\w+) (?:common )?cantrips?\b/i);
  return parseCountToken(match?.[1]);
}

function ordinalToRank(token) {
  const normalized = String(token ?? '').trim().toLowerCase();
  if (!normalized) return null;
  const numeric = normalized.match(/^(\d+)(?:st|nd|rd|th)?$/i);
  if (numeric) return Number(numeric[1]);

  const lookup = new Map([
    ['first', 1],
    ['second', 2],
    ['third', 3],
    ['fourth', 4],
    ['fifth', 5],
    ['sixth', 6],
    ['seventh', 7],
    ['eighth', 8],
    ['ninth', 9],
    ['tenth', 10],
  ]);
  return lookup.get(normalized) ?? null;
}

function parseRankSpellGrants(description) {
  const normalized = String(description ?? '').toLowerCase();
  if (!normalized) return [];

  const patterns = [
    /(?:spellbook with|gain(?:ing)?|learn(?:ing)?)\s+(\w+)\s+(common|uncommon|rare|unique)?\s*(\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)[-\s]*rank\s+(arcane|divine|occult|primal)?\s+spells?\s+of your choice/gi,
    /(\w+)\s+(common|uncommon|rare|unique)?\s*(\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)[-\s]*rank\s+(arcane|divine|occult|primal)?\s+spells?\s+of your choice/gi,
  ];

  const grants = [];
  for (const pattern of patterns) {
    for (const match of normalized.matchAll(pattern)) {
      const count = parseCountToken(match[1]);
      const rank = ordinalToRank(match[3]);
      if (!Number.isFinite(count) || !Number.isFinite(rank) || rank <= 0) continue;
      grants.push({
        count,
        rank,
        rarity: match[2] ? String(match[2]).toLowerCase() : null,
        tradition: match[4] ? String(match[4]).toLowerCase() : null,
      });
    }
  }

  return grants;
}

// "Each time you gain a spell slot of a new rank from the wizard archetype, add two common spells of that rank..."
function parseSpellsPerNewSlotRank(description) {
  const match = String(description ?? '').match(/spell slot of a new (?:rank|level)\b[^.]*?\badd (\w+) (common )?spells?\b/i);
  return {
    spellsPerNewSlotRank: parseCountToken(match?.[1]) ?? null,
    newSlotRankRarity: match?.[2] ? 'common' : null,
  };
}

function buildLockedRarities(selectedRarity) {
  if (!selectedRarity) return null;
  const all = ['common', 'uncommon', 'rare', 'unique'];
  return all.filter((rarity) => rarity !== selectedRarity);
}

export function extractFeatSpellcastingMetadata(feat) {
  if (!feat) return null;

  const description = normalizeSpellcastingDescription(getAuthoredDescription(feat));
  const classSlug = resolveMetadataClassSlug(feat, description);
  if (!classSlug) return null;

  const classDef = ClassRegistry.get(classSlug);
  if (!classDef?.spellcasting) return null;

  const explicitCantripGrant = parseCantripGrant(description);
  const explicitRankGrants = parseRankSpellGrants(description);
  const firstRankGrantTradition = explicitRankGrants.find((grant) => grant.tradition)?.tradition ?? null;
  // Null when the tradition depends on a patron, bloodline or similar: see resolveDedicationTraditions.
  const tradition = explicitCantripGrant?.tradition ?? firstRankGrantTradition ?? getFixedTradition(classDef);
  const cantripSelectionCount = explicitCantripGrant?.count ?? parseCantripsKnown(description) ?? 2;
  const prepared = /\bprepare\b/i.test(description)
    ? 'prepared'
    : (classDef.spellcasting.type ?? 'prepared');
  const ability = classDef.keyAbility?.length === 1 ? classDef.keyAbility[0] : null;
  const selectedRarity = explicitCantripGrant?.rarity ?? null;
  const requiresSpellbook = classUsesPhysicalSpellbook(classSlug) || /\bspellbook\b/i.test(description);
  const rankSelectionCounts = Object.fromEntries(explicitRankGrants.map((grant) => [grant.rank, grant.count]));
  const rankRaritySelections = Object.fromEntries(
    explicitRankGrants
      .filter((grant) => grant.rarity)
      .map((grant) => [grant.rank, [grant.rarity]]),
  );
  const rankLockedRarities = Object.fromEntries(
    explicitRankGrants
      .filter((grant) => grant.rarity)
      .map((grant) => [grant.rank, buildLockedRarities(grant.rarity)]),
  );

  return {
    version: FEAT_SPELLCASTING_METADATA_VERSION,
    classSlug,
    name: `${capitalize(classSlug)} Dedication Spells`,
    tradition,
    prepared,
    ability,
    cantripCount: parsePreparedCantrips(description) ?? cantripSelectionCount,
    cantripSelectionCount,
    rankSelectionCounts,
    rankRaritySelections,
    rankLockedRarities,
    selectedRarities: selectedRarity ? [selectedRarity] : null,
    lockedRarities: buildLockedRarities(selectedRarity),
    requiresSpellbook,
    ...parseSpellsPerNewSlotRank(description),
  };
}

const TRADITIONS = ['arcane', 'divine', 'occult', 'primal'];
const TRADITION_SKILLS = { arcana: 'arcane', religion: 'divine', occultism: 'occult', nature: 'primal' };
const SPELLCASTING_ABILITIES = { intelligence: 'int', wisdom: 'wis', charisma: 'cha' };

/**
 * Spellcasting a feat teaches outside any class: "You gain a spell repertoire with one cantrip of your choice,
 * from a tradition of your choice... Your key spellcasting attribute for these spells is Charisma."
 */
export function extractOwnSpellcasting(feat, choices = {}) {
  const description = normalizeSpellcastingDescription(getAuthoredDescription(feat));
  const abilityText = description.match(/\bkey spellcasting (?:attribute|ability)\b([^.]*)/i)?.[1].toLowerCase();
  if (!abilityText || !/\bCast a Spell activity|\bspell repertoire\b/i.test(description)) return null;
  if (/\binnate\b/i.test(description) || resolveMetadataClassSlug(feat, description)) return null;

  const named = TRADITIONS.filter((tradition) => new RegExp(`\\b${tradition}\\b`, 'i').test(description));
  const chosen = Object.values(choices).map((value) => TRADITION_SKILLS[value?.skill ?? value]).find((tradition) => named.includes(tradition));
  const sharedList = description.match(/\bif you (?:don['’]t )?already cast (?:([a-z ]+?) )?spells from spell slots\b/i);
  const isRepertoire = /\bspell repertoire\b/i.test(description);

  return {
    key: String(feat.system?.slug ?? feat.slug ?? feat.name).toLowerCase().replace(/-dedication$/, ''),
    name: `${feat.name} Spells`,
    traditions: chosen ? [chosen] : (named.length > 0 ? named : TRADITIONS),
    abilities: Object.keys(SPELLCASTING_ABILITIES).filter((name) => abilityText.includes(name)).map((name) => SPELLCASTING_ABILITIES[name]),
    prepared: isRepertoire ? 'spontaneous' : 'prepared',
    cantripCount: (isRepertoire ? null : parsePreparedCantrips(description)) ?? parseCantripsKnown(description),
    // Someone who already casts such spells from slots adds the cantrip to those instead.
    sharedTraditions: sharedList ? TRADITIONS.filter((tradition) => !sharedList[1] || sharedList[1].toLowerCase().includes(tradition)) : [],
  };
}

function getFixedTradition(classDef) {
  const tradition = classDef?.spellcasting?.tradition;
  return isSpellTradition(tradition) ? tradition : null;
}

function getFeatTraits(feat) {
  return (feat?.system?.traits?.value ?? []).map((trait) => String(trait).toLowerCase());
}

/** The planner lists the cantrips of these feats in the dedication's own spell section. */
export function hasDedicationSpellSection(feat) {
  const record = normalizeSpellcastingFeatRecord(feat);
  return !!record.spellcastingMetadata && startsDedicationSpellcasting(record, record.spellcastingMetadata.classSlug);
}

function startsDedicationSpellcasting(feat, classSlug) {
  return CLASSES_CASTING_FROM_BASIC_FEAT.has(classSlug)
    ? isSpellcastingFeat(feat, 'basic')
    : getFeatTraits(feat).includes('dedication');
}

function isSpellcastingFeat(feat, step) {
  const nameAndSlug = `${feat?.name ?? ''} ${feat?.slug ?? ''}`.toLowerCase();
  return nameAndSlug.includes(step) && nameAndSlug.includes('spellcasting');
}

/**
 * Traditions of the dedications whose spell list follows a chosen patron, bloodline, eidolon, etc.
 * Only the chosen feature knows its tradition, and in a plan it is just a uuid, hence async.
 * @returns {Promise<Map<string, string>>} class slug -> tradition, without the ones not chosen yet
 */
export async function resolveDedicationTraditions(actor, feats) {
  const traditions = new Map();
  for (const feat of (feats ?? []).map(normalizeSpellcastingFeatRecord)) {
    const classSlug = feat.spellcastingMetadata?.classSlug;
    const classDef = ClassRegistry.get(classSlug);
    if (!classDef?.spellcasting || getFixedTradition(classDef) || traditions.has(classSlug)) continue;
    if (!getFeatTraits(feat).includes('dedication')) continue;

    const tradition = resolveSf2eSpellcastingTradition(actor, classDef.spellcasting.tradition)
      ?? await resolveChosenSubclassTradition(actor, feat, classDef);
    if (tradition) traditions.set(classSlug, tradition);
  }
  return traditions;
}

async function resolveChosenSubclassTradition(actor, feat, classDef) {
  const featChoices = { ...(feat.choices ?? {}), ...getRulesSelections(feat) };
  const subclass = await findChosenSubclass(actor, featChoices, SUBCLASS_TAGS[classDef.slug]);
  if (!subclass) return null;

  const choices = { ...featChoices, ...getRulesSelections(subclass) };
  return resolveSpellcastingTradition(classDef.spellcasting.tradition, {
    slug: subclass.system?.slug ?? subclass.slug,
    tradition: readSubclassTradition(subclass, choices),
    choices,
  }, null);
}

async function findChosenSubclass(actor, choices, tag) {
  if (!tag) return null;
  const isSubclass = (item) => (item?.system?.traits?.otherTags ?? []).includes(tag);
  const owned = actor?.items?.find?.(isSubclass);
  if (owned) return owned;

  for (const value of Object.values(choices)) {
    const uuid = typeof value === 'string' ? value : value?.uuid;
    if (!uuid?.includes('.')) continue;
    const document = await fromUuid(uuid).catch(() => null);
    if (isSubclass(document)) return document;
  }
  return null;
}

function getRulesSelections(item) {
  return { ...(item?.flags?.pf2e?.rulesSelections ?? {}), ...(item?.flags?.system?.rulesSelections ?? {}) };
}

function readSubclassTradition(item, choices) {
  const chosen = Object.values(choices).map((value) => value?.tradition).find(isSpellTradition);
  if (chosen) return chosen;

  const rule = (item.system?.rules ?? []).find((entry) =>
    entry?.key === 'ActiveEffectLike'
    && /proficiencies\.aliases|\.tradition$/.test(entry.path)
    && isSpellTradition(entry.value));
  if (rule) return rule.value;

  const description = normalizeSpellcastingDescription(item.system?.description?.value);
  return inferSf2eSpellcastingTraditionFromItem(item)
    ?? description.match(/\b(?:tradition|spell list)\s*:?\s+(arcane|divine|occult|primal)\b/i)?.[1].toLowerCase()
    ?? null;
}

export function normalizeSpellcastingFeatRecord(feat) {
  const traits = new Set((feat?.system?.traits?.value ?? feat?.traits ?? []).map((trait) => String(trait).toLowerCase()));
  const slug = typeof feat?.slug === 'string' ? feat.slug : '';
  const name = typeof feat?.name === 'string' ? feat.name : '';
  const nameAndSlug = `${name} ${slug}`.toLowerCase();
  const metadata = feat?.spellcastingMetadata?.version === FEAT_SPELLCASTING_METADATA_VERSION
    ? feat.spellcastingMetadata
    : extractFeatSpellcastingMetadata(feat);

  if (feat?.__plannedGroup === 'archetypeFeats') traits.add('archetype');
  if (nameAndSlug.includes('dedication')) traits.add('dedication');
  if (metadata?.classSlug) traits.add(metadata.classSlug);
  for (const classSlug of findClassSlugsInName(feat)) traits.add(classSlug);

  return {
    ...feat,
    name,
    slug,
    spellcastingMetadata: metadata ?? null,
    system: {
      ...(feat?.system ?? {}),
      traits: {
        ...(feat?.system?.traits ?? {}),
        value: [...traits],
      },
    },
  };
}

function getSpellcastingFeatLevel(feat) {
  const takenLevel = Number(feat?.takenLevel);
  if (Number.isFinite(takenLevel) && takenLevel > 0) return takenLevel;

  const directLevel = Number(feat?.level);
  if (Number.isFinite(directLevel) && directLevel > 0) return directLevel;

  const systemLevel = Number(feat?.system?.level?.taken ?? feat?.system?.level?.value);
  if (Number.isFinite(systemLevel) && systemLevel > 0) return systemLevel;

  return null;
}

function getFirstFeatSelectionLevel(feats) {
  const levels = feats
    .map((feat) => getSpellcastingFeatLevel(feat))
    .filter((level) => Number.isFinite(level));
  return levels.length > 0 ? Math.min(...levels) : null;
}

function getFeatsTakenBy(feats, level) {
  return feats.filter((feat) => (getSpellcastingFeatLevel(feat) ?? 0) <= level);
}

function getDedicationSpellcastingSlotRanks(feats, level) {
  // Feats not yet taken grant nothing, so taking Basic Spellcasting late adds every rank it has caught up on.
  const taken = getFeatsTakenBy(feats, level);
  const hasBasic = taken.some((feat) => isSpellcastingFeat(feat, 'basic'));
  const hasExpert = taken.some((feat) => isSpellcastingFeat(feat, 'expert'));
  const hasMaster = taken.some((feat) => isSpellcastingFeat(feat, 'master'));

  const ranks = [];
  if (hasBasic) {
    if (level >= 4) ranks.push(1);
    if (level >= 6) ranks.push(2);
    if (level >= 8) ranks.push(3);
  }
  if (hasExpert) {
    if (level >= 12) ranks.push(4);
    if (level >= 14) ranks.push(5);
    if (level >= 16) ranks.push(6);
  }
  if (hasMaster) {
    if (level >= 18) ranks.push(7);
    if (level >= 20) ranks.push(8);
  }

  return [...new Set(ranks)].sort((a, b) => a - b);
}

function getNewDedicationSpellcastingSlotRanks(feats, level) {
  const current = new Set(getDedicationSpellcastingSlotRanks(feats, level));
  const previous = new Set(getDedicationSpellcastingSlotRanks(feats, Math.max(0, level - 1)));
  return [...current].filter((rank) => !previous.has(rank)).sort((a, b) => a - b);
}

function getBreadthRanks(feats, level, isBreadthFeat = (feat) => !!BREADTH_FEATS[feat.slug]) {
  if (!getFeatsTakenBy(feats, level).some(isBreadthFeat)) return [];
  return getDedicationSpellcastingSlotRanks(feats, level).slice(0, -2);
}

function getDedicationSlotCounts(feats, level) {
  const counts = Object.fromEntries(getDedicationSpellcastingSlotRanks(feats, level).map((rank) => [rank, 1]));
  for (const rank of getBreadthRanks(feats, level)) counts[rank] += 1;
  return counts;
}

// Repertoires grow with the slots, both when the feat is taken and when a new rank frees up a lower one.
function getNewBreadthSpellRanks(feats, level) {
  const addsSpellsKnown = (feat) => BREADTH_FEATS[feat.slug]?.addsSpellsKnown === true;
  const previous = getBreadthRanks(feats, level - 1, addsSpellsKnown);
  return getBreadthRanks(feats, level, addsSpellsKnown).filter((rank) => !previous.includes(rank));
}

export function collectArchetypeSpellcastingConfigs(feats, level, options = {}) {
  const normalizedFeats = (feats ?? []).map(normalizeSpellcastingFeatRecord);
  if (normalizedFeats.length === 0) return [];

  const seen = new Set();
  const configs = [];

  for (const dedication of normalizedFeats) {
    const traits = (dedication.system?.traits?.value ?? []).map((trait) => String(trait).toLowerCase());
    if (!traits.includes('dedication')) continue;

    const classSlug = dedication.spellcastingMetadata?.classSlug ?? traits.find((trait) => {
      const classDef = ClassRegistry.get(trait);
      return !!classDef?.spellcasting;
    });
    if (!classSlug || seen.has(classSlug)) continue;

    const classDef = ClassRegistry.get(classSlug);
    if (!classDef?.spellcasting) continue;

    const classRelatedFeats = normalizedFeats.filter((feat) =>
      (feat.system?.traits?.value ?? []).map((trait) => String(trait).toLowerCase()).includes(classSlug),
    );
    const startingFeats = classRelatedFeats.filter((feat) => startsDedicationSpellcasting(feat, classSlug));
    if (startingFeats.length === 0) continue;
    const metadata = (startingFeats.includes(dedication) ? dedication : startingFeats[0]).spellcastingMetadata ?? null;
    const dedicationLevel = getFirstFeatSelectionLevel(startingFeats);

    const newSlotRanks = getNewDedicationSpellcastingSlotRanks(classRelatedFeats, level);
    const newRankRarity = classRelatedFeats.map((feat) => feat.spellcastingMetadata?.newSlotRankRarity).find(Boolean);

    configs.push({
      classSlug,
      entryType: `archetype:${classSlug}`,
      name: metadata?.name ?? `${capitalize(classSlug)} Dedication Spells`,
      tradition: metadata?.tradition ?? getFixedTradition(classDef) ?? options.traditions?.get(classSlug) ?? 'any',
      prepared: metadata?.prepared ?? classDef.spellcasting.type,
      ability: metadata?.ability ?? options.resolveAbility?.(classDef, classSlug) ?? (classDef.keyAbility?.length === 1 ? classDef.keyAbility[0] : null),
      cantripCount: Number(metadata?.cantripCount ?? 2),
      cantripSelectionTotal: Number(metadata?.cantripSelectionCount ?? 2),
      cantripSelectionCount: dedicationLevel === level ? Number(metadata?.cantripSelectionCount ?? metadata?.cantripCount ?? 2) : 0,
      rankSelectionCounts: buildRankSelectionCounts(metadata, level, dedicationLevel, classRelatedFeats, getSpellsPerNewSlotRank(classRelatedFeats)),
      rankRaritySelections: {
        ...(newRankRarity ? Object.fromEntries(newSlotRanks.map((rank) => [rank, [newRankRarity]])) : {}),
        ...(dedicationLevel === level ? metadata?.rankRaritySelections : {}),
      },
      rankLockedRarities: {
        ...(newRankRarity ? Object.fromEntries(newSlotRanks.map((rank) => [rank, buildLockedRarities(newRankRarity)])) : {}),
        ...(dedicationLevel === level ? metadata?.rankLockedRarities : {}),
      },
      selectedRarities: metadata?.selectedRarities ?? null,
      lockedRarities: metadata?.lockedRarities ?? null,
      requiresSpellbook: metadata?.requiresSpellbook === true,
      slotCounts: getDedicationSlotCounts(classRelatedFeats, level),
      slotRanks: newSlotRanks,
    });
    seen.add(classSlug);
  }

  return configs;
}

function getSpellsPerNewSlotRank(feats) {
  const counts = feats.map((feat) => Number(feat.spellcastingMetadata?.spellsPerNewSlotRank)).filter((count) => count > 0);
  return counts.length > 0 ? Math.max(...counts) : 1;
}

function buildRankSelectionCounts(metadata, level, dedicationLevel, feats, spellsPerNewSlotRank) {
  const counts = {};

  if (dedicationLevel === level) {
    for (const [rank, count] of Object.entries(metadata?.rankSelectionCounts ?? {})) {
      const numericRank = Number(rank);
      const numericCount = Number(count);
      if (!Number.isFinite(numericRank) || !Number.isFinite(numericCount) || numericRank <= 0 || numericCount <= 0) continue;
      counts[numericRank] = (counts[numericRank] ?? 0) + numericCount;
    }
  }

  for (const rank of getNewDedicationSpellcastingSlotRanks(feats, level)) {
    counts[rank] = (counts[rank] ?? 0) + spellsPerNewSlotRank;
  }

  for (const rank of getNewBreadthSpellRanks(feats, level)) {
    counts[rank] = (counts[rank] ?? 0) + 1;
  }

  return counts;
}

export async function ensureActorHasSpellbook(actor) {
  if (!actor) return null;

  const existing = actor.items?.find?.((item) => {
    const slug = String(item?.slug ?? item?.system?.slug ?? '').trim().toLowerCase();
    const name = String(item?.name ?? '').trim().toLowerCase();
    return slug === 'spellbook' || name === 'spellbook';
  }) ?? null;
  if (existing) return existing;

  const packs = getCompendiumPacksForCategory('equipment');
  if (packs.length === 0) return null;

  for (const pack of packs) {
    let index = [];
    try {
      index = typeof pack.getIndex === 'function'
        ? Array.from(await pack.getIndex({ fields: ['system.slug', 'type', 'name'] }))
        : Array.from(pack.index ?? []);
    } catch {
      index = Array.from(pack.index ?? []);
    }

    const entry = index.find((item) => {
      const slug = String(item?.system?.slug ?? item?.slug ?? '').trim().toLowerCase();
      const name = String(item?.name ?? '').trim().toLowerCase();
      return (item?.type === 'book' || item?.type === 'equipment' || item?.type === 'backpack' || item?.type === 'treasure')
        && (slug === 'spellbook' || name === 'spellbook');
    }) ?? null;
    if (!entry?._id) continue;

    const document = await pack.getDocument(entry._id).catch(() => null);
    if (!document) continue;

    const created = await actor.createEmbeddedDocuments('Item', [foundry.utils.deepClone(document.toObject())]);
    return created[0] ?? null;
  }

  return null;
}
