import { LevelPlanner } from '../../../scripts/ui/level-planner/index.js';
import { SpellPicker } from '../../../scripts/ui/spell-picker.js';
import { buildSpellContext, choosePlannedFeatOption } from '../../../scripts/ui/level-planner/spells.js';
import { ClassRegistry } from '../../../scripts/classes/registry.js';
import { ensureClassRegistry } from '../../../scripts/classes/ensure.js';
import { createPlan } from '../../../scripts/plan/plan-model.js';
import { buildFeatGrantRequirements } from '../../../scripts/plan/feat-grants.js';
import { applyFeats } from '../../../scripts/apply/apply-feats.js';
import { applySpells } from '../../../scripts/apply/apply-spells.js';
import { collectArchetypeSpellcastingConfigs, extractFeatSpellcastingMetadata } from '../../../scripts/utils/spellcasting-support.js';

jest.mock('../../../scripts/plan/plan-store.js', () => ({
  getPlan: jest.fn(() => null),
  savePlan: jest.fn(),
  clearPlan: jest.fn(),
  exportPlan: jest.fn(),
  importPlan: jest.fn(),
}));

jest.mock('../../../scripts/utils/i18n.js', () => ({ localize: jest.fn((key) => key) }));

const TEXT = {
  witch: "You cast spells like a witch. Choose a Patron; you gain a familiar with two common cantrips of your choice from your chosen patron's tradition, but aside from the tradition, you don't gain any other effects the patron would usually grant. You gain the Cast a Spell activity. You can prepare one cantrip each day from your familiar.",
  sorcerer: "Choose a Bloodline. You cast spells like a sorcerer. You gain a spell repertoire with two common cantrips from the spell list associated with your bloodline, from the spells granted by your bloodline, or any other cantrips of that tradition you learn or discover.",
  wizard: 'You cast spells like a wizard, gaining a spellbook with four common arcane cantrips of your choice. You can prepare two cantrips each day from your spellbook.',
  magus: 'You cast spells like a magus, gaining a spellbook with four common arcane cantrips of your choice. You can prepare two cantrips each day from your spellbook.',
  necromancer: 'You can cast spells like a necromancer, gaining a dirge with four common occult cantrips of your choice. You can prepare two cantrips each day from your dirge.',
  cleric: 'You cast spells like a cleric. You can prepare two common cantrips each day from the divine spell list or any other divine cantrips you have access to.',
  bard: "You cast spells like a bard and gain the Cast a Spell activity. You gain a spell repertoire with two common cantrips from the occult spell list or any other occult cantrips you've learned or discovered.",
  oracle: 'You cast spells like an oracle and gain the Cast a Spell activity. You gain a spell repertoire with two cantrips, either common divine cantrips or other divine cantrips you learn or discover.',
  psychic: 'You cast spells like a psychic. You gain a spell repertoire with one standard psi cantrip of your choice from your conscious mind, which you cast as a psi cantrip.',
};

const feature = (slug, tag, description, rules = []) => ({
  uuid: `Compendium.pf2e.classfeatures.Item.${slug}`,
  type: 'feat',
  slug,
  system: { slug, traits: { value: [], otherTags: [tag] }, description: { value: description }, rules },
});
const patron = (slug, tradition) => feature(slug, 'witch-patron', `<p><strong>Spell List</strong> ${tradition}</p>`, [
  { key: 'ActiveEffectLike', mode: 'override', path: 'system.proficiencies.aliases.witch', value: tradition },
]);
const bloodline = (slug, tradition) => feature(slug, 'sorcerer-bloodline', `<p><strong>Tradition</strong> ${tradition}</p>`);

const FEATURES = [
  patron('faiths-flamekeeper', 'divine'),
  patron('starless-shadow', 'occult'),
  bloodline('bloodline-imperial', 'arcane'),
  bloodline('bloodline-aberrant', 'occult'),
  bloodline('homebrew-bloodline', 'primal'),
  feature('fey-eidolon', 'summoner-eidolon', '<p><strong>Tradition</strong> primal</p>'),
  bloodline('bloodline-draconic', 'variable (see Draconic Exemplars below)'),
];

const title = (slug) => `${slug[0].toUpperCase()}${slug.slice(1)}`;
const featDoc = (name, slug, description) => ({
  uuid: `Compendium.pf2e.feats-srd.Item.${slug}`,
  type: 'feat',
  name,
  slug,
  system: { slug, level: { value: 2 }, traits: { value: ['archetype', ...(slug.includes('dedication') ? ['dedication', 'multiclass'] : [])] }, description: { value: `<p>${description}</p>` }, rules: [] },
});
const dedicationDoc = (classSlug) => featDoc(`${title(classSlug)} Dedication`, `${classSlug}-dedication`, TEXT[classSlug]);
const BASIC_WITCH = featDoc('Basic Witch Spellcasting', 'basic-witch-spellcasting', 'You gain the Basic Spellcasting Feat benefits. Each time you gain a spell slot of a new rank from the witch archetype, add two common spells of that rank to your familiar.');
const BASIC_SORCERER = featDoc('Basic Sorcerer Spellcasting', 'basic-sorcerer-spellcasting', "Each time you gain a spell slot of a new level from the sorcerer archetype, add a spell of the appropriate spell rank to your repertoire: a common spell of your bloodline's tradition, or another spell you have learned or discovered.");

const BASIC_SUMMONER = featDoc('Basic Summoner Spellcasting', 'basic-summoner-spellcasting', "You gain the Basic Spellcasting Benefits. You gain the Cast a Spell activity. You gain a spell repertoire and two cantrips. Each time you gain a spell slot of a new rank from the summoner archetype, add a spell of the appropriate spell rank to your repertoire.");
const EIDOLON = {
  uuid: 'Compendium.pf2e.classfeatures.Item.eidolon', type: 'feat', name: 'Eidolon', slug: 'eidolon',
  system: { slug: 'eidolon', traits: { value: [] }, description: { value: '' }, rules: [
    { key: 'ChoiceSet', flag: 'eidolon', choices: { itemType: 'feat', filter: ['item:tag:summoner-eidolon'] } },
    { key: 'GrantItem', uuid: '{item|flags.system.rulesSelections.eidolon}' },
  ] },
};
const SUMMONER = featDoc('Summoner Dedication', 'summoner-dedication', "You've formed a bond with an eidolon. You gain an eidolon as well as the Manifest Eidolon activity. Choose an eidolon type. You become trained in your eidolon's listed skills.");
SUMMONER.system.rules = [{ key: 'GrantItem', uuid: EIDOLON.uuid }];
const breadthDoc = (name, slug, classSlug) => featDoc(name, slug, `Increase the spell slots you gain from ${classSlug} archetype feats by 1 for each spell rank other than your two highest spell slots.`);

const plannedFeat = (doc, choices = {}) => ({
  uuid: doc.uuid,
  name: doc.name,
  slug: doc.slug,
  traits: doc.system.traits.value,
  spellcastingMetadata: extractFeatSpellcastingMetadata(doc),
  choices,
});

const buildPlan = (classSlug, feat, level = 2) => {
  const plan = createPlan(classSlug);
  plan.levels[level].archetypeFeats = [feat];
  return plan;
};

const buildPlanner = (plan, { items = [], level = 2 } = {}) => {
  const actor = createMockActor({ class: { slug: plan.classSlug, name: title(plan.classSlug) } });
  actor.items = items;
  const planner = new LevelPlanner(actor);
  planner.plan = plan;
  planner.selectedLevel = level;
  return planner;
};

const openPicker = async (planner, rank, entryType) => {
  let picker = null;
  const spy = jest.spyOn(SpellPicker.prototype, 'render').mockImplementation(function render() {
    picker = this;
    return this;
  });
  try {
    await planner._openSpellPicker(rank, entryType);
  } finally {
    spy.mockRestore();
  }
  return picker;
};

const classEntry = (tradition) => ({ id: 'own', type: 'spellcastingEntry', name: 'Own Spells', system: { tradition: { value: tradition }, prepared: { value: 'prepared' }, ability: { value: 'wis' } } });

const buildApplyActor = (items) => {
  const actor = {
    items: [...items],
    system: { resources: { focus: { max: 0, value: 0 } } },
    createEmbeddedDocuments: jest.fn(async (_type, docs) => {
      const created = docs.map((doc, index) => ({ id: `created-${actor.items.length + index}`, ...doc }));
      actor.items.push(...created);
      return created;
    }),
    updateEmbeddedDocuments: jest.fn(async () => []),
    update: jest.fn(async () => {}),
  };
  return actor;
};
const entryUpdate = (actor) => actor.updateEmbeddedDocuments.mock.calls.flatMap(([, updates]) => updates).find((update) => 'system.slots.slot1.max' in update);

describe('issue #138: dedication spell lists', () => {
  beforeAll(() => {
    ClassRegistry.clear();
    ensureClassRegistry();
  });

  beforeEach(() => {
    const docs = [...FEATURES, ...Object.keys(TEXT).map(dedicationDoc), BASIC_WITCH, BASIC_SORCERER, BASIC_SUMMONER, SUMMONER, EIDOLON];
    global.fromUuid = jest.fn(async (uuid) => docs.find((doc) => doc.uuid === uuid) ?? null);
  });

  describe('tradition follows the chosen patron or bloodline', () => {
    test.each([
      ['witch', 'patron', 'faiths-flamekeeper', 'divine'],
      ['witch', 'patron', 'starless-shadow', 'occult'],
      ['sorcerer', 'bloodline', 'bloodline-imperial', 'arcane'],
      ['sorcerer', 'bloodline', 'bloodline-aberrant', 'occult'],
      ['sorcerer', 'bloodline', 'homebrew-bloodline', 'primal'],
    ])('%s dedication with %s %s is %s', async (classSlug, flag, choice, tradition) => {
      const feat = plannedFeat(dedicationDoc(classSlug), { [flag]: `Compendium.pf2e.classfeatures.Item.${choice}` });

      for (const [ownClass, items] of [['druid', [classEntry('primal')]], ['fighter', []]]) {
        const planner = buildPlanner(buildPlan(ownClass, feat), { items });
        const picker = await openPicker(planner, 0, `archetype:${classSlug}`);
        expect([...picker.lockedTraditions]).toEqual([tradition]);

        const context = await buildSpellContext(planner, ClassRegistry.get(ownClass), 2);
        expect(context.dedicationSpellSections[0].tradition).toBe(tradition);
      }
    });

    test('a draconic bloodline uses the chosen exemplar', async () => {
      const feat = plannedFeat(dedicationDoc('sorcerer'), {
        bloodline: 'Compendium.pf2e.classfeatures.Item.bloodline-draconic',
        dragonBloodline: 'mirage',
      });
      const picker = await openPicker(buildPlanner(buildPlan('fighter', feat)), 0, 'archetype:sorcerer');

      expect([...picker.lockedTraditions]).toEqual(['arcane']);
    });

    test('no tradition is locked before a patron is chosen', async () => {
      const planner = buildPlanner(buildPlan('druid', plannedFeat(dedicationDoc('witch'))), { items: [classEntry('primal')] });

      expect([...(await openPicker(planner, 0, 'archetype:witch')).lockedTraditions]).toEqual([]);
    });

    test('a plan saved with the raw word as tradition still resolves', async () => {
      const feat = plannedFeat(dedicationDoc('witch'), { patron: 'Compendium.pf2e.classfeatures.Item.starless-shadow' });
      feat.spellcastingMetadata = { ...feat.spellcastingMetadata, version: 3, tradition: 'patron', cantripCount: 2 };
      const planner = buildPlanner(buildPlan('fighter', feat));

      expect((await buildSpellContext(planner, ClassRegistry.get('fighter'), 2)).dedicationSpellSections[0].tradition).toBe('occult');
    });

    test('later ranks use the patron already on the actor', async () => {
      const dedication = { ...dedicationDoc('witch'), id: 'ded', flags: { pf2e: { rulesSelections: { patron: 'Compendium.pf2e.classfeatures.Item.starless-shadow' } } } };
      const planner = buildPlanner(buildPlan('druid', plannedFeat(BASIC_WITCH), 4), {
        level: 4,
        items: [classEntry('primal'), dedication, { ...FEATURES[1], id: 'patron' }],
      });
      const picker = await openPicker(planner, 1, 'archetype:witch');

      expect([...picker.lockedTraditions]).toEqual(['occult']);
      expect([...picker.lockedRarities].sort()).toEqual(['rare', 'uncommon', 'unique']);
    });
  });

  test('ranks are only locked to common when the feat adds nothing but common spells', () => {
    const feats = [{ ...dedicationDoc('sorcerer'), takenLevel: 2 }, { ...BASIC_SORCERER, takenLevel: 4 }];

    expect(collectArchetypeSpellcastingConfigs(feats, 4)[0].rankLockedRarities).toEqual({});
  });

  describe('applied entries', () => {
    const apply = async (classSlug, choices, items = [], level = 2) => {
      const actor = buildApplyActor(items);
      await applySpells(actor, buildPlan('fighter', plannedFeat(dedicationDoc(classSlug), choices)), level);
      return actor;
    };
    const witchChoice = { patron: 'Compendium.pf2e.classfeatures.Item.starless-shadow' };
    const witchEntry = (id, tradition, slots = {}) => ({
      id,
      type: 'spellcastingEntry',
      name: 'Witch Dedication Spells',
      flags: { 'pf2e-leveler': { archetypeSpellcastingEntry: 'witch' } },
      system: { tradition: { value: tradition }, prepared: { value: 'prepared' }, slots },
    });

    test('a new entry gets a real tradition', async () => {
      const actor = await apply('witch', witchChoice);

      expect(actor.items[0].system.tradition.value).toBe('occult');
    });

    test('a hand-corrected entry is reused', async () => {
      const actor = await apply('witch', witchChoice, [witchEntry('mine', 'divine')], 3);

      expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
      expect(entryUpdate(actor)).toEqual(expect.objectContaining({ _id: 'mine' }));
      expect(entryUpdate(actor)).not.toHaveProperty(['system.tradition.value']);
    });

    test('an entry saved with the raw word is repaired in place', async () => {
      const actor = await apply('witch', witchChoice, [witchEntry('mine', 'patron')], 3);

      expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
      expect(entryUpdate(actor)).toHaveProperty(['system.tradition.value'], 'occult');
    });

    test('the corrected entry wins over a duplicate left by the old bug', async () => {
      const actor = await apply('witch', witchChoice, [witchEntry('stale', 'patron'), witchEntry('mine', 'occult')], 3);

      expect(entryUpdate(actor)._id).toBe('mine');
    });

    test.each([
      ['witch', 1],
      ['wizard', 2],
      ['magus', 2],
      ['necromancer', 2],
      ['cleric', 2],
      ['sorcerer', 2],
    ])('%s dedication gets the cantrip slots its text gives', async (classSlug, slots) => {
      expect(entryUpdate(await apply(classSlug, {}))['system.slots.slot0.max']).toBe(slots);
    });

    test('cantrip slots changed by hand are kept, the old wrong count is repaired', async () => {
      const custom = await apply('witch', witchChoice, [witchEntry('mine', 'occult', { slot0: { max: 3 } })], 3);
      const wrong = await apply('witch', witchChoice, [witchEntry('mine', 'occult', { slot0: { max: 2 } })], 3);

      expect(entryUpdate(custom)).not.toHaveProperty(['system.slots.slot0.max']);
      expect(entryUpdate(wrong)).toHaveProperty(['system.slots.slot0.max'], 1);
    });
  });

  describe('changing the patron', () => {
    const FLAMEKEEPER = 'Compendium.pf2e.classfeatures.Item.faiths-flamekeeper';
    const SHADOW = 'Compendium.pf2e.classfeatures.Item.starless-shadow';
    const pick = (uuid, rank, traditions, entryType = 'archetype:witch') => ({ uuid, name: uuid, rank, baseRank: 1, isCantrip: rank === 0, entryType, traits: traditions });
    const uuids = (plan, level) => plan.levels[level].spells.map((spell) => spell.uuid);
    const buildWitchPlanner = (choices, options) => {
      const plan = buildPlan('fighter', plannedFeat(dedicationDoc('witch'), choices));
      plan.levels[4].archetypeFeats = [plannedFeat(BASIC_WITCH)];
      plan.levels[2].spells = [pick('lance', 0, ['divine']), pick('daze', 0, ['divine', 'occult']), pick('own', 0, ['divine'], 'primary')];
      plan.levels[4].spells = [pick('heal', 1, ['divine', 'primal']), pick('bless', 1, ['divine', 'occult'])];
      return buildPlanner(plan, options);
    };

    beforeEach(() => {
      ui.notifications.info = jest.fn();
    });

    test('drops the picks the new tradition lacks, at every level, and says so', async () => {
      const planner = buildWitchPlanner({ patron: FLAMEKEEPER });
      const [feat] = planner.plan.levels[2].archetypeFeats;
      await choosePlannedFeatOption(planner, feat, 'patron', SHADOW);

      expect(feat.choices.patron).toBe(SHADOW);
      expect(uuids(planner.plan, 2)).toEqual(['daze', 'own']);
      expect(uuids(planner.plan, 4)).toEqual(['bless']);
      expect(ui.notifications.info).toHaveBeenCalledTimes(1);
    });

    test('a pick saved without traditions is looked up', async () => {
      const planner = buildWitchPlanner({ patron: FLAMEKEEPER });
      planner.plan.levels[2].spells = [pick('saved-divine', 0, []), pick('unknown', 0, [])];
      const lookUp = global.fromUuid;
      global.fromUuid = jest.fn(async (uuid) => (uuid === 'saved-divine' ? { system: { traits: { traditions: ['divine'] } } } : lookUp(uuid)));
      await choosePlannedFeatOption(planner, planner.plan.levels[2].archetypeFeats[0], 'patron', SHADOW);

      expect(uuids(planner.plan, 2)).toEqual(['unknown']);
    });

    test.each([
      ['the same tradition', { patron: FLAMEKEEPER }, 'patron', FLAMEKEEPER, {}],
      ['another choice of the feat', { patron: FLAMEKEEPER }, 'skill', 'arcana', {}],
      ['a patron already on the actor', {}, 'patron', SHADOW, { items: [patron('faiths-flamekeeper', 'divine')] }],
    ])('keeps the picks for %s', async (_case, choices, flag, value, options) => {
      const planner = buildWitchPlanner(choices, options);
      await choosePlannedFeatOption(planner, planner.plan.levels[2].archetypeFeats[0], flag, value);

      expect(uuids(planner.plan, 2)).toEqual(['lance', 'daze', 'own']);
      expect(uuids(planner.plan, 4)).toEqual(['heal', 'bless']);
      expect(ui.notifications.info).not.toHaveBeenCalled();
    });
  });

  describe('Breadth feats', () => {
    const casting = (name, step) => featDoc(`${step} ${name} Spellcasting`, `${step}-${name}-spellcasting`.toLowerCase(), 'You gain the benefits.');
    const taken = (doc, level) => ({ ...plannedFeat(doc), takenLevel: level });
    const configAt = (level, classSlug, breadth, breadthLevel = 8) => collectArchetypeSpellcastingConfigs([
      taken(dedicationDoc(classSlug), 2), taken(casting(title(classSlug), 'Basic'), 4), taken(casting(title(classSlug), 'Expert'), 12), taken(breadth, breadthLevel),
    ], level)[0];

    test.each([
      ['wizard', 'Arcane Breadth', 'arcane-breadth'],
      ['bard', 'Occult Breadth', 'occult-breadth'],
      ['cleric', 'Divine Breadth', 'divine-breadth'],
      ['oracle', 'Mysterious Breadth', 'mysterious-breadth'],
      ['sorcerer', 'Bloodline Breadth', 'bloodline-breadth'],
      ['witch', "Patron's Breadth", 'patrons-breadth'],
    ])('%s: %s adds a slot for all but the two highest ranks', (classSlug, name, slug) => {
      const breadth = breadthDoc(name, slug, classSlug);

      expect(configAt(8, classSlug, breadth).slotCounts).toEqual({ 1: 2, 2: 1, 3: 1 });
      expect(configAt(12, classSlug, breadth).slotCounts).toEqual({ 1: 2, 2: 2, 3: 1, 4: 1 });
      expect(configAt(8, classSlug, breadth, 10).slotCounts).toEqual({ 1: 1, 2: 1, 3: 1 });
    });

    test('a repertoire also grows, a prepared list does not', () => {
      const bloodlineBreadth = breadthDoc('Bloodline Breadth', 'bloodline-breadth', 'sorcerer');

      expect(configAt(8, 'sorcerer', bloodlineBreadth).rankSelectionCounts).toEqual({ 1: 1, 3: 1 });
      expect(configAt(9, 'sorcerer', bloodlineBreadth).rankSelectionCounts).toEqual({});
      expect(configAt(14, 'sorcerer', bloodlineBreadth, 14).rankSelectionCounts).toEqual({ 1: 1, 2: 1, 3: 1, 5: 1 });
      expect(configAt(8, 'wizard', breadthDoc('Arcane Breadth', 'arcane-breadth', 'wizard')).rankSelectionCounts).toEqual({ 3: 1 });
    });

    test('the extra slots reach the sheet, also when the feat is already on it', async () => {
      const owned = [dedicationDoc('wizard'), casting('Wizard', 'Basic'), breadthDoc('Arcane Breadth', 'arcane-breadth', 'wizard')]
        .map((doc, index) => ({ ...doc, id: `feat-${index}` }));
      const actor = buildApplyActor([classEntry('occult'), ...owned]);
      await applySpells(actor, createPlan('fighter'), 8);

      expect(entryUpdate(actor)).toEqual(expect.objectContaining({
        'system.slots.slot1.max': 2, 'system.slots.slot1.value': 2, 'system.slots.slot2.max': 1, 'system.slots.slot3.max': 1, 'system.slots.slot4.max': 0,
      }));
    });
  });

  describe('Summoner Dedication', () => {
    const choices = { eidolon: 'Compendium.pf2e.classfeatures.Item.fey-eidolon' };
    const planWithBasic = () => {
      const plan = buildPlan('fighter', plannedFeat(SUMMONER, choices));
      plan.levels[4].archetypeFeats = [plannedFeat(BASIC_SUMMONER)];
      return plan;
    };

    test('has no spell list at level 2', async () => {
      const plan = planWithBasic();
      const actor = buildApplyActor([]);
      await applySpells(actor, plan, 2);
      const { dedicationSpellSections } = await buildSpellContext(buildPlanner(plan), ClassRegistry.get('fighter'), 2);

      expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
      expect(dedicationSpellSections).toEqual([]);
    });

    test('Basic Summoner Spellcasting brings the cantrips and the first spell, in the eidolon\'s tradition', async () => {
      const plan = planWithBasic();
      const actor = buildApplyActor([]);
      await applySpells(actor, plan, 4);
      const { dedicationSpellSections } = await buildSpellContext(buildPlanner(plan, { level: 4 }), ClassRegistry.get('fighter'), 4);
      const { dedicationSpellSections: later } = await buildSpellContext(buildPlanner(plan, { level: 5 }), ClassRegistry.get('fighter'), 5);

      expect(actor.items[0].system).toEqual(expect.objectContaining({ tradition: { value: 'primal' }, prepared: { value: 'spontaneous' } }));
      expect(entryUpdate(actor)).toEqual(expect.objectContaining({ 'system.slots.slot0.max': 2, 'system.slots.slot1.max': 1 }));
      expect(dedicationSpellSections).toEqual([expect.objectContaining({ cantripSelectionCount: 2, tradition: 'primal', rankSelectionCounts: { 1: 1 } })]);
      expect(later).toEqual([]);
    });

    test('Basic Summoner Spellcasting asks for its cantrips once', async () => {
      const plan = planWithBasic();

      expect(await buildFeatGrantRequirements({ plan, level: 4, feats: plan.levels[4].archetypeFeats })).toEqual([]);
    });

    test('the planned eidolon is handed to PF2e, so it does not ask again', async () => {
      const documents = [SUMMONER, EIDOLON].map((doc) => ({ ...doc, toObject: () => JSON.parse(JSON.stringify(doc)) }));
      global.fromUuid = jest.fn(async (uuid) => documents.find((doc) => doc.uuid === uuid) ?? null);
      const actor = buildApplyActor([]);
      await applyFeats(actor, planWithBasic(), 2);

      expect(actor.items[0].system.rules[0]).toEqual({ key: 'GrantItem', uuid: EIDOLON.uuid, preselectChoices: choices });
    });
  });

  describe('one cantrip picker per dedication', () => {
    test.each(['witch', 'bard', 'oracle', 'sorcerer', 'psychic'])('%s dedication has no second picker in the planner', async (classSlug) => {
      const feat = plannedFeat(dedicationDoc(classSlug));

      expect(await buildFeatGrantRequirements({ feats: [feat], plan: buildPlan('fighter', feat), level: 2 })).toEqual([]);
    });

    test('character creation has no dedication section, so it keeps the grant', async () => {
      const requirements = await buildFeatGrantRequirements({ feats: [plannedFeat(dedicationDoc('witch'))], level: 1 });

      expect(requirements).toEqual([expect.objectContaining({ kind: 'spell', count: 2 })]);
    });

    test('a psychic dedication asks for its one psi cantrip', () => {
      expect(extractFeatSpellcastingMetadata(dedicationDoc('psychic')).cantripSelectionCount).toBe(1);
    });

    test('cantrips saved in the removed picker move to the dedication section', async () => {
      const doc = dedicationDoc('witch');
      const feat = { ...plannedFeat(doc), spellcastingMetadataVersion: 3 };
      const plan = buildPlan('fighter', feat);
      const manual = { requirementId: 'other', sourceFeatUuid: 'other', kind: 'spell', selections: [{ uuid: 'x', name: 'X' }] };
      plan.levels[2].spells = [{ uuid: 'daze', name: 'Daze', rank: 0, baseRank: 1, isCantrip: true, entryType: 'archetype:witch' }];
      plan.levels[2].featGrants = [
        { requirementId: `${doc.uuid}:spell`, sourceFeatUuid: doc.uuid, kind: 'spell', selections: [{ uuid: 'daze', name: 'Daze' }, { uuid: 'shield', name: 'Shield' }, { uuid: 'light', name: 'Light' }] },
        manual,
      ];
      const planner = buildPlanner(plan);
      await planner._backfillFeatSpellcastingMetadata();

      expect(plan.levels[2].featGrants).toEqual([manual]);
      expect(plan.levels[2].spells.map((spell) => [spell.uuid, spell.entryType, spell.rank])).toEqual([
        ['daze', 'archetype:witch', 0],
        ['shield', 'archetype:witch', 0],
      ]);
    });
  });
});
