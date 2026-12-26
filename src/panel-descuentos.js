import { campoNumerico } from './campo-numerico.js';
import { REGLAS } from './validacion.js';

function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function rowHtml(d, i) {
  const campo = d.type === 'percent' ? 'descuentoPct' : 'descuentoCent';
  const regla = REGLAS[campo];
  const unit = d.type === 'percent' ? '%' : 'cént/l';
  return '<div class="disc"><div class="lbl"><label><input type="checkbox" data-on="' + i + '"' +
    (d.on ? ' checked' : '') + '> <b>' + escHtml(d.label) + '</b></label><small>' + escHtml(d.note) + '</small></div>' +
    '<span class="disc-val"><input type="number" step="0.5" min="' + regla.min + '" max="' + regla.max +
    '" value="' + d.value + '" data-i="' + i + '" inputmode="decimal" aria-label="Descuento ' + escHtml(d.label) +
    '"> ' + unit + '</span></div>';
}

export function renderPanelDescuentos(container, discounts, factoryValues, onChange) {
  if (!container) return;
  const principales = [];
  const otras = [];
  discounts.forEach((d, i) => {
    const factoryVal = factoryValues ? factoryValues[d.label] : d.value;
    if (Number(d.value) === 0 && Number(factoryVal) === 0) {
      otras.push({ d, i });
    } else {
      principales.push({ d, i });
    }
  });

  let html = '<p class="hint disc-legend">cént/l: céntimos menos por litro. %: porcentaje del precio. Un número negativo es un recargo.</p>';
  html += '<div class="disc-grid">' + principales.map(({ d, i }) => rowHtml(d, i)).join('') + '</div>';
  if (otras.length) {
    html += '<details class="disc-others"><summary>Otras marcas sin descuento general (pon el tuyo)</summary>' +
      '<div class="disc-others-list disc-grid">' +
      otras.map(({ d, i }) => rowHtml(d, i)).join('') +
      '</div></details>';
  }
  container.innerHTML = html;

  container.querySelectorAll('input[data-i]').forEach((inp) => {
    const idx = Number(inp.getAttribute('data-i'));
    const d = discounts[idx];
    const campo = d.type === 'percent' ? 'descuentoPct' : 'descuentoCent';
    campoNumerico(inp, {
      campo,
      actual: () => d.value,
      alValidar(v) {
        d.value = v;
        onChange();
      },
    });
  });

  container.querySelectorAll('input[data-on]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const idx = Number(inp.getAttribute('data-on'));
      discounts[idx].on = inp.checked;
      onChange();
    });
  });
}
