# Questionnaire gate (`src/questionnaire/`)

[← Back to root README](../../README.md)

With `general.questionnaire.url` set ([ADR 0012](../../docs/adr/0012-questionnaire-is-a-separate-app-sharing-the-backend.md)), the diary asks the backend how far the Respondent is with the questionnaire and blocks until it is `submitted`. Behaviour: [`docs/design/flows/questionnaire-gate.md`](../../docs/design/flows/questionnaire-gate.md). With the setting absent none of this runs.

| File         | Role                                                                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gate.js`    | `fetchProgress` (`GET /progress`, never throws), `createGate` (follows the login session), `appGateStatus` (the observable components read), `questionnaireLink`. |
| `appGate.js` | Starts the one gate for the running study; `null` when there is no questionnaire.                                                                                 |

The dialog is `<el-questionnaire-gate>` (`src/components/questionnaireGate/`), opened by `DynamicTimelineUI`. The login token goes to the questionnaire only in the URL fragment, built when the button is pressed.
