// PF2e stores "no limit" as null in source data and as Infinity on prepared documents.
// Plan entries may carry maxTakable at the top level instead of under system.
export function isRepeatableFeat(feat) {
  const raw = feat?.system && 'maxTakable' in feat.system ? feat.system.maxTakable : feat?.maxTakable;
  const limit = raw !== null && typeof raw === 'object' ? raw.value : raw;
  if (limit === null || limit === Infinity) return true;
  return Number(limit) > 1;
}
