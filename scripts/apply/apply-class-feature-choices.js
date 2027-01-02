import { getLevelData } from '../plan/plan-model.js';
import { getChoiceSetFlag } from '../utils/choice-rule-selection.js';
import { answerPendingChoices, getPendingChoiceRules } from './answer-pending-choices.js';

export async function applyClassFeatureChoices(actor, plan, level) {
  const levelData = getLevelData(plan, level);
  const choices = levelData?.classFeatureChoices ?? {};
  const applied = [];

  for (const [featureKey, featureChoices] of Object.entries(choices)) {
    const item = findActorClassFeature(actor, featureKey, level);
    if (!item) continue;

    const toItemFlag = getItemSelectionFlagMapper(item);
    const plannedSelections = omitChoicesAnsweredOtherwise(item, normalizeClassFeatureRulesSelections(featureChoices), toItemFlag);
    if (Object.keys(plannedSelections).length === 0) continue;
    const rulesSelections = renameKeys(plannedSelections, toItemFlag);
    const choiceLabels = renameKeys(await resolveClassFeatureChoiceLabels(featureChoices, plannedSelections), toItemFlag);

    await saveSelections(actor, item, rulesSelections);
    applied.push({
      uuid: item.uuid ?? item.sourceId ?? item.flags?.core?.sourceId ?? featureKey,
      name: item.name ?? featureKey,
      choices: rulesSelections,
      choiceLabels,
    });
  }

  return applied;
}

async function saveSelections(actor, item, rulesSelections) {
  const pending = getPendingChoiceRules(item, rulesSelections).length > 0
    ? await answerPendingChoices(actor, item, rulesSelections)
    : null;

  await actor.updateEmbeddedDocuments?.('Item', [
    {
      _id: item.id ?? item._id,
      ...pending?.itemUpdate,
      'flags.pf2e.rulesSelections': {
        ...(item.flags?.pf2e?.rulesSelections ?? {}),
        ...rulesSelections,
      },
    },
    ...(pending?.relatedUpdates ?? []),
  ]);
  if (pending?.grantedItems.length > 0) {
    await actor.createEmbeddedDocuments('Item', pending.grantedItems, { keepId: true });
  }
}

// PF2e reads a ChoiceSet's answer from the rule, so a different answer there wins over the plan.
function omitChoicesAnsweredOtherwise(item, selections, toItemFlag) {
  const answers = new Map((item.rules ?? [])
    .filter((rule) => rule?.key === 'ChoiceSet')
    .map((rule) => [rule.flag, item.system?.rules?.[rule.sourceIndex]?.selection]));
  return Object.fromEntries(Object.entries(selections).filter(([flag, value]) => {
    const answer = answers.get(toItemFlag(flag));
    return answer == null || answer === value;
  }));
}

function findActorClassFeature(actor, featureKey, level) {
  const normalizedKey = normalizeFeatureKey(featureKey);
  return getActorItems(actor).find((item) =>
    isClassFeatureItem(item)
    && getFeatureTakenLevel(item) <= level
    && getFeatureMatchKeys(item).has(normalizedKey));
}

function normalizeClassFeatureRulesSelections(featureChoices) {
  return Object.fromEntries(
    Object.entries(featureChoices ?? {})
      .map(([flag, entry]) => [flag, typeof entry === 'object' && entry !== null ? entry.value : entry])
      .filter(([, value]) => typeof value === 'string' && value.length > 0)
      .map(([flag, value]) => [flag, value]),
  );
}

// The planner keys a ChoiceSet with no flag by its roll option ("kinetic-gate:first-threshold"), but PF2e
// stores that pick under the flag it derives from the item slug ("gatesThreshold") and writes that flag
// to the owned item's rule, so the original key has to be worked out without it.
function getItemSelectionFlagMapper(item) {
  const flags = new Map();
  for (const rule of item?.rules ?? []) {
    if (rule?.key !== 'ChoiceSet' || typeof rule.flag !== 'string') continue;
    const source = item.system?.rules?.[rule.sourceIndex];
    flags.set(getChoiceSetFlag({ ...source, flag: undefined }, rule.sourceIndex), rule.flag);
  }
  return (flag) => flags.get(flag) ?? flag;
}

function renameKeys(object, rename) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [rename(key), value]));
}

async function resolveClassFeatureChoiceLabels(featureChoices, rulesSelections) {
  const entries = [];
  for (const [flag, value] of Object.entries(rulesSelections ?? {})) {
    const stored = featureChoices?.[flag];
    const storedLabel = typeof stored === 'object' && stored !== null ? stored.label : null;
    if (typeof storedLabel === 'string' && storedLabel.length > 0 && !looksLikeUuid(storedLabel)) {
      entries.push([flag, storedLabel]);
      continue;
    }

    entries.push([flag, await resolveChoiceLabel(value)]);
  }
  return Object.fromEntries(entries);
}

async function resolveChoiceLabel(value) {
  const text = String(value ?? '');
  if (!looksLikeUuid(text) || typeof fromUuid !== 'function') return text;
  const item = await fromUuid(text).catch(() => null);
  return item?.name ?? text;
}

function looksLikeUuid(value) {
  return /^(?:Compendium|Actor)\./.test(String(value ?? ''));
}

// Works for item documents and raw item sources alike.
export function getFeatureMatchKeys(item) {
  const sourceId = item?.sourceId ?? item?.flags?.core?.sourceId ?? item?._stats?.compendiumSource;
  return new Set([
    item?.slug,
    item?.system?.slug,
    item?.name,
    item?.uuid,
    sourceId,
    getCompendiumItemId(item?.uuid),
    getCompendiumItemId(sourceId),
  ].map(normalizeFeatureKey).filter(Boolean));
}

function getCompendiumItemId(uuid) {
  const match = String(uuid ?? '').match(/\.Item\.([^.]+)$/u);
  return match?.[1] ?? null;
}

// The planner keys features by name with apostrophes turned into dashes ("gate-s-threshold") while PF2e
// slugs drop them ("gates-threshold"), so keys compare on letters and digits only.
export function normalizeFeatureKey(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]/gu, '');
}

function isClassFeatureItem(item) {
  if (!item || !['feat', 'action', 'classfeature'].includes(String(item?.type ?? '').toLowerCase())) return false;
  if (item.type === 'classfeature') return true;
  const category = String(item?.system?.category?.value ?? item?.system?.category ?? '').toLowerCase();
  return ['classfeature', 'class-feature'].includes(category);
}

function getFeatureTakenLevel(item) {
  const level = Number(item?.system?.level?.taken ?? item?.system?.level?.value ?? item?.level ?? 0);
  return Number.isFinite(level) ? level : 0;
}

function getActorItems(actor) {
  if (Array.isArray(actor?.items)) return actor.items;
  if (Array.isArray(actor?.items?.contents)) return actor.items.contents;
  if (typeof actor?.items?.filter === 'function') return actor.items.filter(() => true);
  return [];
}
