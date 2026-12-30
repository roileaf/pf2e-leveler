import { CharacterWizard } from '../../../scripts/ui/character-wizard/index.js';
import { applyCreation } from '../../../scripts/creation/apply-creation.js';

jest.mock('../../../scripts/creation/creation-store.js', () => ({
  getCreationData: jest.fn(() => null),
  saveCreationData: jest.fn(),
  clearCreationData: jest.fn(),
}));

jest.mock('../../../scripts/creation/apply-creation.js', () => ({ applyCreation: jest.fn() }));

const item = (type, name, { uuid = name, location = null, flags = {} } = {}) => ({ type, name, sourceId: uuid, flags, system: { location } });

describe('issue #139: running character creation again', () => {
  let confirm;

  beforeEach(() => {
    applyCreation.mockClear();
    foundry.utils.escapeHTML = (text) => String(text).replace(/</g, '&lt;');
    confirm = jest.spyOn(foundry.applications.api.DialogV2, 'confirm').mockResolvedValue(false);
  });

  afterEach(() => confirm.mockRestore());

  const askWith = async (items, data = {}) => {
    const actor = createMockActor();
    actor.items = items;
    const wizard = new CharacterWizard(actor);
    Object.assign(wizard.data, data);
    await wizard._apply();
    return confirm.mock.calls[0][0].content;
  };

  test('lists the feats, spells and equipment that would be there twice', async () => {
    const content = await askWith([
      item('feat', 'Angelkin', { location: 'ancestry-1' }),
      item('spell', 'Daze', { location: { value: 'entry' } }),
      item('spell', 'Curriculum Spell', { location: { value: 'entry' } }),
      item('weapon', 'Longsword'),
      item('armor', 'Permanent Armor'),
      item('action', 'Impulse'),
    ], {
      ancestryFeat: { uuid: 'Angelkin' },
      spells: { cantrips: [{ uuid: 'Daze' }], rank1: [] },
      curriculumSpells: { cantrips: [], rank1: [{ uuid: 'Curriculum Spell' }] },
      equipment: [{ uuid: 'Longsword', quantity: 1 }],
      permanentItems: [null, { uuid: 'Permanent Armor' }],
      kineticImpulses: [{ uuid: 'Impulse' }],
    });

    expect(content).toContain('REAPPLY_WARNING');
    for (const name of ['Angelkin', 'Daze', 'Curriculum Spell', 'Longsword', 'Permanent Armor', 'Impulse']) expect(content).toContain(`<li>${name}</li>`);
    expect(applyCreation).not.toHaveBeenCalled();
  });

  test('lists the old feat when another one was picked now', async () => {
    const content = await askWith([item('feat', 'Old Feat', { location: 'class-1' })], { classFeat: { uuid: 'New Feat' } });

    expect(content).toContain('<li>Old Feat</li>');
  });

  test('item names are escaped', async () => {
    expect(await askWith([item('feat', '<img>', { location: 'class-1' })])).toContain('<li>&lt;img></li>');
  });

  test.each([
    ['an empty sheet', []],
    ['parts PF2e replaces', ['ancestry', 'heritage', 'background', 'class', 'deity'].map((type) => item(type, type))],
    ['granted feats', [item('feat', 'Granted', { location: 'class-1', flags: { pf2e: { grantedBy: { id: 'x' } } } })]],
    ['feats of later levels and own gear', [item('feat', 'Later', { location: 'class-11' }), item('weapon', 'Found Sword')]],
  ])('does not warn for %s', async (_case, items) => {
    const picks = Object.fromEntries(['ancestry', 'heritage', 'background', 'class', 'deity'].map((type) => [type, { uuid: type, slug: type }]));

    expect(await askWith(items, picks)).not.toContain('REAPPLY_WARNING');
  });

  test('still applies when confirmed', async () => {
    confirm.mockResolvedValue(true);
    await askWith([item('feat', 'Angelkin', { location: 'ancestry-1' })]);

    expect(applyCreation).toHaveBeenCalledTimes(1);
  });
});
