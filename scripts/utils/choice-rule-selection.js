// Stored choices are keyed the way the planner and wizard name a ChoiceSet: its flag, its roll option,
// or its position among the item's rules.
export function getChoiceSetFlag(rule, index = 0) {
  if (typeof rule?.flag === 'string' && rule.flag.length > 0) return rule.flag;
  if (typeof rule?.rollOption === 'string' && rule.rollOption.length > 0) return rule.rollOption;
  return typeof index === 'number' ? `choiceSet${index + 1}` : null;
}

export function findChoiceRuleByFlag(itemData, targetFlag) {
  const rules = itemData?.system?.rules ?? [];
  for (const [index, rule] of rules.entries()) {
    if (rule?.key !== 'ChoiceSet') continue;
    if (getChoiceSetFlag(rule, index) === targetFlag) return rule;
  }
  return null;
}

// PF2e preselects a ChoiceSet only from the rule's own `selection`. Writing just
// flags.pf2e.rulesSelections still opens its prompt when the item is created.
export function presetChoiceRuleSelections(itemData, selections) {
  for (const [flag, value] of Object.entries(selections ?? {})) {
    const rule = findChoiceRuleByFlag(itemData, flag);
    if (rule && rule.selection == null) rule.selection = value;
  }
}
