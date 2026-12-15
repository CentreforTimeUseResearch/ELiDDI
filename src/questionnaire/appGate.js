// Starts the questionnaire gate when the study has a questionnaire
// (general.questionnaire.url); otherwise it does nothing at all. Imported by
// the components that read the gate.
import { accounts, experimentID, questionnaire } from '../config/appConfig';
import { appSession } from '../auth/session';
import { appGateStatus, createGate } from './gate';

const config = questionnaire();

export const appGate = config
  ? createGate({
      session: appSession,
      status: appGateStatus,
      backendUrl: accounts().backendUrl,
      experimentID: experimentID(),
      fetchFn: (...args) => fetch(...args),
    })
  : null;

appGate?.start();
