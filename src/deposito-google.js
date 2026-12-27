const NOMBRES_GENERICOS = new Set([
  'mi coche',
  'otro coche',
  'coche medio diésel',
  'coche medio diesel',
  'coche medio gasolina',
  'my car',
  'another car',
  'average diesel car',
  'average petrol car',
]);

export function consultaDeposito(modelo) {
  const partes = Array.isArray(modelo) ? modelo : [modelo];
  const texto = partes
    .map((p) => String(p ?? '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!texto || NOMBRES_GENERICOS.has(texto.toLowerCase())) return '';
  return `${texto} capacidad depósito`;
}

export function urlDepositoGoogle(modelo) {
  const q = consultaDeposito(modelo);
  if (!q) return '';
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}

export function actualizarEnlaceDeposito(hintEl, linkEl, modelo) {
  if (!hintEl || !linkEl) return '';
  const url = urlDepositoGoogle(modelo);
  if (!url) {
    hintEl.hidden = true;
    if (typeof linkEl.removeAttribute === 'function') linkEl.removeAttribute('href');
    else linkEl.href = '';
    return '';
  }
  linkEl.href = url;
  hintEl.hidden = false;
  return url;
}
