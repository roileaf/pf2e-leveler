import { readFileSync } from 'node:fs';
import { CharacterWizard } from '../../../scripts/ui/character-wizard/index.js';
import { KineticistHandler } from '../../../scripts/creation/class-handlers/kineticist.js';
import { getAvailableLanguages } from '../../../scripts/ui/level-planner/context.js';

jest.mock('../../../scripts/creation/creation-store.js', () => ({
  getCreationData: jest.fn(() => null),
  saveCreationData: jest.fn(),
  clearCreationData: jest.fn(),
}));

jest.mock('../../../scripts/creation/apply-creation.js', () => ({ applyCreation: jest.fn() }));

jest.mock('../../../scripts/utils/i18n.js', () => ({ localize: jest.fn((key) => key) }));

const skillRule = (skill, predicate) => ({
  key: 'ActiveEffectLike',
  mode: 'upgrade',
  path: `system.skills.${skill}.rank`,
  value: 1,
  ...(predicate ? { predicate } : {}),
});

describe('issue #139: character creation grants', () => {
  test('apparition lores, spells and vessel spell come from the full description', async () => {
    const html = `<p>${'Flavor text. '.repeat(30)}</p><hr />
      <p><strong>Apparition Skills</strong> Farming Lore, Herbalism Lore</p>
      <p><strong>Apparition Spells</strong></p><ul>
      <li><strong>Cantrip</strong> @UUID[Compendium.pf2e.spells-srd.Item.TangleVine]{Tangle Vine}</li>
      <li><strong>1st</strong> @UUID[Compendium.pf2e.spells-srd.Item.ProtectorTree]{Protector Tree}</li></ul>
      <p><strong>Vessel Spell</strong> @UUID[Compendium.pf2e.spells-srd.Item.GardenOfHealing]{Garden of Healing}</p>`;
    global.fromUuid = jest.fn(async (uuid) => ({ uuid, system: { description: { value: html } } }));
    const wizard = new CharacterWizard(createMockActor());
    wizard.data.class = { slug: 'animist' };
    wizard._loadCompendiumCategory = jest.fn(async () => [{
      uuid: 'custodian',
      name: 'Custodian of Groves and Gardens',
      otherTags: ['animist-apparition'],
      description: html.substring(0, 150),
    }]);

    expect(await wizard._loadApparitions()).toEqual([expect.objectContaining({
      lores: ['Farming Lore', 'Herbalism Lore'],
      spells: {
        0: ['Compendium.pf2e.spells-srd.Item.TangleVine'],
        1: ['Compendium.pf2e.spells-srd.Item.ProtectorTree'],
      },
      vesselSpell: 'Compendium.pf2e.spells-srd.Item.GardenOfHealing',
    })]);
  });

  test('a selected apparition can be made primary while both are chosen', () => {
    const template = readFileSync('templates/character-wizard.hbs', 'utf8');
    const chips = template.slice(template.indexOf('{{#each selectedApparitions}}'), template.indexOf('{{#unless (eq selectedApparitionsCount'));

    expect(chips).toContain('data-action="setPrimaryApparition"');
  });

  describe('granted skills', () => {
    const parse = (rules, html = '', choices = {}, classSlug = 'kineticist') => {
      const wizard = new CharacterWizard(createMockActor());
      wizard.data.class = { slug: classSlug };
      return wizard._parseGrantedSkills(rules, html, choices);
    };

    test('a gate junction skill is not trained, not even through the description', () => {
      expect(parse([skillRule('intimidation', ['junction:fire:skill'])], '<p>You become trained in Intimidation.</p>')).toEqual([]);
    });

    test('keeps predicated skills that do apply', () => {
      expect(parse([skillRule('occultism', [{ not: 'parent:granter:slug:crossblooded-evolution' }])])).toEqual(['occultism']);
      expect(parse([skillRule('diplomacy', ['class:swashbuckler'])], '', {}, 'swashbuckler')).toEqual(['diplomacy']);
      expect(parse([skillRule('diplomacy', ['class:swashbuckler'])], '', {}, 'rogue')).toEqual([]);
    });

    test('grants only the skill of the chosen option', () => {
      const rules = [
        { key: 'ChoiceSet', flag: 'mark', rollOption: 'hold-mark', choices: [] },
        skillRule('diplomacy', ['hold-mark:burning-sun']),
        skillRule('survival', ['hold-mark:deaths-head']),
      ];

      expect(parse(rules)).toEqual([]);
      expect(parse(rules, '', { mark: 'burning-sun' })).toEqual(['diplomacy']);
    });
  });

  test('the kinetic gate step is the only place that asks for impulses', () => {
    expect(new KineticistHandler().shouldShowSubclassChoices({
      subclass: { choiceSets: [{ flag: 'impulseOne' }] },
    })).toBe(false);
  });

  test('Multilingual adds two languages at 1st level', async () => {
    global.fromUuid = jest.fn(async (uuid) => (uuid === 'multilingual' ? {
      uuid,
      system: {
        subfeatures: { languages: { granted: [], slots: 2 } },
        rules: [{
          key: 'ActiveEffectLike',
          mode: 'add',
          path: 'system.build.languages.max',
          value: 'ternary(eq(@actor.system.skills.society.rank, 4), 2, ternary(eq(@actor.system.skills.society.rank, 3), 1, 0))',
        }],
      },
    } : null));
    const wizard = new CharacterWizard(createMockActor());
    wizard.data.skillFeat = { uuid: 'multilingual' };

    expect((await wizard._buildLanguageContext()).maxLanguages).toBe(2);
  });
});

describe('issue #139: planner language rarity', () => {
  const original = {};

  beforeEach(() => {
    original.config = global.CONFIG;
    original.campaign = game.pf2e.settings.campaign;
    original.user = game.user;
    original.get = game.settings.get;
    global.CONFIG = { PF2E: { languages: { common: 'Common', draconic: 'Draconic', azlanti: 'Azlanti', wildsong: 'Wildsong' } } };
    game.pf2e.settings.campaign = {
      languages: {
        common: new Set(['common']),
        uncommon: new Set(['draconic']),
        rare: new Set(['azlanti']),
        secret: new Set(['wildsong']),
        unavailable: new Set(),
      },
    };
    game.user = { isGM: false };
    game.settings.get = jest.fn((_module, key) => key === 'playerAllowUncommon');
  });

  afterEach(() => {
    global.CONFIG = original.config;
    game.pf2e.settings.campaign = original.campaign;
    game.user = original.user;
    game.settings.get = original.get;
  });

  const slugs = (entries) => entries.map((entry) => entry.slug);

  test('players only see the rarities they are allowed', () => {
    expect(slugs(getAvailableLanguages())).toEqual(['common', 'draconic']);
  });

  test('a GM sees every language', () => {
    game.user = { isGM: true };
    expect(slugs(getAvailableLanguages())).toEqual(['azlanti', 'common', 'draconic', 'wildsong']);
  });

  test('an already planned language stays listed so it can be removed', () => {
    expect(slugs(getAvailableLanguages(new Set(['wildsong'])))).toEqual(['common', 'draconic', 'wildsong']);
  });
});
