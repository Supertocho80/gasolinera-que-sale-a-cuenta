import { crearProcesadorWorker } from "./planner-engine.js";

var procesador = crearProcesadorWorker();

self.onmessage = function (e) {
  var resp = procesador.handleMessage(e.data);
  if (resp) self.postMessage(resp);
};
