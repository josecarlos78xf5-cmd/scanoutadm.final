// src/lib/firebase.js
// Inicialização central do Firebase — App, Authentication e Firestore.
// Todo o resto do sistema importa `auth` e `db` a partir deste arquivo.

import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBW_cOrFFAjRRIoqY1HmM84vT8Q98FtJyA",
  authDomain: "scanoutamx.firebaseapp.com",
  projectId: "scanoutamx",
  storageBucket: "scanoutamx.firebasestorage.app",
  messagingSenderId: "865169953444",
  appId: "1:865169953444:web:b1cdf21c8a4d0242f98c31",
  measurementId: "G-Z36D4LRBQV",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
