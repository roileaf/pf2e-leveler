import {
  markNewMessages,
  openApplications,
  openPlannerFor,
  openWizardFor,
  ownedActor,
  packDocumentByName,
  waitFor,
  withApplyConfirmation,
} from './world.js';

const SCRIPTS = '/modules/pf2e-leveler/scripts';
const FEATS = 'pf2e.feats-srd';
const FEATURES = 'pf2e.classfeatures';
const SPELLS = 'pf2e.spells-srd';

const feat = (name) => packDocumentByName(FEATS, name);
const feature = (name) => packDocumentByName(FEATURES, name);
const spell = (name) => packDocumentByName(SPELLS, name);

export async function plannedFeat(name, choices = {}) {
  const document = await feat(name);
  const { extractFeatSkillRules } = await import(`${SCRIPTS}/ui/level-planner/index.js`);
  return {
    uuid: document.uuid,
    name: document.name,
    slug: document.slug,
    img: document.img,
    level: document.system.level.value,
    traits: document.system.traits.value,
    skillRules: await extractFeatSkillRules(document),
    choices,
  };
}

async function plannedSpell(name, entryType) {
  const document = await spell(name);
  const traits = document.system.traits;
  const isCantrip = traits.value.includes('cantrip');
  return {
    uuid: document.uuid,
    name: document.name,
    img: document.img,
    rank: isCantrip ? 0 : document.system.level.value,
    baseRank: document.system.level.value,
    isCantrip,
    entryType,
    traits: [...traits.value, ...traits.traditions],
  };
}

/** Swaps the fixture's class for another one, without the rules that would open PF2e prompts. */
async function useClass(data, name) {
  const actor = ownedActor(data);
  const source = (await packDocumentByName('pf2e.classes', name)).toObject();
  delete source._id;
  source.system.items = {};
  source.system.rules = [];
  await actor.createEmbeddedDocuments('Item', [source]);
  await waitFor(() => actor.class?.slug === source.system.slug, `Class did not change to ${name}`);
}

async function planAt(planner, level, changes) {
  planner.plan.levels[level] = { ...(planner.plan.levels[level] ?? {}), ...changes };
  await planner._savePlanAndRender();
}

async function contextAt(planner, level) {
  const { ClassRegistry } = await import(`${SCRIPTS}/classes/registry.js`);
  planner.selectedLevel = level;
  return planner._buildLevelContext(
    ClassRegistry.get(planner.plan.classSlug),
    planner._getVariantOptions(),
  );
}

// PF2e's own "make a choice" window. Its class name is not stable, its methods are.
function isSystemPrompt(app) {
  return typeof app?.resolveSelection === 'function' && 'allowNoSelection' in app;
}

/** Applies one planned level for real, closing and reporting every choice PF2e still asks for. */
export async function applyLevel(data, planner, level) {
  const actor = ownedActor(data);
  // Marked as applied, or the level-up hook would offer the levels below at the same time.
  await actor.update({ 'system.details.level.value': level - 1 }, { levelerPlanApplied: true });
  planner.selectedLevel = level;
  await planner._savePlanAndRender();

  const prompts = [];
  const watcher = setInterval(() => {
    for (const app of openApplications()) {
      if (!isSystemPrompt(app) || prompts.some((prompt) => prompt.app === app)) continue;
      prompts.push({ app, name: app.item?.name ?? app.title });
      app.close();
    }
  }, 100);
  const before = new Set(game.messages.keys());
  try {
    await withApplyConfirmation(true, () => planner._applySelectedPlan());
  } finally {
    clearInterval(watcher);
    await markNewMessages(data.runId, before);
  }
  if (Number(actor.system.details.level.value) !== level) {
    throw Error(`Level ${level} was not applied`);
  }
  return prompts.map((prompt) => prompt.name).join(', ');
}

const spellEntries = (actor) =>
  actor.items.filter(
    (item) => item.type === 'spellcastingEntry' && item.system.prepared.value !== 'focus',
  );

const spellNames = (actor, entry) =>
  actor.items
    .filter((item) => item.type === 'spell' && item.system.location?.value === entry?.id)
    .map((item) => item.name)
    .sort()
    .join(', ');

function describeEntry(actor, entry) {
  return {
    tradition: entry?.system.tradition.value,
    prepared: entry?.system.prepared.value,
    ability: entry?.system.ability.value,
    spells: spellNames(actor, entry),
    // The source value: PF2e may adjust the prepared one.
    slots: [0, 1, 2, 3, 4].map((rank) => entry?._source.system.slots[`slot${rank}`]?.max ?? 0).join('/'),
  };
}

// #138, points 1, 2, 3 and 6.
export async function dedicationPatronEntryAudit(data) {
  const actor = ownedActor(data);
  const planner = await openPlannerFor(data);
  const patron = await feature('Starless Shadow');
  await planAt(planner, 2, {
    classFeats: [await plannedFeat('Witch Dedication', { patron: patron.uuid })],
    spells: [
      await plannedSpell('Daze', 'archetype:witch'),
      await plannedSpell('Shield', 'archetype:witch'),
    ],
  });
  const context = await contextAt(planner, 2);
  const prompts = await applyLevel(data, planner, 2);
  const entries = spellEntries(actor);
  return {
    separateCantripPicker: (context.classFeat?.grantRequirements ?? []).some(
      (requirement) => requirement.kind === 'spell',
    ),
    prompts,
    entries: entries.length,
    ...describeEntry(actor, entries[0]),
  };
}

// #138, point 8.
export async function dedicationPatronChangeAudit(data) {
  const planner = await openPlannerFor(data);
  const [flamekeeper, shadow] = await Promise.all([
    feature("Faith's Flamekeeper"),
    feature('Starless Shadow'),
  ]);
  await planAt(planner, 2, {
    classFeats: [await plannedFeat('Witch Dedication', { patron: flamekeeper.uuid })],
    spells: [
      await plannedSpell('Daze', 'archetype:witch'),
      await plannedSpell('Divine Lance', 'archetype:witch'),
    ],
  });
  await planAt(planner, 4, {
    classFeats: [await plannedFeat('Basic Witch Spellcasting')],
    spells: [
      await plannedSpell('Bless', 'archetype:witch'),
      await plannedSpell('Heal', 'archetype:witch'),
    ],
  });

  planner.selectedLevel = 2;
  const { choosePlannedFeatOption } = await import(`${SCRIPTS}/ui/level-planner/spells.js`);
  const notices = [];
  const notify = ui.notifications.info;
  ui.notifications.info = (message, ...rest) => {
    notices.push(String(message));
    return notify.call(ui.notifications, message, ...rest);
  };
  try {
    await choosePlannedFeatOption(planner, planner.plan.levels[2].classFeats[0], 'patron', shadow.uuid);
  } finally {
    ui.notifications.info = notify;
  }
  const names = (level) => planner.plan.levels[level].spells.map((entry) => entry.name).join(', ');
  return {
    level2: names(2),
    level4: names(4),
    noticeCount: notices.length,
    noticeNamesSpells: ['occult', 'Divine Lance', 'Heal'].every((text) => notices[0]?.includes(text)),
  };
}

// #138, point 5.
export async function dedicationBreadthAudit(data) {
  const actor = ownedActor(data);
  const planner = await openPlannerFor(data);
  await planAt(planner, 2, { classFeats: [await plannedFeat('Wizard Dedication')] });
  await planAt(planner, 4, { classFeats: [await plannedFeat('Basic Wizard Spellcasting')] });
  await planAt(planner, 8, { classFeats: [await plannedFeat('Arcane Breadth')] });
  await applyLevel(data, planner, 8);
  return describeEntry(actor, spellEntries(actor)[0]);
}

// #138, point 7.
export async function dedicationPrerequisiteAudit() {
  const { checkPrerequisites } = await import(`${SCRIPTS}/prerequisites/prerequisite-checker.js`);
  const check = async (step, className, skills) => {
    const document = await feat(`${step} ${className} Spellcasting`);
    const basic = `basic-${className.toLowerCase()}-spellcasting`;
    const expert = `expert-${className.toLowerCase()}-spellcasting`;
    return checkPrerequisites(document, {
      level: 18,
      class: { slug: 'fighter' },
      classes: [{ slug: 'fighter' }],
      feats: new Set([basic, expert]),
      classFeatures: new Set(),
      skills,
    }).met === true;
  };
  return {
    expertWitchWithMaster: await check('Expert', 'Witch', { occultism: 3 }),
    expertWitchWithExpert: await check('Expert', 'Witch', { occultism: 2 }),
    masterWitchWithLegendary: await check('Master', 'Witch', { religion: 4 }),
    expertSummonerWithMaster: await check('Expert', 'Summoner', { nature: 3 }),
    masterSummonerWithMaster: await check('Master', 'Summoner', { nature: 3 }),
  };
}

// #138, point 10.
export async function dedicationSummonerAudit(data) {
  const actor = ownedActor(data);
  const planner = await openPlannerFor(data);
  const eidolon = await feature('Fey Eidolon');
  await planAt(planner, 2, {
    classFeats: [await plannedFeat('Summoner Dedication', { eidolon: eidolon.uuid })],
  });
  await planAt(planner, 4, {
    classFeats: [await plannedFeat('Basic Summoner Spellcasting')],
    spells: [
      await plannedSpell('Light', 'archetype:summoner'),
      await plannedSpell('Tangle Vine', 'archetype:summoner'),
      await plannedSpell('Heal', 'archetype:summoner'),
    ],
  });
  const context = await contextAt(planner, 2);
  const choices = [
    ...(context.classFeatChoiceSets ?? []),
    ...(context.classFeat?.grantChoiceSets ?? []),
  ].filter((choiceSet) => /eidolon/i.test(`${choiceSet.flag} ${choiceSet.prompt}`));

  const prompts = await applyLevel(data, planner, 2);
  const entriesAtLevel2 = spellEntries(actor).length;
  const eidolonOnSheet = actor.items.some((item) => item.slug === eidolon.slug);
  await applyLevel(data, planner, 4);
  return {
    eidolonChoices: choices.length,
    prompts,
    eidolonOnSheet,
    entriesAtLevel2,
    ...describeEntry(actor, spellEntries(actor)[0]),
  };
}

async function planGrantedCantrip(planner, level, featName, spellName) {
  const [entry, document] = await Promise.all([plannedFeat(featName), spell(spellName)]);
  await planAt(planner, level, {
    classFeats: [entry],
    featGrants: [
      {
        requirementId: `${entry.uuid}:spell`,
        sourceFeatUuid: entry.uuid,
        sourceFeatName: entry.name,
        kind: 'spell',
        selections: [{ uuid: document.uuid, name: document.name }],
      },
    ],
  });
  const { buildFeatGrantRequirements } = await import(`${SCRIPTS}/plan/feat-grants.js`);
  const requirements = await buildFeatGrantRequirements({
    actor: planner.actor,
    plan: planner.plan,
    level,
    feats: [entry],
  });
  return requirements.some((requirement) => requirement.id === `${entry.uuid}:spell`);
}

// #138, point 9.
export async function featOwnSpellcastingAudit(data) {
  const actor = ownedActor(data);
  const planner = await openPlannerFor(data);
  const cantripRequested = await planGrantedCantrip(
    planner,
    6,
    'Eldritch Archer Dedication',
    'Divine Lance',
  );
  await applyLevel(data, planner, 6);
  const entries = spellEntries(actor);
  return { cantripRequested, entries: entries.length, ...describeEntry(actor, entries[0]) };
}

// #139, point 5.
export async function creationReapplyWarningAudit(data) {
  const actor = ownedActor(data);
  const wizard = await openWizardFor(data);
  const isDialog = (app) => app instanceof foundry.applications.api.DialogV2;
  const askAndDecline = async () => {
    const before = new Set(openApplications());
    const applying = wizard._apply();
    const dialog = await waitFor(
      () => [...openApplications()].find((app) => isDialog(app) && !before.has(app) && app.element?.isConnected),
      'Creation confirmation did not open',
    );
    const text = dialog.element.textContent;
    const names = [...dialog.element.querySelectorAll('li')].map((item) => item.textContent);
    const defaultAction = dialog.element.querySelector('button[autofocus], button.default')?.dataset.action;
    dialog.element.querySelector('button[data-action="no"]').click();
    await applying;
    return { text, names, defaultAction };
  };
  const warning = game.i18n.localize('PF2E_LEVELER.CREATION.REAPPLY_WARNING');
  const fresh = await askAndDecline();

  const angelkin = (await feat('Angelkin')).toObject();
  angelkin.system.rules = [];
  angelkin.system.location = 'ancestry-1';
  const [daze, sword] = await Promise.all([
    spell('Daze'),
    packDocumentByName('pf2e.equipment-srd', 'Longsword'),
  ]);
  wizard.data.spells.cantrips = [{ uuid: daze.uuid, name: daze.name }];
  wizard.data.equipment = [{ uuid: sword.uuid, name: sword.name, quantity: 1 }];
  await actor.createEmbeddedDocuments('Item', [angelkin, daze.toObject(), sword.toObject()]);
  const itemCount = actor.items.size;
  const repeated = await askAndDecline();
  return {
    warnedOnFreshSheet: fresh.text.includes(warning),
    warned: repeated.text.includes(warning),
    listed: repeated.names.sort().join(', '),
    defaultAction: repeated.defaultAction ?? null,
    unchangedAfterNo: actor.items.size === itemCount,
  };
}

// #139, points 1, 3 and 4.
export async function creationGrantsAudit(data) {
  const wizard = await openWizardFor(data);
  const [gate, multilingual] = await Promise.all([feature('Fire Gate'), feat('Multilingual')]);
  const languagesBefore = (await wizard._buildLanguageContext()).maxLanguages;
  wizard.data.skillFeat = { uuid: multilingual.uuid, name: multilingual.name };
  const languagesAfter = (await wizard._buildLanguageContext()).maxLanguages;
  const apparitions = await wizard._loadApparitions({ slug: 'animist' });
  return {
    gateSkills: wizard._parseGrantedSkills(gate.system.rules, gate.system.description.value).join(', '),
    multilingualLanguages: languagesAfter - languagesBefore,
    apparitionsFound: apparitions.length > 0,
    apparitionsWithoutLores: apparitions.filter((entry) => !entry.lores.length).map((entry) => entry.name).join(', '),
    apparitionsWithoutSpells: apparitions.filter((entry) => !Object.keys(entry.spells).length).map((entry) => entry.name).join(', '),
    apparitionsWithoutVesselSpell: apparitions.filter((entry) => !entry.vesselSpell).map((entry) => entry.name).join(', '),
  };
}

// #139, point 6. Runs as the player: a GM sees every language.
export async function plannerLanguageRarityAudit() {
  const { getAvailableLanguages } = await import(`${SCRIPTS}/ui/level-planner/context.js`);
  const offered = getAvailableLanguages().map((entry) => entry.slug);
  const secret = [...(game.pf2e.settings.campaign.languages.secret ?? [])];
  return {
    worldHasSecretLanguages: secret.length > 0,
    commonOffered: offered.length > 0,
    secretOffered: offered.filter((slug) => secret.includes(slug)).join(', '),
  };
}

// #140, point 1.
export async function featSkillChoiceAudit(data) {
  const actor = ownedActor(data);
  await actor.update({
    'system.skills.diplomacy.rank': 1,
    'system.skills.intimidation.rank': 1,
  });
  const planner = await openPlannerFor(data);
  await planAt(planner, 2, { classFeats: [await plannedFeat('Marshal Dedication')] });
  const context = await contextAt(planner, 2);
  const choiceSet = (context.classFeatChoiceSets ?? []).find((entry) => entry.flag === 'marshal-skill');
  await planAt(planner, 2, {
    classFeats: [await plannedFeat('Marshal Dedication', { 'marshal-skill': 'diplomacy-expert' })],
  });
  const prompts = await applyLevel(data, planner, 2);
  return {
    offered: (choiceSet?.options ?? []).map((option) => option.value).sort().join(', '),
    prompts,
    diplomacy: actor.skills.diplomacy.rank,
    intimidation: actor.skills.intimidation.rank,
  };
}

// #140, points 5 and 6.
export async function featPlannerChoicesAudit(data) {
  const actor = ownedActor(data);
  await useClass(data, 'Druid');
  const order = (await feature('Animal Order')).toObject();
  order.system.rules = [];
  await actor.createEmbeddedDocuments('Item', [order]);
  const planner = await openPlannerFor(data);
  await planAt(planner, 2, {
    classFeats: [await plannedFeat('Order Explorer')],
    skillFeats: [await plannedFeat('Multilingual')],
  });
  const context = await contextAt(planner, 2);
  const orders = (context.classFeatChoiceSets ?? []).find((entry) => entry.flag === 'order')?.options ?? [];
  const languages = [
    ...(context.skillFeat?.choiceSets ?? []),
    ...(context.skillFeat?.grantChoiceSets ?? []),
    ...(context.skillFeatChoiceSets ?? []),
  ].filter((entry) => entry.choiceType === 'language');
  return {
    ordersOffered: orders.length > 0,
    ownOrderOffered: orders.some((option) => option.label === 'Animal Order'),
    languageChoices: new Set(languages.map((entry) => entry.flag)).size,
  };
}

// #140, point 2.
export async function cantripExpansionAudit(data) {
  const actor = ownedActor(data);
  await useClass(data, 'Cleric');
  const slots = { slot0: { max: 5, value: 5, prepared: [] }, slot1: { max: 2, value: 2, prepared: [] } };
  const entry = (name) => ({
    name,
    type: 'spellcastingEntry',
    system: {
      ability: { value: 'wis' },
      tradition: { value: 'divine' },
      prepared: { value: 'prepared' },
      slots,
    },
  });
  await actor.createEmbeddedDocuments('Item', [entry('Divine Font (Healing)')]);
  await actor.createEmbeddedDocuments('Item', [entry('Cleric Spells')]);
  const planner = await openPlannerFor(data);
  const expansion = await plannedFeat('Cantrip Expansion');
  await planAt(planner, 2, { classFeats: [expansion] });
  const { buildFeatGrantRequirements } = await import(`${SCRIPTS}/plan/feat-grants.js`);
  const requirements = await buildFeatGrantRequirements({ actor, plan: planner.plan, level: 2, feats: [expansion] });
  await applyLevel(data, planner, 2);
  const cantrips = (name) =>
    actor.items.find((item) => item.type === 'spellcastingEntry' && item.name === name)?._source.system.slots.slot0.max;
  return {
    picksAsked: requirements.filter((requirement) => requirement.kind === 'spell').length,
    clericCantrips: cantrips('Cleric Spells'),
    fontCantrips: cantrips('Divine Font (Healing)'),
  };
}

// #140, point 3.
export async function signatureCantripAudit(data) {
  const actor = ownedActor(data);
  await useClass(data, 'Bard');
  const [entry] = await actor.createEmbeddedDocuments('Item', [
    {
      name: 'Bard Spells',
      type: 'spellcastingEntry',
      system: {
        ability: { value: 'cha' },
        tradition: { value: 'occult' },
        prepared: { value: 'spontaneous' },
      },
    },
  ]);
  const known = await Promise.all(['Daze', 'Fear'].map(spell));
  await actor.createEmbeddedDocuments(
    'Item',
    known.map((document) => {
      const source = document.toObject();
      source.system.location = { value: entry.id };
      return source;
    }),
  );
  const planner = await openPlannerFor(data);
  const [{ buildSignatureSpellRows }, { ClassRegistry }] = await Promise.all([
    import(`${SCRIPTS}/ui/level-planner/spells.js`),
    import(`${SCRIPTS}/classes/registry.js`),
  ]);
  const rows = buildSignatureSpellRows(planner, ClassRegistry.get('bard'), 3, 'primary');
  return {
    firstRankCandidates: (rows.find((row) => row.rank === 1)?.candidates ?? [])
      .map((candidate) => candidate.name)
      .join(', '),
  };
}

// Applying from the planner raises the level itself, which must not offer the same plan again.
export async function planAppliedOnceAudit(data) {
  const actor = ownedActor(data);
  const planner = await openPlannerFor(data);
  await planAt(planner, 2, { generalFeats: [await plannedFeat('Toughness')] });
  planner.selectedLevel = 2;
  const before = new Set(game.messages.keys());
  const { DialogV2 } = foundry.applications.api;
  const confirm = DialogV2.confirm;
  let confirmations = 0;
  DialogV2.confirm = async () => {
    confirmations += 1;
    return true;
  };
  let messages;
  try {
    await planner._applySelectedPlan();
    // A second offer comes from a hook nobody awaits.
    await new Promise((resolve) => setTimeout(resolve, 2000));
  } finally {
    DialogV2.confirm = confirm;
    messages = await markNewMessages(data.runId, before);
  }
  return { level: Number(actor.system.details.level.value), confirmations, messages: messages.length };
}

// #140, point 4.
export async function passiveFormulaFeatsAudit() {
  const { buildFeatGrantRequirements } = await import(`${SCRIPTS}/plan/feat-grants.js`);
  const asksForFormulas = async (name) => {
    const document = await feat(name);
    const requirements = await buildFeatGrantRequirements({
      feats: [{ uuid: document.uuid, name: document.name, slug: document.slug }],
      level: 8,
    });
    return requirements.some((requirement) => requirement.kind === 'formula');
  };
  const passive = ['Efficient Alchemy (Alchemist)', 'Alter Admixture', 'Improvise Tool'];
  const asking = [];
  for (const name of passive) if (await asksForFormulas(name)) asking.push(name);
  return { passiveFeatsAsking: asking.join(', '), magicalCraftingAsks: await asksForFormulas('Magical Crafting') };
}
