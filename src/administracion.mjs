import { getIdTokenResult, initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { doc, getDoc, runTransaction } from 'firebase/firestore/lite'
import { app, db, tarifaPrivada, tarifaPublica } from './firebase.mjs'
import { documentoPrivado, documentoPublico, leerArchivo, validarRevision } from './archivo-tarifa.mjs'

const auth = initializeAuth(app, { persistence:inMemoryPersistence })
const utf8 = new TextEncoder()
const claveDeFamilia = /^[A-HJ-NP-Z2-9]{4}(-?[A-HJ-NP-Z2-9]{4}){5}$/i
const claveIncorrecta = 'Comprueba la contraseña de Administración de Familias.'
const conEstado = (mensaje, status) => Object.assign(new Error(mensaje), { status })

// Familias deriva el correo interno a partir de la misma contraseña.
async function correo(clave) {
  const base = await crypto.subtle.importKey('raw', utf8.encode(clave), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({
    name:'PBKDF2', salt:utf8.encode('familias-el-berrueco/cuenta'), iterations:60000, hash:'SHA-256'
  }, base, 160)
  const hex = Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('')
  return 'c' + hex + '@cuentas.familias-el-berrueco.app'
}

async function consulta(operacion) {
  try {
    return await operacion()
  } catch (e) {
    switch (e.code) {
      case 'auth/invalid-credential':
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/user-disabled':
        throw conEstado(claveIncorrecta, 401)
      case 'auth/user-token-expired':
      case 'unauthenticated':
        throw conEstado('La sesión ha caducado. Vuelve a entrar.', 401)
      case 'permission-denied':
        throw conEstado('Administración no tiene acceso a la tarifa del taller.', 403)
      case 'auth/too-many-requests':
        throw conEstado('Demasiados intentos. Espera unos minutos y vuelve a entrar.', 429)
      case 'unavailable':
      case 'deadline-exceeded':
      case 'auth/network-request-failed':
        throw conEstado('No se ha podido conectar con el taller. Comprueba la conexión y vuelve a intentarlo.', 503)
      default:
        throw e
    }
  }
}

function historialEn(lectura) {
  if (!lectura.exists()) throw new Error('La tarifa del taller está pendiente de importar.')
  return leerArchivo(lectura.data())
}

export function leerHistorial() {
  return consulta(async () => historialEn(await getDoc(tarifaPrivada)))
}

export async function iniciarSesion(codigo) {
  if (!codigo || codigo.length > 128) throw conEstado(claveIncorrecta, 401)
  const clave = claveDeFamilia.test(codigo.trim()) ? codigo.toUpperCase().replace(/[\s-]/g, '') : codigo
  return consulta(async () => {
    const { user } = await signInWithEmailAndPassword(auth, await correo(clave), clave)
    try {
      const cuenta = await getDoc(doc(db, 'cuentas', user.uid))
      if (cuenta.data()?.id !== 'A') throw conEstado(claveIncorrecta, 401)
      const { claims } = await getIdTokenResult(user)
      if (!Number.isSafeInteger(claims.auth_time)) throw conEstado('Vuelve a entrar en Administración.', 401)
      const historial = await leerHistorial()
      return { fin:claims.auth_time + 3600, historial }
    } catch (e) {
      await cerrarSesion()
      throw e
    }
  })
}

export function cerrarSesion() {
  return signOut(auth)
}

export function publicarTarifa(cambio) {
  return consulta(() => runTransaction(db, async transaccion => {
    const historial = historialEn(await transaccion.get(tarifaPrivada))
    if (historial[0].version !== cambio.version) {
      throw conEstado('La tarifa ha cambiado en otra sesión. Revisa los precios actuales antes de publicar.', 409)
    }
    const actual = validarRevision({
      ...cambio, version:cambio.version + 1, fecha:Math.floor(Date.now() / 1000)
    })
    const actualizado = [actual, ...historial.slice(0, 10)]
    transaccion.set(tarifaPrivada, documentoPrivado(actualizado))
    transaccion.set(tarifaPublica, documentoPublico(actual))
    return actualizado
  }))
}
