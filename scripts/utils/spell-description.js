import { extractCompendiumUuidsByCategory } from '../system-support/profiles.js';

const DESCRIPTION_BLOCK_TAGS = 'p|li|div|section|article|tr|td|h[1-6]';

export function getEmbeddedSpellChoiceContexts(html, category = 'spells') {
  return getDescriptionBlocks(html)
    .map((block) => ({
      text: normalizeDescriptionText(block),
      uuids: extractCompendiumUuidsByCategory(block, category),
    }))
    .filter((context) => context.uuids.length > 0 && hasEmbeddedSpellChoiceText(context.text));
}

export function hasEmbeddedSpellChoiceDescription(html, category = 'spells') {
  return getEmbeddedSpellChoiceContexts(html, category).length > 0;
}

export function getInnateSpellGrantUuids(html) {
  const uuids = getDescriptionBlocks(html).flatMap((block) => {
    const text = normalizeDescriptionText(block);
    if (hasEmbeddedSpellChoiceText(text)) return [];
    if (!/\binnate spells?\b/u.test(text)) return [];
    if (!/\b(?:cast|gain|gains|grant|grants|learn)\b/u.test(text)) return [];
    return extractCompendiumUuidsByCategory(block, 'spells');
  });
  return [...new Set(uuids)];
}

const TRADITION_CANTRIP_CHOICE_PATTERN =
  /\bchoose (one|two|three|a|an) cantrips? from the (arcane|divine|occult|primal) spell list\b/u;
const CHOICE_COUNT_WORDS = { one: 1, two: 2, three: 3, a: 1, an: 1 };

// Feats like First World Magic and Otherworldly Magic ship without rules and only describe the choice.
export function getTraditionCantripChoice(html) {
  const match = normalizeDescriptionText(html).match(TRADITION_CANTRIP_CHOICE_PATTERN);
  if (!match) return null;
  return { tradition: match[2], count: CHOICE_COUNT_WORDS[match[1]] };
}

function getDescriptionBlocks(html) {
  const value = String(html ?? '').trim();
  if (!value) return [];

  const withBreaks = value
    .replace(/<\s*br\s*\/?\s*>/giu, '\n')
    .replace(new RegExp(`<\\s*\\/\\s*(?:${DESCRIPTION_BLOCK_TAGS})\\s*>`, 'giu'), '\n')
    .replace(new RegExp(`<\\s*(?:${DESCRIPTION_BLOCK_TAGS})\\b[^>]*>`, 'giu'), '\n');

  const blocks = withBreaks
    .split(/\n+/u)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.length > 0 ? blocks : [value];
}

function normalizeDescriptionText(html) {
  return String(html ?? '')
    .replace(/@UUID\[[^\]]+\]\{([^}]+)\}/gu, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function hasEmbeddedSpellChoiceText(text) {
  if (!text) return false;

  return (/\b(?:choose|select|pick)\b/u.test(text)
      && (/\bspell(?:book|s)?\b/u.test(text) || /\brepertoire\b/u.test(text)))
    || /\bor another\b.{0,120}\b(?:cantrip|spell|focus spell|innate spell)\b/u.test(text);
}
