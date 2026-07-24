// src/views/importar.js
// Importação de planilha (.xlsx/.xls/.csv) para itens ou colaboradores,
// com leitura tolerante de cabeçalho (acentos, maiúsculas, variações comuns
// de nome), prévia completa, validação linha a linha e gravação em lote.

import { collection, getDocs, doc, writeBatch } from "firebase/firestore";
import { db } from "../lib/firebase.js";
import * as XLSX from "xlsx";
import { matchColumn, parseNumeroBr, ITEM_ALIASES, COLABORADOR_ALIASES } from "../lib/importAliases.js";

let parsedRows = [];

export async function renderImportar(container) {
  container.innerHTML = `
    <h1>Importar planilha</h1>
    <p class="section-desc">Envie uma planilha (.xlsx, .xls ou .csv) para importar itens ou colaboradores já existentes.</p>

    <div class="form-card">
      <label for="tipoImportacao">O que deseja importar?</label>
      <select id="tipoImportacao">
        <option value="itens">Itens (código, nome, categoria, valor unitário, fornecedor, estoque, alerta mínimo)</option>
        <option value="colaboradores">Colaboradores (uid, nome, email, setor, papel)</option>
      </select>

      <div class="upload-box" id="uploadBox">
        <p>Clique para selecionar o arquivo</p>
        <span>.xlsx, .xls ou .csv</span>
      </div>
      <input type="file" id="fileInput" accept=".xlsx,.xls,.csv" class="hidden" />
    </div>

    <div id="previewArea"></div>
  `;

  const tipoSelect = container.querySelector("#tipoImportacao");
  const uploadBox = container.querySelector("#uploadBox");
  const fileInput = container.querySelector("#fileInput");
  const previewArea = container.querySelector("#previewArea");

  uploadBox.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    previewArea.innerHTML = `<p class="loading">Lendo planilha...</p>`;

    try {
      const buffer = await file.arrayBuffer();
      // cellDates:true ajuda a ler datas corretamente; sem range/limite — lê a planilha inteira
      const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      // defval:"" garante que células vazias virem string vazia (não somem da linha);
      // blankrows:false ignora linhas totalmente em branco no meio da planilha
      const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: "", blankrows: false, raw: false });

      if (rows.length === 0) {
        previewArea.innerHTML = `<p class="empty-text">A planilha está vazia (ou os dados não começam na primeira aba/linha 1).</p>`;
        return;
      }

      await buildPreview(rows, tipoSelect.value, previewArea);
    } catch (err) {
      previewArea.innerHTML = `<p class="error-text">Erro ao ler planilha: ${err.message}</p>`;
    }
  });
}

async function buildPreview(rows, tipo, previewArea) {
  let existentes = new Set();

  if (tipo === "itens") {
    const snap = await getDocs(collection(db, "itens"));
    existentes = new Set(snap.docs.map((d) => (d.data().codigo || "").toString().trim().toLowerCase()));
  } else {
    const snap = await getDocs(collection(db, "colaboradores"));
    existentes = new Set(snap.docs.map((d) => (d.data().email || "").toString().trim().toLowerCase()));
  }

  const vistos = new Set();

  parsedRows = rows.map((row, idx) => {
    if (tipo === "itens") {
      const codigo = matchColumn(row, ITEM_ALIASES.codigo);
      const nome = matchColumn(row, ITEM_ALIASES.nome);
      const categoria = matchColumn(row, ITEM_ALIASES.categoria);
      const valorUnitario = parseNumeroBr(matchColumn(row, ITEM_ALIASES.valorUnitario));
      const fornecedor = matchColumn(row, ITEM_ALIASES.fornecedor);
      const estoqueAtual = parseNumeroBr(matchColumn(row, ITEM_ALIASES.estoqueAtual));
      const estoqueMinimo = parseNumeroBr(matchColumn(row, ITEM_ALIASES.estoqueMinimo)) || 10;
      const data = { codigo, nome, categoria, valorUnitario, fornecedor, estoqueAtual, estoqueMinimo };

      if (!codigo && !nome) {
        return { idx, data, status: "vazio", msg: "Linha sem código nem nome (ignorada)" };
      }
      if (!codigo || !nome) {
        return { idx, data, status: "erro", msg: !codigo ? "Falta o código" : "Falta o nome" };
      }
      const chave = codigo.trim().toLowerCase();
      if (existentes.has(chave)) {
        return { idx, data, status: "duplicado" };
      }
      if (vistos.has(chave)) {
        return { idx, data, status: "erro", msg: "Código repetido dentro da própria planilha" };
      }
      vistos.add(chave);
      return { idx, data, status: "novo" };
    }

    const uid = matchColumn(row, COLABORADOR_ALIASES.uid);
    const nome = matchColumn(row, COLABORADOR_ALIASES.nome);
    const email = matchColumn(row, COLABORADOR_ALIASES.email);
    const setor = matchColumn(row, COLABORADOR_ALIASES.setor);
    const papel = matchColumn(row, COLABORADOR_ALIASES.papel) || "colaborador";
    const data = { uid, nome, email, setor, papel };

    if (!nome && !email) {
      return { idx, data, status: "vazio", msg: "Linha sem nome nem email (ignorada)" };
    }
    if (!nome || !email) {
      return { idx, data, status: "erro", msg: !nome ? "Falta o nome" : "Falta o email" };
    }
    const chaveEmail = email.trim().toLowerCase();
    if (existentes.has(chaveEmail)) {
      return { idx, data, status: "duplicado" };
    }
    if (vistos.has(chaveEmail)) {
      return { idx, data, status: "erro", msg: "Email repetido dentro da própria planilha" };
    }
    vistos.add(chaveEmail);
    return { idx, data, status: "novo" };
  });

  // linhas "vazias" (sobra de template) não contam pra estatística nem aparecem na prévia
  const visiveis = parsedRows.filter((r) => r.status !== "vazio");
  const novos = visiveis.filter((r) => r.status === "novo").length;
  const duplicados = visiveis.filter((r) => r.status === "duplicado").length;
  const erros = visiveis.filter((r) => r.status === "erro").length;

  const cols =
    tipo === "itens"
      ? ["Código", "Nome", "Categoria", "Valor unit.", "Fornecedor", "Estoque", "Alerta mín."]
      : ["UID", "Nome", "Email", "Setor", "Papel"];

  previewArea.innerHTML = `
    <p class="section-title">Prévia: ${rows.length} linhas lidas da planilha (${novos} novas, ${duplicados} já existentes, ${erros} com erro, ${parsedRows.length - visiveis.length} em branco ignoradas)</p>
    <div class="sheet-scroll" style="max-height:420px; overflow-y:auto;">
    <table class="table">
      <thead><tr><th>#</th>${cols.map((c) => `<th>${c}</th>`).join("")}<th>Status</th></tr></thead>
      <tbody>
        ${visiveis
          .map(
            (r) => `
          <tr>
            <td class="mono">${r.idx + 2}</td>
            ${
              tipo === "itens"
                ? `<td>${r.data.codigo || "-"}</td><td>${r.data.nome || "-"}</td><td>${r.data.categoria || "-"}</td><td>${r.data.valorUnitario || 0}</td><td>${r.data.fornecedor || "-"}</td><td>${r.data.estoqueAtual || 0}</td><td>${r.data.estoqueMinimo || 10}</td>`
                : `<td>${r.data.uid || "-"}</td><td>${r.data.nome || "-"}</td><td>${r.data.email || "-"}</td><td>${r.data.setor || "-"}</td><td>${r.data.papel}</td>`
            }
            <td>${statusTag(r)}</td>
          </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
    </div>
    <button class="btn-primary" id="confirmImportBtn" ${novos === 0 ? "disabled" : ""} style="max-width:260px;">Confirmar importação (${novos} novos)</button>
    <p id="confirmMsg" class="hidden" style="margin-top:12px;"></p>
  `;

  previewArea.querySelector("#confirmImportBtn").addEventListener("click", () => confirmImport(tipo, previewArea));
}

function statusTag(r) {
  if (r.status === "novo") return '<span class="tag ok">Novo</span>';
  if (r.status === "duplicado") return '<span class="tag warn">Já existe</span>';
  return `<span class="tag out">Erro${r.msg ? ": " + r.msg : ""}</span>`;
}

async function confirmImport(tipo, previewArea) {
  const btn = previewArea.querySelector("#confirmImportBtn");
  const msgEl = previewArea.querySelector("#confirmMsg");
  btn.disabled = true;
  btn.textContent = "Importando...";

  const novos = parsedRows.filter((r) => r.status === "novo");

  try {
    // Firestore só aceita até 500 operações por lote — divide em pedaços de 450 por segurança
    const chunkSize = 450;
    let count = 0;

    for (let i = 0; i < novos.length; i += chunkSize) {
      const chunk = novos.slice(i, i + chunkSize);
      const batch = writeBatch(db);

      chunk.forEach((r) => {
        if (tipo === "itens") {
          const ref = doc(collection(db, "itens"));
          batch.set(ref, {
            codigo: r.data.codigo,
            nome: r.data.nome,
            categoria: r.data.categoria || null,
            valorUnitario: r.data.valorUnitario || 0,
            fornecedor: r.data.fornecedor || null,
            estoqueAtual: r.data.estoqueAtual || 0,
            estoqueMinimo: r.data.estoqueMinimo || 10,
          });
        } else {
          const ref = r.data.uid ? doc(db, "colaboradores", r.data.uid) : doc(collection(db, "colaboradores"));
          batch.set(ref, {
            nome: r.data.nome,
            email: r.data.email,
            setor: r.data.setor || null,
            papel: r.data.papel === "almoxarifado" ? "almoxarifado" : "colaborador",
            ativo: true,
            autorizado: true,
          });
        }
      });

      await batch.commit();
      count += chunk.length;
      btn.textContent = `Importando... ${count}/${novos.length}`;
    }

    const ignorados = parsedRows.filter((r) => r.status !== "vazio").length - novos.length;
    msgEl.className = "success-text";
    msgEl.textContent = `${count} importados, ${ignorados} ignorados (duplicados ou com erro).`;
    msgEl.classList.remove("hidden");
    btn.textContent = "Importação concluída";
  } catch (err) {
    msgEl.className = "error-text";
    msgEl.textContent = "Erro ao importar: " + err.message;
    msgEl.classList.remove("hidden");
    btn.disabled = false;
    btn.textContent = "Tentar novamente";
  }
}
