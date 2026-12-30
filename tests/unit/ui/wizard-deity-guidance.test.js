import fs from 'fs';
import { invalidateGuidanceCache } from '../../../scripts/access/content-guidance.js';
import { getClassHandler } from '../../../scripts/creation/class-handlers/registry.js';
import { ClassRegistry } from '../../../scripts/classes/registry.js';
import { ALCHEMIST } from '../../../scripts/classes/alchemist.js';
import { createPlan } from '../../../scripts/plan/plan-model.js';
import { ItemPicker } from '../../../scripts/ui/item-picker.js';
import { LevelPlanner } from '../../../scripts/ui/level-planner/index.js';
import { buildFeatGrantPreview } from '../../../scripts/ui/level-planner/level-context.js';
import { CharacterWizard } from '../../../scripts/ui/character-wizard/index.js';

jest.mock('../../../scripts/plan/plan-store.js', () => ({ getPlan: jest.fn(() => null), savePlan: jest.fn(), clearPlan: jest.fn() }));
jest.mock('../../../scripts/feats/feat-cache.js', () => ({ loadFeats: jest.fn(async () => []) }));

describe('content guidance on the deity step', () => {
  const deity = (name, publicationTitle = 'Divine Mysteries') => ({ uuid: name.toLowerCase(), name, type: 'deity', img: 'icon.webp', font: ['heal'], publicationTitle });
  let guidance;
  let mode;
  const originals = {};

  beforeEach(() => {
    originals.get = game.settings.get;
    originals.isGM = game.user.isGM;
    guidance = {};
    mode = 'unselectable';
    game.user.isGM = false;
    game.settings.get = jest.fn((module, key) => {
      if (key === 'gmContentGuidance') return guidance;
      if (key === 'playerDisallowedContentMode') return mode;
      return originals.get(module, key);
    });
    invalidateGuidanceCache();
  });

  afterEach(() => {
    game.settings.get = originals.get;
    game.user.isGM = originals.isGM;
    invalidateGuidanceCache();
  });

  const openStep = async (classSlug = 'cleric') => {
    const wizard = new CharacterWizard(createMockActor());
    wizard._loadCompendium = async () => [deity('Abadar'), deity('Desna'), deity('Torag', 'Gods & Magic')];
    wizard.data.class = { slug: classSlug, name: classSlug };
    wizard.classHandler = getClassHandler(classSlug);
    Object.defineProperty(wizard, 'stepId', { value: 'deity' });
    return { wizard, items: (await wizard._getStepContext()).items };
  };
  const summary = (items) => items.map((item) => [item.name, item.guidanceStatus, item.guidanceSelectionBlocked]);

  test.each(['cleric', 'champion'])('%s: suggested deities come first, disallowed last and blocked', async (classSlug) => {
    guidance = { abadar: 'disallowed', torag: 'recommended' };

    expect(summary((await openStep(classSlug)).items)).toEqual([
      ['Torag', 'recommended', false],
      ['Desna', 'default', false],
      ['Abadar', 'disallowed', true],
    ]);
  });

  test('an exclusive list blocks every other deity', async () => {
    guidance = { desna: { exclusive: true } };

    expect(summary((await openStep()).items)).toEqual([
      ['Desna', 'default', false],
      ['Abadar', 'disallowed', true],
      ['Torag', 'disallowed', true],
    ]);
  });

  test('disallowed deities are hidden when the GM chose that', async () => {
    guidance = { abadar: 'disallowed' };
    mode = 'hidden';

    expect((await openStep()).items.map((item) => item.name)).toEqual(['Desna', 'Torag']);
  });

  test('the tab default and a disallowed source reach deities, heritage rules do not', async () => {
    guidance = { 'category-default:deities': 'disallowed', abadar: 'allowed' };
    expect(summary((await openStep()).items).filter(([, , blocked]) => !blocked)).toEqual([['Abadar', 'allowed', false]]);

    guidance = { 'source-title:gods & magic': 'disallowed' };
    invalidateGuidanceCache();
    expect((await openStep()).items.filter((item) => item.isDisallowed).map((item) => item.name)).toEqual(['Torag']);

    guidance = { 'category-default:heritages': 'disallowed' };
    invalidateGuidanceCache();
    expect((await openStep()).items.some((item) => item.isDisallowed)).toBe(false);
  });

  test('a GM can still pick anything', async () => {
    guidance = { abadar: 'disallowed' };
    game.user.isGM = true;

    expect((await openStep()).items.some((item) => item.guidanceSelectionBlocked)).toBe(false);
  });

  test('the template shows the badges and disables blocked deities', () => {
    const template = fs.readFileSync('templates/character-wizard.hbs', 'utf8');
    const step = template.slice(template.indexOf('(eq stepId "deity")'), template.indexOf('(eq stepId "boosts")'));

    expect(step).toContain('{{#if this.guidanceSelectionBlocked}}disabled{{/if}}');
    for (const badge of ['isRecommended', 'isNotRecommended', 'isDisallowed']) expect(step).toContain(`{{#if this.${badge}}}`);
  });

  describe('deity choices from feats and subclasses', () => {
    const uuid = (name) => `Compendium.pf2e.deities.Item.${name}`;
    const packDeity = (name, publicationTitle) => ({ ...deity(name, publicationTitle), uuid: uuid(name), category: 'deity' });
    const deities = () => [packDeity('Abadar'), packDeity('Desna'), packDeity('Torag', 'Gods & Magic')];
    const herald = {
      uuid: 'Compendium.pf2e.feats-srd.Item.herald',
      name: 'Mortal Herald Dedication',
      type: 'feat',
      slug: 'mortal-herald-dedication',
      system: {
        level: { value: 2 },
        traits: { value: ['archetype', 'dedication'] },
        description: { value: '' },
        rules: [{ key: 'ChoiceSet', flag: 'deity', prompt: 'Deity', predicate: [{ not: 'deity' }], choices: { filter: ['item:category:deity'], itemType: 'deity' } }],
      },
    };
    const names = (options) => options.map((option) => option.label);
    const blocked = (options) => names(options.filter((option) => option.guidanceSelectionBlocked));

    const wizardOptions = async (choices = {}) => {
      const wizard = new CharacterWizard(createMockActor());
      wizard._loadCompendium = async () => deities();
      const parsed = await wizard._parseChoiceSets(herald.system.rules, choices, herald);
      const [choiceSet] = await wizard._hydrateChoiceSets(parsed, choices);
      return { parsed, choiceSet };
    };

    const openPlanner = (choices = {}) => {
      global.fromUuid = jest.fn(async () => herald);
      const planner = new LevelPlanner(createMockActor({ items: [] }));
      planner._compendiumCache = { deities: deities() };
      planner.plan = createPlan('alchemist');
      planner.selectedLevel = 2;
      planner.plan.levels[2].classFeats = [{ uuid: herald.uuid, name: herald.name, slug: herald.slug, level: 2, choices }];
      return planner;
    };
    const plannerChoiceSet = async (planner) => {
      const context = await planner._buildLevelContext(ClassRegistry.get('alchemist'), planner._getVariantOptions());
      return planner._findRenderedPlannedFeatChoiceSet(context, { category: 'classFeats', flag: 'deity', index: 0 });
    };
    let originalFromUuid;

    beforeAll(() => ClassRegistry.register(ALCHEMIST));
    beforeEach(() => { originalFromUuid = global.fromUuid; });
    afterEach(() => { global.fromUuid = originalFromUuid; });

    test('the wizard sorts suggested deities first and blocks disallowed ones and sources', async () => {
      guidance = { [uuid('Desna')]: 'recommended', 'source-title:gods & magic': 'disallowed' };

      const { parsed, choiceSet } = await wizardOptions();

      expect(names(choiceSet.options)).toEqual(['Desna', 'Abadar', 'Torag']);
      expect(choiceSet.options[0].isRecommended).toBe(true);
      expect(blocked(choiceSet.options)).toEqual(['Torag']);
      expect(parsed[0].options.some((option) => 'isDisallowed' in option)).toBe(false);
    });

    test('hiding disallowed deities keeps the one already chosen', async () => {
      guidance = { [uuid('Abadar')]: 'disallowed', [uuid('Torag')]: 'disallowed' };
      mode = 'hidden';

      const { choiceSet } = await wizardOptions({ deity: uuid('Torag') });
      expect(names(choiceSet.options)).toEqual(['Desna', 'Torag']);
      expect(choiceSet.selectedOption.label).toBe('Torag');

      const planned = await plannerChoiceSet(openPlanner({ deity: uuid('Torag') }));
      expect(names(planned.options)).toEqual(['Desna', 'Torag']);
      expect(planned.choicePicker.selectedOption.label).toBe('Torag');
    });

    test('the planner picker gets the same order and blocks the same deities', async () => {
      guidance = { [uuid('Desna')]: 'recommended', 'source-title:gods & magic': 'disallowed' };

      const { choicePicker } = await plannerChoiceSet(openPlanner());
      const picker = new ItemPicker(createMockActor(), jest.fn(), { items: choicePicker.items });

      expect(picker._filterItems().map((item) => [item.name, item.guidanceSelectionBlocked])).toEqual([
        ['Desna', false],
        ['Abadar', false],
        ['Torag', true],
      ]);
    });

    test('deity choices of a granted item follow guidance too', async () => {
      guidance = { [uuid('Desna')]: 'recommended', [uuid('Abadar')]: 'disallowed' };
      const planner = openPlanner();
      const granter = { uuid: 'Compendium.pf2e.feats-srd.Item.granter', name: 'Granter', type: 'feat', system: { rules: [{ key: 'GrantItem', uuid: herald.uuid }], description: { value: '' } } };
      global.fromUuid = jest.fn(async (id) => (id === granter.uuid ? granter : herald));

      const { grantChoiceSets } = await buildFeatGrantPreview(planner, { uuid: granter.uuid, choices: {} });

      expect(names(grantChoiceSets[0].options)).toEqual(['Desna', 'Torag', 'Abadar']);
      expect(blocked(grantChoiceSets[0].options)).toEqual(['Abadar']);
    });

    describe('when the character already has a deity', () => {
      const owned = (overrides = {}) => ({ id: 'd', type: 'deity', name: 'Torag', uuid: 'Actor.a.Item.d', sourceId: uuid('Torag'), system: { skill: 'crafting' }, flags: {}, ...overrides });
      const grantedBy = (id) => ({ flags: { pf2e: { grantedBy: { id } } } });
      const ownedHerald = (overrides = {}) => ({ id: 'h', type: 'feat', name: herald.name, sourceId: herald.uuid, system: { rules: [] }, flags: {}, ...overrides });
      const wizardFor = (items, deityPick = null) => {
        const wizard = new CharacterWizard(createMockActor({ items }));
        wizard._loadCompendium = async () => deities();
        wizard.data.deity = deityPick;
        return wizard;
      };
      const asks = async (wizard, choices = {}) => (await wizard._parseChoiceSets(herald.system.rules, choices, herald)).length > 0;

      test('the wizard asks for no other one', async () => {
        expect(await asks(wizardFor([]))).toBe(true);
        expect(await asks(wizardFor([owned()]))).toBe(false);
        expect(await asks(wizardFor([], { uuid: uuid('Torag'), name: 'Torag' }))).toBe(false);
        expect(await asks(wizardFor([owned()]), { deity: uuid('Desna') })).toBe(false);
      });

      test('a deity that came from this very choice does not count', async () => {
        const direct = [ownedHerald(), owned(grantedBy('h'))];
        expect(await asks(wizardFor(direct), { deity: uuid('Torag') })).toBe(true);
        // Recreating a character reads its deity back as if it was picked on the deity step.
        expect(await asks(wizardFor(direct, { uuid: uuid('Torag'), name: 'Torag' }))).toBe(true);

        const throughFeature = [ownedHerald(), { id: 'f', type: 'feat', sourceId: 'Compendium.pf2e.classfeatures.Item.f', ...grantedBy('h') }, owned(grantedBy('f'))];
        expect(await asks(wizardFor(throughFeature))).toBe(true);
        expect(await asks(wizardFor([ownedHerald({ sourceId: 'Compendium.pf2e.feats-srd.Item.other' }), owned(grantedBy('h'))]))).toBe(false);
      });

      test('the planner asks for no other one, also when the first is only planned', async () => {
        const withActorDeity = openPlanner();
        withActorDeity.actor.items = [owned()];
        expect(await plannerChoiceSet(withActorDeity)).toBeFalsy();

        const planned = openPlanner();
        planned.selectedLevel = 12;
        planned.plan.levels[12] = { ...planned.plan.levels[12], classFeats: planned.plan.levels[2].classFeats };
        planned.plan.levels[2].classFeats = [];
        expect(await plannerChoiceSet(planned)).toBeTruthy();
        planned.plan.levels[2].classFeats = [{ uuid: 'Compendium.pf2e.feats-srd.Item.cleric', name: 'Cleric Dedication', level: 2, choices: { deity: uuid('Torag') } }];
        expect(await plannerChoiceSet(planned)).toBeFalsy();
        planned.plan.levels[2].classFeats = [];
        planned.plan.levels[14] = { ...planned.plan.levels[14], classFeats: [{ uuid: 'Compendium.pf2e.feats-srd.Item.cleric', name: 'Later', level: 2, choices: { deity: uuid('Torag') } }] };
        expect(await plannerChoiceSet(planned)).toBeTruthy();
      });

      test("a dedication trains the existing deity's skill, not that of an older pick", async () => {
        const planner = openPlanner({ deity: uuid('Desna') });
        planner.actor.items = [owned()];
        planner._compendiumCache = { deities: deities().map((entry) => ({ ...entry, skill: entry.name === 'Desna' ? 'acrobatics' : 'crafting' })) };
        global.fromUuid = jest.fn(async () => ({ ...herald, system: { ...herald.system, description: { value: "<p>You become trained in Religion and your deity's associated skill.</p>" } } }));

        await plannerChoiceSet(planner);

        expect(planner.plan.levels[2].classFeats[0].dynamicSkillRules.map((rule) => rule.skill)).toEqual(['crafting']);
      });
    });

    test('other choices are left alone', async () => {
      guidance = { [uuid('Abadar')]: 'disallowed', 'Compendium.x.y.Item.b': 'recommended' };
      const wizard = new CharacterWizard(createMockActor());
      const options = ['a', 'b'].map((id) => ({ value: `Compendium.x.y.Item.${id}`, uuid: `Compendium.x.y.Item.${id}`, label: id, type: 'feat', img: 'i', description: 'd' }));

      const [choiceSet] = await wizard._hydrateChoiceSets([{ flag: 'x', prompt: 'X', options }], {});

      expect(names(choiceSet.options)).toEqual(['a', 'b']);
      expect(choiceSet.options.some((option) => 'isRecommended' in option)).toBe(false);
    });

    test('every item choice list in the wizard template honours guidance', () => {
      const template = fs.readFileSync('templates/character-wizard.hbs', 'utf8');
      const buttons = template.match(/<button[^>]*data-action="select(?:Feat|Subclass)Choice"[^]*?<\/button>/g)
        .filter((button) => button.includes('wizard-item__select'));

      expect(buttons).toHaveLength(3);
      for (const button of buttons) expect(button).toContain('{{#if this.guidanceSelectionBlocked}}disabled{{/if}}');
    });
  });
});

describe('PF2e deity categories', () => {
  const entry = (name, category) => ({ uuid: name.toLowerCase(), name, type: 'deity', img: 'icon.webp', category });
  const pack = [entry('Abadar', 'deity'), entry('Dwarven Pantheon', 'pantheon'), entry('Green Faith', 'covenant'), entry('Atheism', 'philosophy'), entry('Homebrew', null)];
  const createWizard = () => {
    const wizard = new CharacterWizard(createMockActor());
    wizard._loadCompendium = async () => pack;
    return wizard;
  };
  const offered = async (...categories) => {
    const wizard = createWizard();
    const filter = [{ or: categories.map((category) => `item:category:${category}`) }];
    const [choiceSet] = await wizard._parseChoiceSets([{ key: 'ChoiceSet', flag: 'deity', prompt: 'Deity', choices: { filter, itemType: 'deity' } }], {});
    return choiceSet.options.map((option) => option.label);
  };

  test('feat and subclass choices offer only the categories PF2e allows', async () => {
    expect(await offered('deity')).toEqual(['Abadar', 'Homebrew']);
    expect(await offered('deity', 'pantheon')).toEqual(['Abadar', 'Dwarven Pantheon', 'Homebrew']);
  });

  test.each(['cleric', 'champion'])('%s cannot pick a philosophy', async (classSlug) => {
    const { items } = await getClassHandler(classSlug).getStepContext('deity', {}, createWizard());

    expect(items.map((item) => item.name)).toEqual(['Abadar', 'Dwarven Pantheon', 'Green Faith', 'Homebrew']);
  });

  test('deities from a second pack are listed once', async () => {
    const originalGet = game.settings.get;
    game.settings.get = jest.fn((module, key) => (key === 'customCompendiums' ? { deities: ['homebrew.deities'] } : originalGet(module, key)));
    try {
      expect(await offered('deity')).toEqual(['Abadar', 'Homebrew']);
    } finally {
      game.settings.get = originalGet;
    }
  });
});

describe('choices whose condition mentions their own pick', () => {
  const abadar = { uuid: 'Compendium.pf2e.deities.Item.abadar', name: 'Abadar', type: 'deity', img: 'icon.webp', category: 'deity' };
  const vindicatorRules = [
    { key: 'ChoiceSet', flag: 'deity', prompt: 'Deity', predicate: [{ not: 'deity' }], choices: { filter: ['item:category:deity'], itemType: 'deity' } },
    {
      key: 'ChoiceSet',
      rollOption: 'sanctification',
      prompt: 'Sanctification',
      predicate: [{ nor: ['sanctification:holy', 'sanctification:unholy'] }],
      choices: [{ value: 'holy', label: 'Holy' }, { value: 'unholy', label: 'Unholy' }],
    },
  ];
  const parse = async (rules, choices = {}) => {
    const wizard = new CharacterWizard(createMockActor());
    wizard._loadCompendium = async () => [abadar];
    return wizard._parseChoiceSets(rules, choices);
  };

  test('stay listed after picking, so the pick can be seen and changed', async () => {
    const before = await parse(vindicatorRules);
    expect(before).toHaveLength(2);
    const choices = { [before[0].flag]: abadar.uuid, [before[1].flag]: 'holy' };

    expect((await parse(vindicatorRules, choices)).map((choiceSet) => choiceSet.flag)).toEqual(before.map((choiceSet) => choiceSet.flag));
  });

  test('still react to picks made in other choices, also when both share a flag', async () => {
    const rules = [
      { key: 'ChoiceSet', flag: 'augmentation', rollOption: 'enhancement', prompt: 'A', choices: [{ value: 'resistance', label: 'R' }, { value: 'lore', label: 'L' }] },
      { key: 'ChoiceSet', flag: 'detail', prompt: 'B', predicate: ['enhancement:resistance'], choices: [{ value: 'fire', label: 'Fire' }] },
      { key: 'ChoiceSet', flag: 'augmentation', rollOption: 'enhancement:lore', prompt: 'C', predicate: ['enhancement:lore'], choices: [{ value: 'lore', label: 'L' }] },
    ];
    const prompts = async (choices) => (await parse(rules, choices)).map((choiceSet) => choiceSet.prompt);

    expect(await prompts({ augmentation: 'resistance' })).toEqual(['A', 'B']);
    expect(await prompts({ augmentation: 'lore' })).toEqual(['A', 'C']);
  });
});
