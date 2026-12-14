import { buildFeatGrantPreview, buildLevelContext } from '../../../scripts/ui/level-planner/level-context.js';
import { LevelPlanner } from '../../../scripts/ui/level-planner/index.js';
import { ItemPicker } from '../../../scripts/ui/item-picker.js';
import { ClassRegistry } from '../../../scripts/classes/registry.js';
import { ALCHEMIST } from '../../../scripts/classes/alchemist.js';
import { WIZARD } from '../../../scripts/classes/wizard.js';
import { FIGHTER } from '../../../scripts/classes/fighter.js';
import { CHAMPION } from '../../../scripts/classes/champion.js';
import { SORCERER } from '../../../scripts/classes/sorcerer.js';
import { TECHNOMANCER } from '../../../scripts/classes/technomancer.js';

beforeAll(() => {
  if (!ClassRegistry.get('alchemist')) ClassRegistry.register(ALCHEMIST);
  if (!ClassRegistry.get('wizard')) ClassRegistry.register(WIZARD);
  if (!ClassRegistry.get('fighter')) ClassRegistry.register(FIGHTER);
  if (!ClassRegistry.get('champion')) ClassRegistry.register(CHAMPION);
  if (!ClassRegistry.get('sorcerer')) ClassRegistry.register(SORCERER);
  if (!ClassRegistry.get('technomancer')) ClassRegistry.register(TECHNOMANCER);
});

describe('level planner grant previews', () => {
  test('collects nested granted items and unresolved granted-item choices', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-root') {
        return {
          uuid,
          name: 'Root Feat',
          system: {
            rules: [
              { key: 'GrantItem', uuid: 'feat-granted' },
            ],
          },
        };
      }

      if (uuid === 'feat-granted') {
        return {
          uuid,
          name: 'Granted Feat',
          type: 'feat',
          slug: 'granted-feat',
          img: 'icons/svg/mystery-man.svg',
          system: {
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'grantChoice',
                prompt: 'Select a grant.',
                choices: [
                  { value: 'alpha', label: 'Alpha' },
                  { value: 'beta', label: 'Beta' },
                ],
              },
              { key: 'GrantItem', uuid: 'spell-granted' },
            ],
          },
        };
      }

      if (uuid === 'spell-granted') {
        return {
          uuid,
          name: 'Granted Spell',
          type: 'spell',
          slug: 'granted-spell',
          img: 'icons/svg/mystery-man.svg',
          system: { traits: { value: ['arcane'] }, rules: [] },
        };
      }

      return null;
    });

    const preview = await buildFeatGrantPreview({
      actor: { items: [] },
    }, {
      uuid: 'feat-root',
      choices: {},
    });

    expect(preview.grantedItems.map((entry) => entry.name)).toEqual(['Granted Feat', 'Granted Spell']);
    expect(preview.grantedItems[1]).toEqual(expect.objectContaining({
      type: 'spell',
      slug: 'granted-spell',
      traits: ['arcane'],
    }));
    expect(preview.grantChoiceSets).toEqual([
      expect.objectContaining({
        flag: 'grantChoice',
        sourceName: 'Granted Feat',
      }),
    ]);
  });

  test('resolves dynamic grant uuids from stored feat choices', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-root') {
        return {
          uuid,
          name: 'Root Feat',
          system: {
            rules: [
              {
                key: 'GrantItem',
                uuid: '{item|flags.pf2e.rulesSelections.granted}',
              },
            ],
          },
        };
      }

      if (uuid === 'feat-choice-result') {
        return {
          uuid,
          name: 'Chosen Grant',
          system: { rules: [] },
        };
      }

      return null;
    });

    const preview = await buildFeatGrantPreview({
      actor: { items: [] },
    }, {
      uuid: 'feat-root',
      choices: {
        granted: 'feat-choice-result',
      },
    });

    expect(preview.grantedItems).toEqual([
      expect.objectContaining({ uuid: 'feat-choice-result', name: 'Chosen Grant' }),
    ]);
  });

  test('resolves dynamic grant uuids from legacy system rulesSelections paths', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-root') {
        return {
          uuid,
          name: 'Root Feat',
          system: {
            rules: [
              {
                key: 'GrantItem',
                uuid: '{item|flags.system.rulesSelections.naturalAmbition}',
              },
            ],
          },
        };
      }

      if (uuid === 'feat-choice-result') {
        return {
          uuid,
          name: 'Chosen Grant',
          system: { rules: [] },
        };
      }

      return null;
    });

    const preview = await buildFeatGrantPreview({
      actor: { items: [] },
    }, {
      uuid: 'feat-root',
      choices: {
        naturalAmbition: 'feat-choice-result',
      },
    });

    expect(preview.grantedItems).toEqual([
      expect.objectContaining({ uuid: 'feat-choice-result', name: 'Chosen Grant' }),
    ]);
  });

  test('dedupes granted item previews when root and selected grants resolve the same item', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-root') {
        return {
          uuid,
          name: 'Barbarian Dedication',
          system: {
            rules: [
              {
                key: 'GrantItem',
                uuid: '{item|flags.pf2e.rulesSelections.instinct}',
              },
              {
                key: 'GrantItem',
                uuid: 'action-rage-alias',
              },
            ],
          },
        };
      }

      if (uuid === 'feature-fury-instinct') {
        return {
          uuid,
          name: 'Fury Instinct',
          system: {
            rules: [
              {
                key: 'GrantItem',
                uuid: 'action-rage',
              },
            ],
          },
        };
      }

      if (uuid === 'action-rage') {
        return {
          uuid,
          name: 'Rage',
          slug: 'rage',
          type: 'action',
          system: { rules: [] },
        };
      }

      if (uuid === 'action-rage-alias') {
        return {
          uuid,
          name: 'Rage',
          slug: 'rage',
          type: 'action',
          system: { rules: [] },
        };
      }

      return null;
    });

    const preview = await buildFeatGrantPreview({
      actor: { items: [] },
      selectedLevel: 2,
      plan: { levels: {} },
    }, {
      uuid: 'feat-root',
      choices: {
        instinct: 'feature-fury-instinct',
      },
    });

    expect(preview.grantedItems.map((entry) => entry.name)).toEqual(['Fury Instinct', 'Rage']);
  });

  test('includes synthetic skill fallback choice sets for granted feats with overlap prose', async () => {
    const originalConfig = global.CONFIG;
    global.CONFIG = {
      ...(originalConfig ?? {}),
      PF2E: {
        ...(originalConfig?.PF2E ?? {}),
        skills: {
          athletics: 'Athletics',
          acrobatics: 'Acrobatics',
          diplomacy: 'Diplomacy',
        },
      },
    };

    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-root') {
        return {
          uuid,
          name: 'Root Feat',
          system: {
            rules: [
              { key: 'GrantItem', uuid: 'feat-granted' },
            ],
          },
        };
      }

      if (uuid === 'feat-granted') {
        return {
          uuid,
          name: 'Fighter Dedication',
          system: {
            description: {
              value: '<p>You become trained in Acrobatics or Athletics. If you were already trained in both, you become trained in a skill of your choice.</p>',
            },
            rules: [
              { key: 'ActiveEffectLike', path: 'system.skills.acrobatics.rank', value: 1 },
              { key: 'ActiveEffectLike', path: 'system.skills.athletics.rank', value: 1 },
            ],
          },
        };
      }

      return null;
    });

    try {
      const preview = await buildFeatGrantPreview({
        actor: {
          system: {
            skills: {
              acrobatics: { rank: 1 },
              athletics: { rank: 1 },
              diplomacy: { rank: 0 },
            },
          },
          items: [],
        },
        plan: { levels: {} },
        selectedLevel: 2,
      }, {
        uuid: 'feat-root',
        choices: {},
      });

      expect(preview.grantChoiceSets).toEqual(expect.arrayContaining([
        expect.objectContaining({
          flag: 'levelerSkillFallback1',
          sourceName: 'Fighter Dedication',
        }),
        expect.objectContaining({
          flag: 'levelerSkillFallback2',
          sourceName: 'Fighter Dedication',
        }),
      ]));
    } finally {
      global.CONFIG = originalConfig;
    }
  });

  test('does not duplicate granted feat fallback prompts or preselected granted choices', async () => {
    const originalConfig = global.CONFIG;
    global.CONFIG = {
      ...(originalConfig ?? {}),
      PF2E: {
        ...(originalConfig?.PF2E ?? {}),
        skills: {
          performance: 'Performance',
          diplomacy: 'Diplomacy',
        },
      },
    };

    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-root') {
        return {
          uuid,
          name: 'Ancestral Paragon',
          system: {
            rules: [
              { key: 'GrantItem', uuid: 'feat-seasong' },
            ],
          },
        };
      }

      if (uuid === 'feat-seasong') {
        return {
          uuid,
          name: 'Seasong',
          system: {
            description: {
              value: '<p>You become trained in Performance. If you would automatically become trained in Performance, you instead become trained in a skill of your choice. In addition, you gain Virtuosic Performer for singing.</p>',
            },
            rules: [
              { key: 'ActiveEffectLike', path: 'system.skills.performance.rank', value: 1 },
              {
                key: 'GrantItem',
                uuid: 'feat-virtuosic-performer',
                preselectChoices: { performanceType: 'singing' },
              },
            ],
          },
        };
      }

      if (uuid === 'feat-virtuosic-performer') {
        return {
          uuid,
          name: 'Virtuosic Performer',
          system: {
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'performanceType',
                prompt: 'Select a performance type.',
                choices: [
                  { value: 'acting', label: 'Acting' },
                  { value: 'singing', label: 'Singing' },
                ],
              },
            ],
          },
        };
      }

      return null;
    });

    try {
      const preview = await buildFeatGrantPreview({
        actor: {
          system: {
            skills: {
              performance: { rank: 1 },
              diplomacy: { rank: 0 },
            },
          },
          items: [],
        },
        plan: { levels: {} },
        selectedLevel: 1,
      }, {
        uuid: 'feat-root',
        choices: {},
      });

      expect(preview.grantChoiceSets.filter((entry) => entry.flag === 'levelerSkillFallback1')).toHaveLength(1);
      expect(preview.grantChoiceSets.filter((entry) => entry.flag === 'performanceType')).toHaveLength(0);
    } finally {
      global.CONFIG = originalConfig;
    }
  });

  test('includes dedication fallback choice sets for granted feats when no raw choice set exists', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-root') {
        return {
          uuid,
          name: 'Root Feat',
          system: {
            rules: [
              { key: 'GrantItem', uuid: 'feat-granted' },
            ],
          },
        };
      }

      if (uuid === 'feat-granted') {
        return {
          uuid,
          slug: 'advanced-maneuver',
          name: 'Advanced Maneuver',
          system: {
            traits: { value: ['archetype', 'fighter'] },
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'grantedFeat',
                prompt: 'Select a fighter feat.',
                choices: {
                  itemType: 'feat',
                  filter: ['item:tag:fighter', { not: 'item:tag:class-archetype' }],
                },
              },
            ],
          },
        };
      }

      return null;
    });

    const preview = await buildFeatGrantPreview({
      actor: { items: [] },
      plan: { levels: {} },
      selectedLevel: 8,
      _compendiumCache: {
        'category-classFeatures': [],
        'category-feats': [
          { uuid: 'fighter-feat-1', name: 'Combat Grab', type: 'feat', otherTags: ['fighter'], traits: ['fighter'], rarity: 'common' },
          { uuid: 'fighter-feat-2', name: 'Certain Strike', type: 'feat', otherTags: ['fighter'], traits: ['fighter'], rarity: 'common' },
        ],
      },
    }, {
      uuid: 'feat-root',
      choices: {},
    });

    expect(preview.grantChoiceSets).toEqual(expect.arrayContaining([
      expect.objectContaining({
        flag: 'grantedFeat',
        sourceName: 'Advanced Maneuver',
      }),
    ]));
  });

  test('does not crash when granted dedication choice filters are not JSON-serializable strings', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-root') {
        return {
          uuid,
          name: 'Root Feat',
          system: {
            rules: [
              { key: 'GrantItem', uuid: 'feat-granted' },
            ],
          },
        };
      }

      if (uuid === 'feat-granted') {
        return {
          uuid,
          slug: 'advanced-maneuver',
          name: 'Advanced Maneuver',
          system: {
            traits: { value: ['archetype', 'fighter'] },
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'grantedFeat',
                prompt: 'Select a fighter feat.',
                choices: {
                  filter: () => ['item:tag:fighter'],
                },
              },
            ],
          },
        };
      }

      return null;
    });

    const preview = await buildFeatGrantPreview({
      actor: { items: [] },
      plan: { levels: {} },
      selectedLevel: 8,
      _compendiumCache: {
        'category-classFeatures': [],
        'category-feats': [],
      },
    }, {
      uuid: 'feat-root',
      choices: {},
    });

    expect(preview).toEqual({
      grantedItems: [
        expect.objectContaining({ uuid: 'feat-granted', name: 'Advanced Maneuver' }),
      ],
      grantChoiceSets: [],
    });
  });

  test('builds synthetic class feat choices for advanced multiclass feats without Foundry GrantItem automation', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-advanced-maneuver') {
        return {
          uuid,
          name: 'Advanced Maneuver',
          slug: 'advanced-maneuver',
          system: {
            slug: 'advanced-maneuver',
            traits: { value: ['archetype', 'fighter'] },
            rules: [],
          },
        };
      }
      return null;
    });

    const planner = {
      actor: createMockActor({ items: [] }),
      selectedLevel: 8,
      plan: {
        classSlug: 'alchemist',
        levels: {
          8: {
            archetypeFeats: [{
              uuid: 'feat-advanced-maneuver',
              name: 'Advanced Maneuver',
              slug: 'advanced-maneuver',
              traits: ['archetype', 'fighter'],
              choices: {},
            }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-feats': [
          { uuid: 'Compendium.pf2e.feats-srd.Item.combat-grab', name: 'Combat Grab', type: 'feat', category: 'class', level: 2, traits: ['fighter'], rarity: 'common' },
          { uuid: 'Compendium.pf2e.feats-srd.Item.furious-focus', name: 'Furious Focus', type: 'feat', category: 'class', level: 6, traits: ['fighter'], rarity: 'common' },
          { uuid: 'Compendium.pf2e.feats-srd.Item.reactive-strike', name: 'Reactive Strike', type: 'feat', category: 'class', level: 4, traits: ['fighter'], rarity: 'common' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, ALCHEMIST, {});

    expect(context.archetypeFeatChoiceSets).toEqual([
      expect.objectContaining({
        flag: 'levelerAdvancedClassFeat',
        syntheticType: 'advanced-multiclass-class-feat',
        options: [
          expect.objectContaining({ value: 'Compendium.pf2e.feats-srd.Item.combat-grab', label: 'Combat Grab', level: 2 }),
          expect.objectContaining({ value: 'Compendium.pf2e.feats-srd.Item.reactive-strike', label: 'Reactive Strike', level: 4 }),
        ],
      }),
    ]);
    expect(context.archetypeFeatChoiceSets[0].options).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'Compendium.pf2e.feats-srd.Item.furious-focus' }),
    ]));
  });

  test('builds a champion feat choice for Advanced Devotion, which names its class only in text', async () => {
    const devotion = {
      uuid: 'feat-advanced-devotion',
      name: 'Advanced Devotion',
      slug: 'advanced-devotion',
      system: {
        slug: 'advanced-devotion',
        traits: { value: ['archetype'] },
        description: { value: '<p>You gain one champion feat. For the purpose of meeting its prerequisites, your champion level is equal to half your character level.</p>' },
        rules: [{ key: 'ActiveEffectLike', mode: 'add', path: 'flags.system.championDedicationCount', value: 1 }],
      },
    };
    global.fromUuid = jest.fn(async (uuid) => (uuid === devotion.uuid ? devotion : null));

    const planner = {
      actor: createMockActor({ items: [] }),
      selectedLevel: 6,
      plan: {
        classSlug: 'alchemist',
        levels: {
          6: {
            archetypeFeats: [{ uuid: devotion.uuid, name: devotion.name, slug: devotion.slug, traits: ['archetype'], choices: {} }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-feats': [
          { uuid: 'Compendium.pf2e.feats-srd.Item.deity-weapon', name: "Deity's Domain", type: 'feat', category: 'class', level: 1, traits: ['champion'], rarity: 'common' },
          { uuid: 'Compendium.pf2e.feats-srd.Item.aura-of-courage', name: 'Aura of Courage', type: 'feat', category: 'class', level: 4, traits: ['champion'], rarity: 'common' },
          { uuid: 'Compendium.pf2e.feats-srd.Item.combat-grab', name: 'Combat Grab', type: 'feat', category: 'class', level: 2, traits: ['fighter'], rarity: 'common' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, ALCHEMIST, {});

    expect(context.archetypeFeatChoiceSets).toEqual([
      expect.objectContaining({
        syntheticType: 'advanced-multiclass-class-feat',
        options: [
          expect.objectContaining({ label: "Deity's Domain", level: 1 }),
        ],
      }),
    ]);
  });

  test('builds a browsable Free Heart background choice from prose-only PF2e data', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-free-heart') {
        return {
          uuid,
          name: 'Free Heart',
          slug: 'free-heart',
          system: {
            slug: 'free-heart',
            description: {
              value: '<p>Choose a common background that relates to a passion you have pursued.</p>',
            },
            traits: { value: ['elf'] },
            rules: [],
          },
        };
      }
      return null;
    });

    const planner = {
      actor: createMockActor({ items: [] }),
      selectedLevel: 13,
      plan: {
        classSlug: 'fighter',
        levels: {
          13: {
            ancestryFeats: [{
              uuid: 'feat-free-heart',
              name: 'Free Heart',
              slug: 'free-heart',
              choices: {},
            }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-backgrounds': [
          { uuid: 'Compendium.pf2e.backgrounds.Item.artist', name: 'Artist', type: 'background', rarity: 'common', traits: ['general'], slug: 'artist' },
          { uuid: 'Compendium.pf2e.backgrounds.Item.noble', name: 'Noble', type: 'background', rarity: 'uncommon', traits: ['general'], slug: 'noble' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});

    expect(context.ancestryFeatChoiceSets).toEqual([
      expect.objectContaining({
        flag: 'levelerFreeHeartBackground',
        syntheticType: 'free-heart-background-choice',
        choicePicker: expect.objectContaining({
          kind: 'item',
          allowedUuids: ['Compendium.pf2e.backgrounds.Item.artist'],
        }),
        options: [
          expect.objectContaining({
            value: 'Compendium.pf2e.backgrounds.Item.artist',
            label: 'Artist',
            type: 'background',
          }),
        ],
      }),
    ]);
  });

  test.each([3, null, Infinity])('keeps repeatable Iruxi Armaments choices as raw armament values (maxTakable %p)', async (maxTakable) => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-iruxi-armaments') {
        return {
          uuid,
          name: 'Iruxi Armaments',
          slug: 'iruxi-armaments',
          type: 'feat',
          system: {
            slug: 'iruxi-armaments',
            category: 'ancestry',
            maxTakable,
            traits: { value: ['lizardfolk'], rarity: 'common' },
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'iruxiArmament',
                rollOption: 'iruxi-armaments',
                prompt: 'Choose an armament.',
                choices: [
                  { value: 'claws', label: 'Claws' },
                  { value: 'tail', label: 'Tail' },
                  { value: 'fangs', label: 'Fangs' },
                ],
              },
            ],
          },
        };
      }

      if (uuid === 'Compendium.pf2e.feats-srd.Item.dhampir-fangs') {
        return {
          uuid,
          name: 'Fangs',
          slug: 'fangs',
          type: 'feat',
          img: 'icons/fangs.webp',
          system: {
            category: 'ancestry',
            traits: { value: ['dhampir'], rarity: 'common' },
            level: { value: 1 },
            description: { value: '<p>Dhampir fangs.</p>' },
          },
        };
      }

      return null;
    });

    const planner = {
      actor: createMockActor({ items: [] }),
      selectedLevel: 5,
      plan: {
        classSlug: 'fighter',
        levels: {
          5: {
            ancestryFeats: [{
              uuid: 'feat-iruxi-armaments',
              name: 'Iruxi Armaments',
              slug: 'iruxi-armaments',
              choices: {},
            }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'pf2e.feats-srd': [
          { uuid: 'Compendium.pf2e.feats-srd.Item.dhampir-fangs', name: 'Fangs', type: 'feat', category: 'ancestry', level: 1, rarity: 'common', traits: ['dhampir'], slug: 'fangs' },
        ],
        'pf2e.classfeatures': [],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});
    const armamentChoice = context.ancestryFeatChoiceSets.find((entry) => entry.flag === 'iruxiArmament');

    expect(armamentChoice).toEqual(expect.objectContaining({
      choiceType: 'item',
      options: [
        expect.objectContaining({ value: 'claws', label: 'Claws', uuid: null }),
        expect.objectContaining({ value: 'tail', label: 'Tail', uuid: null }),
        expect.objectContaining({ value: 'fangs', label: 'Fangs', uuid: null }),
      ],
    }));
    expect(armamentChoice.choicePicker).toBeUndefined();
  });

  test('filters already-taken Iruxi Armaments choices from planner options', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-iruxi-armaments') {
        return {
          uuid,
          name: 'Iruxi Armaments',
          slug: 'iruxi-armaments',
          type: 'feat',
          flags: { core: { sourceId: 'feat-iruxi-armaments' } },
          system: {
            slug: 'iruxi-armaments',
            category: 'ancestry',
            maxTakable: 3,
            traits: { value: ['lizardfolk'], rarity: 'common' },
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'iruxiArmament',
                rollOption: 'iruxi-armaments',
                prompt: 'Choose an armament.',
                choices: [
                  { value: 'claws', label: 'Claws' },
                  { value: 'tail', label: 'Tail' },
                  { value: 'fangs', label: 'Fangs' },
                ],
              },
            ],
          },
        };
      }

      return null;
    });

    const planner = {
      actor: createMockActor({
        items: [{
          type: 'feat',
          name: 'Iruxi Armaments',
          slug: 'iruxi-armaments',
          sourceId: 'feat-iruxi-armaments',
          flags: { pf2e: { rulesSelections: { iruxiArmament: 'claws' } } },
          system: { slug: 'iruxi-armaments' },
        }],
      }),
      selectedLevel: 5,
      plan: {
        classSlug: 'fighter',
        levels: {
          5: {
            ancestryFeats: [{
              uuid: 'feat-iruxi-armaments',
              name: 'Iruxi Armaments',
              slug: 'iruxi-armaments',
              choices: {},
            }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {},
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});
    const armamentChoice = context.ancestryFeatChoiceSets.find((entry) => entry.flag === 'iruxiArmament');

    expect(armamentChoice.options.map((option) => option.value)).toEqual(['tail', 'fangs']);
  });

  test('exposes selected Free Heart background skill choices and fixed training', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-free-heart') {
        return {
          uuid,
          name: 'Free Heart',
          slug: 'free-heart',
          system: { slug: 'free-heart', traits: { value: ['elf'] }, rules: [] },
        };
      }
      if (uuid === 'Compendium.pf2e.backgrounds.Item.wanderer') {
        return {
          uuid,
          name: 'Wanderer',
          type: 'background',
          system: {
            trainedSkills: { value: ['survival'] },
            rules: [{
              key: 'ChoiceSet',
              flag: 'backgroundSkill',
              prompt: 'PF2E.SpecificRule.Prompt.Skill',
              choices: [
                { value: 'athletics', label: 'Athletics' },
                { value: 'nature', label: 'Nature' },
              ],
            }],
          },
        };
      }
      return null;
    });

    const ancestryFeat = {
      uuid: 'feat-free-heart',
      name: 'Free Heart',
      slug: 'free-heart',
      choices: {
        levelerFreeHeartBackground: 'Compendium.pf2e.backgrounds.Item.wanderer',
      },
    };
    const planner = {
      actor: createMockActor({ items: [] }),
      selectedLevel: 13,
      plan: {
        classSlug: 'fighter',
        levels: {
          13: {
            ancestryFeats: [ancestryFeat],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-backgrounds': [
          { uuid: 'Compendium.pf2e.backgrounds.Item.wanderer', name: 'Wanderer', type: 'background', rarity: 'common', traits: [], slug: 'wanderer' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});

    expect(context.ancestryFeatChoiceSets).toEqual(expect.arrayContaining([
      expect.objectContaining({
        flag: 'backgroundSkill',
        sourceName: 'Wanderer',
        grantsSkillTraining: true,
        options: expect.arrayContaining([
          expect.objectContaining({ value: 'athletics' }),
          expect.objectContaining({ value: 'nature' }),
        ]),
      }),
    ]));
    expect(ancestryFeat.dynamicSkillRules).toEqual([
      expect.objectContaining({
        skill: 'survival',
        value: 1,
        source: 'choice:levelerfreeheartbackground',
      }),
    ]);
  });

  test('widens selected Free Heart background skill choices when both authored skills are already trained', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-free-heart') {
        return {
          uuid,
          name: 'Free Heart',
          slug: 'free-heart',
          system: { slug: 'free-heart', traits: { value: ['elf'] }, rules: [] },
        };
      }
      if (uuid === 'Compendium.pf2e.backgrounds.Item.roaming-performer') {
        return {
          uuid,
          name: 'Roaming Performer',
          type: 'background',
          system: {
            description: {
              value: '<p>You become trained in Acrobatics or Athletics. If you were already trained in both, you become trained in a skill of your choice.</p>',
            },
            rules: [{
              key: 'ChoiceSet',
              flag: 'backgroundSkill',
              prompt: 'PF2E.SpecificRule.Prompt.Skill',
              choices: [
                { value: 'acrobatics', label: 'Acrobatics' },
                { value: 'athletics', label: 'Athletics' },
              ],
            }],
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    actor.system.skills.acrobatics.rank = 1;
    actor.system.skills.athletics.rank = 1;

    const ancestryFeat = {
      uuid: 'feat-free-heart',
      name: 'Free Heart',
      slug: 'free-heart',
      choices: {
        levelerFreeHeartBackground: 'Compendium.pf2e.backgrounds.Item.roaming-performer',
      },
    };
    const planner = {
      actor,
      selectedLevel: 13,
      plan: {
        classSlug: 'fighter',
        levels: {
          13: {
            ancestryFeats: [ancestryFeat],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-backgrounds': [
          { uuid: 'Compendium.pf2e.backgrounds.Item.roaming-performer', name: 'Roaming Performer', type: 'background', rarity: 'common', traits: [], slug: 'roaming-performer' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});
    const backgroundSkillChoice = context.ancestryFeatChoiceSets.find((choiceSet) => choiceSet.flag === 'backgroundSkill');

    expect(backgroundSkillChoice.options).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'arcana', disabled: false }),
    ]));
    expect(backgroundSkillChoice.options).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'acrobatics', disabled: false }),
      expect.objectContaining({ value: 'athletics', disabled: false }),
    ]));
  });

  test('widens selected Free Heart background skill choices even when PF2e text does not expose fallback prose', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-free-heart') {
        return {
          uuid,
          name: 'Free Heart',
          slug: 'free-heart',
          system: { slug: 'free-heart', traits: { value: ['elf'] }, rules: [] },
        };
      }
      if (uuid === 'Compendium.pf2e.backgrounds.Item.martial-disciple') {
        return {
          uuid,
          name: 'Martial Disciple',
          type: 'background',
          system: {
            rules: [{
              key: 'ChoiceSet',
              flag: 'backgroundSkill',
              prompt: 'PF2E.SpecificRule.Prompt.Skill',
              choices: [
                { value: 'acrobatics', label: 'Acrobatics' },
                { value: 'athletics', label: 'Athletics' },
              ],
            }],
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    actor.system.skills.acrobatics.rank = 1;
    actor.system.skills.athletics.rank = 1;

    const ancestryFeat = {
      uuid: 'feat-free-heart',
      name: 'Free Heart',
      slug: 'free-heart',
      choices: {
        levelerFreeHeartBackground: 'Compendium.pf2e.backgrounds.Item.martial-disciple',
      },
    };
    const planner = {
      actor,
      selectedLevel: 1,
      plan: {
        classSlug: 'fighter',
        levels: {
          1: {
            ancestryFeats: [ancestryFeat],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-backgrounds': [
          { uuid: 'Compendium.pf2e.backgrounds.Item.martial-disciple', name: 'Martial Disciple', type: 'background', rarity: 'common', traits: [], slug: 'martial-disciple' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});
    const backgroundSkillChoice = context.ancestryFeatChoiceSets.find((choiceSet) => choiceSet.flag === 'backgroundSkill');

    expect(backgroundSkillChoice.sourceName).toBe('Martial Disciple');
    expect(backgroundSkillChoice.options).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'arcana', disabled: false }),
    ]));
    expect(backgroundSkillChoice.options).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'acrobatics', disabled: false }),
      expect.objectContaining({ value: 'athletics', disabled: false }),
    ]));
  });

  test('keeps Free Heart background skill choices when they drive granted skill feats', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-free-heart') {
        return {
          uuid,
          name: 'Free Heart',
          slug: 'free-heart',
          system: { slug: 'free-heart', traits: { value: ['elf'] }, rules: [] },
        };
      }
      if (uuid === 'Compendium.pf2e.backgrounds.Item.martial-disciple') {
        return {
          uuid,
          name: 'Martial Disciple',
          type: 'background',
          system: {
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'backgroundSkill',
                prompt: 'PF2E.SpecificRule.Prompt.Skill',
                choices: [
                  { value: 'acrobatics', label: 'Acrobatics' },
                  { value: 'athletics', label: 'Athletics' },
                ],
              },
              {
                key: 'GrantItem',
                uuid: '{item|flags.pf2e.rulesSelections.backgroundSkill}',
              },
            ],
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    actor.system.skills.acrobatics.rank = 1;
    actor.system.skills.athletics.rank = 1;

    const ancestryFeat = {
      uuid: 'feat-free-heart',
      name: 'Free Heart',
      slug: 'free-heart',
      choices: {
        levelerFreeHeartBackground: 'Compendium.pf2e.backgrounds.Item.martial-disciple',
        backgroundSkill: 'athletics',
      },
    };
    const planner = {
      actor,
      selectedLevel: 1,
      plan: {
        classSlug: 'fighter',
        levels: {
          1: {
            ancestryFeats: [ancestryFeat],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-backgrounds': [
          { uuid: 'Compendium.pf2e.backgrounds.Item.martial-disciple', name: 'Martial Disciple', type: 'background', rarity: 'common', traits: [], slug: 'martial-disciple' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});
    const backgroundSkillChoice = context.ancestryFeatChoiceSets.find((choiceSet) => choiceSet.flag === 'backgroundSkill');

    expect(backgroundSkillChoice.options).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'acrobatics', disabled: false }),
      expect.objectContaining({ value: 'athletics', disabled: false, selected: true }),
    ]));
    expect(context.ancestryFeatChoiceSets).toEqual(expect.arrayContaining([
      expect.objectContaining({
        flag: 'levelerFreeHeartBackgroundSkillFallback1',
        grantsSkillTraining: true,
        replacedSkill: 'athletics',
      }),
    ]));
  });

  test('keeps unselected Free Heart background skill choices before prompting for replacement skills', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-free-heart') {
        return {
          uuid,
          name: 'Free Heart',
          slug: 'free-heart',
          system: { slug: 'free-heart', traits: { value: ['elf'] }, rules: [] },
        };
      }
      if (uuid === 'Compendium.pf2e.backgrounds.Item.martial-disciple') {
        return {
          uuid,
          name: 'Martial Disciple',
          type: 'background',
          system: {
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'backgroundSkill',
                prompt: 'PF2E.SpecificRule.Prompt.Skill',
                choices: [
                  { value: 'acrobatics', label: 'Acrobatics' },
                  { value: 'athletics', label: 'Athletics' },
                ],
              },
              {
                key: 'GrantItem',
                uuid: '{item|flags.pf2e.rulesSelections.backgroundSkill}',
              },
            ],
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    actor.system.skills.acrobatics.rank = 1;
    actor.system.skills.athletics.rank = 1;

    const ancestryFeat = {
      uuid: 'feat-free-heart',
      name: 'Free Heart',
      slug: 'free-heart',
      choices: {
        levelerFreeHeartBackground: 'Compendium.pf2e.backgrounds.Item.martial-disciple',
      },
    };
    const planner = {
      actor,
      selectedLevel: 1,
      plan: {
        classSlug: 'fighter',
        levels: {
          1: {
            ancestryFeats: [ancestryFeat],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-backgrounds': [
          { uuid: 'Compendium.pf2e.backgrounds.Item.martial-disciple', name: 'Martial Disciple', type: 'background', rarity: 'common', traits: [], slug: 'martial-disciple' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});
    const backgroundSkillChoice = context.ancestryFeatChoiceSets.find((choiceSet) => choiceSet.flag === 'backgroundSkill');

    expect(backgroundSkillChoice.options).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'acrobatics', disabled: false, selected: false }),
      expect.objectContaining({ value: 'athletics', disabled: false, selected: false }),
    ]));
    expect(context.ancestryFeatChoiceSets).not.toEqual(expect.arrayContaining([
      expect.objectContaining({
        syntheticType: 'free-heart-background-skill-fallback',
      }),
    ]));
  });

  test('builds Martial Disciple skill choices from prose-only Free Heart background data', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-free-heart') {
        return {
          uuid,
          name: 'Free Heart',
          slug: 'free-heart',
          system: { slug: 'free-heart', traits: { value: ['elf'] }, rules: [] },
        };
      }
      if (uuid === 'Compendium.pf2e.backgrounds.Item.martial-disciple') {
        return {
          uuid,
          name: 'Martial Disciple',
          type: 'background',
          system: {
            description: {
              value: '<p>You are trained in Acrobatics or Athletics. You gain @UUID[Compendium.pf2e.feats-srd.Item.cat-fall]{Cat Fall} or @UUID[Compendium.pf2e.feats-srd.Item.quick-jump]{Quick Jump}.</p>',
            },
            rules: [],
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    actor.system.skills.acrobatics.rank = 1;
    actor.system.skills.athletics.rank = 1;
    const planner = {
      actor,
      selectedLevel: 1,
      plan: {
        classSlug: 'fighter',
        levels: {
          1: {
            ancestryFeats: [{
              uuid: 'feat-free-heart',
              name: 'Free Heart',
              slug: 'free-heart',
              choices: {
                levelerFreeHeartBackground: 'Compendium.pf2e.backgrounds.Item.martial-disciple',
              },
            }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-backgrounds': [
          { uuid: 'Compendium.pf2e.backgrounds.Item.martial-disciple', name: 'Martial Disciple', type: 'background', rarity: 'common', traits: [], slug: 'martial-disciple' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});
    const backgroundSkillChoice = context.ancestryFeatChoiceSets.find((choiceSet) => choiceSet.flag === 'backgroundSkill');

    expect(backgroundSkillChoice.options).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'acrobatics', disabled: false }),
      expect.objectContaining({ value: 'athletics', disabled: false }),
    ]));
    expect(context.ancestryFeatChoiceSets).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ syntheticType: 'free-heart-background-skill-fallback' }),
    ]));
  });

  test('prompts for an untrained skill when selected Free Heart background grants an already trained skill', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-free-heart') {
        return {
          uuid,
          name: 'Free Heart',
          slug: 'free-heart',
          system: { slug: 'free-heart', traits: { value: ['elf'] }, rules: [] },
        };
      }
      if (uuid === 'Compendium.pf2e.backgrounds.Item.wanderer') {
        return {
          uuid,
          name: 'Wanderer',
          type: 'background',
          system: {
            trainedSkills: { value: ['survival'] },
            rules: [],
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    actor.system.skills.survival.rank = 1;

    const ancestryFeat = {
      uuid: 'feat-free-heart',
      name: 'Free Heart',
      slug: 'free-heart',
      choices: {
        levelerFreeHeartBackground: 'Compendium.pf2e.backgrounds.Item.wanderer',
        levelerFreeHeartBackgroundSkillFallback1: 'arcana',
      },
    };
    const planner = {
      actor,
      selectedLevel: 13,
      plan: {
        classSlug: 'fighter',
        importedFromActor: {
          actorLevel: 13,
          hideHistoricalSkillIncreases: true,
          initialSkills: ['survival'],
        },
        levels: {
          13: {
            ancestryFeats: [ancestryFeat],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-backgrounds': [
          { uuid: 'Compendium.pf2e.backgrounds.Item.wanderer', name: 'Wanderer', type: 'background', rarity: 'common', traits: [], slug: 'wanderer' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});

    expect(context.ancestryFeatChoiceSets).toEqual(expect.arrayContaining([
      expect.objectContaining({
        flag: 'levelerFreeHeartBackgroundSkillFallback1',
        sourceName: 'Wanderer',
        grantsSkillTraining: true,
        options: expect.arrayContaining([
          expect.objectContaining({ value: 'arcana', selected: true }),
        ]),
      }),
    ]));
    expect(context.ancestryFeatChoiceSets
      .find((choiceSet) => choiceSet.flag === 'levelerFreeHeartBackgroundSkillFallback1').options)
      .not.toEqual(expect.arrayContaining([
        expect.objectContaining({ value: 'survival' }),
      ]));
    expect(ancestryFeat.dynamicSkillRules).toEqual([
      expect.objectContaining({
        skill: 'arcana',
        value: 1,
        source: 'choice:levelerfreeheartbackgroundskillfallback1',
      }),
    ]);
  });

  test('does not prompt for a Free Heart fallback when the selected background is the only source of the skill', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-free-heart') {
        return {
          uuid,
          name: 'Free Heart',
          slug: 'free-heart',
          system: { slug: 'free-heart', traits: { value: ['elf'] }, rules: [] },
        };
      }
      if (uuid === 'Compendium.pf2e.backgrounds.Item.abadars-avenger') {
        return {
          uuid,
          name: "Abadar's Avenger",
          type: 'background',
          system: {
            trainedSkills: { value: ['society'], lore: ['Abadar Lore'] },
            rules: [],
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    actor.background = {
      uuid: 'Compendium.pf2e.backgrounds.Item.abadars-avenger',
      name: "Abadar's Avenger",
      type: 'background',
      system: { trainedSkills: { value: ['society'], lore: ['Abadar Lore'] }, rules: [] },
    };
    actor.system.skills.society.rank = 1;

    const ancestryFeat = {
      uuid: 'feat-free-heart',
      name: 'Free Heart',
      slug: 'free-heart',
      choices: {
        levelerFreeHeartBackground: 'Compendium.pf2e.backgrounds.Item.abadars-avenger',
      },
    };
    const planner = {
      actor,
      selectedLevel: 13,
      plan: {
        classSlug: 'fighter',
        importedFromActor: {
          actorLevel: 13,
          hideHistoricalSkillIncreases: true,
          initialSkills: [],
        },
        levels: {
          13: {
            ancestryFeats: [ancestryFeat],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-backgrounds': [
          { uuid: 'Compendium.pf2e.backgrounds.Item.abadars-avenger', name: "Abadar's Avenger", type: 'background', rarity: 'common', traits: [], slug: 'abadars-avenger' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});

    expect(context.ancestryFeatChoiceSets).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ flag: 'levelerFreeHeartBackgroundSkillFallback1' }),
    ]));
    expect(ancestryFeat.dynamicSkillRules).toEqual([
      expect.objectContaining({
        skill: 'society',
        value: 1,
        source: 'choice:levelerfreeheartbackground',
      }),
    ]);
    expect(ancestryFeat.dynamicLoreRules).toEqual([
      expect.objectContaining({
        skill: 'abadar-lore',
        value: 1,
        source: 'choice:levelerfreeheartbackground',
      }),
    ]);
  });

  test('renders class feature choice sets from level feature rules', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feature-blessing-of-the-devoted') {
        return {
          uuid,
          name: 'Blessing of the Devoted',
          type: 'classfeature',
          system: {
            rules: [{
              key: 'ChoiceSet',
              flag: 'blessing',
              prompt: 'Select a blessing.',
              choices: [
                { value: 'Compendium.pf2e.classfeatures.Item.blessing-swiftness', label: 'Blessing of Swiftness', slug: 'blessing-of-swiftness' },
                { value: 'Compendium.pf2e.classfeatures.Item.blessing-grace', label: 'Blessing of Grace', slug: 'blessing-of-grace' },
              ],
            }],
          },
        };
      }
      return null;
    });

    const actor = createMockActor({
      items: [],
      class: {
        slug: 'alchemist',
        name: 'Alchemist',
        system: {
          items: {
            blessing: {
              level: 3,
              name: 'Blessing of the Devoted',
              uuid: 'feature-blessing-of-the-devoted',
              img: 'blessing.png',
            },
          },
        },
      },
    });
    const planner = {
      actor,
      selectedLevel: 3,
      plan: {
        classSlug: 'alchemist',
        levels: {
          3: {
            classFeatureChoices: {
              'blessing-of-the-devoted': {
                blessing: {
                  value: 'Compendium.pf2e.classfeatures.Item.blessing-swiftness',
                  label: 'Blessing of Swiftness',
                  slug: 'blessing-of-swiftness',
                },
              },
            },
          },
        },
      },
      _compendiumCache: {},
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, ALCHEMIST, {});

    expect(context.classFeatures).toEqual([
      expect.objectContaining({
        name: 'Blessing of the Devoted',
        choiceSets: [
          expect.objectContaining({
            flag: 'blessing',
            options: [
              expect.objectContaining({ label: 'Blessing of Swiftness', selected: true }),
              expect.objectContaining({ label: 'Blessing of Grace', selected: false }),
            ],
          }),
        ],
      }),
    ]);
  });

  test('surfaces Fury Instinct bonus first-level barbarian feat choices from selected class feature options', async () => {
    const originalPacks = game.packs;
    const originalHas = game.i18n.has;
    const originalLocalize = game.i18n.localize;

    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feature-instinct') {
        return {
          uuid,
          name: 'Instinct',
          type: 'classfeature',
          system: {
            rules: [{
              key: 'ChoiceSet',
              flag: 'instinct',
              prompt: 'Select an instinct.',
              choices: [
                {
                  value: 'feature-fury-instinct',
                  label: 'Fury Instinct',
                  uuid: 'feature-fury-instinct',
                  slug: 'fury-instinct',
                },
              ],
            }],
          },
        };
      }

      if (uuid === 'feature-fury-instinct') {
        return {
          uuid,
          name: 'Fury Instinct',
          slug: 'fury-instinct',
          type: 'feat',
          system: {
            category: 'classfeature',
            traits: { value: ['barbarian'], otherTags: ['barbarian-instinct'], rarity: 'common' },
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'furyInstinct',
                predicate: ['class:barbarian'],
                prompt: 'PF2E.SpecificRule.Prompt.LevelOneClassFeat',
                choices: {
                  itemType: 'feat',
                  filter: [
                    'item:level:1',
                    'item:category:class',
                    'item:trait:barbarian',
                    { not: 'item:draconic-arrogance' },
                  ],
                },
              },
              {
                key: 'GrantItem',
                predicate: ['class:barbarian'],
                uuid: '{item|flags.system.rulesSelections.furyInstinct}',
              },
            ],
          },
        };
      }

      return null;
    });

    game.packs = new Map([
      ['pf2e.feats-srd', {
        metadata: { label: 'Feats', packageName: 'pf2e' },
        title: 'Feats',
        collection: 'pf2e.feats-srd',
        getDocuments: jest.fn(async () => [
          {
            uuid: 'Compendium.pf2e.feats-srd.Item.raging-thrower',
            name: 'Raging Thrower',
            slug: 'raging-thrower',
            type: 'feat',
            system: {
              category: 'class',
              level: { value: 1 },
              traits: { value: ['barbarian'], rarity: 'common' },
            },
          },
          {
            uuid: 'Compendium.pf2e.feats-srd.Item.draconic-arrogance',
            name: 'Draconic Arrogance',
            slug: 'draconic-arrogance',
            type: 'feat',
            system: {
              category: 'class',
              level: { value: 1 },
              traits: { value: ['barbarian'], rarity: 'common' },
            },
          },
          {
            uuid: 'Compendium.pf2e.feats-srd.Item.power-attack',
            name: 'Power Attack',
            slug: 'power-attack',
            type: 'feat',
            system: {
              category: 'class',
              level: { value: 1 },
              traits: { value: ['fighter'], rarity: 'common' },
            },
          },
        ]),
      }],
    ]);
    game.i18n.has = jest.fn((key) => key === 'PF2E.SpecificRule.Prompt.LevelOneClassFeat');
    game.i18n.localize = jest.fn((key) => (
      key === 'PF2E.SpecificRule.Prompt.LevelOneClassFeat'
        ? 'Select a 1st-level class feat.'
        : key
    ));

    try {
      const actor = createMockActor({
        items: [],
        class: {
          slug: 'barbarian',
          name: 'Barbarian',
          system: {
            items: {
              instinct: {
                level: 1,
                name: 'Instinct',
                uuid: 'feature-instinct',
                img: 'instinct.png',
              },
            },
          },
        },
      });
      const planner = {
        actor,
        selectedLevel: 1,
        plan: {
          classSlug: 'barbarian',
          levels: {
            1: {
              classFeatureChoices: {
                instinct: {
                  instinct: {
                    value: 'feature-fury-instinct',
                    label: 'Fury Instinct',
                    slug: 'fury-instinct',
                  },
                },
              },
            },
          },
        },
        _compendiumCache: {},
        _buildAttributeContext: jest.fn(() => ({})),
        _buildIntelligenceBenefitContext: jest.fn(() => ({})),
        _buildIntBonusSkillContext: jest.fn(() => []),
        _buildIntBonusLanguageContext: jest.fn(() => []),
        _buildSkillContext: jest.fn(() => []),
        _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
        _isCustomPlanOpen: jest.fn(() => false),
      };

      const context = await buildLevelContext(planner, ALCHEMIST, {});
      const instinct = context.classFeatures.find((entry) => entry.name === 'Instinct');
      const furyFeatChoice = instinct?.choiceSets.find((entry) => entry.flag === 'furyInstinct');

      expect(furyFeatChoice).toEqual(expect.objectContaining({
        prompt: 'Select a 1st-level class feat.',
        choicePicker: expect.objectContaining({
          kind: 'feat',
          category: 'class',
          allowedUuids: ['Compendium.pf2e.feats-srd.Item.raging-thrower'],
        }),
      }));
      expect(furyFeatChoice.options.map((option) => option.slug)).toEqual(['raging-thrower']);
    } finally {
      game.packs = originalPacks;
      game.i18n.has = originalHas;
      game.i18n.localize = originalLocalize;
    }
  });

  test('surfaces Instinct Ability bonus feat choices from the planned barbarian dedication instinct', async () => {
    const originalPacks = game.packs;
    const originalHas = game.i18n.has;
    const originalLocalize = game.i18n.localize;
    const furyInstinctUuid = 'Compendium.pf2e.classfeatures.Item.k7M9jedvt31AJ5ZR';

    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-instinct-ability') {
        return {
          uuid,
          name: 'Instinct Ability',
          slug: 'instinct-ability',
          type: 'feat',
          system: {
            category: 'class',
            level: { value: 6 },
            traits: { value: ['archetype'], rarity: 'common' },
            rules: [
              {
                key: 'ChoiceSet',
                flag: 'furyInstinct',
                predicate: ['feature:fury-instinct'],
                prompt: 'PF2E.SpecificRule.Prompt.LevelOneClassFeat',
                choices: {
                  itemType: 'feat',
                  filter: [
                    'item:level:1',
                    'item:category:class',
                    'item:trait:barbarian',
                    { not: 'item:draconic-arrogance' },
                  ],
                },
              },
              {
                key: 'GrantItem',
                predicate: ['feature:fury-instinct'],
                uuid: '{item|flags.system.rulesSelections.furyInstinct}',
              },
            ],
          },
        };
      }

      return null;
    });

    game.packs = new Map([
      ['pf2e.feats-srd', {
        metadata: { label: 'Feats', packageName: 'pf2e' },
        title: 'Feats',
        collection: 'pf2e.feats-srd',
        getDocuments: jest.fn(async () => [
          {
            uuid: 'Compendium.pf2e.feats-srd.Item.raging-thrower',
            name: 'Raging Thrower',
            slug: 'raging-thrower',
            type: 'feat',
            system: {
              category: 'class',
              level: { value: 1 },
              traits: { value: ['barbarian'], rarity: 'common' },
            },
          },
          {
            uuid: 'Compendium.pf2e.feats-srd.Item.draconic-arrogance',
            name: 'Draconic Arrogance',
            slug: 'draconic-arrogance',
            type: 'feat',
            system: {
              category: 'class',
              level: { value: 1 },
              traits: { value: ['barbarian'], rarity: 'common' },
            },
          },
          {
            uuid: 'Compendium.pf2e.feats-srd.Item.power-attack',
            name: 'Power Attack',
            slug: 'power-attack',
            type: 'feat',
            system: {
              category: 'class',
              level: { value: 1 },
              traits: { value: ['fighter'], rarity: 'common' },
            },
          },
        ]),
      }],
    ]);
    game.i18n.has = jest.fn((key) => key === 'PF2E.SpecificRule.Prompt.LevelOneClassFeat');
    game.i18n.localize = jest.fn((key) => (
      key === 'PF2E.SpecificRule.Prompt.LevelOneClassFeat'
        ? 'Select a 1st-level class feat.'
        : key
    ));

    try {
      const actor = createMockActor({
        items: [],
        class: {
          slug: 'alchemist',
          name: 'Alchemist',
        },
      });
      const planner = {
        actor,
        selectedLevel: 6,
        plan: {
          classSlug: 'alchemist',
          levels: {
            2: {
              archetypeFeats: [
                {
                  uuid: 'feat-barbarian-dedication',
                  name: 'Barbarian Dedication',
                  slug: 'barbarian-dedication',
                  choices: {
                    instinct: furyInstinctUuid,
                  },
                  grantChoiceSets: [
                    {
                      flag: 'instinct',
                      options: [
                        {
                          value: furyInstinctUuid,
                          uuid: furyInstinctUuid,
                          slug: 'fury-instinct',
                          label: 'Fury Instinct',
                          type: 'feat',
                          category: 'classfeature',
                          traits: ['barbarian'],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            6: {
              archetypeFeats: [
                {
                  uuid: 'feat-instinct-ability',
                  name: 'Instinct Ability',
                  slug: 'instinct-ability',
                  choices: {},
                },
              ],
            },
          },
        },
        _compendiumCache: {},
        _buildAttributeContext: jest.fn(() => ({})),
        _buildIntelligenceBenefitContext: jest.fn(() => ({})),
        _buildIntBonusSkillContext: jest.fn(() => []),
        _buildIntBonusLanguageContext: jest.fn(() => []),
        _buildSkillContext: jest.fn(() => []),
        _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
        _isCustomPlanOpen: jest.fn(() => false),
      };

      const context = await buildLevelContext(planner, ALCHEMIST, {});
      const furyFeatChoice = context.archetypeFeatChoiceSets.find((entry) => entry.flag === 'furyInstinct');

      expect(furyFeatChoice).toEqual(expect.objectContaining({
        prompt: 'Select a 1st-level class feat.',
        choicePicker: expect.objectContaining({
          kind: 'feat',
          category: 'class',
          allowedUuids: ['Compendium.pf2e.feats-srd.Item.raging-thrower'],
        }),
      }));
      expect(furyFeatChoice.options.map((option) => option.slug)).toEqual(['raging-thrower']);
    } finally {
      game.packs = originalPacks;
      game.i18n.has = originalHas;
      game.i18n.localize = originalLocalize;
    }
  });

  describe('class feature choices that depend on earlier picks', () => {
    const PATH_CHOICES = (predicateFor) => ['fortitude', 'reflex', 'will'].map((save) => ({
      label: save,
      value: save,
      predicate: predicateFor(save),
    }));
    const pathRules = (choices) => [
      { key: 'ChoiceSet', flag: 'pathToPerfection', choices },
      { key: 'RollOption', option: 'self:path-to-perfection:{item|flags.system.rulesSelections.pathToPerfection}' },
    ];
    const docs = {
      'Compendium.pf2e.classfeatures.Item.path': { name: 'Path to Perfection', system: { rules: pathRules(PATH_CHOICES(() => undefined)) } },
      'Compendium.pf2e.classfeatures.Item.second-path': {
        name: 'Second Path to Perfection',
        system: { rules: pathRules(PATH_CHOICES((save) => [{ not: `self:path-to-perfection:${save}` }])) },
      },
      'Compendium.pf2e.classfeatures.Item.third-path': {
        name: 'Third Path to Perfection',
        system: { rules: pathRules(PATH_CHOICES((save) => [`self:path-to-perfection:${save}`])) },
      },
      'Compendium.pf2e.classfeatures.Item.second-implement': {
        name: 'Second Implement',
        system: { rules: [{ key: 'ChoiceSet', flag: 'implement', choices: { filter: ['item:tag:thaumaturge-implement'] } }] },
      },
      'Compendium.pf2e.classfeatures.Item.chalice': {
        name: 'Chalice',
        slug: 'chalice',
        system: {
          rules: [{
            key: 'ActiveEffectLike',
            mode: 'add',
            path: 'flags.system.thaumaturge.adeptChoices',
            predicate: ['class:thaumaturge'],
            value: { label: '{item|name}', value: 'Compendium.pf2e.classfeatures.Item.adept-chalice' },
          }],
        },
      },
      'Compendium.pf2e.classfeatures.Item.implement-adept': {
        name: 'Implement Adept',
        system: { rules: [{ key: 'ChoiceSet', flag: 'implementAdept', choices: 'flags.system.thaumaturge.adeptChoices' }] },
      },
    };

    function createPlanner({ classItems, levels, selectedLevel, actorFlags = {}, rollOptions = [] }) {
      const actor = createMockActor({
        items: [],
        flags: actorFlags,
        class: { slug: 'fighter', name: 'Fighter', system: { items: classItems } },
      });
      actor.getRollOptions = () => rollOptions;
      return {
        actor,
        selectedLevel,
        plan: { classSlug: 'fighter', levels },
        _compendiumCache: {},
        _buildAttributeContext: jest.fn(() => ({})),
        _buildIntelligenceBenefitContext: jest.fn(() => ({})),
        _buildIntBonusSkillContext: jest.fn(() => []),
        _buildIntBonusLanguageContext: jest.fn(() => []),
        _buildSkillContext: jest.fn(() => []),
        _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
        _isCustomPlanOpen: jest.fn(() => false),
      };
    }

    const optionValues = (context, featureName) => context.classFeatures
      .find((entry) => entry.name === featureName)?.choiceSets?.[0]?.options.map((option) => option.value) ?? [];

    beforeEach(() => {
      global.fromUuid = jest.fn(async (uuid) => (docs[uuid] ? { uuid, ...docs[uuid] } : null));
    });

    test('Monk paths offer saves based on the paths planned at earlier levels', async () => {
      const classItems = {
        path: { level: 7, name: 'Path to Perfection', key: 'path-to-perfection', uuid: 'Compendium.pf2e.classfeatures.Item.path' },
        second: { level: 11, name: 'Second Path to Perfection', key: 'second-path-to-perfection', uuid: 'Compendium.pf2e.classfeatures.Item.second-path' },
        third: { level: 15, name: 'Third Path to Perfection', key: 'third-path-to-perfection', uuid: 'Compendium.pf2e.classfeatures.Item.third-path' },
      };
      const levels = {
        7: { classFeatureChoices: { 'path-to-perfection': { pathToPerfection: { value: 'reflex' } } } },
        11: { classFeatureChoices: { 'second-path-to-perfection': { pathToPerfection: { value: 'will' } } } },
        15: {},
      };

      const atEleven = await buildLevelContext(createPlanner({ classItems, levels, selectedLevel: 11 }), FIGHTER, {});
      const atFifteen = await buildLevelContext(createPlanner({ classItems, levels, selectedLevel: 15 }), FIGHTER, {});

      expect(optionValues(atEleven, 'Second Path to Perfection')).toEqual(['fortitude', 'will']);
      expect(optionValues(atFifteen, 'Third Path to Perfection')).toEqual(['reflex', 'will']);
    });

    test('Implement Adept offers implements on the actor and implements planned earlier', async () => {
      const classItems = {
        second: { level: 5, name: 'Second Implement', key: 'second-implement', uuid: 'Compendium.pf2e.classfeatures.Item.second-implement' },
        adept: { level: 7, name: 'Implement Adept', key: 'implement-adept', uuid: 'Compendium.pf2e.classfeatures.Item.implement-adept' },
      };
      const planner = createPlanner({
        classItems,
        selectedLevel: 7,
        rollOptions: ['class:thaumaturge'],
        actorFlags: {
          system: { thaumaturge: { adeptChoices: [{ label: 'Lantern', value: 'Compendium.pf2e.classfeatures.Item.adept-lantern' }] } },
        },
        levels: {
          5: { classFeatureChoices: { 'second-implement': { implement: { value: 'Compendium.pf2e.classfeatures.Item.chalice' } } } },
          7: {},
        },
      });

      const context = await buildLevelContext(planner, FIGHTER, {});
      const options = context.classFeatures.find((entry) => entry.name === 'Implement Adept')?.choiceSets?.[0]?.options ?? [];

      expect(options.map((option) => [option.label, option.value])).toEqual([
        ['Lantern', 'Compendium.pf2e.classfeatures.Item.adept-lantern'],
        ['Chalice', 'Compendium.pf2e.classfeatures.Item.adept-chalice'],
      ]);
    });
  });

  test('resolves missing class feature UUIDs from the class feature compendium', async () => {
    const actor = createMockActor({
      items: [],
      class: {
        slug: 'fighter',
        name: 'Fighter',
        system: {
          items: {
            bravery: {
              level: 3,
              name: 'Bravery',
              key: 'bravery',
            },
          },
        },
      },
    });
    const planner = {
      actor,
      selectedLevel: 3,
      plan: {
        classSlug: 'fighter',
        levels: {
          3: {},
        },
      },
      _compendiumCache: {
        'category-classFeatures': [
          {
            uuid: 'Compendium.pf2e.classfeatures.Item.bravery',
            name: 'Bravery',
            slug: 'bravery',
            type: 'classfeature',
            img: 'icons/bravery.webp',
          },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});

    expect(context.classFeatures).toEqual([
      expect.objectContaining({
        name: 'Bravery',
        uuid: 'Compendium.pf2e.classfeatures.Item.bravery',
        img: 'icons/bravery.webp',
      }),
    ]);
  });

  test('attaches detected grant requirements and completion to enriched planner feats', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-formulas') {
        return {
          uuid,
          name: 'Formula Feat',
          system: {
            description: {
              value: '<p>You gain formulas for two common alchemical items of 1st level or lower.</p>',
            },
            rules: [],
            traits: { value: [] },
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    const planner = {
      actor,
      selectedLevel: 2,
      plan: {
        classSlug: 'alchemist',
        levels: {
          2: {
            classFeats: [{ uuid: 'feat-formulas', name: 'Formula Feat', slug: 'formula-feat' }],
            skillFeats: [{ uuid: 'skill-feat', name: 'Skill Feat', slug: 'skill-feat' }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {},
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, ALCHEMIST, {});

    expect(context.classFeat.grantRequirements).toEqual([
      expect.objectContaining({
        kind: 'formula',
        count: 2,
        selectedCount: 0,
        missingCount: 2,
        complete: false,
      }),
    ]);
    expect(context.classFeat.grantChoiceSets ?? []).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ syntheticType: 'formula-choice' }),
    ]));
    expect(context.grantRequirements).toEqual([
      expect.objectContaining({
        id: 'class:alchemist:formula-book-level-2-formula',
        sourceFeatName: 'Formula Book',
        kind: 'formula',
        count: 2,
      }),
    ]);
  });

  test('surfaces formula progression grants from earlier planned feats', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-cauldron') {
        return {
          uuid,
          name: 'Cauldron',
          system: {
            description: {
              value: '<p>You immediately gain the formulas for four common 1st-level oils or potions. At 4th level and every 2 levels beyond that, you gain the formula for a common oil or potion of that level or lower.</p>',
            },
            rules: [],
            traits: { value: [] },
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    const planner = {
      actor,
      selectedLevel: 4,
      plan: {
        classSlug: 'alchemist',
        levels: {
          2: {
            classFeats: [{ uuid: 'feat-cauldron', name: 'Cauldron', slug: 'cauldron' }],
          },
          4: {
            featGrants: [],
          },
        },
      },
      _compendiumCache: {},
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, ALCHEMIST, {});

    expect(context.grantRequirements).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'feat-cauldron:cauldron-level-4-formula',
        sourceFeatName: 'Cauldron',
        count: 1,
        missingCount: 1,
        filters: expect.objectContaining({ maxLevel: 4, traits: ['oil', 'potion'] }),
      }),
    ]));
  });

  test('opens grant picker after resolving requirements from source feat text', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-formulas') {
        return {
          uuid,
          name: 'Formula Feat',
          system: {
            description: {
              value: '<p>You gain formulas for two common alchemical items of 1st level or lower.</p>',
            },
            rules: [],
            traits: { value: [] },
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    actor.getFlag = jest.fn(() => null);
    actor.setFlag = jest.fn(async () => {});
    actor.update = jest.fn(async () => {});
    actor.unsetFlag = jest.fn(async () => {});
    const planner = new LevelPlanner(actor);
    planner.plan = {
      classSlug: 'alchemist',
      levels: {
        2: {
          classFeats: [{ uuid: 'feat-formulas', name: 'Formula Feat', slug: 'formula-feat' }],
          featGrants: [],
        },
      },
    };
    planner.selectedLevel = 2;
    planner._openFeatGrantItemPicker = jest.fn(async () => {});

    await planner._openFeatGrantPicker('feat-formulas:formula');

    expect(planner._openFeatGrantItemPicker).toHaveBeenCalledWith(expect.objectContaining({
      id: 'feat-formulas:formula',
      kind: 'formula',
      count: 2,
    }));
  });

  test('keeps detected formula filters when stored grant was manually configured', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-formulas') {
        return {
          uuid,
          name: 'Formula Feat',
          system: {
            description: {
              value: '<p>You gain formulas for two common alchemical items of 1st level or lower.</p>',
            },
            rules: [],
            traits: { value: [] },
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    actor.getFlag = jest.fn(() => null);
    actor.setFlag = jest.fn(async () => {});
    actor.update = jest.fn(async () => {});
    actor.unsetFlag = jest.fn(async () => {});
    const planner = new LevelPlanner(actor);
    planner.plan = {
      classSlug: 'alchemist',
      levels: {
        2: {
          classFeats: [{ uuid: 'feat-formulas', name: 'Formula Feat', slug: 'formula-feat' }],
          featGrants: [{
            requirementId: 'feat-formulas:formula',
            sourceFeatUuid: 'feat-formulas',
            sourceFeatName: 'Formula Feat',
            kind: 'formula',
            manual: { count: 2, filters: {} },
            selections: [],
          }],
        },
      },
    };
    planner.selectedLevel = 2;

    const requirement = await planner._getFeatGrantRequirement('feat-formulas:formula');

    expect(requirement).toEqual(expect.objectContaining({
      confidence: 'manual',
      filters: expect.objectContaining({
        maxLevel: 1,
        rarity: ['common'],
        traits: ['alchemical'],
      }),
    }));
  });

  test('opens planner class formula book grant picker', async () => {
    global.fromUuid = jest.fn(async () => null);
    const actor = createMockActor({ items: [] });
    actor.getFlag = jest.fn(() => null);
    actor.setFlag = jest.fn(async () => {});
    actor.update = jest.fn(async () => {});
    actor.unsetFlag = jest.fn(async () => {});
    const planner = new LevelPlanner(actor);
    planner.plan = {
      classSlug: 'alchemist',
      levels: {
        2: {
          featGrants: [],
        },
      },
    };
    planner.selectedLevel = 2;
    planner._openFeatGrantItemPicker = jest.fn(async () => {});

    await planner._openFeatGrantPicker('class:alchemist:formula-book-level-2-formula');

    expect(planner._openFeatGrantItemPicker).toHaveBeenCalledWith(expect.objectContaining({
      id: 'class:alchemist:formula-book-level-2-formula',
      sourceFeatName: 'Formula Book',
      kind: 'formula',
      count: 2,
    }));
  });

  test('keeps common formula rarity as default instead of a locked grant filter', async () => {
    const actor = createMockActor({ items: [] });
    actor.getFlag = jest.fn(() => null);
    actor.setFlag = jest.fn(async () => {});
    actor.update = jest.fn(async () => {});
    actor.unsetFlag = jest.fn(async () => {});
    const planner = new LevelPlanner(actor);
    planner.plan = {
      classSlug: 'alchemist',
      levels: {
        1: { featGrants: [] },
      },
    };
    planner.selectedLevel = 1;
    const applyPresetSpy = jest.spyOn(ItemPicker.prototype, '_applyPreset');
    const renderSpy = jest.spyOn(ItemPicker.prototype, 'render').mockImplementation(() => {});

    await planner._openFeatGrantItemPicker({
      id: 'feature-bomber:formula',
      sourceFeatUuid: 'feature-bomber',
      sourceFeatName: 'Bomber',
      kind: 'formula',
      count: 2,
      confidence: 'inferred',
      filters: {
        maxLevel: 1,
        rarity: ['common'],
        traits: ['alchemical', 'bomb'],
      },
    });

    expect(applyPresetSpy).toHaveBeenCalledWith(expect.objectContaining({
      selectedRarities: ['common'],
    }));
    expect(applyPresetSpy.mock.calls[0][0]).not.toHaveProperty('lockedRarities');

    renderSpy.mockRestore();
    applyPresetSpy.mockRestore();
  });

  test('collects already taken formula grant selections through selected planner level', () => {
    const actor = createMockActor({ items: [] });
    actor.getFlag = jest.fn(() => null);
    actor.setFlag = jest.fn(async () => {});
    actor.update = jest.fn(async () => {});
    actor.unsetFlag = jest.fn(async () => {});
    const planner = new LevelPlanner(actor);
    planner.selectedLevel = 2;
    planner.plan = {
      classSlug: 'alchemist',
      levels: {
        1: {
          featGrants: [{
            requirementId: 'level-1-formulas',
            kind: 'formula',
            selections: [{ uuid: 'item-a', name: 'Acid Flask' }],
          }],
        },
        2: {
          featGrants: [
            {
              requirementId: 'level-2-formulas',
              kind: 'formula',
              selections: [{ uuid: 'item-b', name: 'Alchemist Fire' }],
            },
            {
              requirementId: 'level-2-items',
              kind: 'item',
              selections: [{ uuid: 'item-c', name: 'Backpack' }],
            },
          ],
        },
        3: {
          featGrants: [{
            requirementId: 'future-formulas',
            kind: 'formula',
            selections: [{ uuid: 'item-d', name: 'Bottled Lightning' }],
          }],
        },
      },
    };

    expect(planner._getTakenFormulaGrantSelections()).toEqual([
      { uuid: 'item-a', name: 'Acid Flask' },
      { uuid: 'item-b', name: 'Alchemist Fire' },
    ]);
  });

  test('includes actor known formulas as already taken in planner formula grant picker', () => {
    const actor = createMockActor({
      items: [],
      system: {
        crafting: {
          formulas: [
            { uuid: 'item-known', name: 'Wizard Formula' },
          ],
        },
      },
    });
    actor.getFlag = jest.fn(() => null);
    actor.setFlag = jest.fn(async () => {});
    actor.update = jest.fn(async () => {});
    actor.unsetFlag = jest.fn(async () => {});
    const planner = new LevelPlanner(actor);
    planner.selectedLevel = 2;
    planner.plan = {
      classSlug: 'alchemist',
      levels: {
        2: {
          featGrants: [{
            requirementId: 'level-2-formulas',
            kind: 'formula',
            selections: [{ uuid: 'item-planned', name: 'Planned Formula' }],
          }],
        },
      },
    };

    expect(planner._getTakenFormulaGrantSelections()).toEqual([
      { uuid: 'item-known', name: 'Wizard Formula' },
      { uuid: 'item-planned', name: 'Planned Formula' },
    ]);
  });

  test('wizard dedication exposes school choice and cantrip spell grant filters', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-wizard-dedication') {
        return {
          uuid,
          name: 'Wizard Dedication',
          slug: 'wizard-dedication',
          system: {
            description: {
              value: '<p>You gain a spellbook with four common arcane cantrips of your choice. Select a school.</p>',
            },
            rules: [],
            traits: { value: ['archetype', 'dedication', 'multiclass', 'wizard'] },
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    const planner = {
      actor,
      selectedLevel: 2,
      plan: {
        classSlug: 'wizard',
        levels: {
          2: {
            classFeats: [{ uuid: 'feat-wizard-dedication', name: 'Wizard Dedication', slug: 'wizard-dedication' }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-classFeatures': [
          {
            uuid: 'school-battle',
            name: 'School of Battle Magic',
            img: 'school.webp',
            otherTags: ['wizard-arcane-school'],
            rarity: 'common',
          },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, WIZARD, {});

    expect(context.classFeatChoiceSets).toEqual(expect.arrayContaining([
      expect.objectContaining({
        syntheticType: 'dedication-subclass-choice',
        prompt: 'Select a School.',
        options: [expect.objectContaining({ value: 'school-battle', label: 'School of Battle Magic' })],
      }),
    ]));
    expect(context.classFeat.grantRequirements).toEqual([
      expect.objectContaining({
        kind: 'spell',
        count: 4,
        filters: expect.objectContaining({ rank: 0, tradition: 'arcane' }),
      }),
    ]);
  });

  test('does not duplicate spellbook cantrip expansion picks as feat grant choices', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-cantrip-expansion') {
        return {
          uuid,
          name: 'Cantrip Expansion',
          slug: 'cantrip-expansion',
          system: {
            description: {
              value: '<p>You add two common arcane cantrips of your choice to your spellbook.</p>',
            },
            rules: [],
            traits: { value: [] },
          },
        };
      }
      return null;
    });

    const actor = createMockActor({ items: [] });
    const planner = {
      actor,
      selectedLevel: 2,
      plan: {
        classSlug: 'wizard',
        levels: {
          2: {
            classFeats: [{ uuid: 'feat-cantrip-expansion', name: 'Cantrip Expansion', slug: 'cantrip-expansion' }],
            featGrants: [],
            spells: [
              { uuid: 'spell-acid-splash', name: 'Acid Splash', rank: 0, isCantrip: true },
              { uuid: 'spell-allegro', name: 'Allegro', rank: 0, isCantrip: true },
            ],
          },
        },
      },
      _compendiumCache: {},
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, WIZARD, {});

    expect(context.classFeat.grantRequirements).toEqual([]);
  });

  test.each([
    ['technomancer', 0],
    ['sorcerer', 1],
  ])('keeps SF2e repertoire-worded Cantrip Expansion choices only when %s has no spellbook section', async (classSlug, expectedCount) => {
    global.fromUuid = jest.fn(async (uuid) => (uuid === 'feat-cantrip-expansion'
      ? {
          uuid,
          name: 'Cantrip Expansion',
          slug: 'cantrip-expansion',
          system: {
            description: { value: '<p>Study broadens your range of simple spells. Add two additional cantrips from your spell list to your repertoire.</p>' },
            rules: [],
            traits: { value: [] },
          },
        }
      : null));

    const planner = {
      actor: createMockActor({ items: [] }),
      selectedLevel: 2,
      plan: {
        classSlug,
        levels: {
          2: {
            classFeats: [{ uuid: 'feat-cantrip-expansion', name: 'Cantrip Expansion', slug: 'cantrip-expansion' }],
            featGrants: [],
            spells: [],
          },
        },
      },
      _compendiumCache: {},
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, ClassRegistry.get(classSlug), {});

    expect(context.classFeat.grantRequirements).toHaveLength(expectedCount);
  });

  test('Marshal Dedication selected skill upgrades to expert when already trained', async () => {
    global.CONFIG = {
      ...(global.CONFIG ?? {}),
      PF2E: {
        ...(global.CONFIG?.PF2E ?? {}),
        skills: {
          diplomacy: 'Diplomacy',
          intimidation: 'Intimidation',
        },
      },
    };
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-marshal-dedication') {
        return {
          uuid,
          name: 'Marshal Dedication',
          slug: 'marshal-dedication',
          system: {
            description: {
              value: '<p>You become trained in your choice of Diplomacy or Intimidation; if you were already trained in the skill you chose, you become an expert in it instead.</p>',
            },
            rules: [{
              key: 'ChoiceSet',
              flag: 'skill',
              prompt: 'Select a skill.',
              choices: [
                { value: 'diplomacy', label: 'Diplomacy' },
                { value: 'intimidation', label: 'Intimidation' },
              ],
            }],
            traits: { value: ['archetype', 'dedication', 'marshal'] },
          },
        };
      }
      return null;
    });

    const planner = {
      actor: createMockActor({
        items: [],
        system: {
          details: { level: { value: 1 } },
          skills: {
            diplomacy: { rank: 1 },
            intimidation: { rank: 0 },
          },
        },
      }),
      selectedLevel: 2,
      plan: {
        classSlug: 'fighter',
        levels: {
          2: {
            archetypeFeats: [{
              uuid: 'feat-marshal-dedication',
              name: 'Marshal Dedication',
              slug: 'marshal-dedication',
              choices: { skill: 'diplomacy' },
            }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {},
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});

    expect(context.archetypeFeatChoiceSets[0].options).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'diplomacy', disabled: false }),
    ]));
    expect(planner.plan.levels[2].archetypeFeats[0].dynamicSkillRules).toEqual([
      expect.objectContaining({
        skill: 'diplomacy',
        value: 1,
        valueIfAlreadyTrained: 2,
        source: 'choice:skill',
      }),
    ]);
  });

  test('adds an alchemist class feat picker for Advanced Concoction', async () => {
    global.fromUuid = jest.fn(async (uuid) => {
      if (uuid === 'feat-advanced-concoction') {
        return {
          uuid,
          name: 'Advanced Concoction',
          slug: 'advanced-concoction',
          system: {
            slug: 'advanced-concoction',
            traits: { value: ['alchemist', 'archetype'] },
            rules: [{ key: 'GrantItem', uuid: 'Compendium.pf2e.feats-srd.Item.opaque' }],
          },
        };
      }
      return null;
    });

    const planner = {
      actor: createMockActor({ items: [] }),
      selectedLevel: 8,
      plan: {
        classSlug: 'fighter',
        levels: {
          8: {
            archetypeFeats: [{
              uuid: 'feat-advanced-concoction',
              name: 'Advanced Concoction',
              slug: 'advanced-concoction',
              traits: ['alchemist', 'archetype'],
              choices: {},
            }],
            featGrants: [],
          },
        },
      },
      _compendiumCache: {
        'category-feats': [
          { uuid: 'Compendium.pf2e.feats-srd.Item.alchemical-familiar', name: 'Alchemical Familiar', type: 'feat', category: 'class', level: 1, rarity: 'common', traits: ['alchemist'], slug: 'alchemical-familiar' },
          { uuid: 'Compendium.pf2e.feats-srd.Item.efficient-alchemy', name: 'Efficient Alchemy', type: 'feat', category: 'class', level: 4, rarity: 'common', traits: ['alchemist'], slug: 'efficient-alchemy' },
          { uuid: 'Compendium.pf2e.feats-srd.Item.healing-bomb', name: 'Healing Bomb', type: 'feat', category: 'class', level: 8, rarity: 'common', traits: ['alchemist'], slug: 'healing-bomb' },
        ],
      },
      _buildAttributeContext: jest.fn(() => ({})),
      _buildIntelligenceBenefitContext: jest.fn(() => ({})),
      _buildIntBonusSkillContext: jest.fn(() => []),
      _buildIntBonusLanguageContext: jest.fn(() => []),
      _buildSkillContext: jest.fn(() => []),
      _buildSpellContext: jest.fn(async () => ({ showSpells: false })),
      _isCustomPlanOpen: jest.fn(() => false),
    };

    const context = await buildLevelContext(planner, FIGHTER, {});
    const choiceSet = context.archetypeFeatChoiceSets.find((entry) => entry.flag === 'levelerAdvancedClassFeat');

    expect(choiceSet).toEqual(expect.objectContaining({
      syntheticType: 'advanced-multiclass-class-feat',
      choiceType: 'item',
    }));
    expect(choiceSet.options.map((option) => option.slug)).toEqual(['alchemical-familiar', 'efficient-alchemy']);
  });
});
