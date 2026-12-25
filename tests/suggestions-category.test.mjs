import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  composeSuggestionText,
  SUGGESTION_CATEGORIES,
  SUGGESTION_MAX_TEXT,
} from '../src/suggestions.js';

describe('composeSuggestionText', () => {
  it('antepone [Categoría] al texto recortado', () => {
    assert.equal(composeSuggestionText('Idea', '  Añadir filtro 24h  '), '[Idea] Añadir filtro 24h');
    assert.equal(composeSuggestionText('Fallo', 'No carga el mapa'), '[Fallo] No carga el mapa');
    assert.equal(
      composeSuggestionText('Gasolinera o precio', 'Precio desactualizado'),
      '[Gasolinera o precio] Precio desactualizado'
    );
    assert.equal(composeSuggestionText('Otra', 'Gracias por la web'), '[Otra] Gracias por la web');
  });

  it('usa Idea por defecto si la categoría no es válida y devuelve vacío si el texto está vacío', () => {
    assert.equal(composeSuggestionText('Desconocida', 'Texto'), '[Idea] Texto');
    assert.equal(composeSuggestionText('', 'Texto'), '[Idea] Texto');
    assert.equal(composeSuggestionText('Fallo', '   '), '');
  });

  it('con longitud máxima del textarea (1960) el resultado nunca supera 2000 caracteres', () => {
    for (const cat of SUGGESTION_CATEGORIES) {
      const full = composeSuggestionText(cat, 'a'.repeat(SUGGESTION_MAX_TEXT));
      assert.ok(full.length <= 2000, `${cat}: ${full.length} > 2000`);
      assert.ok(full.startsWith(`[${cat}] `));
    }
    const overflow = composeSuggestionText('Gasolinera o precio', 'b'.repeat(2500));
    assert.equal(overflow.length, 2000);
  });
});
