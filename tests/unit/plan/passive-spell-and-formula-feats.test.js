import { buildFeatGrantRequirements } from '../../../scripts/plan/feat-grants.js';
import { getSpellbookBonusCantripSelectionCount } from '../../../scripts/plan/spellbook-feats.js';
import { createPlan } from '../../../scripts/plan/plan-model.js';
import { applyFeatGrants } from '../../../scripts/apply/apply-feat-grants.js';
import { applySpells } from '../../../scripts/apply/apply-spells.js';
import { buildSignatureSpellRows } from '../../../scripts/ui/level-planner/spells.js';
import { ClassRegistry } from '../../../scripts/classes/registry.js';
import { ensureClassRegistry } from '../../../scripts/classes/ensure.js';

const CANTRIP_EXPANSION = 'Compendium.pf2e.feats-srd.Item.cantrip-expansion';
const TEXTS = {
  'cantrip-expansion': '<p><strong>Cleric</strong> You study a wider range of simple spells.</p><hr /><p><strong>Prepared</strong> You can prepare two additional cantrips each day.</p><p><strong>Spontaneous</strong> Add two additional cantrips from your spell list to your repertoire.</p>',
  'efficient-alchemy': "<p>Thanks to the time you've spent studying and experimenting, you know how to scale your formulas into larger batches that don't require any additional attention. When spending downtime to Craft alchemical items, you can produce twice as many items in a batch (typically eight items).</p>",
  'alter-admixture': '<p>You can spend 10 minutes to change one alchemical item into two others. You must know the formula for the new item, and the new item must be of the same or lower item level than the original item.</p>',
  'improvise-tool': '<p>If you have the raw materials available, you can Craft a basic Caltrop set, Candle or Torch as if you had their formulas.</p>',
  'herbal-forager': '<p>Each day as part of your daily preparations, you can harvest ingredients from your surroundings to craft one temporary alchemical item you know the formula for.</p>',
  'snare-genius-gremlin': '<p>Each day during your daily preparations, you can prepare three snares from formulas you know for quick deployment.</p>',
  'reverse-engineer': '<p>You are incredibly skilled at reverse engineering items to learn their formulas or disassembling them just to disable them. If you get a critical success, you can reassemble the original item with one of the critical success crafting benefits.</p>',
  'reverse-engineering': '<p>You are able to reverse engineer items into formulas more effectively than most. You gain a +2 circumstance bonus to Crafting checks to reverse engineer a formula from an item, after spending 1 day of work instead of 2.</p>',
  'perfect-mutagen': '<p>You have enhanced the formulas for your mutagens, aligning them perfectly to your physiology.</p>',
  'magical-crafting': '<p>You can Craft magic items. When you select this feat, you gain formulas for four common magic items of 2nd level or lower.</p>',
};
const uuidOf = (slug) => `Compendium.pf2e.feats-srd.Item.${slug}`;

const entry = (id, name, tradition, prepared, cantrips = 5) => ({
  id, type: 'spellcastingEntry', name, system: { tradition: { value: tradition }, prepared: { value: prepared }, ability: { value: 'wis' }, slots: { slot0: { max: cantrips, value: cantrips } } },
});
const font = entry('font', 'Divine Font (Healing)', 'divine', 'prepared', 0);
const ownedFeat = { id: 'feat', type: 'feat', slug: 'cantrip-expansion', name: 'Cantrip Expansion', system: { location: 'class-2', traits: { value: ['cleric', 'wizard', 'witch', 'magus'] } } };

const buildActor = (classSlug, items) => ({
  class: { slug: classSlug },
  system: {},
  items: [...items],
  update: jest.fn(async () => {}),
  createEmbeddedDocuments: jest.fn(async (_type, docs) => docs.map((doc, index) => ({ id: `new-${index}`, ...doc }))),
  updateEmbeddedDocuments: jest.fn(async () => []),
});
const planWith = (classSlug, slug, featGrants = []) => {
  const plan = createPlan(classSlug);
  plan.levels[2].classFeats = [{ uuid: uuidOf(slug), slug, name: slug }];
  plan.levels[2].featGrants = featGrants;
  return plan;
};
const cantripGrant = { requirementId: `${CANTRIP_EXPANSION}:spell`, sourceFeatUuid: CANTRIP_EXPANSION, sourceFeatName: 'Cantrip Expansion', kind: 'spell', selections: [{ uuid: 'spell-shield', name: 'Shield', rank: 1, traits: ['cantrip'] }] };
const requirementsFor = (classSlug, slug, actor) => {
  const plan = planWith(classSlug, slug);
  return buildFeatGrantRequirements({ actor, plan, level: 2, feats: plan.levels[2].classFeats });
};
const slotUpdates = (actor) => Object.assign({}, ...actor.updateEmbeddedDocuments.mock.calls.flatMap(([, updates]) => updates).filter((update) => update._id === 'main'));

describe('issue #140: Cantrip Expansion, signature spells and formula mentions', () => {
  const originalFromUuid = global.fromUuid;

  beforeAll(() => {
    ClassRegistry.clear();
    ensureClassRegistry();
  });

  beforeEach(() => {
    global.fromUuid = jest.fn(async (uuid) => {
      const slug = uuid.split('.').at(-1);
      if (TEXTS[slug]) return { uuid, name: slug, slug, type: 'feat', system: { slug, description: { value: TEXTS[slug] }, rules: [], traits: { value: [] } } };
      if (!uuid.startsWith('spell-') && !uuid.startsWith('item-')) return null;
      const data = { name: uuid, type: 'spell', system: { level: { value: 1 }, traits: { value: ['cantrip'], traditions: ['divine'] } } };
      return { uuid, ...data, toObject: () => JSON.parse(JSON.stringify(data)) };
    });
  });

  afterEach(() => {
    global.fromUuid = originalFromUuid;
  });

  describe('Cantrip Expansion', () => {
    test.each(['cleric', 'wizard', 'witch', 'magus'])('a %s has nothing to pick', async (classSlug) => {
      const actor = buildActor(classSlug, [entry('main', `${classSlug} Spells`, 'arcane', 'prepared')]);

      expect(await requirementsFor(classSlug, 'cantrip-expansion', actor)).toEqual([]);
      expect(getSpellbookBonusCantripSelectionCount(planWith(classSlug, 'cantrip-expansion'), 2)).toBe(0);
    });

    test.each([['bard', 'occult'], ['oracle', 'divine'], ['psychic', 'occult'], ['sorcerer', 'primal']])('a %s picks two from the %s list', async (classSlug, tradition) => {
      const actor = buildActor(classSlug, [entry('main', `${classSlug} Spells`, tradition, 'spontaneous')]);

      expect(await requirementsFor(classSlug, 'cantrip-expansion', actor)).toEqual([
        expect.objectContaining({ kind: 'spell', count: 2, filters: expect.objectContaining({ rank: 0, tradition }) }),
      ]);
    });

    test('the dual class that can take the feat decides', async () => {
      const plan = { ...planWith('fighter', 'cantrip-expansion'), dualClassSlug: 'bard' };
      const actor = buildActor('fighter', [entry('main', 'Bard Spells', 'occult', 'spontaneous')]);
      const [requirement] = await buildFeatGrantRequirements({ actor, plan, level: 2, feats: plan.levels[2].classFeats });

      expect(requirement.filters.tradition).toBe('occult');
    });

    test('picked cantrips go to the class entry, not to the first one on the sheet', async () => {
      const actor = buildActor('bard', [entry('other', 'Scroll Tricks', 'occult', 'prepared'), entry('main', 'Bard Spells', 'occult', 'spontaneous')]);
      await applyFeatGrants(actor, planWith('bard', 'cantrip-expansion', [cantripGrant]), 2);

      const [[, [spell]]] = actor.createEmbeddedDocuments.mock.calls;
      expect(spell.system.location.value).toBe('main');
    });

    test('a spell grant never lands in the divine font', async () => {
      const actor = buildActor('cleric', [font, entry('main', 'Divine Prepared Spells', 'divine', 'prepared')]);
      const grant = { requirementId: 'custom', kind: 'spell', selections: cantripGrant.selections };
      await applyFeatGrants(actor, planWith('cleric', 'magical-crafting', [grant]), 2);

      const [[, [spell]]] = actor.createEmbeddedDocuments.mock.calls;
      expect(spell.system.location.value).toBe('main');
    });

    test('cantrips a cleric picked in an older plan are not added', async () => {
      const actor = buildActor('cleric', [font, entry('main', 'Cleric Spells', 'divine', 'prepared')]);
      await applyFeatGrants(actor, planWith('cleric', 'cantrip-expansion', [cantripGrant]), 2);

      expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
    });

    test.each([['cleric', 'divine'], ['wizard', 'arcane'], ['witch', 'arcane'], ['magus', 'arcane']])('a %s prepares two more cantrips', async (classSlug, tradition) => {
      const actor = buildActor(classSlug, [ownedFeat, entry('main', `${classSlug} Spells`, tradition, 'prepared')]);
      await applySpells(actor, createPlan(classSlug), 2);

      expect(slotUpdates(actor)['system.slots.slot0.max']).toBe(7);
    });

    test('flexible preparation gets the two extra on top of its own count', async () => {
      const main = entry('main', 'Wizard Spells', 'arcane', 'prepared', 4);
      main.system.prepared.flexible = true;
      const actor = buildActor('wizard', [ownedFeat, main]);
      await applySpells(actor, createPlan('wizard'), 2);

      expect(slotUpdates(actor)['system.slots.slot0.max']).toBe(6);
    });

    test('a higher count set by hand stays, and nothing changes without the feat', async () => {
      const withFeat = buildActor('cleric', [ownedFeat, entry('main', 'Cleric Spells', 'divine', 'prepared', 9)]);
      const without = buildActor('cleric', [entry('main', 'Cleric Spells', 'divine', 'prepared')]);
      await applySpells(withFeat, createPlan('cleric'), 3);
      await applySpells(without, createPlan('cleric'), 3);

      expect(slotUpdates(withFeat)).not.toHaveProperty(['system.slots.slot0.max']);
      expect(slotUpdates(without)).not.toHaveProperty(['system.slots.slot0.max']);
    });
  });

  describe('signature spells', () => {
    const spell = (id, traits) => ({ id, type: 'spell', name: id, sourceId: id, system: { level: { value: 1 }, traits: { value: traits }, location: { value: 'main' } } });
    const items = () => [entry('main', 'Bard Spells', 'occult', 'spontaneous'), spell('shield', ['cantrip']), spell('fear', [])];
    const saved = (id) => ({ uuid: id, actorItemId: id, name: id, rank: 1, entryType: 'primary' });

    test('cantrips are not offered, and one saved earlier no longer fills the rank', () => {
      const planner = { actor: buildActor('bard', items()), plan: createPlan('bard') };
      planner.plan.levels[3].signatureSpells = [saved('shield')];
      const [row] = buildSignatureSpellRows(planner, ClassRegistry.get('bard'), 3, 'primary');

      expect(row.candidates.map((candidate) => candidate.uuid)).toEqual(['fear']);
      expect(row.selected).toBeNull();
    });

    test('applying an older plan does not mark a cantrip', async () => {
      const actor = buildActor('bard', items());
      const plan = createPlan('bard');
      plan.levels[3].signatureSpells = [saved('shield'), saved('fear')];
      await applySpells(actor, plan, 3);

      const marked = actor.updateEmbeddedDocuments.mock.calls.flatMap(([, updates]) => updates).filter((update) => update['system.location.signature']);
      expect(marked.map((update) => update._id)).toEqual(['fear']);
    });
  });

  describe('feats that only mention formulas', () => {
    const mentions = ['efficient-alchemy', 'alter-admixture', 'improvise-tool', 'herbal-forager', 'snare-genius-gremlin', 'reverse-engineer', 'reverse-engineering', 'perfect-mutagen'];

    test.each(mentions)('%s asks for none', async (slug) => {
      expect(await requirementsFor('alchemist', slug, buildActor('alchemist', []))).toEqual([]);
    });

    test('a feat that gives formulas still asks', async () => {
      expect(await requirementsFor('fighter', 'magical-crafting', buildActor('fighter', []))).toEqual([expect.objectContaining({ kind: 'formula', count: 4 })]);
    });

    test('formulas picked for such a feat in an older plan are not added, real ones are', async () => {
      const grantFor = (slug, item) => ({ requirementId: `${uuidOf(slug)}:formula`, sourceFeatUuid: uuidOf(slug), kind: 'formula', selections: [{ uuid: item, name: item }] });
      const plan = planWith('alchemist', 'efficient-alchemy', [grantFor('efficient-alchemy', 'item-bands'), grantFor('magical-crafting', 'item-wand')]);
      plan.levels[2].skillFeats = [{ uuid: uuidOf('magical-crafting'), slug: 'magical-crafting', name: 'Magical Crafting' }];
      const applied = await applyFeatGrants(buildActor('alchemist', []), plan, 2);

      expect(applied.formulas.map((formula) => formula.uuid)).toEqual(['item-wand']);
    });
  });
});
