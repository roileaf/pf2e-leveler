import {
  markNewMessages,
  openApplications,
  openPlannerFor,
  ownedActor,
  packDocumentByName,
  waitFor,
} from './world.js';

const SCRIPTS = '/modules/pf2e-leveler/scripts';
const FEATURES = 'pf2e.classfeatures';

const feature = (name) => packDocumentByName(FEATURES, name);
const landSpeed = (actor) => actor.system.movement?.speeds?.land?.value ?? actor.system.attributes.speed.total;
const grantedBy = (actor, item) =>
  actor.items.filter((entry) => entry.flags.pf2e.grantedBy?.id === item.id).map((entry) => entry.name).sort().join(', ');

function isSystemPrompt(app) {
  return typeof app?.resolveSelection === 'function' && 'allowNoSelection' in app;
}

/** Runs an action while closing, and reporting, every choice PF2e asks for. */
async function dismissingPrompts(action) {
  const prompts = [];
  const watcher = setInterval(() => {
    for (const app of openApplications()) {
      if (!isSystemPrompt(app) || prompts.some((prompt) => prompt.app === app)) continue;
      prompts.push({ app, name: app.item?.name ?? app.title });
      app.close();
    }
  }, 100);
  try {
    await action();
  } finally {
    clearInterval(watcher);
  }
  return prompts.map((prompt) => prompt.name).join(', ');
}

/** Adds a feature with the given choices already made, the way a finished character has it. */
async function addFeature(actor, name, selections = {}, grantSelections = {}) {
  const { presetChoiceRuleSelections } = await import(`${SCRIPTS}/utils/choice-rule-selection.js`);
  const source = (await feature(name)).toObject();
  delete source._id;
  presetChoiceRuleSelections(source, selections);
  for (const rule of source.system.rules) {
    if (rule.key === 'GrantItem') rule.preselectChoices = { ...rule.preselectChoices, ...grantSelections };
  }
  const prompts = await dismissingPrompts(() => actor.createEmbeddedDocuments('Item', [source]));
  const item = actor.items.find((entry) => entry.type === 'feat' && entry.slug === source.system.slug);
  return { item, prompts };
}

/** Gives the actor a class that grants nothing by itself, at a level reached without the planner. */
async function setUpClass(data, name, level) {
  const actor = ownedActor(data);
  const source = (await packDocumentByName('pf2e.classes', name)).toObject();
  delete source._id;
  source.system.items = {};
  source.system.rules = [];
  await actor.createEmbeddedDocuments('Item', [source]);
  await waitFor(() => actor.class?.slug === source.system.slug, `Class did not change to ${name}`);
  await actor.update({ 'system.details.level.value': level }, { levelerPlanApplied: true });
  return actor;
}

async function applyChoices(data, actor, level, classFeatureChoices) {
  const planner = await openPlannerFor(data);
  planner.plan.levels[level] = { ...(planner.plan.levels[level] ?? {}), classFeatureChoices };
  await planner._savePlanAndRender();
  const { applyPlan } = await import(`${SCRIPTS}/apply/apply-manager.js`);
  const before = new Set(game.messages.keys());
  let applied;
  const prompts = await dismissingPrompts(async () => {
    applied = await applyPlan(actor, planner.plan, level);
  });
  await markNewMessages(data.runId, before);
  return { applied, prompts };
}

// #141.
export async function unansweredBreakthroughAudit(data) {
  const actor = await setUpClass(data, 'Inventor', 7);
  const armor = await addFeature(actor, 'Armor Innovation', {
    armorInnovation: (await packDocumentByName('pf2e.equipment-srd', 'Subterfuge Suit')).uuid,
    initialModification: (await feature('Speed Boosters')).uuid,
  });
  const suit = actor.items.find((item) => item.type === 'armor' && item.slug === 'subterfuge-suit');
  await suit.update({ 'system.equipped': { carryType: 'worn', inSlot: true, handsHeld: 0 } });
  const breakthrough = await addFeature(actor, 'Breakthrough Innovation');
  const speedBefore = landSpeed(actor);

  const hyperBoosters = await feature('Hyper Boosters');
  const choices = { 'breakthrough-innovation': { breakthroughModification: { value: hyperBoosters.uuid, label: 'Hyper Boosters' } } };
  const first = await applyChoices(data, actor, 7, choices);
  const speedAfter = landSpeed(actor);
  const second = await applyChoices(data, actor, 7, choices);
  const item = actor.items.get(breakthrough.item.id);
  return {
    setupPrompts: armor.prompts,
    dismissed: breakthrough.prompts,
    applied: first.applied && second.applied,
    applyPrompts: first.prompts + second.prompts,
    selection: item.system.rules[0].selection === hyperBoosters.uuid,
    granted: grantedBy(actor, item),
    copies: actor.items.filter((entry) => entry.slug === 'hyper-boosters').length,
    speedGain: speedAfter - speedBefore,
    speedAfter,
  };
}

// Several choices in one feature, a choice without a flag of its own, and a choice the grant hands down.
export async function unansweredGateAudit(data) {
  const actor = await setUpClass(data, 'Kineticist', 5);
  const water = await feature('Water Gate');
  const impulse = async (name) => (await packDocumentByName('pf2e.feats-srd', name)).uuid;
  const gate = await addFeature(
    actor,
    'Kinetic Gate',
    { 'kinetic-gate:initial': 'single-gate', elementOne: water.uuid },
    { impulseOne: await impulse('Tidal Hands'), impulseTwo: await impulse("Ocean's Balm") },
  );
  const threshold = await addFeature(actor, "Gate's Threshold");
  const { applied, prompts } = await applyChoices(data, actor, 5, { 'gate-s-threshold': data.choices });
  const item = actor.items.get(threshold.item.id);
  return {
    setupPrompts: gate.prompts,
    dismissed: threshold.prompts,
    applied,
    applyPrompts: prompts,
    name: item.name,
    granted: grantedBy(actor, item),
  };
}
