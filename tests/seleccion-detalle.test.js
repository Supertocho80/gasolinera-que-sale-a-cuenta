import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  claveGasolinera,
  urlGoogleMaps,
  puntosRutaDetalle
} from "../src/seleccion.js";

const APP_JS = readFileSync("src/app.js", "utf8");
const ESCRITORIO_CSS = readFileSync("escritorio.css", "utf8");

describe("seleccion.js - claveGasolinera", function () {
  it("usa id estable cuando la gasolinera lo tiene", function () {
    assert.equal(
      claveGasolinera({ id: 12345, lat: 41.65, lon: -0.86, rotulo: "REPSOL" }),
      "id:12345"
    );
  });

  it("usa coordenadas redondeadas y rótulo normalizado cuando no hay id", function () {
    var k1 = claveGasolinera({ lat: 41.652001, lon: -0.862002, rotulo: "Plenergy" });
    var k2 = claveGasolinera({ lat: 41.652004, lon: -0.862003, rotulo: " plenergy " });
    assert.equal(k1, k2);
    assert.notEqual(
      claveGasolinera({ lat: 41.652, lon: -0.862, rotulo: "Repsol" }),
      claveGasolinera({ lat: 41.660, lon: -0.862, rotulo: "Repsol" })
    );
  });

  it("devuelve cadena vacía con entrada inválida", function () {
    assert.equal(claveGasolinera(null), "");
    assert.equal(claveGasolinera({ lat: NaN, lon: -0.86, rotulo: "X" }), "");
  });
});

describe("seleccion.js - ruta y enlaces solo de ida sin destino", function () {
  var origen = { lat: 41.652, lon: -0.862, label: "Zaragoza" };
  var estacion = { lat: 41.670, lon: -0.880, rotulo: "Plenergy" };
  var destino = { lat: 40.416, lon: -3.703, label: "Madrid" };

  it("urlGoogleMaps sin destino va solo de ida (origen -> gasolinera, sin waypoints ni vuelta)", function () {
    var url = urlGoogleMaps(origen, estacion, null);
    assert.equal(
      url,
      "https://www.google.com/maps/dir/?api=1&origin=41.652,-0.862&destination=41.67,-0.88&travelmode=driving"
    );
    assert.equal(url.includes("waypoints="), false);
  });

  it("urlGoogleMaps con destino mantiene parada intermedia en la gasolinera", function () {
    var url = urlGoogleMaps(origen, estacion, destino);
    assert.equal(
      url,
      "https://www.google.com/maps/dir/?api=1&origin=41.652,-0.862&destination=40.416,-3.703&waypoints=41.67,-0.88&travelmode=driving"
    );
  });

  it("puntosRutaDetalle sin destino devuelve solo ida [origen, gasolinera]", function () {
    assert.deepEqual(puntosRutaDetalle(origen, estacion, null), [origen, estacion]);
  });

  it("puntosRutaDetalle con destino devuelve [origen, gasolinera, destino]", function () {
    assert.deepEqual(puntosRutaDetalle(origen, estacion, destino), [origen, estacion, destino]);
  });
});

describe("integración app.js - selección fija en rojo (Tarea A)", function () {
  it("guarda selectedKey en state y usa claveGasolinera para sobrevivir a re-render y cambios de cantidad", function () {
    assert.match(APP_JS, /selectedKey\s*:\s*""/);
    assert.match(APP_JS, /import\s*\{[^}]*claveGasolinera[^}]*\}\s*from\s*"\.\/seleccion\.js"/);
    assert.match(APP_JS, /function\s+selectStation\s*\(/);
    assert.match(APP_JS, /function\s+syncSelectedStation\s*\(/);
    assert.match(APP_JS, /is-selected/);
  });

  it("marca selección al clicar en listado, pin del mapa, popup y «la más cercana»", function () {
    // Clic en fila del listado
    assert.match(APP_JS, /var toggleBtn = e\.target\.closest\("\[data-toggle-station\]"\);[\s\S]{0,300}selectStation\(/);
    // Clic en pin del mapa y en popup
    assert.match(APP_JS, /closest\("\[data-pin-idx\]"\)[\s\S]{0,260}selectStation\(/);
    assert.match(APP_JS, /var popupBtn = e\.target && e\.target\.closest \? e\.target\.closest\("\[data-popup-idx\]"\)[\s\S]{0,260}focusStationCard\(/);
    // focusStationCard selecciona (cubre «la más cercana» / irAReferencia)
    assert.match(APP_JS, /function\s+focusStationCard\s*\(idx\)\s*\{[\s\S]{0,260}selectStation\(idx\)/);
  });

  it("sobrevive a cambios de tema y mantiene los estilos rojos en claro y oscuro", function () {
    assert.match(ESCRITORIO_CSS, /\.station\.is-selected/);
    assert.match(ESCRITORIO_CSS, /\.map-pin\.is-selected\s+\.map-pin-head/);
    assert.match(ESCRITORIO_CSS, /data-theme="dark"[\s\S]*\.map-pin\.is-selected\s+\.map-pin-head/);
    assert.match(ESCRITORIO_CSS, /#dc2626/i);
    assert.match(ESCRITORIO_CSS, /#ef4444/i);
  });
});

describe("integración app.js y CSS - detalle, sin coords y solo ida (Tarea B)", function () {
  it("elimina las coordenadas visibles del detalle y de la tarjeta destacada", function () {
    assert.equal(APP_JS.includes('class="coords"'), false);
  });

  it("usa urlGoogleMaps y puntosRutaDetalle para enlaces y mapa de detalle", function () {
    assert.match(APP_JS, /urlGoogleMaps\(/);
    assert.match(APP_JS, /puntosRutaDetalle\(/);
    assert.equal(APP_JS.includes("routeSegments([o, cand.s, final])"), false);
  });

  it("los botones Google Maps y Waze tienen ancho completo en escritorio", function () {
    assert.match(APP_JS, /class="nav-opt nav-opt--wide"[^>]*>Google Maps<\/a>/);
    assert.match(APP_JS, /class="nav-opt nav-opt--wide"[^>]*>Waze<\/a>/);
    assert.match(ESCRITORIO_CSS, /@media\s*\(min-width:\s*1000px\)[\s\S]*\.nav-opt--wide[\s\S]*grid-column:\s*1\s*\/\s*-1/);
  });

  it("NO cambia el cálculo de coste ida/vuelta del ranking", function () {
    assert.match(APP_JS, /routeMix\(\[o,\s*cand\.s,\s*final\]/);
    assert.match(APP_JS, /var straightExtra = dest \? 2 \* reach : 2 \* haversineKm\(o\.lat,\s*o\.lon,\s*s\.lat,\s*s\.lon\);/);
  });
});
