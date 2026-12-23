import { readFileSync } from 'node:fs';
import {
  recordIncomingReviewRequest,
  registerReviewRequestQuery,
  submitReviewRequest,
} from '../../../scripts/access/review-requests.js';

const QUERY = 'pf2e-leveler.recordReviewRequest';
const item = { uuid: 'Item.fireball', name: 'Fireball' };
const actor = { id: 'actor1', name: 'Ezren' };

describe('review request delivery', () => {
  const originals = {};
  let stored;
  let whispers;

  beforeEach(() => {
    for (const key of ['settings', 'user', 'users', 'messages']) originals[key] = global.game[key];
    originals.CONFIG = global.CONFIG;
    originals.ChatMessage = global.ChatMessage;
    originals.utils = global.foundry.utils;
    stored = [];
    whispers = [];

    global.CONFIG = { ...global.CONFIG, queries: {} };
    global.game.settings = {
      get: (_module, key) => (key === 'reviewWorkflowMode' ? 'optional' : stored),
      set: async (_module, _key, value) => { stored = value; },
    };
    global.game.user = { id: 'player1', name: 'Bob', isGM: false };
    global.foundry.utils = { ...global.foundry.utils, randomID: () => 'req1', escapeHTML: (text) => text };
    global.ChatMessage = {
      getWhisperRecipients: () => [{ id: 'gm1' }],
      create: async (data) => { whispers.push(data); },
    };
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    for (const key of ['settings', 'user', 'users', 'messages']) global.game[key] = originals[key];
    global.CONFIG = originals.CONFIG;
    global.ChatMessage = originals.ChatMessage;
    global.foundry.utils = originals.utils;
    jest.restoreAllMocks();
  });

  // Stands in for Foundry: a query runs the handler registered under that name on the other client.
  const connectGM = (query) => {
    const calls = [];
    global.game.users = {
      activeGM: {
        id: 'gm1',
        query: async (name, data, options) => {
          calls.push({ name, options });
          if (query) return query();
          if (!(name in global.CONFIG.queries)) throw new Error(`User query '${name}' is not registered`);
          return global.CONFIG.queries[name](JSON.parse(JSON.stringify(data)), options);
        },
      },
    };
    return calls;
  };

  it("stores a player's request through the active GM without a whisper", async () => {
    registerReviewRequestQuery();
    const calls = connectGM();

    await submitReviewRequest({ item, actor, note: 'please' });

    expect(calls.map((call) => call.name)).toEqual([QUERY]);
    expect(stored).toEqual([
      expect.objectContaining({ id: 'req1', actorId: 'actor1', itemName: 'Fireball', requesterUserId: 'player1', note: 'please' }),
    ]);
    expect(whispers).toEqual([]);
  });

  it('gives the GM a limited time to answer, so a dropped GM cannot swallow the request', async () => {
    registerReviewRequestQuery();
    const calls = connectGM();

    await submitReviewRequest({ item, actor });

    expect(calls[0].options.timeout).toBeGreaterThan(0);
  });

  it.each([
    ['no GM is connected', () => { global.game.users = { activeGM: null }; }],
    ['the query fails', () => connectGM(async () => { throw new Error('You do not have permission to query users'); })],
  ])('whispers the request to the GMs when %s', async (_label, arrange) => {
    registerReviewRequestQuery();
    arrange();

    await submitReviewRequest({ item, actor });

    expect(stored).toEqual([]);
    expect(whispers).toHaveLength(1);
    expect(whispers[0].whisper).toEqual(['gm1']);
    expect(whispers[0].flags['pf2e-leveler'].reviewRequest.id).toBe('req1');
  });

  it("stores a GM's own request on their own client", async () => {
    registerReviewRequestQuery();
    const calls = connectGM();
    global.game.user = { id: 'gm2', name: 'Assistant', isGM: true };

    await submitReviewRequest({ item, actor });

    expect(calls).toEqual([]);
    expect(stored.map((request) => request.id)).toEqual(['req1']);
  });

  it('does not store a request twice when it already arrived by whisper', async () => {
    stored = [{ id: 'req1', status: 'resolved' }];

    await recordIncomingReviewRequest({ id: 'req1', status: 'pending' });

    expect(stored).toEqual([{ id: 'req1', status: 'resolved' }]);
  });

  it('does not ask for socketlib in the manifest', () => {
    expect(readFileSync('module.json', 'utf8')).not.toContain('socketlib');
  });
});
