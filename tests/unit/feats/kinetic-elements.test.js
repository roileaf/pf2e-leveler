import { collectKineticElements, filterImpulsesByKineticElements } from '../../../scripts/feats/kinetic-elements.js';
import { getFeatsForSelection } from '../../../scripts/feats/feat-filter.js';

function feat(slug, traits, level = 1) {
  return {
    uuid: `Compendium.pf2e.feats-srd.Item.${slug}`,
    name: slug,
    slug,
    type: 'feat',
    system: { slug, level: { value: level }, category: 'class', traits: { value: traits, rarity: 'common' }, prerequisites: { value: [] } },
  };
}

const feats = [
  feat('air-impulse', ['air', 'impulse', 'kineticist']),
  feat('fire-impulse', ['fire', 'impulse', 'kineticist']),
  feat('air-fire-composite', ['air', 'composite', 'fire', 'impulse', 'kineticist']),
  feat('air-water-composite', ['air', 'composite', 'impulse', 'kineticist', 'water']),
  feat('kinetic-anything', ['impulse', 'kineticist']),
  feat('plain-class-feat', ['kineticist']),
];

const slugs = (list) => list.map((entry) => entry.slug).sort();

describe('collectKineticElements', () => {
  test('reads elements from gates in the build state and from the actor flags', () => {
    const actor = { flags: { system: { kineticist: { elements: [{ value: 'water' }] } } } };
    const buildState = { classFeatures: new Set(['air-gate', 'gates-threshold', 'kinetic-gate']) };
    expect([...collectKineticElements(actor, buildState)].sort()).toEqual(['air', 'water']);
  });
});

describe('filterImpulsesByKineticElements', () => {
  test('offers impulses of known elements, and composites only when every element is known', () => {
    const buildState = { classFeatures: new Set(['air-gate', 'fire-gate']) };
    expect(slugs(filterImpulsesByKineticElements(feats, null, buildState))).toEqual([
      'air-fire-composite', 'air-impulse', 'fire-impulse', 'kinetic-anything', 'plain-class-feat',
    ]);
  });

  test('leaves feats alone when no element is known', () => {
    expect(filterImpulsesByKineticElements(feats, null, { classFeatures: new Set() })).toHaveLength(feats.length);
  });
});

describe('getFeatsForSelection impulse filtering', () => {
  test('class feat picker hides impulses for elements the kineticist lacks', () => {
    const actor = { class: { slug: 'kineticist' }, items: [], flags: {} };
    const buildState = {
      class: { slug: 'kineticist' },
      classes: [{ slug: 'kineticist' }],
      classFeatures: new Set(['air-gate']),
      feats: new Set(),
    };
    const result = getFeatsForSelection(feats, 'class', actor, 2, { buildState });
    expect(slugs(result)).toEqual(['air-impulse', 'kinetic-anything', 'plain-class-feat']);
  });
});
