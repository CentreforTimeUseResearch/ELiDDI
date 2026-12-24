import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { installSvgTemplates } from '../testing/svgTemplates';
import './dynamicTimelineUI/dynamicTimelineUI';

// #388: a dialog with no name is announced as just "dialog". Every <el-dialog>
// is given one through its `label` prop (DialogWidget sets it as aria-label),
// reusing the heading's catalogue key where the dialog has a heading so the
// name is exactly what is on screen.

const SRC = join(import.meta.dirname, '..');
function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.js') && !entry.name.includes('.test.') ? [path] : [];
  });
}

describe('every <el-dialog> has an accessible name', () => {
  // the source scan sees what a mount cannot: the login and questionnaire
  // dialogs only exist for some studies' configs. Each <el-dialog ...> tag
  // runs to its closing tag; `\blabel:` does not match `closeLabel:`.
  it('passes a label prop wherever the markup creates one', () => {
    const unnamed = [];
    let seen = 0;
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      for (const [tag] of text.matchAll(/<el-dialog[\s\S]*?<\/el-dialog>/g)) {
        seen++;
        if (!/\blabel:/.test(tag)) {
          unnamed.push(`${file.replace(SRC, 'src')}: ${tag.slice(0, 60).replace(/\s+/g, ' ')}`);
        }
      }
    }
    expect(seen).toBeGreaterThanOrEqual(8); // the scan is finding them
    expect(unnamed).toEqual([]);
  });

  describe('with the whole app mounted', () => {
    let app;
    beforeEach(() => {
      installSvgTemplates();
      document.body.innerHTML = '';
      window.matchMedia = () => ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      });
      app = document.createElement('el-dynamic-timeline');
      document.body.appendChild(app);
    });
    afterEach(() => {
      app.remove();
      delete window.matchMedia;
    });

    it('names each dialog, with the words the Respondent sees', () => {
      const names = Object.fromEntries(
        [...document.querySelectorAll('el-dialog')].map((el) => [
          el.id || '(confirm)',
          el.querySelector('dialog').getAttribute('aria-label'),
        ])
      );
      expect(names).toEqual({
        dialog: 'Instructions',
        'date-dialog': 'Choose a day',
        'shortcuts-dialog': 'Keyboard shortcuts',
        'reset-dialog': 'Clear this day',
        'discard-dialog': 'Complete this day and delete the others?',
        '(confirm)': 'Are you sure?',
      });
    });
  });
});
