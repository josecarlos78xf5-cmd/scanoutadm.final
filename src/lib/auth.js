// src/lib/auth.js
// Login, logout e observação de sessão do ScanOut Admin.
// Regra de negócio (simplificada): qualquer conta criada em Firebase
// Authentication pode acessar — o controle de quem tem conta é feito
// manualmente por você, no próprio Firebase Console.
//
// Se existir um documento correspondente em `colaboradores/{uid}`, seus
// dados (nome, setor) são usados para personalizar a tela — mas a ausência
// dele não bloqueia o acesso.

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "./firebase.js";

/** Busca o documento do colaborador, se existir. Nunca bloqueia o acesso. */
async function getColaboradorDoc(uid) {
  try {
    const ref = doc(db, "colaboradores", uid);
    const snap = await getDoc(ref);
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch {
    // Se o Firestore recusar a leitura (regras, etc.), segue sem os dados extras.
    return null;
  }
}

/** Monta um objeto de exibição, com fallback para quando não há documento. */
function buildColaborador(user, doc) {
  return (
    doc || {
      nome: user.email,
      email: user.email,
      setor: null,
    }
  );
}

/** Faz login com email/senha. Não exige nenhum cadastro extra no Firestore. */
export async function loginAdmin(email, senha) {
  let credential;
  try {
    credential = await signInWithEmailAndPassword(auth, email, senha);
  } catch (err) {
    throw new Error("Email ou senha inválidos.");
  }

  const colaboradorDoc = await getColaboradorDoc(credential.user.uid);
  return buildColaborador(credential.user, colaboradorDoc);
}

export function logoutAdmin() {
  return signOut(auth);
}

/**
 * Observa o estado de autenticação. O callback recebe:
 * - { user, colaborador } quando há sessão válida
 * - null quando não há usuário logado
 */
export function watchAdminAuth(callback) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback(null);
      return;
    }

    const colaboradorDoc = await getColaboradorDoc(user.uid);
    callback({ user, colaborador: buildColaborador(user, colaboradorDoc) });
  });
}
