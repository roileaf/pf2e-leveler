import { MODULE_ID } from '../constants.js';

export const REVIEW_REQUESTS_SETTING = 'reviewRequests';
export const REVIEW_REQUEST_STATUS = { PENDING: 'pending', RESOLVED: 'resolved', DISMISSED: 'dismissed' };
export const REVIEW_WORKFLOW_MODES = { DISABLED: 'disabled', OPTIONAL: 'optional', REQUIRED: 'required' };

const RECORD_REQUEST_QUERY = `${MODULE_ID}.recordReviewRequest`;
// A query to a GM who drops out never settles by itself; past this the request goes out as a whisper.
const RECORD_REQUEST_TIMEOUT = 10_000;

export function buildReviewRequest({ id, ts, itemUuid, itemName, actorId, actorName, requesterUserId, requesterName, note } = {}) {
  return {
    id: id ?? null,
    ts: ts ?? 0,
    status: REVIEW_REQUEST_STATUS.PENDING,
    itemUuid: itemUuid ?? null,
    itemName: itemName ?? '',
    actorId: actorId ?? null,
    actorName: actorName ?? '',
    requesterUserId: requesterUserId ?? null,
    requesterName: requesterName ?? '',
    note: note ?? '',
  };
}

export function addReviewRequest(list, request) {
  return [...(Array.isArray(list) ? list : []), request];
}

export function updateReviewRequestStatus(list, id, status) {
  return (Array.isArray(list) ? list : []).map((entry) => (entry?.id === id ? { ...entry, status } : entry));
}

export function removeReviewRequest(list, id) {
  return (Array.isArray(list) ? list : []).filter((entry) => entry?.id !== id);
}

export function getReviewRequests() {
  try {
    const value = game.settings.get(MODULE_ID, REVIEW_REQUESTS_SETTING);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function isReviewRequestEnabled() {
  return getReviewWorkflowMode() !== REVIEW_WORKFLOW_MODES.DISABLED;
}

export function isReviewApprovalRequired() {
  return getReviewWorkflowMode() === REVIEW_WORKFLOW_MODES.REQUIRED;
}

export function getReviewWorkflowMode() {
  try {
    const mode = game.settings.get(MODULE_ID, 'reviewWorkflowMode');
    if (Object.values(REVIEW_WORKFLOW_MODES).includes(mode)) return mode;

    if (game.settings.get(MODULE_ID, 'requireReviewApproval') === true) return REVIEW_WORKFLOW_MODES.REQUIRED;
    if (game.settings.get(MODULE_ID, 'enableReviewRequests') === true) return REVIEW_WORKFLOW_MODES.OPTIONAL;
    return REVIEW_WORKFLOW_MODES.DISABLED;
  } catch {
    return REVIEW_WORKFLOW_MODES.DISABLED;
  }
}

export function isReviewFeatureActive() {
  return isReviewRequestEnabled();
}

export function hasApprovedReview(actorId) {
  if (!actorId) return false;
  return getReviewRequests().some((req) => req?.actorId === actorId && req?.status === REVIEW_REQUEST_STATUS.RESOLVED);
}

// True when a non-GM must obtain GM approval before applying for this actor and hasn't yet.
export function isApplyBlockedForActor(actor) {
  if (!isReviewApprovalRequired()) return false;
  if (game.user?.isGM === true) return false;
  return !hasApprovedReview(actor?.id ?? null);
}

export function isResponsibleGM() {
  return game.users?.activeGM?.isSelf === true;
}

async function saveReviewRequests(list) {
  await game.settings.set(MODULE_ID, REVIEW_REQUESTS_SETTING, list);
}

export async function importOrphanedReviewRequests() {
  if (!isResponsibleGM()) return;
  const existing = getReviewRequests();
  const existingIds = new Set(existing.map((entry) => entry?.id));
  const orphans = [];
  for (const message of game.messages ?? []) {
    const flagged = message?.flags?.[MODULE_ID]?.reviewRequest;
    if (flagged?.id && !existingIds.has(flagged.id)) {
      orphans.push(flagged);
      existingIds.add(flagged.id);
    }
  }
  if (orphans.length > 0) await saveReviewRequests([...existing, ...orphans]);
}

export async function recordIncomingReviewRequest(request) {
  // Runs on the one GM the query was sent to. The request may already be here from its whisper,
  // when this GM answered too late.
  const existing = getReviewRequests();
  if (existing.some((entry) => entry?.id === request?.id)) return;
  await saveReviewRequests(addReviewRequest(existing, request));
  ui.notifications?.info(
    game.i18n.format('PF2E_LEVELER.REVIEW_REQUEST.RECEIVED', {
      name: request?.requesterName ?? '',
      item: request?.itemName ?? '',
    }),
  );
}

export async function setReviewRequestStatus(id, status) {
  await saveReviewRequests(updateReviewRequestStatus(getReviewRequests(), id, status));
}

export async function deleteReviewRequest(id) {
  await saveReviewRequests(removeReviewRequest(getReviewRequests(), id));
  // Also remove the source GM-whisper (fallback delivery path), else
  // importOrphanedReviewRequests would re-add the request next time the panel opens.
  const message = (game.messages ?? []).find((m) => m?.flags?.[MODULE_ID]?.reviewRequest?.id === id);
  if (message) await message.delete().catch(() => {});
}

export function registerReviewRequestQuery() {
  CONFIG.queries[RECORD_REQUEST_QUERY] = recordIncomingReviewRequest;
}

async function sendToGM(request) {
  if (game.user?.isGM) return recordIncomingReviewRequest(request);
  const gm = game.users?.activeGM;
  if (!gm) throw new Error('No GM is connected');
  return gm.query(RECORD_REQUEST_QUERY, request, { timeout: RECORD_REQUEST_TIMEOUT });
}

export async function promptReviewRequest({ item, actor } = {}) {
  if (!isReviewFeatureActive()) return;
  const note = await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.localize('PF2E_LEVELER.REVIEW_REQUEST.DIALOG_TITLE') },
    content: `<p>${game.i18n.format('PF2E_LEVELER.REVIEW_REQUEST.DIALOG_PROMPT', { item: item?.name ?? '' })}</p>`
      + `<textarea name="note" rows="4" style="width:100%;box-sizing:border-box;"></textarea>`,
    ok: {
      label: game.i18n.localize('PF2E_LEVELER.REVIEW_REQUEST.SUBMIT'),
      callback: (_event, button) => button.form.elements.note?.value ?? '',
    },
    rejectClose: false,
  }).catch(() => null);
  if (note === null || note === undefined) return;
  await submitReviewRequest({ item, actor, note });
}

export async function submitReviewRequest({ item, actor, note } = {}) {
  if (!isReviewFeatureActive()) return null;
  const request = buildReviewRequest({
    id: foundry.utils.randomID(),
    ts: Date.now(),
    itemUuid: item?.uuid ?? null,
    itemName: item?.name ?? '',
    actorId: actor?.id ?? null,
    actorName: actor?.name ?? '',
    requesterUserId: game.user?.id ?? null,
    requesterName: game.user?.name ?? '',
    note: note ?? '',
  });
  try {
    await sendToGM(request);
    ui.notifications?.info(game.i18n.localize('PF2E_LEVELER.REVIEW_REQUEST.SENT'));
  } catch (err) {
    // No GM is connected, the GM didn't answer, or this user may not send queries. The request
    // is NOT lost: deliver it durably as a flagged GM-whisper that the Review Requests panel folds
    // into the stored list the next time a GM opens it.
    console.warn('pf2e-leveler | review request delivered via GM-whisper fallback', err);
    const esc = foundry.utils.escapeHTML;
    await ChatMessage.create({
      whisper: ChatMessage.getWhisperRecipients('GM').map((user) => user.id),
      flags: { [MODULE_ID]: { reviewRequest: request } },
      content: `<p><strong>${esc(request.requesterName)}</strong> requests GM review of <strong>${esc(request.itemName)}</strong>${request.note ? `: ${esc(request.note)}` : ''}</p>`,
    });
    ui.notifications?.info(game.i18n.localize('PF2E_LEVELER.REVIEW_REQUEST.SENT'));
  }
  return request;
}
