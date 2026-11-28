const { vinApi } = require('../config/env');
const AppError = require('../utils/AppError');

// API externa: NHTSA vPIC (REST, pública, sin API key). Decodifica un VIN y
// devuelve marca, modelo, año y datos técnicos para autocompletar el vehículo.
const limpio = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

async function decodificarVin(vin) {
  let res;
  try {
    res = await fetch(`${vinApi.url}/${encodeURIComponent(vin)}?format=json`, {
      signal: AbortSignal.timeout(vinApi.timeoutMs),
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    if (err.name === 'TimeoutError') throw new AppError(504, 'El servicio de decodificación de VIN tardó demasiado en responder');
    throw new AppError(502, 'No se pudo contactar el servicio de decodificación de VIN');
  }
  if (!res.ok) throw new AppError(502, `El servicio de VIN respondió con error (${res.status})`);

  let data;
  try {
    data = await res.json();
  } catch {
    throw new AppError(502, 'Respuesta inválida del servicio de VIN');
  }

  const r = Array.isArray(data?.Results) ? data.Results[0] : null;
  if (!r || typeof r !== 'object') throw new AppError(502, 'Respuesta inesperada del servicio de VIN');

  // Sin marca ni modelo, el VIN no se pudo decodificar (ErrorCode distinto de 0).
  if (!limpio(r.Make) || !limpio(r.Model)) {
    throw new AppError(422, 'No se pudo decodificar el VIN', limpio(r.ErrorText) ? [r.ErrorText] : undefined);
  }

  const anio = Number.parseInt(r.ModelYear, 10);
  return {
    vin,
    marca: limpio(r.Make),
    modelo: limpio(r.Model),
    anio: Number.isInteger(anio) ? anio : null,
    tipo: limpio(r.VehicleType),
    carroceria: limpio(r.BodyClass),
    combustible: limpio(r.FuelTypePrimary),
    cilindros: limpio(r.EngineCylinders),
    fabricante: limpio(r.Manufacturer),
    pais_origen: limpio(r.PlantCountry),
    advertencia: r.ErrorCode && r.ErrorCode !== '0' ? limpio(r.ErrorText) : null,
  };
}

module.exports = { decodificarVin };
