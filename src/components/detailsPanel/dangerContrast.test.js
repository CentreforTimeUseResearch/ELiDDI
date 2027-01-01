import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// #546: danger red on the details panel's dark tile was 2.74:1 (#d11919 on #272729), under the
// 4.5:1 text needs and the 3:1 its border needs. The panel redefines --color-danger with a lighter
// red; this keeps the pair readable if either colour is changed.

const styleCss = readFileSync('src/style.css', 'utf8');
const panelCss = readFileSync('src/components/detailsPanel/detailsPanel.css', 'utf8');

function token(name) {
  const match = styleCss.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  if (!match) throw new Error(`--${name} is not a hex colour in style.css`);
  return match[1];
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('danger red on the details panel', () => {
  it('is at least 4.5:1 on the panel background', () => {
    expect(
      contrast(token('color-danger-on-dark'), token('color-surface-tile'))
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('is what the panel uses for --color-danger', () => {
    expect(panelCss).toMatch(
      /el-details-panel\s*\{[^}]*--color-danger:\s*var\(--color-danger-on-dark\)/
    );
  });

  it('leaves the ordinary danger red for light surfaces, and it is readable there', () => {
    expect(contrast(token('color-danger'), '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });
});
