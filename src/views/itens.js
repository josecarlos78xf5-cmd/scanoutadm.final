// src/views/itens.js
// Cadastro de itens (com validação de código único), geração/download de QR
// code, controle de estoque (quantidade atual + alerta mínimo editável) e
// dados complementares do item: valor unitário e fornecedor padrão.

import { collection, getDocs, addDoc, doc, updateDoc, deleteDoc } from "firebase/firestore";
import { db } from "../lib/firebase.js";
import QRCode from "qrcode";

let itensCache = [];

export async function renderItens(container) {
  container.innerHTML = `<h1>Itens e QR code</h1><p class="loading">Carregando itens...</p>`;

  const snap = await getDocs(collection(db, "itens"));
  itensCache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  container.innerHTML = `
    <h1>Itens e QR code</h1>
    <div class="toolbar">
      <input type="text" id="searchItens" class="search" placeholder="Buscar item por nome ou código..." />
      <button class="btn-primary sm" id="novoItemBtn">+ Novo item</button>
    </div>

    <div id="itemForm" class="form-card hidden" style="margin-bottom:20px;">
      <label for="novoNome">Nome</label>
      <input id="novoNome" type="text" />
      <label for="novoCodigo">Código</label>
      <input id="novoCodigo" type="text" />
      <label for="novoCategoria">Categoria</label>
      <input id="novoCategoria" type="text" />
      <label for="novoValor">Valor unitário (R$)</label>
      <input id="novoValor" type="number" min="0" step="0.01" value="0" />
      <label for="novoFornecedor">Fornecedor</label>
      <input id="novoFornecedor" type="text" placeholder="Fornecedor padrão deste item" />
      <label for="novoEstoque">Estoque atual</label>
      <input id="novoEstoque" type="number" min="0" value="0" />
      <label for="novoMinimo">Alerta mínimo</label>
      <input id="novoMinimo" type="number" min="0" value="10" />
      <p id="itemFormErr" class="error-text hidden"></p>
      <button class="btn-primary" id="salvarItemBtn">Salvar item</button>
    </div>

    <div id="itemsGrid"></div>
  `;

  const searchInput = container.querySelector("#searchItens");
  const grid = container.querySelector("#itemsGrid");
  const formBox = container.querySelector("#itemForm");
  const novoBtn = container.querySelector("#novoItemBtn");

  novoBtn.addEventListener("click", () => formBox.classList.toggle("hidden"));

  container.querySelector("#salvarItemBtn").addEventListener("click", async () => {
    const nome = container.querySelector("#novoNome").value.trim();
    const codigo = container.querySelector("#novoCodigo").value.trim();
    const categoria = container.querySelector("#novoCategoria").value.trim();
    const valorUnitario = Number(container.querySelector("#novoValor").value) || 0;
    const fornecedor = container.querySelector("#novoFornecedor").value.trim();
    const estoqueAtual = Number(container.querySelector("#novoEstoque").value) || 0;
    const estoqueMinimo = Number(container.querySelector("#novoMinimo").value) || 0;
    const errEl = container.querySelector("#itemFormErr");
    errEl.classList.add("hidden");

    if (!nome || !codigo) {
      errEl.textContent = "Nome e código são obrigatórios.";
      errEl.classList.remove("hidden");
      return;
    }

    if (itensCache.some((i) => i.codigo === codigo)) {
      errEl.textContent = "Já existe um item com esse código.";
      errEl.classList.remove("hidden");
      return;
    }

    try {
      const novoItem = {
        nome,
        codigo,
        categoria: categoria || null,
        valorUnitario,
        fornecedor: fornecedor || null,
        estoqueAtual,
        estoqueMinimo,
      };
      const ref = await addDoc(collection(db, "itens"), novoItem);
      itensCache.push({ id: ref.id, ...novoItem });
      formBox.classList.add("hidden");
      container.querySelector("#novoNome").value = "";
      container.querySelector("#novoCodigo").value = "";
      container.querySelector("#novoCategoria").value = "";
      container.querySelector("#novoValor").value = "0";
      container.querySelector("#novoFornecedor").value = "";
      container.querySelector("#novoEstoque").value = "0";
      container.querySelector("#novoMinimo").value = "10";
      draw();
    } catch (err) {
      errEl.textContent = "Erro ao salvar: " + err.message;
      errEl.classList.remove("hidden");
    }
  });

  async function draw() {
    const term = searchInput.value.trim().toLowerCase();
    const filtered = itensCache.filter(
      (i) => !term || i.nome.toLowerCase().includes(term) || i.codigo.toLowerCase().includes(term)
    );

    if (filtered.length === 0) {
      grid.innerHTML = `<p class="empty-text">Nenhum item encontrado.</p>`;
      return;
    }

    // Com milhares de itens, desenhar tudo de uma vez (cada um gerando um QR
    // code) trava o navegador — mostra só os primeiros 200 por padrão.
    const displaySlice = filtered.slice(0, 200);
    const avisoLimite =
      filtered.length > 200
        ? `<p class="section-desc">Mostrando os primeiros 200 de ${filtered.length} itens. Refine a busca pra ver outros.</p>`
        : "";

    grid.innerHTML =
      avisoLimite +
      `<div class="items-grid">` +
      displaySlice
        .map((i) => {
        const atual = i.estoqueAtual ?? 0;
        const minimo = i.estoqueMinimo ?? 10;
        const baixo = atual < minimo;
        const valor = i.valorUnitario ?? 0;
        return `
      <div class="item-card">
        <div class="qr-box"><canvas id="qr-${i.id}" width="100" height="100"></canvas></div>
        <p class="item-name">${i.nome}</p>
        <p class="item-code">cod ${i.codigo}${i.categoria ? " · " + i.categoria : ""}</p>
        ${baixo ? '<p class="tag warn" style="margin-top:6px;">Estoque baixo</p>' : ""}

        <div class="stock-row">
          <label>Valor unit. (R$)</label>
          <input type="number" class="cell-input stock-input" min="0" step="0.01" value="${valor}" data-id="${i.id}" data-field="valorUnitario" data-type="number" />
        </div>
        <div class="stock-row">
          <label>Fornecedor</label>
          <input type="text" class="cell-input stock-input fornecedor-input" value="${i.fornecedor || ""}" data-id="${i.id}" data-field="fornecedor" data-type="text" />
        </div>
        <div class="stock-row">
          <label>Estoque atual</label>
          <input type="number" class="cell-input stock-input" min="0" value="${atual}" data-id="${i.id}" data-field="estoqueAtual" data-type="number" />
        </div>
        <div class="stock-row">
          <label>Alerta mínimo</label>
          <input type="number" class="cell-input stock-input" min="0" value="${minimo}" data-id="${i.id}" data-field="estoqueMinimo" data-type="number" />
        </div>

        <div class="item-actions">
          <button class="btn-icon full" data-id="${i.id}" data-codigo="${i.codigo}">Baixar QR</button>
          <button class="btn-icon full danger" data-delete="${i.id}">Excluir item</button>
        </div>
      </div>
    `;
      })
      .join("") +
      `</div>`;

    for (const i of displaySlice) {
      const canvas = grid.querySelector(`#qr-${i.id}`);
      if (canvas) {
        await QRCode.toCanvas(canvas, i.codigo, {
          width: 100,
          margin: 1,
          color: { dark: "#000000", light: "#ffffff" },
        });
      }
    }

    grid.querySelectorAll(".btn-icon[data-codigo]").forEach((btn) => {
      btn.addEventListener("click", () => downloadQR(btn.dataset.id, btn.dataset.codigo));
    });

    grid.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", () => removeItem(btn.dataset.delete));
    });

    grid.querySelectorAll(".stock-input").forEach((input) => {
      input.addEventListener("change", () => saveField(input));
    });
  }

  async function saveField(input) {
    const id = input.dataset.id;
    const field = input.dataset.field;
    const type = input.dataset.type;
    const item = itensCache.find((i) => i.id === id);

    let novoValor;
    if (type === "number") {
      novoValor = Number(input.value);
      if (Number.isNaN(novoValor) || novoValor < 0) {
        input.value = item[field] ?? (field === "estoqueMinimo" ? 10 : 0);
        return;
      }
    } else {
      novoValor = input.value.trim() || null;
    }

    try {
      await updateDoc(doc(db, "itens", id), { [field]: novoValor });
      item[field] = novoValor;
      draw();
    } catch (err) {
      input.value = item[field] ?? "";
      alert("Erro ao salvar: " + err.message);
    }
  }

  async function removeItem(id) {
    const item = itensCache.find((i) => i.id === id);
    const nomeItem = item ? `"${item.nome}" (cod ${item.codigo})` : "esse item";

    if (
      !confirm(
        `Tem certeza que quer excluir ${nomeItem}? O QR code dele deixa de funcionar (ele é gerado a partir do código do item, não existe separado). Essa ação não pode ser desfeita.`
      )
    )
      return;

    try {
      await deleteDoc(doc(db, "itens", id));
      itensCache = itensCache.filter((i) => i.id !== id);
      draw();
    } catch (err) {
      alert("Erro ao excluir item: " + err.message);
    }
  }

  function downloadQR(id, codigo) {
    const canvas = grid.querySelector(`#qr-${id}`);
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `qr-${codigo}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  searchInput.addEventListener("input", draw);
  draw();
}
