import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const { requestLogout } = vi.hoisted(() => ({ requestLogout: vi.fn() }));
vi.mock('../../sync/appSync', () => ({ requestLogout }));

import './questionnaireGate';
import { appSession } from '../../auth/session';
import { appGateStatus, GATE } from '../../questionnaire/gate';

const URL_ = 'https://org.github.io/ELiDDI_questionnaire/';
let element;
let originalGeneral;
const assign = vi.fn();

beforeEach(() => {
  originalGeneral = GLOBALS.DATA.general;
  GLOBALS.DATA.general = {
    ...originalGeneral,
    server_accounts: true,
    backend_url: 'https://diary.example.org',
    questionnaire: { url: URL_ },
  };
  vi.stubGlobal('location', { assign });
  appSession.start({
    token: 'secret-token',
    respondentId: 'r-1',
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  element = document.createElement('el-questionnaire-gate');
  document.body.appendChild(element);
});
afterEach(() => {
  element.remove();
  appSession.end('logout');
  appGateStatus.set(GATE.IDLE);
  GLOBALS.DATA.general = originalGeneral;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const buttons = () => [...element.querySelectorAll('button')].map((b) => b.textContent);
const press = (action) => element.querySelector(`[data-gate="${action}"]`).click();

describe('el-questionnaire-gate', () => {
  it('says it is checking, with only Log out', () => {
    appGateStatus.set(GATE.CHECKING);
    expect(element.textContent).toContain('Checking your questionnaire');
    expect(buttons()).toEqual(['Log out']);
  });

  it('asks a Respondent who has not started to start, and opens it in the same tab with the token in the fragment', () => {
    appGateStatus.set(GATE.NOT_STARTED);
    expect(element.textContent).toContain('complete the questionnaire before');
    expect(buttons()).toEqual(['Start the questionnaire', 'Log out']);

    press('open');

    expect(assign).toHaveBeenCalledWith(`${URL_}#token=secret-token`);
  });

  it('offers Continue when in progress', () => {
    appGateStatus.set(GATE.IN_PROGRESS);
    expect(buttons()).toEqual(['Continue the questionnaire', 'Log out']);
  });

  it('never puts the token in the markup', () => {
    appGateStatus.set(GATE.NOT_STARTED);
    expect(element.innerHTML).not.toContain('secret-token');
  });

  it('thanks an ineligible Respondent and offers no way into the diary or questionnaire', () => {
    appGateStatus.set(GATE.INELIGIBLE);
    expect(element.textContent).toContain('cannot take part');
    expect(buttons()).toEqual(['Log out']);
  });

  it('says it could not check, and Try again asks again', () => {
    const retry = vi.fn();
    appGateStatus.setRetryHandler(retry);
    appGateStatus.set(GATE.CHECK_FAILED);
    expect(element.textContent).toContain('could not check');
    expect(buttons()).toEqual(['Try again', 'Log out']);

    press('retry');

    expect(retry).toHaveBeenCalled();
  });

  it('logs out through the normal logout', () => {
    appGateStatus.set(GATE.NOT_STARTED);
    press('logout');
    expect(requestLogout).toHaveBeenCalled();
  });

  it('is a labelled status region so changes are announced', () => {
    expect(element.querySelector('[role="status"]')).not.toBeNull();
  });
});
