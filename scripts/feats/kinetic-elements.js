const KINETIC_ELEMENTS = ['air', 'earth', 'fire', 'metal', 'water', 'wood'];

// A kineticist's elements come from its gates: owned or planned "<element>-gate" features, plus what
// PF2e already put in the actor's kineticist flags.
export function collectKineticElements(actor, buildState) {
  const elements = new Set();
  for (const entry of actor?.flags?.system?.kineticist?.elements ?? []) {
    const value = String(entry?.value ?? entry ?? '').toLowerCase();
    if (KINETIC_ELEMENTS.includes(value)) elements.add(value);
  }
  const features = buildState?.classFeatures ?? new Set();
  for (const element of KINETIC_ELEMENTS) {
    if (features.has(`${element}-gate`)) elements.add(element);
  }
  return elements;
}

// Impulses need their element; a composite impulse needs every one of its elements.
export function filterImpulsesByKineticElements(feats, actor, buildState) {
  const elements = collectKineticElements(actor, buildState);
  if (elements.size === 0) return feats;

  return feats.filter((feat) => {
    const traits = (feat?.system?.traits?.value ?? []).map((trait) => String(trait).toLowerCase());
    if (!traits.includes('impulse')) return true;
    return traits.filter((trait) => KINETIC_ELEMENTS.includes(trait)).every((trait) => elements.has(trait));
  });
}
