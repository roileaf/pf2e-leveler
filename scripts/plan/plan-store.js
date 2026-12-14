import { MODULE_ID, PLAN_FLAG } from '../constants.js';
import { syncPlanArchetypeDedicationProgress } from './build-state.js';

export function getPlan(actor) {
  return actor.getFlag(MODULE_ID, PLAN_FLAG) ?? null;
}

// The actor sheet shows nothing from the plan, so a plan edit must not re-render it on every client.
export async function savePlan(actor, plan) {
  syncPlanArchetypeDedicationProgress(actor, plan);
  await actor.update({ [`flags.${MODULE_ID}.${PLAN_FLAG}`]: plan }, { render: false });
}

export async function clearPlan(actor) {
  await actor.unsetFlag(MODULE_ID, PLAN_FLAG);
}

export function hasPlan(actor) {
  return getPlan(actor) !== null;
}

export function exportPlan(plan) {
  return JSON.stringify(plan, null, 2);
}

export function importPlan(jsonString) {
  const plan = JSON.parse(jsonString);
  if (!plan?.classSlug || !plan?.levels || !plan?.version) {
    throw new Error('Invalid plan format');
  }
  plan.apparitions ??= [];
  plan.dualClassSlug ??= null;
  return plan;
}
