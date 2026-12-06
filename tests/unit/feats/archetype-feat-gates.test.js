import {
  ARCHETYPES_JOURNAL_UUID,
  buildArchetypeFeatGates,
  checkArchetypeFeatGate,
  loadArchetypeFeatGates,
} from '../../../scripts/feats/archetype-feat-gates.js';

const featUuid = (id) => `Compendium.pf2e.feats-srd.Item.${id}`;

function makeFeat(id, name, traits, prereqs = []) {
  return {
    uuid: featUuid(id),
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    system: {
      level: { value: 2 },
      traits: { value: traits },
      prerequisites: { value: prereqs.map((value) => ({ value })) },
    },
  };
}

const roseWardenDedication = makeFeat('roseWardenDedi', 'Rose Warden Dedication', ['archetype', 'dedication']);
const unfetteringStrike = makeFeat('unfetteringStri', 'Unfettering Strike', ['archetype', 'flourish']);
const firstFrost = makeFeat('firstFrostFeat0', 'First Frost', ['archetype']);
const snowStep = makeFeat('snowStepFeat000', 'Snow Step', ['archetype']);
const reactiveStrike = makeFeat('reactiveStrike0', 'Opportune Riposte', ['archetype'], ['Fighter Dedication']);
const unlistedFeat = makeFeat('unlistedFeat000', 'Unlisted Trick', ['archetype']);

const roseWardenPage = {
  name: 'Rose Warden',
  text: {
    content: `<p><strong>Additional Feats: 4th</strong> @UUID[Compendium.pf2e.feats-srd.Item.qFt6zyWVX1njJf1l]{Quick Draw}</p>
<h2>@UUID[${roseWardenDedication.uuid}]{Rose Warden Dedication} <span>Feat 2</span></h2>
<p>@UUID[Compendium.pf2e.feat-effects.Item.roseWardenEffec]{Effect: Rose Warden Dedication}</p>
<p>@Embed[${unfetteringStrike.uuid} inline header=true]</p>`,
  },
};

const gelidShardPage = {
  name: 'Gelid Shard',
  text: {
    content: `<h2>@UUID[Compendium.pf2e.equipment-srd.Item.e6lhw1SPdq3koAqG]{Gelid Shard} <span>Item 2</span></h2>
<p>@Embed[Compendium.pf2e.equipment-srd.Item.e6lhw1SPdq3koAqG inline hr=false]</p>
<p>@Embed[${firstFrost.uuid} inline header=true]</p>
<p>@Embed[${snowStep.uuid} inline header=true]</p>`,
  },
};

const feats = [roseWardenDedication, unfetteringStrike, firstFrost, snowStep, reactiveStrike, unlistedFeat];

describe('archetype feat gates', () => {
  const gates = buildArchetypeFeatGates([roseWardenPage, gelidShardPage], feats);

  test('a feat with no prerequisites is gated behind the dedication its archetype page lists', () => {
    expect(checkArchetypeFeatGate(unfetteringStrike, gates, { dedications: new Set() }))
      .toEqual({ met: false, text: 'Rose Warden Dedication' });
    expect(checkArchetypeFeatGate(unfetteringStrike, gates, { dedications: new Set(['rose-warden-dedication']) }))
      .toEqual({ met: true, text: 'Rose Warden Dedication' });
  });

  test('a feat from an archetype artifact page is gated behind owning the artifact', () => {
    const blocked = checkArchetypeFeatGate(snowStep, gates, { dedications: new Set(), ownedItems: [] });
    expect(blocked.met).toBe(false);
    expect(game.i18n.format).toHaveBeenCalledWith(
      'PF2E_LEVELER.FEAT_PICKER.ARCHETYPE_ARTIFACT_REQUIREMENT',
      { artifact: 'Gelid Shard' },
    );

    const shard = {
      type: 'equipment',
      slug: 'gelid-shard',
      flags: { core: { sourceId: 'Compendium.pf2e.equipment-srd.Item.e6lhw1SPdq3koAqG' } },
    };
    expect(checkArchetypeFeatGate(snowStep, gates, { ownedItems: [shard] }).met).toBe(true);
    expect(checkArchetypeFeatGate(firstFrost, gates, { ownedItems: [{ name: 'Gelid Shard', slug: 'gelid-shard' }] }).met)
      .toBe(true);
  });

  test('matches world copies of a feat through their compendium source', () => {
    const worldCopy = { ...snowStep, uuid: 'Item.worldSnowStep', flags: { core: { sourceId: snowStep.uuid } } };
    expect(checkArchetypeFeatGate(worldCopy, gates, {}).met).toBe(false);
  });

  test('leaves dedications, feats that state their dedication and unlisted feats to the usual checks', () => {
    expect(checkArchetypeFeatGate(roseWardenDedication, gates, {})).toBeNull();
    expect(checkArchetypeFeatGate(reactiveStrike, gates, {})).toBeNull();
    expect(checkArchetypeFeatGate(unlistedFeat, gates, {})).toBeNull();
  });

  test('a feat listed on several archetype pages is unlocked by any of their dedications', () => {
    const fighterDedication = makeFeat('fighterDedicati', 'Fighter Dedication', ['archetype', 'dedication']);
    const sharedPage = {
      name: 'Fighter',
      text: { content: `<h2>@UUID[${fighterDedication.uuid}]{Fighter Dedication}</h2><p>@Embed[${unfetteringStrike.uuid}]</p>` },
    };
    const sharedGates = buildArchetypeFeatGates([roseWardenPage, sharedPage], [...feats, fighterDedication]);

    const result = checkArchetypeFeatGate(unfetteringStrike, sharedGates, { dedications: new Set(['fighter-dedication']) });
    expect(result.met).toBe(true);
    expect(result.text).toContain('Rose Warden Dedication');
    expect(result.text).toContain('Fighter Dedication');
  });

  test('recognises a dedication heading even when that feat is not loaded', () => {
    const pageGates = buildArchetypeFeatGates([roseWardenPage], [unfetteringStrike]);
    expect(checkArchetypeFeatGate(unfetteringStrike, pageGates, { dedications: new Set(['rose-warden-dedication']) }).met)
      .toBe(true);
  });

  test('loads gates from the pf2e archetypes journal', async () => {
    const documentResolver = jest.fn(async () => ({ pages: { contents: [roseWardenPage, gelidShardPage] } }));

    const loaded = await loadArchetypeFeatGates(feats, { documentResolver });

    expect(documentResolver).toHaveBeenCalledWith(ARCHETYPES_JOURNAL_UUID);
    expect(checkArchetypeFeatGate(snowStep, loaded, {}).met).toBe(false);
  });

  test('loads no gates when the journal is unavailable', async () => {
    const loaded = await loadArchetypeFeatGates(feats, { documentResolver: async () => { throw new Error('missing'); } });

    expect(loaded.size).toBe(0);
  });
});
