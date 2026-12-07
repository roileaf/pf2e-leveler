import { parsePrerequisiteNode } from '../../../scripts/prerequisites/parsers.js';

function summarize(node) {
  if (node.kind === 'all' || node.kind === 'any') return { [node.kind]: node.children.map(summarize) };
  switch (node.type) {
    case 'feat':
      return `feat:${node.slug}`;
    case 'skill':
      return `skill:${node.skill}@${node.minRank}`;
    case 'proficiency':
      return `proficiency:${node.key}@${node.minRank}`;
    case 'weaponFamilyProficiency':
      return `weapon:${node.family}@${node.minRank}`;
    case 'ability':
      return `ability:${node.ability}>=${node.minValue}`;
    case 'classIdentity':
      return `classIdentity:${node.subclassType}:${node.tradition}`;
    case 'spellcastingState':
      return `spellcasting:${node.tradition ?? node.spellSlug ?? ''}`;
    default:
      return node.type;
  }
}

const parse = (text) => summarize(parsePrerequisiteNode(text));

describe('lists that share a final word (#127)', () => {
  test.each([
    ['flame, stone, storm, or wave order', ['flame-order', 'stone-order', 'storm-order', 'wave-order']],
    ['armor, construct, or weapon innovation', ['armor-innovation', 'construct-innovation', 'weapon-innovation']],
    ['bones or lore mystery', ['bones-mystery', 'lore-mystery']],
  ])('distributes the shared noun in "%s"', (text, slugs) => {
    expect(parse(text)).toEqual({ any: slugs.map((slug) => `feat:${slug}`) });
  });

  test('keeps a single subclass name intact', () => {
    expect(parse('Leaf order')).toBe('feat:leaf-order');
  });

  test('reads tradition patrons as patron tradition requirements', () => {
    expect(parse('divine or occult patron')).toEqual({
      any: ['classIdentity:patron:divine', 'classIdentity:patron:occult'],
    });
    expect(parse('occult patron')).toBe('classIdentity:patron:occult');
  });

  test('reads a spellcasting tradition list', () => {
    expect(parse('spellcasting class feature with the divine or primal tradition')).toEqual({
      any: ['spellcasting:divine', 'spellcasting:primal'],
    });
  });

  test('reads the tradition list when it starts with "You have a"', () => {
    expect(parse('You have a spellcasting class feature with the divine or primal tradition')).toEqual({
      any: ['spellcasting:divine', 'spellcasting:primal'],
    });
  });

  test('keeps a "cannot be" list as one unverified line instead of required traits', () => {
    expect(parse("can't be an aberration, undead, or unholy")).toBe('unknown');
  });

  test('does not split "one or more" on its "or"', () => {
    expect(parse('one or more domain spells')).toBe('unknown');
  });
});

describe('attribute lists with a shared modifier (#127)', () => {
  test.each([
    ['Strength or Dexterity +2', ['str', 'dex'], 2],
    ['Strength, Dexterity, or Constitution +2', ['str', 'dex', 'con'], 2],
    ['Intelligence or Wisdom +2', ['int', 'wis'], 2],
  ])('reads "%s" as any of the attributes', (text, abilities, value) => {
    expect(parse(text)).toEqual({ any: abilities.map((ability) => `ability:${ability}>=${value}`) });
  });

  test('recognises short attribute names', () => {
    expect(parse('Wis +2')).toBe('ability:wis>=2');
  });
});

describe('compound proficiency prerequisites (#124)', () => {
  test.each([
    ['trained in Diplomacy and Society', { all: ['skill:diplomacy@1', 'skill:society@1'] }],
    ['trained in Society, and Thievery', { all: ['skill:society@1', 'skill:thievery@1'] }],
    ['trained in Occultism and\nReligion', { all: ['skill:occultism@1', 'skill:religion@1'] }],
    ['expert in Acrobatics and trained in Athletics', { all: ['skill:acrobatics@2', 'skill:athletics@1'] }],
    ['trained in Nature, Charisma +1', { all: ['skill:nature@1', 'ability:cha>=1'] }],
    ['expert in Perception, 8th level', { all: ['proficiency:perception@2', 'level'] }],
    [
      'trained in martial weapons and either Diplomacy or Intimidation',
      { all: ['weapon:martial@1', { any: ['skill:diplomacy@1', 'skill:intimidation@1'] }] },
    ],
  ])('checks every part of "%s"', (text, expected) => {
    expect(parse(text)).toEqual(expected);
  });

  test('still reads an "or" skill list as any of them', () => {
    expect(parse('trained in Arcana, Nature, Occultism, or Religion')).toEqual({
      any: ['skill:arcana@1', 'skill:nature@1', 'skill:occultism@1', 'skill:religion@1'],
    });
  });

  test('distributes a shared noun over armor categories', () => {
    expect(parse('trained in medium or heavy armor')).toEqual({
      any: ['proficiency:medium-armor@1', 'proficiency:heavy-armor@1'],
    });
  });

  test('reads spell attack and DC wording as spellcasting proficiency', () => {
    expect(parse('master in spell attack rolls and spell DCs')).toBe('proficiency:spellcasting@3');
  });
});

describe('wording that is not a feat name (#126)', () => {
  test('reads a skill rank without "in"', () => {
    expect(parse('legendary Stealth')).toBe('skill:stealth@4');
  });

  test('reads weapon category and unarmed proficiency', () => {
    expect(parse('trained in martial weapons')).toBe('weapon:martial@1');
    expect(parse('expert in unarmed attacks')).toBe('weapon:unarmed@2');
  });

  test.each(['divine spells', 'occult spells'])('reads "%s" as a spellcasting tradition', (text) => {
    expect(parse(text)).toBe(`spellcasting:${text.split(' ')[0]}`);
  });

  test('reads a named spell in parentheses', () => {
    expect(parse('devotion spell (lay on hands)')).toBe('spellcasting:lay-on-hands');
  });

  test('reads "ability to cast <spell>"', () => {
    expect(parse('ability to cast heal')).toBe('spellcasting:heal');
  });

  test.each([
    'a familiar',
    'an animal companion',
    'sneak attack 2d6',
    'exactly one kinetic element',
    'at least one stance feat',
    'any oracle mystery',
    'deity who grants heal divine font',
  ])('does not read "%s" as a required feat', (text) => {
    expect(parse(text)).toBe('unknown');
  });
});
