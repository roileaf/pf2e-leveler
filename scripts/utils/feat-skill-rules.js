export const PLAN_FEAT_KEYS = [
  'classFeats',
  'skillFeats',
  'generalFeats',
  'ancestryFeats',
  'archetypeFeats',
  'mythicFeats',
  'dualClassFeats',
  'customFeats',
];

export function getDerivedFeatSkillRules(feat) {
  const slug = normalizeFeatSlug(feat);
  if (slug !== 'operatic-adventurer') return [];

  return [{
    skill: 'performance',
    value: 'ternary(gte(@actor.level,15),4,3)',
    source: 'operatic-adventurer',
  }];
}

export function getDerivedFeatLoreRules(feat) {
  const slug = normalizeFeatSlug(feat);
  if (slug === 'gossip-lore') {
    return [{
      skill: 'gossip-lore',
      value: 1,
      valueIfSkillRank: { skill: 'society', rank: 4, value: 2 },
      source: 'gossip-lore',
    }];
  }

  if (slug === 'aldori-duelist-dedication') {
    return [{
      skill: 'dueling-lore',
      value: 1,
      source: 'aldori-duelist-dedication',
    }];
  }

  if (slug !== 'operatic-adventurer') return [];

  return [{
    skill: 'theater-lore',
    value: 1,
    source: 'operatic-adventurer',
  }];
}

export function getFeatSkillRules(feat) {
  return [
    ...(Array.isArray(feat?.skillRules) ? feat.skillRules : []),
    ...(Array.isArray(feat?.dynamicSkillRules) ? feat.dynamicSkillRules : []),
    ...getDerivedFeatSkillRules(feat),
  ];
}

export function getFeatLoreRules(feat) {
  return [
    ...(Array.isArray(feat?.dynamicLoreRules) ? feat.dynamicLoreRules : []),
    ...(Array.isArray(feat?.loreRules) ? feat.loreRules : []),
    ...getDerivedFeatLoreRules(feat),
  ];
}

function normalizeFeatSlug(feat) {
  return String(feat?.slug ?? feat?.system?.slug ?? feat?.name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const SELECTED_SKILL_RANK_PATH = /^system\.skills\.\{item\|flags\.(?:pf2e|system)\.rulesSelections\.([^}]+)\}\.rank$/u;

// True when the item trains whatever skill its ChoiceSet `flag` selects, as Skill Training does.
export function rulesTrainSelectedSkill(rules, flag) {
  const normalizedFlag = String(flag ?? '').toLowerCase();
  return (rules ?? []).some((rule) => {
    if (rule?.key !== 'ActiveEffectLike' || Number(rule.value) !== 1) return false;
    return String(rule.path ?? '').match(SELECTED_SKILL_RANK_PATH)?.[1].toLowerCase() === normalizedFlag;
  });
}
