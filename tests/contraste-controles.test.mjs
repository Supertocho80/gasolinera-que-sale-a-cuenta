import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const styles = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const selectorCss = fs.readFileSync(path.join(ROOT, 'src/selector-coche.css'), 'utf8');

function luminancia(hex) {
  const limpio = hex.trim().replace(/^#/, '');
  assert.match(limpio, /^[0-9a-f]{6}$/i, `Color hex inválido: ${hex}`);
  const n = parseInt(limpio, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratioContraste(hexA, hexB) {
  const la = luminancia(hexA);
  const lb = luminancia(hexB);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function extraerVars(bloque) {
  const vars = {};
  for (const m of bloque.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-f]{6})\s*;/gi)) {
    vars[m[1]] = m[2].toLowerCase();
  }
  return vars;
}

function extraerBloquesTema(css) {
  const lightMatch = css.match(/:root\s*\{([^}]*)\}/);
  const darkAttrMatch = css.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/);
  const darkMediaMatch = css.match(
    /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([^}]*)\}/
  );
  assert.ok(lightMatch, 'falta bloque :root en styles.css');
  assert.ok(darkAttrMatch, 'falta bloque :root[data-theme="dark"] en styles.css');
  assert.ok(darkMediaMatch, 'falta bloque @media (prefers-color-scheme: dark) en styles.css');
  return [
    { nombre: ':root (claro)', vars: extraerVars(lightMatch[1]), lineEsperado: '#d6cebe' },
    { nombre: ':root[data-theme="dark"]', vars: extraerVars(darkAttrMatch[1]), lineEsperado: '#3d3933' },
    { nombre: '@media (prefers-color-scheme: dark)', vars: extraerVars(darkMediaMatch[1]), lineEsperado: '#3d3933' },
  ];
}

describe('Contraste WCAG 1.4.11 de bordes de controles (--control-line) y placeholders', () => {
  it('mantiene --line intacto y define --control-line con ratio >= 3:1 frente a --bg, --surface y --chip en los tres bloques de tema', () => {
    const bloques = extraerBloquesTema(styles);
    for (const { nombre, vars, lineEsperado } of bloques) {
      assert.equal(vars.line, lineEsperado, `${nombre}: --line no debe cambiar`);
      assert.ok(vars['control-line'], `${nombre}: falta --control-line`);
      for (const fondo of ['bg', 'surface', 'chip']) {
        const ratio = ratioContraste(vars['control-line'], vars[fondo]);
        assert.ok(
          ratio >= 3.0,
          `${nombre}: --control-line (${vars['control-line']}) vs --${fondo} (${vars[fondo]}) = ${ratio.toFixed(2)}:1 (< 3:1)`
        );
      }
    }
  });

  it('el texto de placeholder usa --muted con opacity: 1 y tiene contraste >= 4.5:1 en los tres bloques', () => {
    assert.match(
      styles,
      /input::placeholder[\s\S]{0,80}color:\s*var\(--muted\)[\s\S]{0,40}opacity:\s*1/,
      'styles.css debe fijar color: var(--muted) y opacity: 1 en ::placeholder'
    );
    const bloques = extraerBloquesTema(styles);
    for (const { nombre, vars } of bloques) {
      for (const fondo of ['bg', 'surface', 'chip']) {
        const ratio = ratioContraste(vars.muted, vars[fondo]);
        assert.ok(
          ratio >= 4.5,
          `${nombre}: placeholder --muted (${vars.muted}) vs --${fondo} (${vars[fondo]}) = ${ratio.toFixed(2)}:1 (< 4.5:1)`
        );
      }
    }
  });

  it('aplica --control-line a bordes de controles interactivos y conserva --line en tarjetas y separadores', () => {
    // Controles interactivos en styles.css
    assert.match(styles, /input\[type="text"\][\s\S]{0,200}border:\s*1px solid var\(--control-line\)/);
    assert.match(styles, /\.btn\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);
    assert.match(styles, /\.seg button\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);
    assert.match(styles, /\.unit-seg\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);
    assert.match(styles, /\.car\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);
    assert.match(styles, /\.map-toggle\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);
    assert.match(styles, /\.nav-opt\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);
    assert.match(styles, /\.suggestion-field textarea\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);
    assert.match(styles, /\.suggestion-field select\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);

    // Controles interactivos en src/selector-coche.css
    assert.match(selectorCss, /\.sc-select,\s*\.sc-input\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);
    assert.match(selectorCss, /\.sc-btn,\s*\.sc-retry\s*\{[^}]*border:\s*1px solid var\(--control-line\)/);

    // Tarjetas y separadores mantienen --line
    assert.match(styles, /\.answer-card,\s*\.answer-skeleton\s*\{[^}]*border:\s*1px solid var\(--line\)/);
    assert.match(styles, /\.quick\s*\{[^}]*border:\s*1px solid var\(--line\)/);
    assert.match(styles, /\.station\s*\{[^}]*border-top:\s*1px solid var\(--line\)/);
    assert.match(selectorCss, /\.sc-box\s*\{[^}]*border:\s*1px solid var\(--line\)/);
  });
});
