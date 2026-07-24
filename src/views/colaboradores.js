// src/views/colaboradores.js
// Gestão de colaboradores: listar, cadastrar e ativar/desativar acesso.
//
// IMPORTANTE: este app não cria a conta de autenticação (Firebase Auth) do
// colaborador — isso exige o Admin SDK, que só roda em um backend/servidor,
// não no navegador. O fluxo aqui é: 1) crie a conta em Firebase Console ->
// Authentication -> Add user; 2) copie o UID gerado; 3) cadastre o
// colaborador aqui usando esse mesmo UID, para que o login (auth.js) encontre
// o documento correto.

import { collection, getDocs, doc, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase.js";
import { buildColgroup, loadColWidths, attachColumnResize } from "../lib/sheetUtils.js";

const WIDTHS_KEY = "scanout-admin-colwidths-colaboradores";
const COLS = [{ label: "Nome" }, { label: "Email" }, { label: "Setor" }, { label: "Papel" }, { label: "Status" }];

let colaboradoresCache = [];
let colWidths = [];

export async function renderColaboradores(container) {
  container.innerHTML = `<h1>Colaboradores</h1><p class="loading">Carregando colaboradores...</p>`;

  const snap = await getDocs(collection(db, "colaboradores"));
  colaboradoresCache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  colWidths = loadColWidths(WIDTHS_KEY, COLS);

  container.innerHTML = `
    <h1>Colaboradores</h1>
    <div class="toolbar">
      <input type="text" id="searchColab" class="search" placeholder="Buscar colaborador por nome ou email..." />
      <button class="btn-primary sm" id="novoColabBtn">+ Novo colaborador</button>
    </div>

    <div id="colabForm" class="form-card hidden" style="margin-bottom:20px;">
      <label for="uidInput">UID (Firebase Authentication)</label>
      <input id="uidInput" type="text" placeholder="UID do usuário já criado no Authentication" />
      <label for="nomeInput">Nome</label>
      <input id="nomeInput" type="text" />
      <label for="emailInput">Email</label>
      <input id="emailInput" type="email" />
      <label for="setorInput">Setor</label>
      <input id="setorInput" type="text" />
      <label for="papelInput">Papel</label>
      <select id="papelInput">
        <option value="colaborador">Colaborador</option>
        <option value="almoxarifado">Almoxarifado</option>
      </select>
      <p id="colabFormErr" class="error-text hidden"></p>
      <button class="btn-primary" id="salvarColabBtn">Salvar colaborador</button>
    </div>

    <div id="colabTableWrap"></div>
  `;

  const searchInput = container.querySelector("#searchColab");
  const formBox = container.querySelector("#colabForm");
  const novoBtn = container.querySelector("#novoColabBtn");
  const tableWrap = container.querySelector("#colabTableWrap");

  novoBtn.addEventListener("click", () => formBox.classList.toggle("hidden"));

  container.querySelector("#salvarColabBtn").addEventListener("click", async () => {
    const uid = container.querySelector("#uidInput").value.trim();
    const nome = container.querySelector("#nomeInput").value.trim();
    const email = container.querySelector("#emailInput").value.trim();
    const setor = container.querySelector("#setorInput").value.trim();
    const papel = container.querySelector("#papelInput").value;
    const errEl = container.querySelector("#colabFormErr");
    errEl.classList.add("hidden");

    if (!uid || !nome || !email) {
      errEl.textContent = "UID, nome e email são obrigatórios.";
      errEl.classList.remove("hidden");
      return;
    }

    try {
      await setDoc(doc(db, "colaboradores", uid), {
        nome,
        email,
        setor: setor || null,
        papel,
        ativo: true,
        autorizado: true,
      });
      colaboradoresCache.push({ id: uid, nome, email, setor, papel, ativo: true, autorizado: true });
      formBox.classList.add("hidden");
      ["uidInput", "nomeInput", "emailInput", "setorInput"].forEach(
        (id) => (container.querySelector("#" + id).value = "")
      );
      draw();
    } catch (err) {
      errEl.textContent = "Erro ao salvar: " + err.message;
      errEl.classList.remove("hidden");
    }
  });

  function draw() {
    const term = searchInput.value.trim().toLowerCase();
    const filtered = colaboradoresCache.filter(
      (c) =>
        !term ||
        (c.nome || "").toLowerCase().includes(term) ||
        (c.email || "").toLowerCase().includes(term)
    );

    if (filtered.length === 0) {
      tableWrap.innerHTML = `<p class="empty-text">Nenhum colaborador encontrado.</p>`;
      return;
    }

    tableWrap.innerHTML = `
      <div class="sheet-scroll">
      <table class="table sheet-table">
        ${buildColgroup(colWidths)}
        <thead><tr><th>Nome</th><th>Email</th><th>Setor</th><th>Papel</th><th>Status</th><th>Ações</th></tr></thead>
        <tbody>
          ${filtered
            .map(
              (c) => `
            <tr>
              <td>${c.nome || "-"}</td>
              <td>${c.email || "-"}</td>
              <td>${c.setor || "-"}</td>
              <td>${c.papel === "almoxarifado" ? "Almoxarifado" : "Colaborador"}</td>
              <td><span class="tag ${c.ativo ? "ok" : "off"}">${c.ativo ? "Ativo" : "Inativo"}</span></td>
              <td><button class="btn-icon" data-id="${c.id}">${c.ativo ? "Desativar" : "Ativar"}</button></td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
      </div>
    `;

    attachColumnResize(tableWrap.querySelector(".sheet-table"), colWidths, WIDTHS_KEY);

    tableWrap.querySelectorAll(".btn-icon").forEach((btn) => {
      btn.addEventListener("click", () => toggleAtivo(btn.dataset.id, tableWrap, draw));
    });
  }

  searchInput.addEventListener("input", draw);
  draw();
}

async function toggleAtivo(id, tableWrap, draw) {
  const colaborador = colaboradoresCache.find((c) => c.id === id);
  if (!colaborador) return;

  try {
    await updateDoc(doc(db, "colaboradores", id), { ativo: !colaborador.ativo });
    colaborador.ativo = !colaborador.ativo;
    draw();
  } catch (err) {
    tableWrap.insertAdjacentHTML(
      "afterbegin",
      `<p class="error-text">Erro ao atualizar status: ${err.message}</p>`
    );
  }
}
