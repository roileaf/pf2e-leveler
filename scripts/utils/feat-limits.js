// PF2e stores "no limit" as null in source data and as Infinity on prepared documents.
export function isRepeatableFeat(feat) {
  const maxTakable = feat?.system?.maxTakable;
  if (maxTakable === null || maxTakable === Infinity) return true;
  return Number(maxTakable) > 1;
}
