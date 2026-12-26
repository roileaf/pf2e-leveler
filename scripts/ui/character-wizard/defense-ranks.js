const DEFENSE_CATEGORIES = ['unarmored', 'light', 'medium', 'heavy'];
const DEFENSE_RANK_PATH = /^system\.proficiencies\.defenses\.(unarmored|light|medium|heavy)\.rank$/u;
const DEFENSE_RANK_REFERENCE = /^@actor\.system\.proficiencies\.defenses\.(unarmored|light|medium|heavy)\.rank$/u;

// The actor has no class while the wizard is open, so its own ranks are not enough: training from
// the selected classes and subclasses has to be read from their documents.
export async function getDefenseRanks(wizard, { resolveDocument, matchesGrantPredicate }) {
  const ranks = Object.fromEntries(DEFENSE_CATEGORIES.map((category) => [category, getActorDefenseRank(wizard?.actor, category)]));
  const references = [];
  const scanned = new Set();

  const raise = (category, rank) => {
    const value = Number(rank);
    if (Number.isFinite(value)) ranks[category] = Math.max(ranks[category], value);
  };

  const collect = async (uuid) => {
    if (typeof uuid !== 'string' || !uuid || uuid.includes('{') || scanned.has(uuid)) return;
    scanned.add(uuid);
    const system = (await resolveDocument(wizard, uuid))?.system;
    if (!system) return;

    for (const category of DEFENSE_CATEGORIES) {
      raise(category, system.defenses?.[category]);
      raise(category, system.subfeatures?.proficiencies?.[category]?.rank);
    }

    for (const rule of system.rules ?? []) {
      if (rule?.key === 'GrantItem' && matchesGrantPredicate(rule, wizard)) {
        await collect(rule.uuid);
      } else if (rule?.key === 'ActiveEffectLike' && !rule.predicate) {
        const category = String(rule.path ?? '').match(DEFENSE_RANK_PATH)?.[1];
        const source = String(rule.value ?? '').match(DEFENSE_RANK_REFERENCE)?.[1];
        if (category && source) references.push({ category, source });
        else if (category) raise(category, rule.value);
        // Cleric doctrines name their 1st-level feature in an actor flag that the class then grants.
        else await collect(rule.value?.firstDoctrine);
      }
    }
  };

  const { class: primaryClass, dualClass, subclass, dualSubclass, classArchetype, dualClassArchetype } = wizard?.data ?? {};
  for (const entry of [primaryClass, dualClass, subclass, dualSubclass, classArchetype, dualClassArchetype]) {
    await collect(entry?.uuid);
  }
  for (const { category, source } of references) raise(category, ranks[source]);

  return ranks;
}

function getActorDefenseRank(actor, category) {
  const entry = actor?.system?.proficiencies?.defenses?.[category] ?? actor?.system?.defenses?.[category] ?? null;
  const rank = Number(entry?.rank ?? entry?.value ?? entry);
  return Number.isFinite(rank) ? rank : 0;
}
