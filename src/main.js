// src/main.js
// Ponto de entrada do ScanOut Admin.
// Observa o estado de autenticação e decide o que renderizar:
// - sem sessão válida -> tela de login
// - sessão válida (colaborador ativo e com papel "almoxarifado") -> painel

import "./style.css";
import "./lib/theme.js";
import { watchAdminAuth, logoutAdmin } from "./lib/auth.js";
import { renderLogin } from "./views/login.js";
import { renderShell } from "./views/shell.js";

const app = document.querySelector("#app");

// Evita que uma tentativa de login mal-sucedida (que internamente faz
// signOut) apague a mensagem de erro: só redesenha a tela de login se
// ela ainda não estiver na tela.
let showingShell = false;

watchAdminAuth((session) => {
  if (session) {
    showingShell = true;
    renderShell(app, session, logoutAdmin);
  } else if (showingShell || !app.querySelector("#loginForm")) {
    showingShell = false;
    renderLogin(app, () => {
      // Não precisa fazer nada aqui: watchAdminAuth já vai disparar
      // de novo assim que o login for concluído, e renderizar o painel.
    });
  }
  // Se já está mostrando o login (com ou sem erro), não redesenha —
  // evita apagar a mensagem de erro no meio de uma tentativa.
});
