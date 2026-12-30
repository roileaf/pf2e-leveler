import { ClassRegistry } from '../../../scripts/classes/registry.js';
import { ALCHEMIST } from '../../../scripts/classes/alchemist.js';
import { PLAN_STATUS } from '../../../scripts/constants.js';
import { DRUID } from '../../../scripts/classes/druid.js';
import { SORCERER } from '../../../scripts/classes/sorcerer.js';
import { TECHNOMANCER } from '../../../scripts/classes/technomancer.js';
import { WIZARD } from '../../../scripts/classes/wizard.js';
import { THAUMATURGE } from '../../../scripts/classes/thaumaturge.js';
import { MECHANIC } from '../../../scripts/classes/mechanic.js';
import { validatePlan, validateLevel } from '../../../scripts/plan/plan-validator.js';
import * as buildState from '../../../scripts/plan/build-state.js';
import {
  createPlan,
  addLevelFeatRetrain,
  addLevelSkillRetrain,
  addLevelSpell,
  setLevelSignatureSpell,
  setLevelBoosts,
  setLevelFeat,
  setLevelSkillIncrease,
} from '../../../scripts/plan/plan-model.js';

beforeAll(() => {
  ClassRegistry.clear();
  ClassRegistry.register(ALCHEMIST);
  ClassRegistry.register(DRUID);
  ClassRegistry.register(SORCERER);
  ClassRegistry.register(WIZARD);
  ClassRegistry.register(TECHNOMANCER);
  ClassRegistry.register(THAUMATURGE);
  ClassRegistry.register(MECHANIC);
});

describe('validateLevel', () => {
  test('empty plan level 2 is incomplete', () => {
    const plan = createPlan('alchemist');
    const result = validateLevel(plan, ALCHEMIST, 2);
    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
  });

  test('level beyond 20 returns empty', () => {
    const plan = createPlan('alchemist');
    const result = validateLevel(plan, ALCHEMIST, 21);
    expect(result.status).toBe(PLAN_STATUS.EMPTY);
  });

  test('complete level 2 passes validation', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 2, 'classFeats', { uuid: 'x', name: 'X', slug: 'x' });
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'y', name: 'Y', slug: 'y' });
    const result = validateLevel(plan, ALCHEMIST, 2);
    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
  });

  test("restricts the Mechanic's Ingenuity skill feat to Computers or Crafting", () => {
    const skillFeat = (name, prerequisite) => ({
      uuid: name,
      name,
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      traits: ['general', 'skill'],
      system: { prerequisites: { value: [{ value: prerequisite }] } },
      coreMetadataVersion: 1,
    });
    const skillFeatIssue = (plan) => validateLevel(plan, MECHANIC, 3).issues
      .find((issue) => issue.message?.includes("skill feat (Mechanic's Ingenuity)"));
    const plan = createPlan('mechanic');

    setLevelFeat(plan, 3, 'skillFeats', skillFeat('Cat Fall', 'trained in Acrobatics'));
    expect(skillFeatIssue(plan)).toEqual(expect.objectContaining({
      severity: 'error',
      message: "Cat Fall must be a Computers or Crafting skill feat (Mechanic's Ingenuity)",
    }));

    setLevelFeat(plan, 3, 'skillFeats', skillFeat('Quick Repair', 'trained in Crafting'));
    expect(skillFeatIssue(plan)).toBeUndefined();

    setLevelFeat(plan, 4, 'skillFeats', skillFeat('Cat Fall', 'trained in Acrobatics'));
    expect(validateLevel(plan, MECHANIC, 4).issues.some((issue) => issue.message?.includes('skill feat ('))).toBe(false);
  });

  test('requires and restricts the Thaumaturgic Expertise skill increase', () => {
    const plan = createPlan('thaumaturge');
    setLevelFeat(plan, 9, 'ancestryFeats', { uuid: 'ancestry', name: 'Ancestry Feat', slug: 'ancestry-feat' });
    setLevelSkillIncrease(plan, 9, { skill: 'stealth', toRank: 2 });

    expect(validateLevel(plan, THAUMATURGE, 9).issues).toContainEqual(expect.objectContaining({
      severity: 'error',
      message: expect.stringContaining('Thaumaturgic Expertise'),
    }));

    setLevelSkillIncrease(plan, 9, {
      skill: 'athletics',
      toRank: 2,
      source: 'thaumaturge:thaumaturgic-expertise',
    });
    expect(validateLevel(plan, THAUMATURGE, 9).issues).toContainEqual(expect.objectContaining({
      severity: 'error',
      message: expect.stringContaining('Arcana, Nature, Occultism, or Religion'),
    }));

    setLevelSkillIncrease(plan, 9, {
      skill: 'arcana',
      toRank: 2,
      source: 'thaumaturge:thaumaturgic-expertise',
    });
    expect(validateLevel(plan, THAUMATURGE, 9).status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('empty free archetype slot does not make the level incomplete', () => {
    const plan = createPlan('alchemist', { freeArchetype: true });
    setLevelFeat(plan, 2, 'classFeats', { uuid: 'x', name: 'X', slug: 'x' });
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'y', name: 'Y', slug: 'y' });

    const result = validateLevel(plan, ALCHEMIST, 2, { freeArchetype: true });

    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
    expect(result.issues.some((issue) => issue.message.includes('Archetype Feat'))).toBe(false);
  });

  test('incomplete inferred feat grants make the level incomplete', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 2, 'classFeats', {
      uuid: 'x',
      name: 'Formula Feat',
      slug: 'formula-feat',
      grantRequirements: [
        { id: 'req-formula', kind: 'formula', count: 2, confidence: 'inferred' },
      ],
    });
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'y', name: 'Y', slug: 'y' });
    plan.levels[2].featGrants = [
      { requirementId: 'req-formula', kind: 'formula', selections: [{ uuid: 'item-a', name: 'Item A' }] },
    ];

    const result = validateLevel(plan, ALCHEMIST, 2);

    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: 'error', message: expect.stringContaining('Formula Feat') }),
    ]));
  });

  test('manual-required feat grants produce warning until configured', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 2, 'classFeats', {
      uuid: 'x',
      name: 'Ambiguous Feat',
      slug: 'ambiguous-feat',
      grantRequirements: [
        { id: 'req-manual', kind: 'formula', count: null, confidence: 'manual-required' },
      ],
    });
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'y', name: 'Y', slug: 'y' });

    const result = validateLevel(plan, ALCHEMIST, 2);

    expect(result.status).toBe(PLAN_STATUS.WARNING);
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: 'warning', message: expect.stringContaining('Ambiguous Feat') }),
    ]));
  });

  test('complete feat grants pass validation', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 2, 'classFeats', {
      uuid: 'x',
      name: 'Formula Feat',
      slug: 'formula-feat',
      grantRequirements: [
        { id: 'req-formula', kind: 'formula', count: 2, confidence: 'inferred' },
      ],
    });
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'y', name: 'Y', slug: 'y' });
    plan.levels[2].featGrants = [
      {
        requirementId: 'req-formula',
        kind: 'formula',
        selections: [
          { uuid: 'item-a', name: 'Item A' },
          { uuid: 'item-b', name: 'Item B' },
        ],
      },
    ];

    const result = validateLevel(plan, ALCHEMIST, 2);

    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('missing feat retrain replacement makes the level incomplete', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 3, 'generalFeats', { uuid: 'general', name: 'General', slug: 'general' });
    setLevelSkillIncrease(plan, 3, { skill: 'stealth', toRank: 2 });
    addLevelFeatRetrain(plan, 3, {
      fromLevel: 2,
      category: 'classFeats',
      original: { actorItemId: 'old-id', uuid: 'old', name: 'Old Feat', slug: 'old-feat' },
      replacement: null,
    });

    const result = validateLevel(plan, ALCHEMIST, 3, {}, { items: [] });

    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: 'error', message: expect.stringContaining('replacement feat') }),
    ]));
  });

  test('missing original actor feat retrain produces a warning', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 3, 'generalFeats', { uuid: 'general', name: 'General', slug: 'general' });
    setLevelSkillIncrease(plan, 3, { skill: 'stealth', toRank: 2 });
    addLevelFeatRetrain(plan, 3, {
      fromLevel: 2,
      category: 'classFeats',
      original: { actorItemId: 'old-id', uuid: 'old', name: 'Old Feat', slug: 'old-feat' },
      replacement: { uuid: 'new', name: 'New Feat', slug: 'new-feat' },
    });

    const result = validateLevel(plan, ALCHEMIST, 3, {}, { items: [] });

    expect(result.status).toBe(PLAN_STATUS.WARNING);
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: 'warning', message: expect.stringContaining('Old Feat') }),
    ]));
  });

  test('missing skill retrain replacement makes the level incomplete', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 3, 'generalFeats', { uuid: 'general', name: 'General', slug: 'general' });
    setLevelSkillIncrease(plan, 3, { skill: 'stealth', toRank: 2 });
    addLevelSkillRetrain(plan, 3, {
      fromLevel: 3,
      original: { skill: 'stealth', fromRank: 1, toRank: 2 },
      replacement: null,
    });

    const result = validateLevel(plan, ALCHEMIST, 3);

    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: 'error', message: expect.stringContaining('replacement skill') }),
    ]));
  });

  test('missing original skill increase retrain produces a warning', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 3, 'generalFeats', { uuid: 'general', name: 'General', slug: 'general' });
    setLevelSkillIncrease(plan, 3, { skill: 'stealth', toRank: 2 });
    addLevelSkillRetrain(plan, 3, {
      fromLevel: 5,
      original: { skill: 'acrobatics', fromRank: 1, toRank: 2 },
      replacement: { skill: 'occultism', fromRank: 1, toRank: 2 },
    });

    const result = validateLevel(plan, ALCHEMIST, 3);

    expect(result.status).toBe(PLAN_STATUS.WARNING);
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: 'warning', message: expect.stringContaining('Acrobatics') }),
    ]));
  });

  test('initial trained skill retrain does not require a planned skill increase source', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 3, 'generalFeats', { uuid: 'general', name: 'General', slug: 'general' });
    setLevelSkillIncrease(plan, 3, { skill: 'stealth', toRank: 2 });
    addLevelSkillRetrain(plan, 3, {
      fromLevel: 1,
      sourceType: 'initialSkill',
      original: { skill: 'athletics', fromRank: 0, toRank: 1 },
      replacement: { skill: 'occultism', fromRank: 0, toRank: 1 },
    });

    const result = validateLevel(plan, ALCHEMIST, 3);

    expect(result.issues.map((issue) => issue.message)).not.toContain('Athletics: original skill increase can no longer be found');
  });

  test('skill retrain replacement cannot exceed the traded-away rank', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 3, 'generalFeats', { uuid: 'general', name: 'General', slug: 'general' });
    setLevelSkillIncrease(plan, 3, { skill: 'stealth', toRank: 2 });
    addLevelSkillRetrain(plan, 3, {
      fromLevel: 3,
      original: { skill: 'stealth', fromRank: 1, toRank: 2 },
      replacement: { skill: 'occultism', fromRank: 1, toRank: 3 },
    });

    const result = validateLevel(plan, ALCHEMIST, 3);

    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: 'error', message: expect.stringContaining('exceeds retrained rank') }),
    ]));
  });

  test('missing class feat at level 2 is incomplete', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'y', name: 'Y', slug: 'y' });
    const result = validateLevel(plan, ALCHEMIST, 2);
    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues.some((i) => i.message.includes('Class Feat'))).toBe(true);
  });

  test('enforces required 2nd-level class feat from linked class-archetype text', () => {
    const originalGet = game.settings.get;
    game.settings.get = jest.fn((module, key) => (
      key === 'enforceSubclassDedicationRequirement' ? true : originalGet(module, key)
    ));
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 2, 'classFeats', { uuid: 'wrong', name: 'Wrong Feat', slug: 'wrong-feat' });
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'y', name: 'Y', slug: 'y' });
    const actor = {
      class: { slug: 'gunslinger' },
      items: [
        {
          type: 'feat',
          system: {
            traits: { otherTags: ['gunslinger-way'] },
            description: {
              value: 'You must select <a data-uuid="Compendium.pf2e.feats-srd.Item.spellshot-dedication">Spellshot Dedication</a> as your 2nd-level class feat.',
            },
          },
        },
      ],
    };

    const result = validateLevel(plan, ALCHEMIST, 2, {}, actor);

    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues.some((issue) => issue.message.includes('Spellshot Dedication'))).toBe(true);
    game.settings.get = originalGet;
  });

  test('enforces required 2nd-level class feat from plain text class-archetype wording', () => {
    const originalGet = game.settings.get;
    game.settings.get = jest.fn((module, key) => (
      key === 'enforceSubclassDedicationRequirement' ? true : originalGet(module, key)
    ));
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 2, 'classFeats', { uuid: 'feat-avenger-dedication', name: 'Avenger Dedication', slug: 'avenger-dedication' });
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'y', name: 'Y', slug: 'y' });
    const actor = {
      class: { slug: 'rogue' },
      items: [
        {
          type: 'feat',
          system: {
            traits: { otherTags: ['rogue-racket'] },
            description: {
              value: 'You must select Avenger Dedication as your 2nd-level class feat.',
            },
          },
        },
      ],
    };

    const result = validateLevel(plan, ALCHEMIST, 2, {}, actor);

    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
    game.settings.get = originalGet;
  });

  test('does not enforce required 2nd-level class feat when subclass dedication requirement setting is disabled', () => {
    const plan = createPlan('alchemist');
    setLevelFeat(plan, 2, 'classFeats', { uuid: 'wrong', name: 'Wrong Feat', slug: 'wrong-feat' });
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'y', name: 'Y', slug: 'y' });
    const actor = {
      class: { slug: 'cleric' },
      items: [
        {
          type: 'classfeature',
          system: {
            traits: { otherTags: ['cleric-doctrine'] },
            description: {
              value: 'You must select Battle Harbinger Dedication as your 2nd-level class feat.',
            },
          },
        },
      ],
    };

    const result = validateLevel(plan, ALCHEMIST, 2, {}, actor);

    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('wrong number of boosts is incomplete', () => {
    const plan = createPlan('alchemist');
    setLevelBoosts(plan, 5, ['str', 'dex']);
    const result = validateLevel(plan, ALCHEMIST, 5);
    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues.some((i) => i.message.includes('boosts'))).toBe(true);
  });

  test('duplicate boosts is incomplete', () => {
    const plan = createPlan('alchemist');
    setLevelBoosts(plan, 5, ['str', 'str', 'dex', 'con']);
    const result = validateLevel(plan, ALCHEMIST, 5);
    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues.some((i) => i.message.includes('Duplicate'))).toBe(true);
  });

  test('duplicate gradual boosts across the same set is incomplete', () => {
    const plan = createPlan('alchemist', { gradualBoosts: true });
    setLevelBoosts(plan, 2, ['str']);
    setLevelBoosts(plan, 3, ['dex']);
    setLevelBoosts(plan, 4, ['str']);
    const result = validateLevel(plan, ALCHEMIST, 4, { gradualBoosts: true });
    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues.some((i) => i.message.includes('gradual ability boost set'))).toBe(true);
  });

  test('gradual boosts reset when a new four-level set begins', () => {
    const plan = createPlan('alchemist', { gradualBoosts: true });
    setLevelBoosts(plan, 2, ['dex']);
    setLevelBoosts(plan, 3, ['con']);
    setLevelBoosts(plan, 4, ['int']);
    setLevelBoosts(plan, 5, ['wis']);
    setLevelBoosts(plan, 7, ['int']);
    plan.levels[7].intBonusSkills = ['arcana'];
    plan.levels[7].intBonusLanguages = ['draconic'];
    setLevelFeat(plan, 7, 'generalFeats', { uuid: 'g', name: 'G', slug: 'g' });
    setLevelSkillIncrease(plan, 7, { skill: 'crafting', toRank: 2 });

    const result = validateLevel(plan, ALCHEMIST, 7, { gradualBoosts: true });

    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
    expect(result.issues.some((i) => i.message.includes('gradual ability boost set'))).toBe(false);
  });

  test('spontaneous granted subclass spells count toward level completion', () => {
    const actor = {
      items: [
        {
          type: 'feat',
          slug: 'bloodline-genie',
          flags: { pf2e: { rulesSelections: { genie: 'ifrit' } } },
          system: { traits: { otherTags: ['sorcerer-bloodline'] } },
        },
      ],
    };
    const plan = createPlan('sorcerer');
    setLevelFeat(plan, 3, 'generalFeats', { uuid: 'general-1', name: 'Keen Follower', slug: 'keen-follower' });
    setLevelSkillIncrease(plan, 3, { skill: 'arcana', toRank: 2 });
    addLevelSpell(plan, 3, { uuid: 'spell-1', name: 'Acid Arrow', rank: 2 });
    addLevelSpell(plan, 3, { uuid: 'spell-2', name: 'Acidic Burst', rank: 2 });
    setLevelSignatureSpell(plan, 3, { uuid: 'owned-rank-1', name: 'Fear', rank: 1, entryType: 'primary' });
    setLevelSignatureSpell(plan, 3, { uuid: 'spell-1', name: 'Acid Arrow', rank: 2, entryType: 'primary' });

    const result = validateLevel(plan, SORCERER, 3, {}, actor);

    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('level 3 spontaneous casters require one signature spell per accessible rank', () => {
    const actor = { items: [] };
    const plan = createPlan('sorcerer');
    setLevelFeat(plan, 3, 'generalFeats', { uuid: 'general-1', name: 'Keen Follower', slug: 'keen-follower' });
    setLevelSkillIncrease(plan, 3, { skill: 'arcana', toRank: 2 });
    addLevelSpell(plan, 3, { uuid: 'spell-1', name: 'Fear', rank: 2 });
    addLevelSpell(plan, 3, { uuid: 'spell-2', name: 'Blur', rank: 2 });
    addLevelSpell(plan, 3, { uuid: 'spell-3', name: 'Laughing Fit', rank: 2 });

    expect(validateLevel(plan, SORCERER, 3, {}, actor).issues).toContainEqual(expect.objectContaining({
      message: expect.stringContaining('signature spell'),
    }));

    setLevelSignatureSpell(plan, 3, { uuid: 'owned-rank-1', name: 'Fear', rank: 1, entryType: 'primary' });
    setLevelSignatureSpell(plan, 3, { uuid: 'spell-1', name: 'Fear', rank: 2, entryType: 'primary' });

    expect(validateLevel(plan, SORCERER, 3, {}, actor).issues.some((issue) => issue.message.includes('signature spell'))).toBe(false);
  });

  test('intelligence bonus selections validate correctly when INT increases from +4 to +5', () => {
    const plan = createPlan('alchemist', { gradualBoosts: true });
    setLevelBoosts(plan, 9, ['int']);
    plan.levels[9].intBonusSkills = ['diplomacy'];
    plan.levels[9].intBonusLanguages = ['aklo'];
    setLevelFeat(plan, 9, 'ancestryFeats', { uuid: 'a', name: 'A', slug: 'a' });
    setLevelSkillIncrease(plan, 9, { skill: 'crafting', toRank: 1 });

    jest.spyOn(buildState, 'computeBuildState')
      .mockImplementation((_actor, _plan, atLevel) => ({
        attributes: { int: atLevel >= 9 ? 5 : 4 },
      }));

    const result = validateLevel(plan, ALCHEMIST, 9, { gradualBoosts: true }, {});

    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('technomancers with cantrip expansion require two extra cantrip selections', () => {
    const plan = createPlan('technomancer');
    setLevelFeat(plan, 3, 'generalFeats', {
      uuid: 'feat-cantrip-expansion',
      name: 'Cantrip Expansion',
      slug: 'cantrip-expansion',
    });
    setLevelSkillIncrease(plan, 3, { skill: 'arcana', toRank: 2 });
    addLevelSpell(plan, 3, { uuid: 'spell-a', name: 'Magic Missile', rank: 1 });
    addLevelSpell(plan, 3, { uuid: 'spell-b', name: 'Runic Weapon', rank: 1 });
    addLevelSpell(plan, 3, { uuid: 'spell-c', name: 'Shield', rank: 0, isCantrip: true });
    addLevelSpell(plan, 3, { uuid: 'spell-d', name: 'Mystic Armor', rank: 1 });

    const result = validateLevel(plan, TECHNOMANCER, 3, {}, { items: [] });

    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);
    expect(result.issues.some((issue) => issue.message.includes('spellbook cantrip'))).toBe(true);
  });

  test('technomancer cantrip expansion passes when two extra cantrips are selected', () => {
    const plan = createPlan('technomancer');
    setLevelFeat(plan, 3, 'generalFeats', {
      uuid: 'feat-cantrip-expansion',
      name: 'Cantrip Expansion',
      slug: 'cantrip-expansion',
    });
    setLevelSkillIncrease(plan, 3, { skill: 'arcana', toRank: 2 });
    addLevelSpell(plan, 3, { uuid: 'spell-a', name: 'Magic Missile', rank: 1 });
    addLevelSpell(plan, 3, { uuid: 'spell-b', name: 'Runic Weapon', rank: 1 });
    addLevelSpell(plan, 3, { uuid: 'spell-c', name: 'Shield', rank: 0, isCantrip: true });
    addLevelSpell(plan, 3, { uuid: 'spell-d', name: 'Message', rank: 0, isCantrip: true });

    const result = validateLevel(plan, TECHNOMANCER, 3, {}, { items: [] });

    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('wizards with cantrip expansion have no extra cantrips to select', () => {
    const plan = createPlan('wizard');
    setLevelFeat(plan, 3, 'generalFeats', { uuid: 'feat-cantrip-expansion', name: 'Cantrip Expansion', slug: 'cantrip-expansion' });
    setLevelSkillIncrease(plan, 3, { skill: 'arcana', toRank: 2 });
    addLevelSpell(plan, 3, { uuid: 'spell-a', name: 'Magic Missile', rank: 1 });
    addLevelSpell(plan, 3, { uuid: 'spell-b', name: 'Runic Weapon', rank: 1 });

    expect(validateLevel(plan, WIZARD, 3, {}, { items: [] }).status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('spellcasting dedications validate their own cantrip and rank picks separately from the main spellbook', () => {
    const plan = createPlan('wizard');
    setLevelFeat(plan, 2, 'classFeats', { uuid: 'wizard-feat', name: 'Reach Spell', slug: 'reach-spell' });
    setLevelFeat(plan, 2, 'skillFeats', { uuid: 'skill-feat', name: 'Trick Magic Item', slug: 'trick-magic-item' });
    setLevelFeat(plan, 2, 'archetypeFeats', {
      uuid: 'feat-druid',
      name: 'Druid Dedication',
      slug: 'druid-dedication',
      traits: ['archetype', 'dedication', 'druid', 'multiclass'],
    });
    addLevelSpell(plan, 2, { uuid: 'wizard-spell-a', name: 'Magic Missile', rank: 1, entryType: 'primary' });
    addLevelSpell(plan, 2, { uuid: 'wizard-spell-b', name: 'Runic Weapon', rank: 1, entryType: 'primary' });
    addLevelSpell(plan, 2, { uuid: 'druid-cantrip-a', name: 'Electric Arc', rank: 0, isCantrip: true, entryType: 'archetype:druid' });
    addLevelSpell(plan, 2, { uuid: 'druid-cantrip-b', name: 'Guidance', rank: 0, isCantrip: true, entryType: 'archetype:druid' });

    let result = validateLevel(plan, WIZARD, 2, {}, { items: [] });
    expect(result.status).toBe(PLAN_STATUS.COMPLETE);

    setLevelFeat(plan, 4, 'classFeats', { uuid: 'class-feat-4', name: 'Widen Spell', slug: 'widen-spell' });
    setLevelFeat(plan, 4, 'skillFeats', { uuid: 'skill-feat-4', name: 'Assurance', slug: 'assurance' });
    setLevelFeat(plan, 4, 'archetypeFeats', {
      uuid: 'feat-basic-druid',
      name: 'Basic Druid Spellcasting',
      slug: 'basic-druid-spellcasting',
      traits: ['archetype', 'druid'],
    });
    addLevelSpell(plan, 4, { uuid: 'wizard-spell-c', name: 'See Invisibility', rank: 2, entryType: 'primary' });
    addLevelSpell(plan, 4, { uuid: 'wizard-spell-d', name: 'Invisibility', rank: 2, entryType: 'primary' });

    result = validateLevel(plan, WIZARD, 4, {}, { items: [] });
    expect(result.status).toBe(PLAN_STATUS.INCOMPLETE);

    addLevelSpell(plan, 4, { uuid: 'druid-rank-1', name: 'Runic Body', rank: 1, entryType: 'archetype:druid' });
    result = validateLevel(plan, WIZARD, 4, {}, { items: [] });
    expect(result.status).toBe(PLAN_STATUS.COMPLETE);
  });
});

describe('late Basic Spellcasting', () => {
  test('requires a pick for each rank caught up on', () => {
    const plan = createPlan('wizard');
    setLevelFeat(plan, 6, 'classFeats', { uuid: 'class-feat', name: 'Widen Spell', slug: 'widen-spell' });
    setLevelFeat(plan, 6, 'skillFeats', { uuid: 'skill-feat', name: 'Assurance', slug: 'assurance' });
    addLevelSpell(plan, 6, { uuid: 'wizard-a', name: 'Fireball', rank: 3, entryType: 'primary' });
    addLevelSpell(plan, 6, { uuid: 'wizard-b', name: 'Haste', rank: 3, entryType: 'primary' });
    setLevelFeat(plan, 6, 'archetypeFeats', {
      uuid: 'feat-druid',
      name: 'Druid Dedication',
      slug: 'druid-dedication',
      traits: ['archetype', 'dedication', 'druid', 'multiclass'],
    });
    setLevelFeat(plan, 6, 'customFeats', {
      uuid: 'feat-basic-druid',
      name: 'Basic Druid Spellcasting',
      slug: 'basic-druid-spellcasting',
      level: 4,
      traits: ['archetype', 'druid'],
    });
    addLevelSpell(plan, 6, { uuid: 'c1', name: 'A', rank: 0, isCantrip: true, entryType: 'archetype:druid' });
    addLevelSpell(plan, 6, { uuid: 'c2', name: 'B', rank: 0, isCantrip: true, entryType: 'archetype:druid' });
    addLevelSpell(plan, 6, { uuid: 'r2', name: 'C', rank: 2, entryType: 'archetype:druid' });

    const messages = () => validateLevel(plan, WIZARD, 6, {}, { items: [] }).issues.map((issue) => issue.message);
    expect(messages()).toContainEqual(expect.stringContaining('1st-rank'));

    addLevelSpell(plan, 6, { uuid: 'r1', name: 'D', rank: 1, entryType: 'archetype:druid' });
    expect(messages().filter((message) => message.includes('Druid Dedication'))).toEqual([]);
  });
});

describe('validatePlan', () => {
  test('empty plan is invalid', () => {
    const plan = createPlan('alchemist');
    const result = validatePlan(plan);
    expect(result.valid).toBe(false);
  });

  test('returns per-level results starting from level 2', () => {
    const plan = createPlan('alchemist');
    const result = validatePlan(plan);
    expect(result.levelResults[1]).toBeUndefined();
    expect(result.levelResults[2]).toBeDefined();
    expect(result.levelResults[21]).toBeUndefined();
  });
});

describe('planned feats checked against the build at their level', () => {
  const quietAllies = {
    uuid: 'quiet-allies',
    name: 'Quiet Allies',
    slug: 'quiet-allies',
    traits: ['general', 'skill'],
    system: { prerequisites: { value: [{ value: 'expert in Stealth' }] } },
  };

  function createTrainedActor(level = 1) {
    const actor = createMockActor();
    actor.system.details.level.value = level;
    actor.system.skills.stealth = { rank: 1, value: 1 };
    actor.system.skills.athletics = { rank: 1, value: 1 };
    return actor;
  }

  function createPlanWithLevelFourSkillFeat(levelThreeIncrease, skillFeat = quietAllies) {
    const plan = createPlan('alchemist');
    setLevelSkillIncrease(plan, 3, { skill: levelThreeIncrease, toRank: 2 });
    setLevelFeat(plan, 4, 'classFeats', { uuid: 'class-feat', name: 'Class Feat', slug: 'class-feat' });
    setLevelFeat(plan, 4, 'skillFeats', skillFeat);
    return plan;
  }

  beforeEach(() => {
    jest.restoreAllMocks();
  });

  test('accepts a feat whose prerequisites are met by an earlier level', () => {
    const plan = createPlanWithLevelFourSkillFeat('stealth');

    expect(validateLevel(plan, ALCHEMIST, 4, {}, createTrainedActor()).status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('warns when an earlier level change breaks a later feat prerequisite', () => {
    const plan = createPlanWithLevelFourSkillFeat('athletics');

    const result = validateLevel(plan, ALCHEMIST, 4, {}, createTrainedActor());

    expect(result.status).toBe(PLAN_STATUS.WARNING);
    expect(result.issues).toContainEqual({
      severity: 'warning',
      message: 'Quiet Allies: prerequisites not met (expert in Stealth)',
    });
  });

  test('does not flag prerequisites the checker cannot verify', () => {
    const plan = createPlanWithLevelFourSkillFeat('athletics', {
      ...quietAllies,
      system: { prerequisites: { value: [{ value: "you don't have an animal companion, construct companion, or other companion that functions similarly" }] } },
    });

    expect(validateLevel(plan, ALCHEMIST, 4, {}, createTrainedActor()).status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('leaves levels the actor has already reached alone', () => {
    const plan = createPlanWithLevelFourSkillFeat('athletics');

    expect(validateLevel(plan, ALCHEMIST, 4, {}, createTrainedActor(4)).status).toBe(PLAN_STATUS.COMPLETE);
  });

  test('warns when a skill training choice picks a skill that is already trained', () => {
    const plan = createPlanWithLevelFourSkillFeat('athletics', {
      uuid: 'skill-training',
      name: 'Skill Training',
      slug: 'skill-training',
      choices: { skill: 'stealth' },
      dynamicSkillRules: [{ skill: 'stealth', value: 1, source: 'choice:skill' }],
    });

    const result = validateLevel(plan, ALCHEMIST, 4, {}, createTrainedActor());

    expect(result.status).toBe(PLAN_STATUS.WARNING);
    expect(result.issues).toContainEqual({
      severity: 'warning',
      message: 'Skill Training: Stealth is already trained',
    });
  });

  test('accepts a skill training choice for an untrained skill', () => {
    const plan = createPlanWithLevelFourSkillFeat('athletics', {
      uuid: 'skill-training',
      name: 'Skill Training',
      slug: 'skill-training',
      choices: { skill: 'arcana' },
      dynamicSkillRules: [{ skill: 'arcana', value: 1, source: 'choice:skill' }],
    });

    expect(validateLevel(plan, ALCHEMIST, 4, {}, createTrainedActor()).status).toBe(PLAN_STATUS.COMPLETE);
  });
});
