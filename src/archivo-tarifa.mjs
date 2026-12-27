import { validarTarifa } from './importes.mjs'

export function validarRevision(dato) {
  const tarifa = validarTarifa(dato)
  if (!Number.isSafeInteger(dato.fecha) || dato.fecha < 0 || tarifa.envios.length > 30) {
    throw new Error('Tarifa incompleta o incorrecta.')
  }
  const ids = new Set()
  const nombres = new Set()
  const envios = tarifa.envios.map(({ id, nombre, precio, activo }) => {
    nombre = nombre.trim().normalize('NFC')
    const clave = nombre.toLocaleLowerCase('es-ES')
    if (!/^[a-z0-9-]{1,48}$/i.test(id) || ids.has(id) || !nombre || nombre.length > 64 ||
        /[\x00-\x1F\x7F]/.test(nombre) || nombres.has(clave) || typeof activo !== 'boolean') {
      throw new Error('Revisa el nombre, precio y visibilidad de cada envío.')
    }
    ids.add(id)
    nombres.add(clave)
    return { id, nombre, precio, activo }
  })
  return { ...tarifa, fecha:dato.fecha, envios }
}

export function leerArchivo(documento) {
  const dato = JSON.parse(documento.txt)
  if (!Array.isArray(dato?.copias) || dato.copias.length > 10 || documento.version !== dato.actual?.version) {
    throw new Error('No se ha podido validar el historial de tarifas.')
  }
  const historial = [dato.actual, ...dato.copias].map(validarRevision)
  if (historial.some((tarifa, i) => i > 0 && tarifa.version >= historial[i - 1].version)) {
    throw new Error('Las versiones del historial de tarifas no están ordenadas.')
  }
  return historial
}

export function documentoPrivado([actual, ...copias]) {
  return { version:actual.version, txt:JSON.stringify({ actual, copias }) }
}

export function documentoPublico(actual) {
  const { version, precios, escapulario, envios } = actual
  const activos = envios.filter(v => v.activo).map(({ id, nombre, precio }) => ({ id, nombre, precio }))
  return { version, txt:JSON.stringify({ version, precios, escapulario, envios:activos }) }
}
