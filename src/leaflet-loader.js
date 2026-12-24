let leafletPromise = null;

export function loadLeaflet() {
  if (!leafletPromise) {
    leafletPromise = Promise.all([
      import("leaflet"),
      import("leaflet/dist/leaflet.css")
    ]).then(function (mods) {
      var mod = mods[0];
      return mod.default || mod;
    }).catch(function (err) {
      leafletPromise = null;
      throw err;
    });
  }
  return leafletPromise;
}
