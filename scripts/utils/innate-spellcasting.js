// pf2e keeps one innate entry per tradition. Without matchTradition any innate entry is reused,
// which suits spells whose tradition the granting feat leaves open.
export async function ensureInnateSpellcastingEntry(actor, tradition, { matchTradition = true } = {}) {
  const innateEntries = (actor.items ?? []).filter((item) =>
    item.type === 'spellcastingEntry' && item.system?.prepared?.value === 'innate');
  const existing = matchTradition
    ? innateEntries.find((item) => item.system?.tradition?.value === tradition)
    : innateEntries[0];
  if (existing) return existing;

  const created = await actor.createEmbeddedDocuments('Item', [{
    name: 'Innate Spells',
    type: 'spellcastingEntry',
    system: {
      tradition: { value: tradition ?? 'arcane' },
      prepared: { value: 'innate' },
      ability: { value: 'cha' },
      proficiency: { value: 1 },
    },
  }]);
  return created[0];
}
