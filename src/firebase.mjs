import { initializeApp } from 'firebase/app'
import { doc, getFirestore } from 'firebase/firestore/lite'

// Misma configuración web que Familias y la Administración de la Biblioteca.
const configuracion = {
  apiKey: 'AIzaSyCkbp490RM5LcONwe0KBjryqdUTCKgjQUE',
  authDomain: 'familias-el-berrueco.firebaseapp.com',
  projectId: 'familias-el-berrueco',
  appId: '1:181367380777:web:64a692cbc6d33c17b97538',
}

export const app = initializeApp(configuracion, 'godworker')
export const db = getFirestore(app)
export const tarifaPrivada = doc(db, 'godworker', 'tarifas')
export const tarifaPublica = doc(db, 'godworker', 'publicadas')
