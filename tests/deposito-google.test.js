import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consultaDeposito,
  urlDepositoGoogle,
  actualizarEnlaceDeposito,
} from '../src/deposito-google.js';

test('consultaDeposito y urlDepositoGoogle construyen y codifican la búsqueda', () => {
  assert.equal(
    consultaDeposito(['Seat', 'León', '2015', '1.6 TDI 110 cv manual']),
    'Seat León 2015 1.6 TDI 110 cv manual capacidad depósito',
  );
  assert.equal(
    urlDepositoGoogle('Seat León 2015'),
    'https://www.google.com/search?q=Seat%20Le%C3%B3n%202015%20capacidad%20dep%C3%B3sito',
  );
});

test('sin modelo o con nombres genéricos devuelve vacío', () => {
  assert.equal(urlDepositoGoogle(''), '');
  assert.equal(urlDepositoGoogle('   '), '');
  assert.equal(urlDepositoGoogle('Mi coche'), '');
  assert.equal(urlDepositoGoogle('Otro coche'), '');
  assert.equal(urlDepositoGoogle(['', null]), '');
});

test('actualizarEnlaceDeposito actualiza href y visibilidad', () => {
  const hint = { hidden: true };
  let href = '';
  const link = {
    get href() { return href; },
    set href(v) { href = v; },
    removeAttribute(attr) { if (attr === 'href') href = ''; },
  };

  const url = actualizarEnlaceDeposito(hint, link, 'Peugeot 208 1.2');
  assert.equal(hint.hidden, false);
  assert.equal(
    url,
    'https://www.google.com/search?q=Peugeot%20208%201.2%20capacidad%20dep%C3%B3sito',
  );
  assert.equal(link.href, url);

  actualizarEnlaceDeposito(hint, link, 'Otro coche');
  assert.equal(hint.hidden, true);
  assert.equal(link.href, '');
});
