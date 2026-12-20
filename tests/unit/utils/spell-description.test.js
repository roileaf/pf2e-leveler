import { getInnateSpellGrantUuids, getTraditionCantripChoice } from '../../../scripts/utils/spell-description.js';

describe('description-only innate spell grants', () => {
  const detectMagic = 'Compendium.pf2e.spells-srd.Item.gpzpAAAJ1Lza2JVl';
  const otherSpell = 'Compendium.pf2e.spells-srd.Item.other';

  test('recognizes at-will innate grants and deduplicates linked spells', () => {
    const paragraph = `<p>You can cast @UUID[${detectMagic}]{Detect Magic} at will as an arcane innate spell.</p>`;
    expect(getInnateSpellGrantUuids(paragraph + paragraph)).toEqual([detectMagic]);
  });

  test('does not grant incidental spell references in other paragraphs', () => {
    expect(getInnateSpellGrantUuids(
      `<p>You can cast @UUID[${detectMagic}] as an innate spell.</p><p>This does not affect @UUID[${otherSpell}].</p>`,
    )).toEqual([detectMagic]);
  });

  test('does not grant spells from examples, spellbook learning, or unresolved choices', () => {
    for (const text of [
      `Your innate spells are harder to detect with @UUID[${detectMagic}].`,
      `You learn @UUID[${detectMagic}] and add it to your spellbook.`,
      `Choose @UUID[${detectMagic}] or another spell to cast as an innate spell.`,
    ]) {
      expect(getInnateSpellGrantUuids(`<p>${text}</p>`)).toEqual([]);
    }
  });
});

describe('tradition cantrip choices', () => {
  test('reads the tradition from "choose one cantrip from the <tradition> spell list"', () => {
    expect(getTraditionCantripChoice(
      '<p>Your connection to the First World grants you a primal innate spell, much like those of the fey. Choose one cantrip from the primal spell list. You can cast this spell as a primal innate spell at will.</p>',
    )).toEqual({ tradition: 'primal', count: 1 });
    expect(getTraditionCantripChoice('<p>Choose one cantrip from the arcane spell list.</p>'))
      .toEqual({ tradition: 'arcane', count: 1 });
  });

  test('ignores descriptions without a tradition cantrip choice', () => {
    expect(getTraditionCantripChoice('<p>Choose one cantrip from your spell list.</p>')).toBeNull();
    expect(getTraditionCantripChoice('<p>You gain a primal innate spell.</p>')).toBeNull();
    expect(getTraditionCantripChoice('')).toBeNull();
  });
});
