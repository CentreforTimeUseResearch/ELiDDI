import { describe, it, expect, vi } from 'vitest';
import { createSession } from '../auth/session';
import { createGate, createGateStatus, fetchProgress, GATE, questionnaireLink } from './gate';

const BACKEND = 'https://diary.example.org';
const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => {
    if (body === undefined) throw new SyntaxError('no body');
    return body;
  },
});
const stub = (response) => vi.fn().mockResolvedValue(response);
const ask = (fetchFn) =>
  fetchProgress({ backendUrl: BACKEND, token: 'tok', experimentID: 'study-1', fetchFn });

describe('fetchProgress', () => {
  it('asks with the token and the study, and never from the cache', async () => {
    const fetchFn = stub(reply(200, { questionnaire: 'submitted' }));

    await ask(fetchFn);

    expect(fetchFn.mock.calls[0][0]).toBe(`${BACKEND}/progress?experimentID=study-1`);
    expect(fetchFn.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(fetchFn.mock.calls[0][1].cache).toBe('no-store');
  });

  it.each(['not started', 'in progress', 'submitted', 'ineligible'])(
    'returns %s as the backend says it',
    async (state) => {
      expect(await ask(stub(reply(200, { questionnaire: state })))).toEqual({ ok: true, state });
    }
  );

  it.each([
    ['a network failure', () => vi.fn().mockRejectedValue(new TypeError('x')), 'network'],
    ['a 401', () => stub(reply(401, {})), 'unauthorized'],
    ['a 500', () => stub(reply(500, {})), 'server'],
    ['a 403', () => stub(reply(403, {})), 'server'],
    ['a body that is not JSON', () => stub(reply(200, undefined)), 'server'],
    ['a state it does not know', () => stub(reply(200, { questionnaire: 'maybe' })), 'server'],
    ['no state', () => stub(reply(200, {})), 'server'],
  ])('fails on %s, never letting anyone through', async (_, makeFetch, reason) => {
    expect(await ask(makeFetch())).toEqual({ ok: false, reason });
  });
});

describe('questionnaireLink', () => {
  it('puts the token in the fragment only', () => {
    const link = questionnaireLink('https://org.github.io/ELiDDI_questionnaire/', 'a+b/c');
    expect(link).toBe('https://org.github.io/ELiDDI_questionnaire/#token=a%2Bb%2Fc');
    expect(new URL(link).search).toBe('');
  });
});

describe('createGate', () => {
  const FUTURE = new Date(Date.now() + 3600_000).toISOString();
  const login = { token: 'tok', respondentId: 'r-1', expiresAt: FUTURE };
  const setup = (fetchFn) => {
    const session = createSession({ storage: null });
    const status = createGateStatus();
    const gate = createGate({
      session,
      status,
      backendUrl: BACKEND,
      experimentID: 'study-1',
      fetchFn,
    });
    gate.start();
    return { session, status };
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('says nothing while nobody is logged in', () => {
    const { status } = setup(vi.fn());
    expect(status.get()).toBe(GATE.IDLE);
  });

  it.each(['not started', 'in progress', 'submitted', 'ineligible'])(
    'checks at login and ends on %s',
    async (state) => {
      const { session, status } = setup(stub(reply(200, { questionnaire: state })));
      session.start(login);
      expect(status.get()).toBe(GATE.CHECKING);
      await settle();
      expect(status.get()).toBe(state);
    }
  );

  it('checks a login restored from before a reload', async () => {
    const storage = new Map();
    const fake = {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    };
    createSession({ storage: fake }).start(login);
    const session = createSession({ storage: fake });
    const status = createGateStatus();
    createGate({
      session,
      status,
      backendUrl: BACKEND,
      experimentID: 'study-1',
      fetchFn: stub(reply(200, { questionnaire: 'in progress' })),
    }).start();
    await settle();
    expect(status.get()).toBe(GATE.IN_PROGRESS);
  });

  it('stays blocked on a failure and lets the Respondent try again', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(reply(503, {}))
      .mockResolvedValueOnce(reply(200, { questionnaire: 'submitted' }));
    const { session, status } = setup(fetchFn);
    session.start(login);
    await settle();
    expect(status.get()).toBe(GATE.CHECK_FAILED);

    status.retry();
    expect(status.get()).toBe(GATE.CHECKING);
    await settle();
    expect(status.get()).toBe(GATE.SUBMITTED);
  });

  it('goes idle when the login ends, and drops an answer that arrives after', async () => {
    let release;
    const fetchFn = vi.fn(
      () =>
        new Promise(
          (resolve) => (release = () => resolve(reply(200, { questionnaire: 'submitted' })))
        )
    );
    const { session, status } = setup(fetchFn);
    session.start(login);
    session.end('logout');
    expect(status.get()).toBe(GATE.IDLE);

    release();
    await settle();
    expect(status.get()).toBe(GATE.IDLE);
  });
});
