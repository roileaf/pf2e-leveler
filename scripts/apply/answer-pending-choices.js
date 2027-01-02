import { presetChoiceRuleSelections } from '../utils/choice-rule-selection.js';

// PF2e runs a feature's choices and grants only while it creates the feature. When the prompt was closed
// without an answer, the feature stays on the actor with an ignored ChoiceSet and nothing granted. This
// answers those ChoiceSets with the planned selections and runs the grants PF2e skipped, the same way
// PF2e re-evaluates a GrantItem on an item that already exists.
export async function answerPendingChoices(actor, item, selections) {
  const source = item.toObject();
  const answered = getPendingChoiceRules(item, selections);
  for (const { flag, sourceIndex } of answered) {
    const rule = source.system.rules[sourceIndex];
    rule.selection = selections[flag];
    delete rule.ignored;
  }

  // A copy of the actor with the answers in place gives the rules the roll options they test against.
  const items = getItemSources(actor).map((entry) => (entry._id === source._id ? source : entry));
  const copy = actor.clone({ items }, { keepId: true }).items.get(source._id);
  const copySource = copy._source;
  const grants = copySource.flags?.pf2e?.itemGrants ?? {};
  const skippedRules = copy.rules.filter((rule) =>
    (rule.key === 'ChoiceSet' && answered.some(({ sourceIndex }) => sourceIndex === rule.sourceIndex))
    || (rule.key === 'GrantItem' && !(rule.flag in grants)));

  const pendingItems = [];
  const itemUpdates = [];
  for (const rule of skippedRules) {
    const grantedBefore = pendingItems.length;
    await rule.preCreate({
      itemSource: copySource,
      ruleSource: copySource.system.rules[rule.sourceIndex],
      pendingItems,
      tempItems: [],
      itemUpdates,
      operation: { parent: actor },
      // Leaves the granted items' own rules to PF2e, which runs them when they are created below.
      reevaluation: true,
    });
    presetHandedDownChoices(rule, pendingItems.slice(grantedBefore));
  }

  return {
    itemUpdate: {
      name: copySource.name,
      'system.rules': copySource.system.rules,
      'flags.pf2e.itemGrants': copySource.flags?.pf2e?.itemGrants ?? {},
    },
    relatedUpdates: itemUpdates,
    grantedItems: pendingItems,
  };
}

// A grant can answer the granted item's choices, which PF2e does not write to the item when re-evaluating.
function presetHandedDownChoices(rule, grantedItems) {
  const choices = Object.entries(rule.preselectChoices ?? {});
  if (choices.length === 0) return;
  const selections = Object.fromEntries(choices.map(([flag, value]) => [flag, rule.resolveInjectedProperties(value)]));
  for (const granted of grantedItems) presetChoiceRuleSelections(granted, selections);
}

export function getPendingChoiceRules(item, selections) {
  return (item.rules ?? []).filter((rule) =>
    rule?.key === 'ChoiceSet'
    && selections[rule.flag] != null
    && item.system?.rules?.[rule.sourceIndex]?.selection == null);
}

function getItemSources(actor) {
  return Array.from(actor.items, (item) => item.toObject());
}
