import { buildLevelContext } from '../../../scripts/ui/level-planner/level-context.js';
import { extractFeatSkillRules } from '../../../scripts/ui/level-planner/index.js';
import { ClassRegistry } from '../../../scripts/classes/registry.js';
import { ensureClassRegistry } from '../../../scripts/classes/ensure.js';
import { createPlan } from '../../../scripts/plan/plan-model.js';
import { computeBuildState } from '../../../scripts/plan/build-state.js';
import { applySkillIncreases } from '../../../scripts/apply/apply-skills.js';

jest.mock('../../../scripts/plan/plan-store.js', () => ({
  getPlan: jest.fn(() => null),
  savePlan: jest.fn(),
  clearPlan: jest.fn(),
  exportPlan: jest.fn(),
  importPlan: jest.fn(),
}));

const rank = (skill, value, predicate) => ({
  key: 'ActiveEffectLike', mode: 'upgrade', path: `system.skills.${skill}.rank`, value, ...(predicate ? { predicate } : {}),
});
const upgrade = (option, skill) => [
  rank(skill, 1, [`${option}:${skill}-trained`]),
  rank(skill, 2, [`${option}:${skill}-expert`]),
];
const option = (skill, step, predicate) => ({ label: skill, value: `${skill}-${step}`, predicate });
const trainOrExpert = (skill) => [option(skill, 'trained', [`skill:${skill}:rank:0`]), option(skill, 'expert', [`skill:${skill}:rank:1`])];

const FEATS = {
  'marshal-dedication': {
    description: 'Choose Diplomacy or Intimidation. You become trained in that skill or become an expert if you were already trained in it.',
    rules: [
      {
        key: 'ChoiceSet',
        rollOption: 'marshal-skill',
        prompt: 'Skill',
        predicate: [{ or: [{ lte: ['skill:intimidation:rank', 1] }, { lte: ['skill:diplomacy:rank', 1] }] }],
        choices: [...trainOrExpert('diplomacy'), ...trainOrExpert('intimidation')],
      },
      ...upgrade('marshal-skill', 'diplomacy'),
      ...upgrade('marshal-skill', 'intimidation'),
    ],
  },
  'guerrilla-dedication': {
    description: 'You become trained in your choice of Deception or Thievery; if you are already trained in both, you become an expert in one instead.',
    rules: [
      {
        key: 'ChoiceSet',
        flag: 'skill',
        rollOption: 'guerrilla-dedication-skill',
        prompt: 'Skill',
        choices: [
          option('deception', 'trained', ['skill:deception:rank:0']),
          option('thievery', 'trained', ['skill:thievery:rank:0']),
          option('deception', 'expert', ['skill:deception:rank:1', { gte: ['skill:thievery:rank', 1] }]),
          option('thievery', 'expert', [{ gte: ['skill:deception:rank', 1] }, 'skill:thievery:rank:1']),
        ],
      },
      ...upgrade('guerrilla-dedication-skill', 'deception'),
      ...upgrade('guerrilla-dedication-skill', 'thievery'),
    ],
  },
  'hold-mark': {
    description: 'You are trained in the listed skill.',
    rules: [
      { key: 'ChoiceSet', flag: 'holdMark', rollOption: 'hold-mark', prompt: 'Mark', choices: [{ label: 'Burning Sun', value: 'burning-sun' }, { label: 'Empty Hand', value: 'empty-hand' }] },
      rank('diplomacy', 1, ['hold-mark:burning-sun']),
      rank('intimidation', 1, ['hold-mark:empty-hand']),
    ],
  },
  'automaton-lore': {
    description: 'You gain the trained proficiency rank in Arcana and Crafting.',
    rules: [
      rank('arcana', 1),
      rank('crafting', 1),
      rank('arcana', 2, ['enhancement:automaton-lore:arc-expert']),
      rank('arcana', 3, ['enhancement:automaton-lore:arc-master']),
      rank('crafting', 2, ['enhancement:automaton-lore:cra-expert']),
      rank('crafting', 3, ['enhancement:automaton-lore:cra-master']),
    ],
  },
  'shieldmarshal-dedication': {
    description: 'You become trained in Society; if you were already trained, you become an expert in Society instead.',
    rules: [rank('society', 2, ['skill:society:rank:1']), rank('society', 1)],
  },
  'bounty-hunter-dedication': {
    description: 'You gain the Hunt Prey action.',
    rules: [rank('survival', 2, [{ gt: ['grants-hunt-prey', 1] }])],
  },
  multilingual: {
    description: 'You learn two new languages, chosen from common languages, uncommon languages, and any others you have access to.',
    rules: [],
  },
  'summoner-dedication': {
    description: 'You gain an eidolon. Choose an eidolon type.',
    rules: [{ key: 'GrantItem', uuid: 'Compendium.pf2e.classfeatures.Item.eidolon' }],
  },
  eidolon: {
    description: 'Choose a type of eidolon you have access to.',
    rules: [{ key: 'ChoiceSet', flag: 'eidolon', choices: { filter: ['item:tag:summoner-eidolon'], itemType: 'feat' } }],
  },
  'order-explorer': {
    description: 'Choose an order other than your own. Special You can take this feat multiple times.',
    rules: [{ key: 'ChoiceSet', flag: 'order', prompt: 'Order', choices: { filter: ['item:tag:druid-order'] } }],
  },
};

const featDoc = (slug) => ({
  uuid: `Compendium.pf2e.feats-srd.Item.${slug}`,
  name: slug,
  slug,
  system: { slug, traits: { value: [] }, description: { value: `<p>${FEATS[slug].description}</p>` }, rules: FEATS[slug].rules },
});

// Follows the semantics of PF2e's Predicate for the statements used above.
class SystemPredicate {
  static test(predicate, options) {
    const number = (operand) => (typeof operand === 'number'
      ? operand
      : Number([...options].find((entry) => entry.startsWith(`${operand}:`))?.slice(operand.length + 1)));
    const check = (statement) => {
      if (typeof statement === 'string') return options.has(statement);
      if (statement.or) return statement.or.some(check);
      if (statement.not) return !check(statement.not);
      if (statement.gte) return number(statement.gte[0]) >= number(statement.gte[1]);
      if (statement.gt) return number(statement.gt[0]) > number(statement.gt[1]);
      if (statement.lte) return number(statement.lte[0]) <= number(statement.lte[1]);
      throw new Error(`unsupported ${JSON.stringify(statement)}`);
    };
    return (predicate ?? []).every(check);
  }
}

const SKILLS = ['arcana', 'crafting', 'deception', 'diplomacy', 'intimidation', 'society', 'survival', 'thievery'];
const buildActor = (ranks = {}, items = []) => {
  const actor = createMockActor({ items });
  actor.items = items;
  actor.system.skills = Object.fromEntries(SKILLS.map((skill) => [skill, { rank: ranks[skill] ?? 0 }]));
  return actor;
};

const planFeat = async (classSlug, slug, choices = {}, level = 2) => {
  const plan = createPlan(classSlug);
  const doc = featDoc(slug);
  plan.levels[level].customFeats = [{ uuid: doc.uuid, name: slug, slug, choices, skillRules: await extractFeatSkillRules(doc) }];
  return plan;
};

const buildPlanner = (plan, actor, cache = {}, level = 2) => ({
  actor,
  plan,
  selectedLevel: level,
  _compendiumCache: cache,
  _buildAttributeContext: () => ({}),
  _buildIntelligenceBenefitContext: () => ({}),
  _buildIntBonusSkillContext: () => [],
  _buildIntBonusLanguageContext: () => [],
  _buildSkillContext: () => [],
  _buildSpellContext: async () => ({ showSpells: false }),
  _isCustomPlanOpen: () => false,
});

const choiceSetsFor = async (plan, actor, cache, level = 2) => {
  const context = await buildLevelContext(buildPlanner(plan, actor, cache, level), ClassRegistry.get(plan.classSlug), {});
  return context.customFeats[0].choiceSets;
};
const offered = (choiceSet) => choiceSet.options.filter((entry) => !entry.disabled).map((entry) => entry.value);

describe('issue #140: feat choices in the planner', () => {
  const originals = {};

  beforeAll(() => {
    ClassRegistry.clear();
    ensureClassRegistry();
  });

  beforeEach(() => {
    Object.assign(originals, { config: global.CONFIG, pf2e: global.game.pf2e, fromUuid: global.fromUuid });
    global.CONFIG = {
      ...global.CONFIG,
      PF2E: {
        ...global.CONFIG?.PF2E,
        skills: Object.fromEntries(SKILLS.map((skill) => [skill, skill])),
        languages: { draconic: 'Draconic', elven: 'Elven', gnomish: 'Gnomish', orcish: 'Orcish' },
      },
    };
    global.game.pf2e = { ...global.game.pf2e, Predicate: SystemPredicate };
    global.fromUuid = jest.fn(async (uuid) => {
      const slug = uuid.split('.').at(-1);
      return FEATS[slug] ? featDoc(slug) : null;
    });
  });

  afterEach(() => {
    global.CONFIG = originals.config;
    global.game.pf2e = originals.pf2e;
    global.fromUuid = originals.fromUuid;
  });

  describe('applying leaves conditional skill ranks to the feat itself', () => {
    test.each([
      ['marshal-dedication', { 'marshal-skill': 'diplomacy-expert' }, { diplomacy: 1, intimidation: 1 }],
      ['guerrilla-dedication', { skill: 'deception-trained' }, {}],
      ['hold-mark', { holdMark: 'burning-sun' }, {}],
      ['automaton-lore', {}, {}],
      ['shieldmarshal-dedication', {}, {}],
      ['bounty-hunter-dedication', {}, { survival: 1 }],
    ])('%s', async (slug, choices, ranks) => {
      const actor = buildActor(ranks);
      actor.update = jest.fn(async () => {});
      const plan = await planFeat('fighter', slug, choices);
      const writes = async (level) => {
        actor.update.mockClear();
        await applySkillIncreases(actor, plan, level);
        return actor.update.mock.calls.flatMap(([update]) => Object.keys(update));
      };

      expect(await writes(2)).toEqual([]);
      expect(await writes(5)).toEqual([]);
    });
  });

  describe('the plan counts only the chosen skill', () => {
    test.each([
      ['marshal-dedication', { 'marshal-skill': 'diplomacy-expert' }, { diplomacy: 1, intimidation: 1 }, { diplomacy: 2, intimidation: 1 }],
      ['marshal-dedication', {}, { diplomacy: 1, intimidation: 1 }, { diplomacy: 1, intimidation: 1 }],
      ['guerrilla-dedication', { skill: 'thievery-trained' }, {}, { deception: 0, thievery: 1 }],
      ['hold-mark', { holdMark: 'burning-sun' }, {}, { diplomacy: 1, intimidation: 0 }],
      ['shieldmarshal-dedication', {}, {}, { society: 1 }],
      ['shieldmarshal-dedication', {}, { society: 1 }, { society: 2 }],
      ['bounty-hunter-dedication', {}, { survival: 1 }, { survival: 1 }],
    ])('%s with %j from %j', async (slug, choices, ranks, expected) => {
      const state = computeBuildState(buildActor(ranks), await planFeat('fighter', slug, choices), 2);

      expect(state.skills).toEqual(expect.objectContaining(expected));
    });
  });

  describe('the planner offers the skill choice', () => {
    test.each([
      ['marshal-dedication', { diplomacy: 1, intimidation: 1 }, ['diplomacy-expert', 'intimidation-expert']],
      ['marshal-dedication', { diplomacy: 1 }, ['diplomacy-expert', 'intimidation-trained']],
      ['marshal-dedication', { diplomacy: 2, intimidation: 1 }, ['intimidation-expert']],
      ['guerrilla-dedication', { deception: 1 }, ['thievery-trained']],
      ['guerrilla-dedication', { deception: 1, thievery: 1 }, ['deception-expert', 'thievery-expert']],
    ])('%s from %j', async (slug, ranks, values) => {
      const [choiceSet] = await choiceSetsFor(await planFeat('fighter', slug), buildActor(ranks));

      expect(offered(choiceSet)).toEqual(values);
    });

    test('a choice already made keeps the other skill on offer', async () => {
      const plan = await planFeat('fighter', 'marshal-dedication', { 'marshal-skill': 'diplomacy-expert' });
      const [choiceSet] = await choiceSetsFor(plan, buildActor({ diplomacy: 1, intimidation: 1 }));

      expect(offered(choiceSet)).toEqual(['diplomacy-expert', 'intimidation-expert']);
    });

    test('no choice when both skills are past expert', async () => {
      expect(await choiceSetsFor(await planFeat('fighter', 'marshal-dedication'), buildActor({ diplomacy: 2, intimidation: 2 }))).toEqual([]);
    });
  });

  describe('Multilingual', () => {
    test.each([[0, 2], [2, 2], [3, 3], [4, 4]])('Society rank %i gives %i languages', async (society, count) => {
      const choiceSets = await choiceSetsFor(await planFeat('wizard', 'multilingual'), buildActor({ society }));

      expect(choiceSets.map((entry) => entry.choiceType)).toEqual(Array(count).fill('language'));
      expect(new Set(choiceSets.map((entry) => entry.flag)).size).toBe(count);
      expect(choiceSets[0].flag).toBe('levelerMultilingualLanguage');
    });

    test('a language cannot be picked twice', async () => {
      const plan = await planFeat('wizard', 'multilingual', { levelerMultilingualLanguage: 'elven' });
      const [first, second] = await choiceSetsFor(plan, buildActor());

      expect(first.options.map((entry) => entry.value)).toContain('elven');
      expect(second.options.map((entry) => entry.value)).not.toContain('elven');
    });
  });

  test('issue #138: Summoner Dedication asks for its eidolon once', async () => {
    const eidolon = { uuid: 'Compendium.pf2e.classfeatures.Item.fey-eidolon', slug: 'fey-eidolon', name: 'Fey Eidolon', type: 'feat', category: 'classfeature', otherTags: ['summoner-eidolon'], traits: [], rarity: 'common' };
    const plan = await planFeat('fighter', 'summoner-dedication');
    const planner = buildPlanner(plan, buildActor(), { 'pf2e.classfeatures': [eidolon], 'pf2e.feats-srd': [] });
    const context = await buildLevelContext(planner, ClassRegistry.get('fighter'), {});

    expect(context.customFeats[0].feat.grantChoiceSets).toEqual([expect.objectContaining({ flag: 'eidolon' })]);
    expect(context.customFeats[0].choiceSets).toEqual([]);
  });

  describe('Order Explorer', () => {
    const order = (slug) => ({ uuid: `Compendium.pf2e.classfeatures.Item.${slug}`, slug, name: slug, type: 'feat', category: 'classfeature', otherTags: ['druid-order'], traits: [], rarity: 'common' });
    const cache = () => ({
      'pf2e.classfeatures': ['animal-order', 'leaf-order', 'storm-order'].map(order),
      'pf2e.feats-srd': [],
    });
    const ownOrder = { id: 'own', type: 'feat', slug: 'animal-order', name: 'animal-order', sourceId: order('animal-order').uuid, system: { slug: 'animal-order', traits: { otherTags: ['druid-order'] }, rules: [] } };

    test('leaves out the order the druid already has', async () => {
      const plan = await planFeat('druid', 'order-explorer');
      const [choiceSet] = await choiceSetsFor(plan, buildActor({}, [ownOrder]), cache());

      expect(offered(choiceSet)).toEqual(['leaf-order', 'storm-order'].map((slug) => order(slug).uuid));
    });

    test('leaves out an order planned at another level and drops an own order saved earlier', async () => {
      const plan = await planFeat('druid', 'order-explorer', { order: order('animal-order').uuid }, 4);
      plan.levels[2].classFeats = [{ uuid: featDoc('order-explorer').uuid, slug: 'order-explorer', name: 'order-explorer', choices: { order: order('leaf-order').uuid } }];
      const [choiceSet] = await choiceSetsFor(plan, buildActor({}, [ownOrder]), cache(), 4);

      expect(offered(choiceSet)).toEqual([order('storm-order').uuid]);
      expect(plan.levels[4].customFeats[0].choices).toEqual({});
    });
  });
});
