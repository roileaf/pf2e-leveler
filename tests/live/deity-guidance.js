import { applyLevel, plannedFeat } from './issues-138-140.js';
import {
  clickWizardStep,
  openApplications,
  openPlannerFor,
  openWizardFor,
  ownedActor,
  selectClass,
  waitFor,
} from './world.js';

const MODULE_ID = 'pf2e-leveler';
const SCRIPTS = `/modules/${MODULE_ID}/scripts`;
const WORLD_DEITY = 'Leveler QA Deity';
const CORE_GODS = 'Core Gods';

const deities = () => game.packs.get('pf2e.deities').getDocuments();
const visible = (element) => element.offsetParent !== null;
const list = (names) => [...names].sort().join(', ');

function guidanceMenu() {
  return [...openApplications()].find((app) => app?.constructor?.name === 'ContentGuidanceMenu');
}

/** The GM opens the Deities tab and searches it. Leaves the window open for the screenshot. */
export async function deityGuidanceTabAudit() {
  const homebrew = await CONFIG.Item.documentClass.create({ name: WORLD_DEITY, type: 'deity' });
  try {
    const { ContentGuidanceMenu } = await import(`${SCRIPTS}/ui/content-guidance-menu.js`);
    await new ContentGuidanceMenu().render(true);
    const menu = await waitFor(
      () => guidanceMenu()?.element?.isConnected && guidanceMenu(),
      'Guidance window did not open',
    );
    const tab = await waitFor(
      () => menu.element.querySelector('[data-action="select-category"][data-category="deities"]'),
      'Deities tab is missing',
    );
    tab.click();
    await waitFor(
      () =>
        [...menu.element.querySelectorAll('.guidance-group__header > span')].some(
          (entry) => entry.textContent === CORE_GODS,
        ),
      'Deities were not listed',
      90000,
    );
    const groups = () =>
      [...menu.element.querySelectorAll('.guidance-group__header')]
        .filter(visible)
        .map((entry) => entry.querySelector('span').textContent);
    const names = () =>
      [...menu.element.querySelectorAll('.guidance-item')]
        .filter(visible)
        .map((entry) => entry.querySelector('.guidance-item__name').textContent.trim());
    const documents = await deities();
    const allNames = names();
    const allGroups = groups();
    const lastHeader = [...menu.element.querySelectorAll('.guidance-group__header')].at(-1);
    let other = '';
    for (let node = lastHeader.nextElementSibling; node; node = node.nextElementSibling)
      other += `${node.textContent}\n`;

    const search = menu.element.querySelector('[data-action="search-guidance"]');
    search.value = 'core gods';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const core = documents
      .filter((deity) => deity.folder?.name === CORE_GODS)
      .map((deity) => deity.name);
    await waitFor(() => names().length < allNames.length, 'Search did not narrow the list');
    return {
      allListed: allNames.length === documents.length + 1,
      lastGroup: allGroups.at(-1),
      worldDeityUnderOther: other.includes(WORLD_DEITY),
      rarityControls: menu.element.querySelectorAll('[data-scope-type="rarity"]').length,
      searchGroups: list(groups()),
      searchShowsCoreGods: core.length > 0 && list(names()) === list(core),
    };
  } finally {
    await homebrew.delete();
  }
}

/** Continues with the open window: marks one folder as exclusive and saves. */
export async function deityGuidanceExclusiveAudit() {
  const menu = guidanceMenu();
  if (!menu) throw Error('Guidance window is not open');
  menu.element
    .querySelector(
      `[data-action="bulk-exclusive-guidance"][data-scope-type="folder"][data-scope-value="${CORE_GODS}"][data-exclusive="true"]`,
    )
    .click();
  await waitFor(() => Object.keys(menu._draft ?? {}).length > 0, 'Bulk action marked nothing');
  menu.element.querySelector('[data-action="save-guidance"]').click();
  const saved = await waitFor(() => {
    const value = game.settings.get(MODULE_ID, 'gmContentGuidance');
    return Object.keys(value).length > 0 && value;
  }, 'Guidance was not saved');
  if (guidanceMenu()) await guidanceMenu().close();
  const core = (await deities())
    .filter((deity) => deity.folder?.name === CORE_GODS)
    .map((deity) => deity.uuid);
  return { savedCoreGodsOnly: list(Object.keys(saved)) === list(core) };
}

/** Core Gods exclusive, or a mix of a suggestion, a mark and a disallowed book with hidden entries. */
export async function configureDeityGuidance({ guidance }) {
  const documents = await deities();
  const uuid = (name) => documents.find((deity) => deity.name === name).uuid;
  const values = {
    exclusive: Object.fromEntries(
      documents
        .filter((deity) => deity.folder?.name === CORE_GODS)
        .map((deity) => [deity.uuid, { exclusive: true }]),
    ),
    mixed: {
      [uuid('Shelyn')]: 'recommended',
      [uuid('Abadar')]: 'disallowed',
      'source-title:pathfinder lost omens divine mysteries web supplement': 'disallowed',
    },
  };
  await game.settings.set(MODULE_ID, 'gmContentGuidance', values[guidance]);
  await game.settings.set(
    MODULE_ID,
    'playerDisallowedContentMode',
    guidance === 'mixed' ? 'hidden' : 'unselectable',
  );
  return { configured: true };
}

async function describe(cards) {
  const documents = await deities();
  const byUuid = new Map(documents.map((deity) => [deity.uuid, deity]));
  const listed = cards.map((card) => ({ ...card, deity: byUuid.get(card.uuid) }));
  const pickable = listed.filter((card) => !card.disabled);
  const core = documents
    .filter((deity) => deity.folder?.name === CORE_GODS)
    .map((deity) => deity.name);
  return {
    unknown: listed.filter((card) => !card.deity).length,
    categories: list(new Set(listed.map((card) => card.deity?.system.category))),
    first: listed[0]?.deity?.name,
    onlyCoreGodsPickable: list(pickable.map((card) => card.deity?.name)) === list(core),
    blockedShown: listed.length > pickable.length,
    abadarShown: listed.some((card) => card.deity?.name === 'Abadar'),
    fromDisallowedBook: listed.filter((card) =>
      card.deity?.system.publication.title.endsWith('Web Supplement'),
    ).length,
  };
}

const select = (result, keys) => Object.fromEntries(keys.map((key) => [key, result[key]]));

/** The player picks a class and looks at its deity step. */
export async function deityStepAudit(data) {
  const wizard = await openWizardFor(data);
  await selectClass(wizard, data.classSlug);
  await clickWizardStep(wizard, 'deity');
  const buttons = await waitFor(() => {
    const found = [
      ...wizard.element.querySelectorAll(
        '[data-comment-part="creation:deity"] [data-action="selectItem"]',
      ),
    ];
    return found.length > 0 && found;
  }, 'Deity step rendered no deities');
  const result = await describe(
    buttons.map((button) => ({ uuid: button.dataset.uuid, disabled: button.disabled })),
  );
  const target = buttons.find((button) => !button.disabled);
  target.click();
  await waitFor(() => wizard.data.deity?.uuid === target.dataset.uuid, 'Deity was not selected');
  return { isGM: game.user.isGM, ...select(result, data.report) };
}

const mortalHerald = () => plannedFeat('Mortal Herald Dedication');

/** The player gets the deity choice of a feat in the wizard. */
export async function deityFeatChoiceAudit(data) {
  const wizard = await openWizardFor(data);
  await selectClass(wizard, 'fighter');
  wizard.data.classFeat = await mortalHerald();
  // Like the feat picker: the choices are known before the step bar is rendered.
  await wizard._refreshAllFeatChoiceData();
  await wizard._saveAndRender();
  await clickWizardStep(wizard, 'featChoices');
  const choiceButtons = () => [
    ...wizard.element.querySelectorAll('[data-action="selectFeatChoice"][data-flag="deity"]'),
  ];
  await waitFor(() => choiceButtons().length > 0, 'Deity choice was not rendered');
  const cards = choiceButtons();
  const result = await describe(
    cards.map((button) => ({ uuid: button.dataset.value, disabled: button.disabled })),
  );

  const pick = async (position) => {
    const button = choiceButtons().filter((entry) => !entry.disabled)[position];
    const { value } = button.dataset;
    button.click();
    await waitFor(
      () => wizard.data.classFeat?.choices?.deity === value && !button.isConnected,
      'Deity choice was not stored',
    );
  };
  // The picked card shows "Selected" instead of a select button.
  const listed = () =>
    choiceButtons().length === cards.length - 1 &&
    wizard.element.querySelectorAll('.wizard-item__select--selected').length === 1;
  await pick(0);
  const listedAfterPick = await waitFor(listed, 'Deity choice disappeared after picking').catch(
    () => false,
  );
  if (listedAfterPick) await pick(1);
  return {
    isGM: game.user.isGM,
    ...select(result, data.report),
    listedAfterPick,
    changeable:
      listedAfterPick && (await waitFor(listed, 'Deity could not be changed').catch(() => false)),
  };
}

/** The player browses the same choice in the level planner. */
export async function deityPlannerChoiceAudit(data) {
  const planner = await openPlannerFor(data);
  planner.selectedLevel = 12;
  planner.plan.levels[12] = {
    ...(planner.plan.levels[12] ?? {}),
    classFeats: [await mortalHerald()],
  };
  await planner._savePlanAndRender();
  const browse = await waitFor(
    () =>
      planner.element.querySelector(
        '[data-action="openPlannedFeatChoicePicker"][data-flag="deity"]',
      ),
    'Planner did not offer the deity choice',
    90000,
  );
  browse.click();
  const picker = await waitFor(
    () =>
      [...openApplications()].find(
        (app) =>
          app?.options?.id === 'pf2e-leveler-item-picker' &&
          app.element?.querySelector('[data-uuid]'),
      ),
    'Deity picker did not open',
  );
  const cards = picker
    ._filterItems()
    .map((item) => ({ uuid: item.uuid, disabled: picker._isItemSelectionBlocked(item) }));
  const result = { isGM: game.user.isGM, ...select(await describe(cards), data.report) };
  if (!data.pick) return result;

  const { uuid } = (await deities()).find((deity) => deity.name === data.pick);
  picker.element.querySelector(`[data-action="selectItem"][data-uuid="${uuid}"]`).click();
  await waitFor(
    () => planner.plan.levels[12].classFeats[0].choices.deity === uuid,
    'Planner did not store the deity',
  );
  const shown = await waitFor(
    () =>
      [...planner.element.querySelectorAll('.feat-slot__note [data-action="viewItem"]')].some(
        (entry) => entry.dataset.uuid === uuid,
      ) &&
      planner.element.querySelector(
        '[data-action="openPlannedFeatChoicePicker"][data-flag="deity"]',
      ),
    'Picked deity is not shown',
  ).catch(() => false);
  return { ...result, shownAfterPick: !!shown };
}

/** The GM applies the player's plan. PF2e must add the picked deity itself. */
export async function deityPlannerApplyAudit(data) {
  const actor = ownedActor(data);
  const planner = await openPlannerFor(data);
  const prompts = await applyLevel(data, planner, 12);
  return {
    prompts,
    feat: actor.items.some((item) => item.slug === 'mortal-herald-dedication'),
    deities: ownedDeities(actor),
    // Its own deity is no reason to stop showing the choice.
    ...(data.stillListed && { stillListed: await asksForDeity(planner) }),
  };
}

const ownedDeities = (actor) =>
  list(actor.items.filter((item) => item.type === 'deity').map((item) => item.name));

/** Whether the planner shows a deity choice, read once the selected level is fully rendered. */
async function asksForDeity(planner) {
  await planner._savePlanAndRender();
  await planner.render(true);
  const { uuid } = planner.plan.levels[planner.selectedLevel].classFeats[0];
  await waitFor(
    () => planner.element.querySelector(`.feat-slot [data-uuid="${uuid}"]`),
    'Planned feat was not rendered',
  );
  return !!planner.element.querySelector(
    '[data-action="openPlannedFeatChoicePicker"][data-flag="deity"]',
  );
}

/** A feat may only ask for a deity while the character has none, planned or owned. */
export async function deityExistingPlannerAudit(data) {
  const actor = ownedActor(data);
  const planner = await openPlannerFor(data);
  const torag = (await deities()).find((deity) => deity.name === 'Torag');
  const plan = (level, feat) => {
    planner.plan.levels[level] = {
      ...(planner.plan.levels[level] ?? {}),
      classFeats: feat ? [feat] : [],
    };
  };

  planner.selectedLevel = 12;
  plan(12, await mortalHerald());
  const withoutDeity = await asksForDeity(planner);
  plan(2, await plannedFeat('Cleric Dedication', { deity: torag.uuid }));
  const withPlannedDeity = await asksForDeity(planner);
  plan(2, null);
  const withoutAgain = await asksForDeity(planner);

  await actor.createEmbeddedDocuments('Item', [torag.toObject()]);
  const withOwnedDeity = await asksForDeity(planner);

  planner.selectedLevel = 2;
  plan(2, await plannedFeat('Cleric Dedication'));
  const dedicationAsks = await asksForDeity(planner);
  const trained = planner.plan.levels[2].classFeats[0].dynamicSkillRules ?? [];
  const deitySkill = [torag.system.skill].flat()[0];
  plan(2, null);
  await planner._savePlanAndRender();
  return {
    isGM: game.user.isGM,
    withoutDeity,
    withPlannedDeity,
    withoutAgain,
    withOwnedDeity,
    dedicationAsks,
    dedicationTrainsDeitySkill: !!deitySkill && trained.some((rule) => rule.skill === deitySkill),
  };
}

/** The same in the creation wizard, for a feat and for a subclass. */
export async function deityExistingWizardAudit(data) {
  const actor = ownedActor(data);
  const wizard = await openWizardFor(data);
  await selectClass(wizard, 'fighter');
  wizard.data.classFeat = await mortalHerald();
  const avenger = (await game.packs.get('pf2e.classfeatures').getDocuments({ name: 'Avenger' }))[0];
  const asks = async () => {
    await wizard._refreshAllFeatChoiceData();
    const sets = await wizard._parseChoiceSets(avenger.system.rules, {}, avenger);
    const has = (choiceSets) => choiceSets.some((choiceSet) => choiceSet.flag === 'deity');
    return { feat: has(wizard.data.classFeat.choiceSets), subclass: has(sets) };
  };
  const before = await asks();
  const torag = (await deities()).find((deity) => deity.name === 'Torag');
  await actor.createEmbeddedDocuments('Item', [torag.toObject()]);
  const after = await asks();
  return {
    featBefore: before.feat,
    subclassBefore: before.subclass,
    featAfter: after.feat,
    subclassAfter: after.subclass,
  };
}
