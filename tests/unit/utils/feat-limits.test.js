import { isRepeatableFeat } from '../../../scripts/utils/feat-limits.js';

describe('isRepeatableFeat', () => {
  test.each([
    ['no limit in source data', { system: { maxTakable: null } }, true],
    ['no limit on a prepared document', { system: { maxTakable: Infinity } }, true],
    ['a limit above one', { system: { maxTakable: 3 } }, true],
    ['a take-once feat', { system: { maxTakable: 1 } }, false],
    ['a limit on a plain entry', { maxTakable: 2 }, true],
    ['a limit wrapped in a value object', { system: { maxTakable: { value: 2 } } }, true],
    ['no limit field at all', { system: {} }, false],
    ['nothing', null, false],
  ])('%s', (_label, feat, expected) => {
    expect(isRepeatableFeat(feat)).toBe(expected);
  });
});
