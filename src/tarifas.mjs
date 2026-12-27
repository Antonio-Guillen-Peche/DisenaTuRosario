import { getDoc } from 'firebase/firestore/lite'
import { tarifaPublica } from './firebase.mjs'
import { validarTarifa } from './importes.mjs'

export async function leerTarifa() {
  let alarma
  const vencimiento = new Promise((_, rechazar) => {
    alarma = setTimeout(() => rechazar(new Error('Se ha agotado el tiempo para consultar la tarifa.')), 15000)
  })
  try {
    const documento = (await Promise.race([getDoc(tarifaPublica), vencimiento])).data()
    if (!documento) throw new Error('La tarifa del taller está pendiente de publicar.')
    const tarifa = validarTarifa(JSON.parse(documento.txt))
    if (tarifa.version !== documento.version) throw new Error('No se ha podido validar la tarifa del taller.')
    return tarifa
  } finally {
    clearTimeout(alarma)
  }
}
