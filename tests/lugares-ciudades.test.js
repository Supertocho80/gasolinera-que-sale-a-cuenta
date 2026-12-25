import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { crearBuscador } from "../src/lugares.js";

const f = (osm_key, osm_value, type, name, lon, lat, extra = {}) => ({ type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties: { osm_key, osm_value, type, name, countrycode: "ES", ...extra } });
const geo = (...features) => ({ type: "FeatureCollection", features });

function buscar(q, cerca, poblaciones) {
  const urls = [];
  return new Promise((ok, ko) => {
    crearBuscador({
      fetchJson: async (url) => {
        urls.push(url);
        if (!url.includes("osm_tag=")) return cerca;
        if (poblaciones instanceof Error) throw poblaciones;
        return poblaciones;
      },
      sesgo: () => ({ lat: 40.41, lon: -3.7 }),
      alResultado: (lista) => ok({ lista, urls }),
      alError: (_q, e) => ko(e),
    }).buscarYa(q);
  });
}
const PARAJE = f("place", "locality", "locality", "Valencia", -3.6, 39.85, { city: "Huerta de Valdecarábanos" });
const VALENCIA = f("place", "city", "city", "València", -0.376, 39.47);

describe("ciudades por delante de lo cercano", () => {
  it("«valencia» desde Madrid: la ciudad, no el paraje de Toledo", async () => {
    const { lista } = await buscar("valencia", geo(PARAJE), geo(f("place", "town", "city", "Valencia de Alcántara", -7.2, 39.4), VALENCIA));
    assert.equal(lista[0].label, "València");
    assert.ok(lista.some((r) => r.label.includes("Huerta")));
  });
  it("«a coruña» y «la coruña»: la ciudad, no la autovía", async () => {
    const via = f("highway", "trunk", "street", "Carretera Madrid - A Coruña", -4, 40.6, { city: "Alpedrete" });
    for (const q of ["a coruña", "la coruña", "coruña"]) {
      const { lista } = await buscar(q, geo(via), geo(f("place", "city", "city", "A Coruña", -8.4, 43.37)));
      assert.equal(lista[0].label, "A Coruña", q);
    }
  });
  it("nombres dobles y en castellano", async () => {
    const bar0 = geo(f("amenity", "bar", "house", "Bar Donosti", -3.7, 40.4));
    assert.equal((await buscar("san sebastian", bar0, geo(f("place", "city", "city", "Donostia / San Sebastián", -1.98, 43.32)))).lista[0].label, "Donostia / San Sebastián");
    const bar = f("amenity", "bar", "house", "Lérida", -3.7, 40.4, { city: "Madrid" });
    assert.equal((await buscar("lerida", geo(bar), geo(f("place", "city", "city", "Lleida", 0.62, 41.61)))).lista[0].label, "Lleida");
  });
  it("si ya sale la ciudad no se repite la consulta", async () => {
    const { lista, urls } = await buscar("valencia", geo(PARAJE, VALENCIA), geo());
    assert.equal(urls.length, 1);
    assert.equal(lista[0].label, "València");
  });
  it("una calle con número no se sustituye por una ciudad", async () => {
    const { lista, urls } = await buscar("calle valencia 3", geo(f("place", "house", "house", "", -3.7, 40.4, { street: "Calle Valencia", housenumber: "3", city: "Madrid" })), geo(VALENCIA));
    assert.equal(urls.length, 1);
    assert.match(lista[0].label, /Calle Valencia 3/);
  });
  it("si falla la segunda consulta quedan los resultados de la primera", async () => {
    const { lista } = await buscar("valencia", geo(PARAJE), new Error("429"));
    assert.equal(lista.length, 1);
  });
});

describe("si Photon no responde", () => {
  const nominatim = [{ lat: "42.14", lon: "-0.408", name: "Huesca", category: "boundary", type: "administrative", addresstype: "city", address: { city: "Huesca", province: "Huesca", state: "Aragón", country_code: "es" } }];
  const montar = (accion) => new Promise((ok) => {
    const urls = [];
    const b = crearBuscador({
      espera: 0,
      reserva: true,
      fetchJson: async (url) => { urls.push(url); if (url.includes("photon")) throw new Error("503"); return nominatim; },
      alResultado: (lista) => ok({ lista, urls }),
      alError: () => ok({ error: true, urls }),
    });
    b[accion]("huesca");
  });
  it("la lupa o Intro buscan en Nominatim", async () => {
    const { lista, urls } = await montar("buscarYa");
    assert.equal(urls.length, 2);
    assert.equal(lista[0].label, "Huesca");
    assert.equal(lista[0].esZona, true);
    assert.equal(lista[0].lat, 42.14);
  });
  it("al teclear nunca se llama a Nominatim: no permite autocompletar", async () => {
    const { error, urls } = await montar("escribir");
    assert.equal(error, true);
    assert.ok(urls.every((u) => !u.includes("nominatim")));
  });
});
