import { applyFeatGrants } from '../../../scripts/apply/apply-feat-grants.js';
import { ClassRegistry } from '../../../scripts/classes/registry.js';
import { ensureClassRegistry } from '../../../scripts/classes/ensure.js';
import { createPlan } from '../../../scripts/plan/plan-model.js';

const TEXT = {
  'eldritch-archer': "If you don't already cast spells from spell slots, you learn to cast spontaneous spells and gain the Cast a Spell activity. You gain a spell repertoire with one cantrip of your choice, from a tradition of your choice. You're trained in spell attack modifier and spell DC. Your key spellcasting attribute for these spells is Charisma.",
  'cathartic-mage': "If you don't already cast spells from spell slots, you learn to cast spontaneous spells and gain the Cast a Spell activity. You gain a spell repertoire with one cantrip of your choice, from a spell list of your choice. Your key spellcasting ability for these spells is Charisma. If you can already cast spells from spell slots, you learn one additional cantrip from your spellcasting tradition. If you're a prepared caster, you can prepare this spell in addition to your usual cantrips per day.",
  'beast-gunner': "You learn to cast spontaneous spells and gain the Cast a Spell activity. You gain a spell repertoire with one cantrip of your choice, from either the arcane or primal spell list. Your key spellcasting ability for these spells is either Charisma or Intelligence, chosen when you take this feat. If you already cast arcane or primal spells from spell slots, you learn one additional cantrip from that tradition. If you're a prepared caster, you can prepare this spell in addition to your usual cantrips per day.",
  bloodrager: "You gain a spell repertoire with two cantrips of your choice, from either the arcane or divine spell list. You're trained in spell attack modifier and spell DC. Your key spellcasting attribute for these spells is Charisma. You become trained in Arcana if you chose arcane cantrips or Religion if you chose divine cantrips.",
  'rivethun-involutionist': "You cast spells and gain the Cast a Spell activity. You gain a spell repertoire with two common cantrips from the divine spell list or any other divine cantrips you've learned or discovered. Your key spellcasting attribute for Rivethun involutionist archetype spells is Wisdom.",
  'infernal-pactbreaker': 'You gain a contract folio with four common divine cantrips of your choice, which functions as a spellbook. You gain the Cast a Spell activity. You can prepare two cantrips each day from your folio. Your key spellcasting attribute for infernal pactbreaker spells is Intelligence, and they are divine infernal pactbreaker spells.',
};
TEXT['ghost-hunter'] = "Choose two cantrips from the occult spell list. You can cast these spells as innate occult spells. You gain access to the Cast a Spell activity if you didn't have it already. Your key spellcasting ability for these spells is Charisma.";
const title = (slug) => slug.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
const featDoc = (slug) => ({
  uuid: `Compendium.pf2e.feats-srd.Item.${slug}`, type: 'feat', name: `${title(slug)} Dedication`, slug: `${slug}-dedication`,
  system: { slug: `${slug}-dedication`, level: { value: 2 }, traits: { value: ['archetype', 'dedication'] }, description: { value: `<p>${TEXT[slug]}</p>` }, rules: [] },
});
const cantrip = (uuid, ...traditions) => {
  const data = { uuid, name: uuid, type: 'spell', system: { level: { value: 1 }, traits: { value: ['cantrip'], traditions } } };
  return { ...data, toObject: () => JSON.parse(JSON.stringify(data)) };
};
const CANTRIPS = [cantrip('needle', 'arcane', 'primal'), cantrip('lance', 'divine'), cantrip('daze', 'arcane', 'divine', 'occult')];

const buildActor = (items = [], abilities = {}) => {
  const actor = {
    items: [...items],
    system: { abilities },
    createEmbeddedDocuments: jest.fn(async (_type, docs) => {
      const created = docs.map((doc, index) => ({ id: `new-${actor.items.length + index}`, ...doc }));
      actor.items.push(...created);
      return created;
    }),
    updateEmbeddedDocuments: jest.fn(async () => []),
    update: jest.fn(async () => {}),
  };
  return actor;
};
const entry = (id, tradition, { slots = 1, flags = {}, name = 'Spells', prepared = 'prepared' } = {}) => ({
  id, type: 'spellcastingEntry', name, flags, system: { tradition: { value: tradition }, prepared: { value: prepared }, slots: { slot1: { max: slots } } },
});
const apply = async (actor, slug, picks, { classSlug = 'fighter', choices = {} } = {}) => {
  const doc = featDoc(slug);
  const plan = createPlan(classSlug);
  plan.levels[6].archetypeFeats = [{ uuid: doc.uuid, name: doc.name, slug: doc.slug, choices }];
  plan.levels[6].featGrants = [{ requirementId: `${doc.uuid}:spell`, sourceFeatUuid: doc.uuid, sourceFeatName: doc.name, kind: 'spell', selections: picks.map((uuid) => ({ uuid, name: uuid })) }];
  global.fromUuid = jest.fn(async (uuid) => [doc, ...CANTRIPS].find((item) => item.uuid === uuid) ?? null);
  return applyFeatGrants(actor, plan, 6);
};
const entriesOf = (actor) => actor.items.filter((item) => item.type === 'spellcastingEntry');
const locationOf = (actor, uuid) => actor.items.find((item) => item.uuid === uuid)?.system.location.value;

describe('issue #138: feats that teach spellcasting outside a class', () => {
  beforeAll(() => {
    ClassRegistry.clear();
    ensureClassRegistry();
  });

  test.each([
    ['eldritch-archer', ['needle'], {}, 'arcane', 'spontaneous', 'cha', 1],
    ['eldritch-archer', ['lance'], {}, 'divine', 'spontaneous', 'cha', 1],
    ['cathartic-mage', ['daze'], {}, 'arcane', 'spontaneous', 'cha', 1],
    ['beast-gunner', ['needle'], {}, 'arcane', 'spontaneous', 'int', 1],
    ['bloodrager', ['needle', 'daze'], {}, 'arcane', 'spontaneous', 'cha', 2],
    ['bloodrager', ['daze', 'lance'], { skill: 'religion' }, 'divine', 'spontaneous', 'cha', 2],
    ['rivethun-involutionist', ['daze', 'lance'], {}, 'divine', 'spontaneous', 'wis', 2],
    ['infernal-pactbreaker', ['daze', 'lance'], {}, 'divine', 'prepared', 'int', 2],
  ])('%s with %j gets its own entry', async (slug, picks, choices, tradition, prepared, ability, slots) => {
    const actor = buildActor([], { int: { mod: 3 }, cha: { mod: 1 } });
    const applied = await apply(actor, slug, picks, { choices });

    expect(applied.spells).toHaveLength(picks.length);
    expect(entriesOf(actor)).toEqual([expect.objectContaining({
      name: `${title(slug)} Dedication Spells`,
      system: expect.objectContaining({ tradition: { value: tradition }, prepared: { value: prepared }, ability: { value: ability }, slots: { slot0: { max: slots, value: slots } } }),
    })]);
    for (const uuid of picks) expect(locationOf(actor, uuid)).toBe(entriesOf(actor)[0].id);
  });

  test('innate cantrips get no prepared or spontaneous entry', async () => {
    const actor = buildActor();
    await apply(actor, 'ghost-hunter', ['daze']);

    expect(entriesOf(actor)).toEqual([]);
  });

  test('applying again reuses the entry', async () => {
    const actor = buildActor();
    await apply(actor, 'eldritch-archer', ['needle']);
    await apply(actor, 'eldritch-archer', ['needle', 'daze']);

    expect(entriesOf(actor)).toHaveLength(1);
    expect(locationOf(actor, 'daze')).toBe(entriesOf(actor)[0].id);
  });

  test('a caster adds the cantrip to the spells they already cast', async () => {
    const actor = buildActor([entry('wizard', 'arcane', { name: 'Wizard Spells' })]);
    await apply(actor, 'eldritch-archer', ['needle'], { classSlug: 'wizard' });

    expect(entriesOf(actor)).toHaveLength(1);
    expect(locationOf(actor, 'needle')).toBe('wizard');
  });

  test('cantrips or innate spells alone do not make a caster', async () => {
    const actor = buildActor([
      entry('bloodrager', 'arcane', { slots: 0, flags: { 'pf2e-leveler': { archetypeSpellcastingEntry: 'bloodrager' } }, prepared: 'spontaneous' }),
      entry('innate', 'primal', { slots: 0, prepared: 'innate' }),
    ]);
    await apply(actor, 'eldritch-archer', ['needle']);

    expect(entriesOf(actor)).toHaveLength(3);
    expect(locationOf(actor, 'needle')).toBe(entriesOf(actor)[2].id);
  });

  test('Beast Gunner only shares an arcane or primal list', async () => {
    const cleric = buildActor([entry('cleric', 'divine', { name: 'Cleric Spells' })]);
    await apply(cleric, 'beast-gunner', ['needle'], { classSlug: 'cleric' });
    const druid = buildActor([entry('druid', 'primal', { name: 'Druid Spells' })]);
    await apply(druid, 'beast-gunner', ['needle'], { classSlug: 'druid' });

    expect(entriesOf(cleric)).toHaveLength(2);
    expect(locationOf(cleric, 'needle')).not.toBe('cleric');
    expect(locationOf(druid, 'needle')).toBe('druid');
  });

  test('Bloodrager keeps its cantrips apart from a class spell list', async () => {
    const actor = buildActor([entry('wizard', 'arcane', { name: 'Wizard Spells' })]);
    await apply(actor, 'bloodrager', ['needle'], { classSlug: 'wizard' });

    expect(entriesOf(actor)).toHaveLength(2);
    expect(locationOf(actor, 'needle')).not.toBe('wizard');
  });
});
