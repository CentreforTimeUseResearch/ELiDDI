// The two files a study publishes beside index.html so the ELiDDI backend can
// render the no-JS diary from them (ADR 0010):
//
//   config.json    the study config, byte for byte as the page embeds it
//   messages.json  the no-JS diary's words ("noJs.*") in the study's language
//                  (English filling any gap), a flat { key: text } object
//
// Pure, like generateNoJs.js: the Vite plugin in vite.config.js writes them.
import { catalogueFor } from '../../src/i18n/i18n.js';

export const STUDY_FILES = ['config.json', 'messages.json'];

// configJson: the study config as JSON text. -> { 'config.json': text, 'messages.json': text }
export function studyFiles(configJson) {
  const language = JSON.parse(configJson).general?.language;
  const messages = Object.fromEntries(
    Object.entries(catalogueFor(language)).filter(([key]) => key.startsWith('noJs.'))
  );
  return {
    'config.json': configJson,
    'messages.json': `${JSON.stringify(messages, null, 2)}\n`,
  };
}
