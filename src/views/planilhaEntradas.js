// src/views/planilhaEntradas.js
// "Planilha" de entradas — estrutura idêntica à planilha real do almoxarifado
// (aba "Ent_Estoque(TOP133)"). Ordenada da mais recente para a mais antiga
// (campo `dataSort`, não o horário de gravação). Mostra as 500 linhas mais
// recentes por padrão; um filtro de período (calendário) busca datas
// específicas além disso.

import {
  collection,
  getDocs,
  addDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  arrayUnion,
  query,
  orderBy,
  where,
  limit,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../lib/firebase.js";
import * as XLSX from "xlsx";
import {
  buildColgroup,
  defaultColWidths,
  attachColumnResize,
  loadColWidths,
  saveColWidths,
  brDateToSortKey,
  hojeISO,
} from "../lib/sheetUtils.js";
import { matchColumn, parseNumeroBr, ENTRADA_ALIASES } from "../lib/importAliases.js";

const CONFIG_REF = ["configuracoes", "planilha_entradas"];
const WIDTHS_KEY = "scanout-admin-colwidths-entradas";
const PAGE_SIZE = 500;

const FIXED_COLUMNS = [
  { key: "dataEnt", label: "Data Ent.", type: "text" },
  { key: "dataNF", label: "Data NF", type: "text" },
  { key: "nf", label: "NF", type: "text" },
  { key: "pedProtheus", label: "Ped. Protheus", type: "text" },
  { key: "codAlmox", label: "Cód. Almox", type: "text" },
  { key: "produto", label: "Produto", type: "text" },
  { key: "qtda", label: "QTDA", type: "number" },
  { key: "unidMedida", label: "Unid.Medida", type: "text" },
  { key: "fornecedor", label: "Fornecedor", type: "text" },
  { key: "nFornecedor", label: "N.Fornecedor", type: "text" },
  { key: "centroCusto", label: "Centro Custo", type: "text" },
  { key: "utilizacao", label: "Utilização", type: "text" },
  { key: "valorUnit", label: "Valor unit.", type: "number" },
  { key: "valorTotal", label: "Valor Total", type: "computed" },
];

let rows = [];
let customColumns = [];
let colWidths = [];
let periodoAtivo = null;

export async function renderPlanilhaEntradas(container, session) {
  container.innerHTML = `<h1>Planilha de entradas</h1><p class="loading">Carregando...</p>`;

  const configSnap = await getDoc(doc(db, ...CONFIG_REF));
  customColumns = configSnap.exists() ? configSnap.data().colunas || [] : [];
  const allColumnsInit = [...FIXED_COLUMNS, ...customColumns.map((c) => ({ key: c, label: c }))];
  colWidths = loadColWidths(WIDTHS_KEY, allColumnsInit);

  container.innerHTML = `
    <h1>Planilha de entradas</h1>
    <div class="toolbar">
      <input type="text" id="searchInput" class="search" placeholder="Buscar por código, produto ou fornecedor..." />
      <button class="btn-secondary" id="addRowBtn">+ Nova linha</button>
      <button class="btn-secondary" id="addColBtn">+ Nova coluna</button>
      <button class="btn-secondary" id="importBtn">Importar planilha</button>
      <input type="file" id="importFile" accept=".xlsx,.xls,.csv" class="hidden" />
      <button class="btn-secondary" id="importHistBtn">Importar dados históricos (7.884 linhas)</button>
      <button class="btn-primary sm" id="exportBtn">Exportar Excel</button>
    </div>
    <div class="toolbar">
      <label class="period-label">Período:</label>
      <input type="date" id="dataInicio" class="filter" />
      <span class="period-sep">até</span>
      <input type="date" id="dataFim" class="filter" value="${hojeISO()}" />
      <button class="btn-secondary sm" id="buscarPeriodoBtn">Buscar período</button>
      <button class="btn-secondary sm" id="limparPeriodoBtn">Ver 500 mais recentes</button>
      <button class="btn-secondary sm" id="repairBtn" title="Só necessário uma vez, se você importou dados antes desta atualização">Corrigir ordenação de dados antigos</button>
    </div>
    <p id="countInfo" class="section-desc" style="margin-top:-6px;"></p>
    <div id="importStatus"></div>
    <div id="tableWrap"></div>
  `;

  const searchInput = container.querySelector("#searchInput");
  const tableWrap = container.querySelector("#tableWrap");
  const countInfo = container.querySelector("#countInfo");
  const importStatus = container.querySelector("#importStatus");
  const importFile = container.querySelector("#importFile");
  const dataInicio = container.querySelector("#dataInicio");
  const dataFim = container.querySelector("#dataFim");

  container.querySelector("#exportBtn").addEventListener("click", exportExcel);
  container.querySelector("#addRowBtn").addEventListener("click", addRow);
  container.querySelector("#addColBtn").addEventListener("click", addColumn);
  container.querySelector("#importBtn").addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", (e) => handleImportFile(e, importStatus));
  container.querySelector("#importHistBtn").addEventListener("click", () => importHistorico(importStatus));

  container.querySelector("#buscarPeriodoBtn").addEventListener("click", async () => {
    if (!dataInicio.value || !dataFim.value) {
      alert("Preencha as duas datas (início e fim) pra buscar por período.");
      return;
    }
    periodoAtivo = { inicio: dataInicio.value, fim: dataFim.value };
    await loadRows();
    draw();
  });
  container.querySelector("#limparPeriodoBtn").addEventListener("click", async () => {
    periodoAtivo = null;
    await loadRows();
    draw();
  });
  container.querySelector("#repairBtn").addEventListener("click", () => repairDataSort(importStatus));

  let filteredCache = [];

  async function loadRows() {
    tableWrap.innerHTML = `<p class="loading">Carregando...</p>`;
    let q;
    if (periodoAtivo) {
      q = query(
        collection(db, "entradas"),
        where("dataSort", ">=", periodoAtivo.inicio),
        where("dataSort", "<=", periodoAtivo.fim),
        orderBy("dataSort", "desc"),
        limit(5000)
      );
    } else {
      q = query(collection(db, "entradas"), orderBy("dataSort", "desc"), limit(PAGE_SIZE));
    }
    const snap = await getDocs(q);
    rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  function draw() {
    const term = searchInput.value.trim().toLowerCase();
    filteredCache = rows.filter((r) => {
      if (!term) return true;
      const alvo = [r.codAlmox, r.produto, r.fornecedor].filter(Boolean).join(" ").toLowerCase();
      return alvo.includes(term);
    });

    countInfo.textContent = periodoAtivo
      ? `Período de ${formatBr(periodoAtivo.inicio)} até ${formatBr(periodoAtivo.fim)}, ${filteredCache.length} lançamento(s).`
      : `Mostrando as ${rows.length} entradas mais recentes (${filteredCache.length} exibido(s) após busca).`;

    if (filteredCache.length === 0) {
      tableWrap.innerHTML = `<p class="empty-text">Nenhuma entrada encontrada. Clique em "+ Nova linha" ou "Importar planilha".</p>`;
      return;
    }

    const allColumns = [...FIXED_COLUMNS, ...customColumns.map((c) => ({ key: c, label: c, type: "text", custom: true }))];
    if (colWidths.length !== allColumns.length) colWidths = defaultColWidths(allColumns);

    tableWrap.innerHTML = `
      <div class="sheet-scroll">
      <table class="table sheet-table">
        ${buildColgroup(colWidths)}
        <thead>
          <tr>${allColumns.map((c) => `<th>${c.label}</th>`).join("")}<th>Ações</th></tr>
        </thead>
        <tbody>
          ${filteredCache.map((r) => renderRow(r, allColumns)).join("")}
        </tbody>
      </table>
      </div>
      <p class="section-desc" style="margin-top:10px;">Clique numa célula pra editar. Arraste a borda do cabeçalho pra redimensionar a coluna.</p>
    `;

    attachColumnResize(tableWrap.querySelector(".sheet-table"), colWidths, WIDTHS_KEY);

    tableWrap.querySelectorAll(".cell-input[data-key]").forEach((input) => {
      input.addEventListener("change", () => saveCell(input));
    });
    tableWrap.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", () => removeRow(btn.dataset.delete));
    });
  }

  function renderRow(r, allColumns) {
    const cells = allColumns
      .map((c) => {
        if (c.type === "computed") {
          const total = (Number(r.qtda) || 0) * (Number(r.valorUnit) || 0);
          return `<td class="mono">${total ? total.toFixed(2) : ""}</td>`;
        }
        if (c.custom) {
          const val = r.extras?.[c.key] ?? "";
          return `<td><input type="text" class="cell-input" value="${escapeAttr(val)}" data-id="${r.id}" data-key="${c.key}" data-custom="1" /></td>`;
        }
        const val = r[c.key] ?? "";
        if (c.key === "produto" && r.editado) {
          return `<td><input type="text" class="cell-input" value="${escapeAttr(val)}" data-id="${r.id}" data-key="${c.key}" /><span class="tag warn edited-tag">editado</span></td>`;
        }
        return `<td><input type="${c.type}" class="cell-input" ${c.type === "number" ? 'step="0.01"' : ""} value="${escapeAttr(val)}" data-id="${r.id}" data-key="${c.key}" /></td>`;
      })
      .join("");

    return `<tr>${cells}<td><button class="btn-icon danger" data-delete="${r.id}">Excluir</button></td></tr>`;
  }

  async function saveCell(input) {
    const id = input.dataset.id;
    const key = input.dataset.key;
    const isCustom = input.dataset.custom === "1";
    const row = rows.find((r) => r.id === id);
    if (!row) return;

    if (isCustom) {
      const novoValor = input.value.trim();
      try {
        await updateDoc(doc(db, "entradas", id), { [`extras.${key}`]: novoValor });
        row.extras = { ...(row.extras || {}), [key]: novoValor };
      } catch (err) {
        alert("Erro ao salvar: " + err.message);
      }
      return;
    }

    const isNumber = FIXED_COLUMNS.find((c) => c.key === key)?.type === "number";
    const novoValor = isNumber ? Number(input.value) || 0 : input.value.trim();
    const valorAnterior = row[key] ?? (isNumber ? 0 : "");

    if (novoValor === valorAnterior) return;

    const patch = {
      [key]: isNumber ? novoValor : novoValor || null,
      editado: true,
      historicoEdicao: arrayUnion({
        campo: key,
        valorAnterior,
        valorNovo: novoValor,
        editadoPor: session.colaborador.nome,
        editadoEm: new Date().toLocaleString("pt-BR"),
      }),
    };

    if (key === "dataEnt") {
      patch.dataSort = brDateToSortKey(novoValor);
    }

    try {
      await updateDoc(doc(db, "entradas", id), patch);
      row[key] = novoValor;
      row.editado = true;
      if (patch.dataSort !== undefined) row.dataSort = patch.dataSort;
      if (key === "valorUnit" || key === "qtda") draw();
    } catch (err) {
      input.value = row[key] ?? "";
      alert("Erro ao salvar: " + err.message);
    }
  }

  async function removeRow(id) {
    if (!confirm("Tem certeza que quer excluir essa linha? Essa ação não pode ser desfeita.")) return;
    try {
      await deleteDoc(doc(db, "entradas", id));
      rows = rows.filter((r) => r.id !== id);
      draw();
    } catch (err) {
      alert("Erro ao excluir: " + err.message);
    }
  }

  async function addRow() {
    try {
      const hoje = new Date().toLocaleDateString("pt-BR");
      const novaLinha = {
        dataEnt: hoje,
        dataSort: brDateToSortKey(hoje),
        dataNF: hoje,
        nf: "",
        pedProtheus: "",
        codAlmox: "",
        produto: "",
        qtda: 0,
        unidMedida: "UN",
        fornecedor: "",
        nFornecedor: "",
        centroCusto: "Almoxarifado",
        utilizacao: "",
        valorUnit: 0,
        timestamp: serverTimestamp(),
        manual: true,
        extras: {},
      };
      const ref = await addDoc(collection(db, "entradas"), novaLinha);
      rows.unshift({ id: ref.id, ...novaLinha, timestamp: { seconds: Date.now() / 1000 } });
      draw();
    } catch (err) {
      alert("Erro ao criar linha: " + err.message);
    }
  }

  async function addColumn() {
    const nome = prompt("Nome da nova coluna:");
    if (!nome || !nome.trim()) return;
    const nomeLimpo = nome.trim();
    if (customColumns.includes(nomeLimpo)) {
      alert("Já existe uma coluna com esse nome.");
      return;
    }
    try {
      await setDoc(doc(db, ...CONFIG_REF), { colunas: [...customColumns, nomeLimpo] }, { merge: true });
      customColumns.push(nomeLimpo);
      colWidths.push(Math.max(90, Math.min(220, nomeLimpo.length * 10 + 40)));
      saveColWidths(WIDTHS_KEY, colWidths);
      draw();
    } catch (err) {
      alert("Erro ao criar coluna: " + err.message);
    }
  }

  function exportExcel() {
    const allColumns = [...FIXED_COLUMNS, ...customColumns.map((c) => ({ key: c, label: c, type: "text", custom: true }))];
    const data = rows.map((r) => {
      const obj = {};
      allColumns.forEach((c) => {
        if (c.type === "computed") {
          obj[c.label] = ((Number(r.qtda) || 0) * (Number(r.valorUnit) || 0)).toFixed(2);
        } else if (c.custom) {
          obj[c.label] = r.extras?.[c.key] ?? "";
        } else {
          obj[c.label] = r[c.key] ?? "";
        }
      });
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Entradas");
    XLSX.writeFile(wb, "entradas_scanout.xlsx");
  }

  async function importHistorico(statusEl) {
    if (
      !confirm(
        "Isso vai importar as 7.884 linhas históricas de entrada já embutidas no sistema. Pode levar alguns minutos. Continuar?"
      )
    )
      return;

    statusEl.innerHTML = `<p class="loading">Baixando dados históricos...</p>`;

    try {
      const resp = await fetch("/data/entrada_import.json");
      const data = await resp.json();
      await runBatchImport(data, statusEl);
    } catch (err) {
      statusEl.innerHTML = `<p class="error-text">Erro ao carregar dados históricos: ${err.message}</p>`;
    }
  }

  async function handleImportFile(e, statusEl) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;

    statusEl.innerHTML = `<p class="loading">Lendo planilha...</p>`;

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: "", blankrows: false, raw: false });

      if (rawRows.length === 0) {
        statusEl.innerHTML = `<p class="empty-text">Planilha vazia.</p>`;
        return;
      }

      const mapped = rawRows
        .map((row) => ({
          dataEnt: matchColumn(row, ENTRADA_ALIASES.dataEnt),
          dataNF: matchColumn(row, ENTRADA_ALIASES.dataNF),
          nf: matchColumn(row, ENTRADA_ALIASES.nf),
          pedProtheus: matchColumn(row, ENTRADA_ALIASES.pedProtheus),
          codAlmox: matchColumn(row, ENTRADA_ALIASES.codAlmox),
          produto: matchColumn(row, ENTRADA_ALIASES.produto),
          qtda: parseNumeroBr(matchColumn(row, ENTRADA_ALIASES.qtda)),
          unidMedida: matchColumn(row, ENTRADA_ALIASES.unidMedida),
          fornecedor: matchColumn(row, ENTRADA_ALIASES.fornecedor),
          nFornecedor: matchColumn(row, ENTRADA_ALIASES.nFornecedor),
          centroCusto: matchColumn(row, ENTRADA_ALIASES.centroCusto) || "Almoxarifado",
          utilizacao: matchColumn(row, ENTRADA_ALIASES.utilizacao),
          valorUnit: parseNumeroBr(matchColumn(row, ENTRADA_ALIASES.valorUnit)),
        }))
        .filter((r) => r.produto || r.codAlmox);

      statusEl.innerHTML = `
        <div class="form-card" style="max-width:560px;">
          <p style="font-size:13px;">Encontradas <b>${mapped.length}</b> linhas. Primeiras 5, pra conferir:</p>
          <table class="table" style="font-size:11px; margin:8px 0;">
            <thead><tr><th>Data Ent.</th><th>Cód. Almox</th><th>Produto</th><th>QTDA</th></tr></thead>
            <tbody>
              ${mapped
                .slice(0, 5)
                .map((r) => `<tr><td>${r.dataEnt || "-"}</td><td>${r.codAlmox || "-"}</td><td>${r.produto || "-"}</td><td>${r.qtda || "-"}</td></tr>`)
                .join("")}
            </tbody>
          </table>
          <p class="modal-note">A importação grava em lotes de 450. Para ${mapped.length} linhas isso é ${Math.ceil(mapped.length / 450)} lote(s). Pode levar alguns minutos. Não feche a aba durante o processo.</p>
          <button class="btn-primary" id="confirmImportBtn">Confirmar importação de ${mapped.length} linhas</button>
        </div>
      `;

      statusEl.querySelector("#confirmImportBtn").addEventListener("click", () => runBatchImport(mapped, statusEl));
    } catch (err) {
      statusEl.innerHTML = `<p class="error-text">Erro ao ler planilha: ${err.message}</p>`;
    }
  }

  async function runBatchImport(mapped, statusEl) {
    const chunkSize = 450;
    let imported = 0;
    statusEl.innerHTML = `<p class="loading">Importando 0 / ${mapped.length}...</p>`;

    try {
      for (let i = 0; i < mapped.length; i += chunkSize) {
        const chunk = mapped.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach((row) => {
          const ref = doc(collection(db, "entradas"));
          batch.set(ref, {
            ...row,
            dataSort: row.dataSort || brDateToSortKey(row.dataEnt),
            qtda: Number(row.qtda) || 0,
            valorUnit: Number(row.valorUnit) || 0,
            timestamp: serverTimestamp(),
            manual: true,
            importado: true,
            extras: {},
          });
        });
        await batch.commit();
        imported += chunk.length;
        statusEl.innerHTML = `<p class="loading">Importando ${imported} / ${mapped.length}...</p>`;
      }
      statusEl.innerHTML = `<p class="success-text">${imported} linhas importadas com sucesso. Recarregue a página pra ver na tabela.</p>`;
      await loadRows();
      draw();
    } catch (err) {
      statusEl.innerHTML = `<p class="error-text">Erro durante a importação (${imported} linhas importadas antes do erro): ${err.message}</p>`;
    }
  }

  async function repairDataSort(statusEl) {
    if (
      !confirm(
        "Isso vai conferir todos os lançamentos antigos e corrigir os que faltam a ordenação por data (necessário só se você importou dados antes desta atualização). Pode levar alguns minutos. Continuar?"
      )
    )
      return;

    statusEl.innerHTML = `<p class="loading">Verificando lançamentos antigos...</p>`;

    try {
      const allSnap = await getDocs(collection(db, "entradas"));
      const semData = allSnap.docs.filter((d) => !d.data().dataSort);

      if (semData.length === 0) {
        statusEl.innerHTML = `<p class="success-text">Tudo certo, nenhum lançamento precisava de correção.</p>`;
        return;
      }

      let fixed = 0;
      const chunkSize = 450;
      for (let i = 0; i < semData.length; i += chunkSize) {
        const chunk = semData.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach((d) => {
          const dataStr = d.data().dataEnt || "";
          batch.update(d.ref, { dataSort: brDateToSortKey(dataStr) });
        });
        await batch.commit();
        fixed += chunk.length;
        statusEl.innerHTML = `<p class="loading">Corrigindo ${fixed} / ${semData.length}...</p>`;
      }

      statusEl.innerHTML = `<p class="success-text">${fixed} lançamentos corrigidos. Recarregando a tabela...</p>`;
      await loadRows();
      draw();
    } catch (err) {
      statusEl.innerHTML = `<p class="error-text">Erro ao corrigir: ${err.message}</p>`;
    }
  }

  searchInput.addEventListener("input", draw);
  await loadRows();
  draw();
}

function formatBr(iso) {
  if (!iso) return "";
  const [yyyy, mm, dd] = iso.split("-");
  return `${dd}/${mm}/${yyyy}`;
}

function escapeAttr(value) {
  return String(value ?? "").replace(/"/g, "&quot;");
}
