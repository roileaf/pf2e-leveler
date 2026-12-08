import { getPlan } from '../plan/plan-store.js';
import { findPlannedChoiceSelection } from '../apply/planned-choice-selection.js';

const WRAPPED = Symbol('pf2e-leveler.plannedChoicePreselect');

// PF2e only skips a ChoiceSet prompt when the rule already has a selection, and it prompts inside its own
// item creation before any Foundry hook fires. Seeding the selection here lets planned picks land
// when PF2e grants class features on level-up.
export function registerPlannedChoicePreselect(ChoiceSet = game.pf2e?.RuleElements?.builtin?.ChoiceSet) {
  const proto = ChoiceSet?.prototype;
  if (typeof proto?.preCreate !== 'function' || proto.preCreate[WRAPPED]) return;

  const original = proto.preCreate;
  const wrapped = async function (params) {
    preselectPlannedChoice(this, params);
    return original.call(this, params);
  };
  wrapped[WRAPPED] = true;
  proto.preCreate = wrapped;
}

function preselectPlannedChoice(rule, { itemSource, ruleSource, pendingItems } = {}) {
  if (rule?.selection != null || !ruleSource || ruleSource.selection != null) return;
  const actor = rule.actor;
  if (actor?.type !== 'character') return;

  const plan = getPlan(actor);
  const value = findPlannedChoiceSelection({
    plan,
    actorLevel: getLevelBeingReached(actor, pendingItems),
    itemSource,
    ruleSource,
  });
  if (value != null) rule.selection = ruleSource.selection = value;
}

// PF2e creates the new level's class features before the actor's level changes, so the level being
// reached is the highest class feature in the batch.
function getLevelBeingReached(actor, pendingItems = []) {
  const actorLevel = Number(actor.system?.details?.level?.value ?? 0);
  return pendingItems.reduce((level, item) => {
    if (item?.type !== 'feat' || item.system?.category !== 'classfeature') return level;
    const featureLevel = Number(item.system?.level?.value);
    return Number.isFinite(featureLevel) ? Math.max(level, featureLevel) : level;
  }, actorLevel);
}
