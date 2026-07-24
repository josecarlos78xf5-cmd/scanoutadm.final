// src/lib/theme.js
// Controla o tema claro/escuro do ScanOut Admin.
// A preferência fica salva no navegador (localStorage) — só afeta este app,
// nunca o app dos colaboradores, que tem seu próprio projeto/armazenamento.

const STORAGE_KEY = "scanout-admin-theme";

export function getStoredTheme() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // se o navegador bloquear localStorage, só não persiste — não quebra o app
  }
}

export function toggleTheme() {
  const atual = document.documentElement.getAttribute("data-theme") || "dark";
  const novo = atual === "dark" ? "light" : "dark";
  applyTheme(novo);
  return novo;
}

// Aplica o tema salvo assim que o módulo é carregado, antes de qualquer
// tela renderizar — evita o "flash" do tema errado ao abrir o app.
applyTheme(getStoredTheme());
