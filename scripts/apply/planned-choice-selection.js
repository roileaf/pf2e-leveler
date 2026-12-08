import { getChoiceSetFlag } from '../utils/choice-rule-selection.js';
import { getFeatureMatchKeys, normalizeFeatureKey } from './apply-class-feature-choices.js';

// PF2e grants class features (and the items they grant) itself when the actor levels up, prompting for
// every ChoiceSet. This finds what the plan already chose for one of those ChoiceSets.
export function findPlannedChoiceSelection({ plan, actorLevel, itemSource, ruleSource }) {
  const rules = itemSource?.system?.rules ?? [];
  const flag = getChoiceSetFlag(ruleSource, rules.indexOf(ruleSource));
  if (!plan?.levels || !flag) return null;

  const itemKeys = getFeatureMatchKeys(itemSource);
  for (const level of getCandidateLevels(plan, actorLevel, itemSource)) {
    const buckets = Object.entries(plan.levels[level]?.classFeatureChoices ?? {});
    for (const [featureKey, choices] of buckets) {
      if (!bucketBelongsToItem(featureKey, choices, itemKeys)) continue;
      const value = getStoredValue(choices?.[flag]);
      if (value != null) return value;
    }
  }
  return null;
}

// A feature gained at several levels (Gate's Threshold at 5, 9, 13, 17) uses the plan for the level it is
// gained at, then the latest planned level the actor has reached.
function getCandidateLevels(plan, actorLevel, itemSource) {
  const reached = Object.keys(plan.levels)
    .map(Number)
    .filter((level) => Number.isFinite(level) && level <= actorLevel)
    .sort((a, b) => b - a);
  const gainedAt = Number(itemSource?.system?.level?.taken ?? itemSource?.system?.level?.value);
  return reached.includes(gainedAt) ? [gainedAt, ...reached.filter((level) => level !== gainedAt)] : reached;
}

// Choices for an item granted by a planned pick (the gate chosen at Gate's Threshold) are stored with
// the feature that granted it.
function bucketBelongsToItem(featureKey, choices, itemKeys) {
  if (itemKeys.has(normalizeFeatureKey(featureKey))) return true;
  return Object.values(choices ?? {}).some((entry) => {
    const value = getStoredValue(entry);
    return typeof value === 'string' && itemKeys.has(normalizeFeatureKey(value));
  });
}

function getStoredValue(entry) {
  const value = entry !== null && typeof entry === 'object' ? entry.value : entry;
  return value === undefined || value === '' ? null : value;
}
