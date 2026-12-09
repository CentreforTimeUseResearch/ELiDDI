// Where a build gets its study config: the ACTIONS_ENV environment variable
// when set (a deploy's injected config), otherwise config/config.json. Shared
// by the no-JS generator CLI and the Vite plugin that publishes config.json
// and messages.json, so the two can never read different configs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// (import.meta.url as a string: `new URL()` is jsdom's under vitest, which fileURLToPath refuses)
export const CONFIG_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config/config.json'
);

// -> { source, json }: where it came from (for error messages) and the JSON text
export function readConfigJson(env = process.env) {
  const injected = env.ACTIONS_ENV;
  return injected
    ? { source: 'ACTIONS_ENV', json: injected }
    : { source: CONFIG_PATH, json: fs.readFileSync(CONFIG_PATH, 'utf8') };
}
