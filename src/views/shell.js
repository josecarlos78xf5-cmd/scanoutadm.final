// src/views/shell.js
// Estrutura fixa do painel: sidebar, navegação e área de conteúdo.
// Cada rota chama a função de render da view correspondente.

import { renderDashboard } from "./dashboard.js";
import { renderEntradas } from "./entradas.js";
import { renderPlanilhaEntradas } from "./planilhaEntradas.js";
import { renderPlanilhaSaidas } from "./planilhaSaidas.js";
import { renderItens } from "./itens.js";
import { renderColaboradores } from "./colaboradores.js";
import { renderImportar } from "./importar.js";
import { toggleTheme, getStoredTheme } from "../lib/theme.js";

const ROUTES = [
  { key: "dashboard", label: "Visão geral", render: renderDashboard },
  { key: "entradas", label: "Lançar entrada", render: renderEntradas },
  { key: "planilha-entradas", label: "Planilha de entradas", render: renderPlanilhaEntradas },
  { key: "planilha-saidas", label: "Planilha de saídas", render: renderPlanilhaSaidas },
  { key: "itens", label: "Itens e QR code", render: renderItens },
  { key: "colaboradores", label: "Colaboradores", render: renderColaboradores },
  { key: "importar", label: "Importar planilha", render: renderImportar },
];

export function renderShell(container, session, onLogout) {
  const { colaborador } = session;

  container.innerHTML = `
    <div class="app">
      <aside class="sidebar">
        <div class="brand">
          <svg width="26" height="26" viewBox="0 0 34 34" fill="none">
            <rect x="1" y="1" width="32" height="32" rx="8" stroke="#00E676" stroke-width="2"/>
            <rect x="9" y="9" width="6" height="6" fill="#00E676"/>
            <rect x="19" y="9" width="6" height="6" fill="#00E676"/>
            <rect x="9" y="19" width="6" height="6" fill="#00E676"/>
            <rect x="19" y="19" width="3" height="3" fill="#00E676"/>
          </svg>
          <span>Scan<b>Out</b> <small>Admin</small></span>
        </div>

        <nav class="nav" id="nav"></nav>

        <button class="theme-toggle" id="themeToggle">
          <span id="themeIcon">${getStoredTheme() === "light" ? "☀" : "☾"}</span>
          <span id="themeLabel">${getStoredTheme() === "light" ? "Modo claro" : "Modo escuro"}</span>
        </button>

        <div class="sidebar-footer">
          <div class="avatar">${initials(colaborador.nome)}</div>
          <div class="u-info">
            <p class="u-name">${colaborador.nome || "-"}</p>
            <p class="u-role">Almoxarifado</p>
          </div>
          <button class="btn-logout" id="logoutBtn" title="Sair">⎋</button>
        </div>
      </aside>

      <div class="mobile-topbar">
        <span>Scan<b>Out</b> Admin</span>
        <div class="mobile-topbar-actions">
          <button class="theme-toggle-mobile" id="themeToggleMobile">${getStoredTheme() === "light" ? "☀" : "☾"}</button>
          <button id="menuToggle">☰</button>
        </div>
      </div>
      <nav class="mobile-nav" id="mobileNav"></nav>

      <main class="main" id="mainContent"></main>
    </div>
  `;

  const navEl = container.querySelector("#nav");
  const mobileNavEl = container.querySelector("#mobileNav");
  const mainEl = container.querySelector("#mainContent");
  const menuToggle = container.querySelector("#menuToggle");

  function buildNav(target) {
    target.innerHTML = ROUTES.map(
      (r) => `<button class="nav-item" data-key="${r.key}">${r.label}</button>`
    ).join("");
    target.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => navigateTo(btn.dataset.key));
    });
  }

  buildNav(navEl);
  buildNav(mobileNavEl);

  menuToggle.addEventListener("click", () => {
    mobileNavEl.classList.toggle("open");
  });

  function refreshThemeButtons() {
    const isLight = getStoredTheme() === "light";
    container.querySelector("#themeIcon").textContent = isLight ? "☀" : "☾";
    container.querySelector("#themeLabel").textContent = isLight ? "Modo claro" : "Modo escuro";
    container.querySelector("#themeToggleMobile").textContent = isLight ? "☀" : "☾";
  }

  container.querySelector("#themeToggle").addEventListener("click", () => {
    toggleTheme();
    refreshThemeButtons();
  });
  container.querySelector("#themeToggleMobile").addEventListener("click", () => {
    toggleTheme();
    refreshThemeButtons();
  });

  container.querySelector("#logoutBtn").addEventListener("click", () => {
    onLogout();
  });

  function setActiveNav(key) {
    container.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.key === key);
    });
  }

  async function navigateTo(key) {
    const route = ROUTES.find((r) => r.key === key) || ROUTES[0];
    setActiveNav(route.key);
    mobileNavEl.classList.remove("open");
    mainEl.innerHTML = `<p class="loading">Carregando...</p>`;
    try {
      await route.render(mainEl, session);
    } catch (err) {
      mainEl.innerHTML = `<p class="error-text">Erro ao carregar esta tela: ${err.message}</p>`;
    }
  }

  navigateTo("dashboard");
}

function initials(nome) {
  if (!nome) return "??";
  return nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}
