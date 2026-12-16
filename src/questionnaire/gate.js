// Where the Respondent stands with the study's questionnaire, which the diary
// asks the backend before it lets them in (docs/adr/0012, Decisions 2 and 3;
// docs/design/flows/questionnaire-gate.md). One small observable, like
// src/sync/syncStatus.js, so components read it without knowing how it is made.

// Everything the backend can say (GET /progress) plus the three states of the
// check itself. Only SUBMITTED lets the Respondent into the diary.
export const GATE = {
  // not logged in, or the study has no questionnaire: nothing to say
  IDLE: 'idle',
  CHECKING: 'checking',
  // the answer could not be had (or not understood): never lets anyone through
  CHECK_FAILED: 'check-failed',
  NOT_STARTED: 'not started',
  IN_PROGRESS: 'in progress',
  SUBMITTED: 'submitted',
  INELIGIBLE: 'ineligible',
};

const FROM_BACKEND = new Set([GATE.NOT_STARTED, GATE.IN_PROGRESS, GATE.SUBMITTED, GATE.INELIGIBLE]);

// the states in which the diary must not be shown
export const BLOCKS_DIARY = new Set([
  GATE.CHECKING,
  GATE.CHECK_FAILED,
  GATE.NOT_STARTED,
  GATE.IN_PROGRESS,
  GATE.INELIGIBLE,
]);

// -> { ok: true, state } | { ok: false, reason: 'network' | 'unauthorized' | 'server' }
// Never throws. A state the diary does not know is a 'server' failure: the
// Respondent stays blocked rather than being let in on a guess.
export async function fetchProgress({ backendUrl, token, experimentID, fetchFn = fetch }) {
  let response;
  try {
    response = await fetchFn(
      `${backendUrl}/progress?experimentID=${encodeURIComponent(experimentID)}`,
      { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
    );
  } catch {
    return { ok: false, reason: 'network' };
  }
  if (response.status === 401) {
    return { ok: false, reason: 'unauthorized' };
  }
  if (!response.ok) {
    return { ok: false, reason: 'server' };
  }
  let body;
  try {
    body = await response.json();
  } catch {
    return { ok: false, reason: 'server' };
  }
  return FROM_BACKEND.has(body?.questionnaire)
    ? { ok: true, state: body.questionnaire }
    : { ok: false, reason: 'server' };
}

// where the questionnaire app is opened, with the login token in the fragment
// only (the fragment is never sent to the questionnaire's host)
export function questionnaireLink(url, token) {
  return `${url}#token=${encodeURIComponent(token)}`;
}

export function createGateStatus() {
  let current = GATE.IDLE;
  let retryHandler = null;
  const subscribers = new Set();
  return {
    get: () => current,
    set(next) {
      if (next === current) {
        return;
      }
      current = next;
      [...subscribers].forEach((fn) => fn(current));
    },
    subscribe(fn) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    setRetryHandler(fn) {
      retryHandler = fn;
    },
    retry() {
      retryHandler?.();
    },
  };
}

export const appGateStatus = createGateStatus();

// Follows the login session: asks the backend at each login (and for a login
// restored after a reload) and says IDLE when nobody is logged in. An answer
// that arrives after the login changed is dropped.
export function createGate({ session, status, backendUrl, experimentID, fetchFn }) {
  let epoch = 0;

  async function check() {
    const token = session.getToken();
    if (!token) {
      return;
    }
    const mine = ++epoch;
    status.set(GATE.CHECKING);
    const result = await fetchProgress({ backendUrl, token, experimentID, fetchFn });
    if (mine !== epoch) {
      return;
    }
    if (result.ok) {
      status.set(result.state);
      return;
    }
    status.set(GATE.CHECK_FAILED);
    if (result.reason === 'unauthorized') {
      // the login has run out or was ended: let the session notice
      session.check();
    }
  }

  return {
    start() {
      status.setRetryHandler(check);
      session.subscribe((view, reason) => {
        if (reason === 'login') {
          check();
        } else {
          epoch += 1;
          status.set(GATE.IDLE);
        }
      });
      if (session.get()) {
        check();
      }
    },
    check,
  };
}
