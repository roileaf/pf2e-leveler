import { loadPackEntries, resolvePackDocument, toPackEntry } from '../../../scripts/compendiums/pack-entries.js';

describe('loadPackEntries', () => {
  test('reads the index with the requested fields instead of building documents', async () => {
    const getDocuments = jest.fn();
    const getIndex = jest.fn(async () => [
      { _id: 'abc', uuid: 'Compendium.pf2e.feats-srd.Item.abc', name: 'Toughness', system: { slug: 'toughness', level: { value: 1 } } },
    ]);
    const pack = { collection: 'pf2e.feats-srd', getIndex, getDocuments };

    const entries = await loadPackEntries(pack, ['system.level.value']);

    expect(getDocuments).not.toHaveBeenCalled();
    expect(getIndex.mock.calls[0][0].fields).toEqual(expect.arrayContaining(['system.level.value', 'system.slug', 'type']));
    expect(entries[0]).toMatchObject({ id: 'abc', slug: 'toughness', name: 'Toughness', system: { level: { value: 1 } } });
  });

  test('falls back to documents for a pack without an index api', async () => {
    const docs = [{ uuid: 'x', name: 'X' }];
    expect(await loadPackEntries({ getDocuments: async () => docs })).toEqual(docs);
  });

  test('never hands out the shared index entry itself', async () => {
    const shared = { _id: 'a', system: {} };
    const [entry] = await loadPackEntries({ collection: 'p.q', getIndex: async () => [shared] });
    entry.sourcePack = 'p.q';
    expect(shared.sourcePack).toBeUndefined();
    expect(entry.uuid).toBe('Compendium.p.q.Item.a');
  });
});

describe('toPackEntry / resolvePackDocument', () => {
  afterEach(() => {
    delete global.fromUuid;
  });

  test('exposes the document-like aliases pickers read', () => {
    const entry = toPackEntry(
      { _id: 'z', _stats: { compendiumSource: 'Compendium.pf2e.feats-srd.Item.orig' }, system: { slug: 's' } },
      { collection: 'my-module.feats' },
    );
    expect(entry).toMatchObject({ id: 'z', slug: 's', sourceId: 'Compendium.my-module.feats.Item.z', flags: {} });
  });

  test('resolves the full document by uuid, keeping the entry when it cannot', async () => {
    const doc = { uuid: 'u', system: { rules: [] } };
    global.fromUuid = jest.fn(async (uuid) => (uuid === 'u' ? doc : null));
    expect(await resolvePackDocument({ uuid: 'u' })).toBe(doc);
    const missing = { uuid: 'gone' };
    expect(await resolvePackDocument(missing)).toBe(missing);
  });
});
