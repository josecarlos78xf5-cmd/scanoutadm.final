// src/views/login.js
// Tela de login do ScanOut Admin.
// Renderiza o formulário, chama loginAdmin() e trata erros de acesso.

import { loginAdmin } from "../lib/auth.js";

/**
 * Renderiza a tela de login dentro de `container`.
 * Chama `onSuccess(colaborador)` quando o login é validado com sucesso.
 */
export function renderLogin(container, onSuccess) {
  container.innerHTML = `
    <div class="login-wrap">
      <div class="brand">
        <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
          <rect x="1" y="1" width="32" height="32" rx="8" stroke="#00E676" stroke-width="2"/>
          <rect x="9" y="9" width="6" height="6" fill="#00E676"/>
          <rect x="19" y="9" width="6" height="6" fill="#00E676"/>
          <rect x="9" y="19" width="6" height="6" fill="#00E676"/>
          <rect x="19" y="19" width="3" height="3" fill="#00E676"/>
        </svg>
        <h1>Scan<span>Out</span> <small>Admin</small></h1>
        <p class="sub">Acesso restrito à equipe do almoxarifado</p>
      </div>

      <form id="loginForm" class="form-card">
        <label for="email">Email</label>
        <input id="email" type="email" required autocomplete="username" />

        <label for="senha">Senha</label>
        <input id="senha" type="password" required autocomplete="current-password" />

        <p id="loginError" class="error-text hidden"></p>

        <button type="submit" class="btn-primary" id="loginBtn">Entrar</button>
      </form>
    </div>
  `;

  const form = container.querySelector("#loginForm");
  const errorEl = container.querySelector("#loginError");
  const btn = container.querySelector("#loginBtn");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.classList.add("hidden");
    btn.disabled = true;
    btn.textContent = "Entrando...";

    const email = form.querySelector("#email").value.trim();
    const senha = form.querySelector("#senha").value;

    try {
      const colaborador = await loginAdmin(email, senha);
      onSuccess(colaborador);
    } catch (err) {
      errorEl.textContent = err.message || "Não foi possível entrar.";
      errorEl.classList.remove("hidden");
      btn.disabled = false;
      btn.textContent = "Entrar";
    }
  });
}
