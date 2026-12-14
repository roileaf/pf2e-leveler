import { savePlan } from '../../scripts/plan/plan-store.js';
import { registerLevelerKeybindings } from '../../scripts/ui/sheet-integration.js';
import { LevelPlanner } from '../../scripts/ui/level-planner/index.js';
import { registerSettings } from '../../scripts/settings.js';
import { applyFeatGrantEntries } from '../../scripts/apply/apply-feat-grants.js';

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('savePlan', () => {
  test('writes the plan without re-rendering the actor sheet', async () => {
    const actor = { update: jest.fn(async () => {}) };
    const plan = { version: 1, classSlug: 'wizard', levels: {} };

    await savePlan(actor, plan);

    expect(actor.update).toHaveBeenCalledWith({ 'flags.pf2e-leveler.plan': plan }, { render: false });
  });
});

describe('ApplicationV2 windows are found when already open', () => {
  let instances;

  beforeEach(() => {
    instances = new Map();
    foundry.applications.instances = instances;
    ui.windows = {};
  });

  afterEach(() => {
    delete foundry.applications.instances;
    delete game.keybindings;
    game.user.character = null;
  });

  test('the shortcut focuses the open planner instead of opening a second one', async () => {
    const actor = createMockActor({ id: 'hero', class: { slug: 'wizard' } });
    game.user.character = actor;
    const open = Object.create(LevelPlanner.prototype);
    open.actor = actor;
    open.setFocusAnchor = jest.fn();
    open.render = jest.fn();
    instances.set('pf2e-leveler-planner', open);
    game.keybindings = { register: jest.fn() };
    registerLevelerKeybindings();
    const { onDown } = game.keybindings.register.mock.calls[0][2];

    onDown();
    await flushPromises();

    expect(open.setFocusAnchor).toHaveBeenCalled();
    expect(instances.size).toBe(1);
  });

  test('content setting changes re-render open V2 leveler windows', () => {
    const render = jest.fn();
    instances.set('pf2e-leveler-planner', { options: { id: 'pf2e-leveler-planner' }, render });
    registerSettings();
    const registration = game.settings.register.mock.calls.find(
      ([moduleId, key]) => moduleId === 'pf2e-leveler' && key === 'gmContentGuidance',
    );

    registration[2].onChange();

    expect(render).toHaveBeenCalledWith(false);
  });
});

describe('formula selections', () => {
  test('load the equipment packs once for a whole batch', async () => {
    const getDocuments = jest.fn(async () => [
      { uuid: 'Compendium.pf2e.equipment-srd.Item.a', name: 'Alpha', system: { slug: 'alpha' } },
      { uuid: 'Compendium.pf2e.equipment-srd.Item.b', name: 'Beta', system: { slug: 'beta' } },
    ]);
    game.packs.get = jest.fn((key) => (key === 'pf2e.equipment-srd' ? { metadata: {}, getDocuments } : null));
    const actor = {
      system: { crafting: { formulas: [] } },
      items: [],
      update: jest.fn(async () => {}),
      createEmbeddedDocuments: jest.fn(),
    };

    const applied = await applyFeatGrantEntries(actor, [
      { kind: 'formula', selections: [{ slug: 'alpha' }, { slug: 'beta' }] },
    ]);

    expect(applied.formulas.map((entry) => entry.uuid)).toEqual([
      'Compendium.pf2e.equipment-srd.Item.a',
      'Compendium.pf2e.equipment-srd.Item.b',
    ]);
    expect(getDocuments).toHaveBeenCalledTimes(1);
  });
});
