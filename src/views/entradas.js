// src/views/entradas.js
// Formulário rápido de lançamento de entrada, já usando os mesmos campos da
// planilha oficial do almoxarifado (Data Ent., Data NF, NF, Ped. Protheus,
// Cód. Almox, Produto, QTDA, Unid.Medida, Fornecedor, N.Fornecedor,
// Centro Custo, Utilização, Valor unit.).

import { collection, addDoc, getDocs, doc, updateDoc, increment, serverTimestamp } from "firebase/firestore";
import { db } from "../lib/firebase.js";
import { hojeISO, isoParaBr, brDateToSortKey } from "../lib/sheetUtils.js";

export async function renderEntradas(container, session) {
  container.innerHTML = `<h1>Lançar entrada</h1><p class="loading">Carregando itens...</p>`;

  const itensSnap = await getDocs(collection(db, "itens"));
  const itens = itensSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  container.innerHTML = `
    <h1>Lançar entrada</h1>
    <p class="section-desc">Registrar recebimento de itens no almoxarifado.</p>

    <form id="entradaForm" class="form-card" style="max-width:480px;">
      ${
        itens.length > 0
          ? `
        <label for="itemSelect">Selecionar item cadastrado (opcional)</label>
        <select id="itemSelect">
          <option value="">Preencher manualmente</option>
          ${itens.map((i) => `<option value="${i.id}">${i.nome} (cod ${i.codigo})</option>`).join("")}
        </select>
      `
          : ""
      }

      <label for="produto">Produto</label>
      <input id="produto" type="text" required />

      <label for="codAlmox">Cód. Almox</label>
      <input id="codAlmox" type="text" />

      <label for="qtda">QTDA</label>
      <input id="qtda" type="number" min="1" value="1" required />

      <label for="unidMedida">Unid. Medida</label>
      <input id="unidMedida" type="text" value="UN" />

      <label for="valorUnit">Valor unit. (R$)</label>
      <input id="valorUnit" type="number" min="0" step="0.01" value="0" />

      <label for="fornecedor">Fornecedor</label>
      <input id="fornecedor" type="text" />

      <label for="nFornecedor">N. Fornecedor</label>
      <input id="nFornecedor" type="text" />

      <label for="nf">NF</label>
      <input id="nf" type="text" />

      <label for="dataNF">Data NF</label>
      <input id="dataNF" type="date" value="${hojeISO()}" />

      <label for="pedProtheus">Ped. Protheus</label>
      <input id="pedProtheus" type="text" />

      <label for="centroCusto">Centro Custo</label>
      <input id="centroCusto" type="text" value="Almoxarifado" />

      <label for="utilizacao">Utilização</label>
      <input id="utilizacao" type="text" />

      <p id="totalInfo" class="modal-note" style="margin-top:6px;"></p>
      <p id="entradaMsg" class="hidden"></p>

      <button type="submit" class="btn-primary" id="entradaBtn">Registrar entrada</button>
    </form>
  `;

  const form = container.querySelector("#entradaForm");
  const msg = container.querySelector("#entradaMsg");
  const btn = container.querySelector("#entradaBtn");
  const itemSelect = form.querySelector("#itemSelect");
  const produtoInput = form.querySelector("#produto");
  const codAlmoxInput = form.querySelector("#codAlmox");
  const valorUnitInput = form.querySelector("#valorUnit");
  const fornecedorInput = form.querySelector("#fornecedor");
  const qtdaInput = form.querySelector("#qtda");
  const totalInfo = form.querySelector("#totalInfo");

  function updateTotal() {
    const valor = Number(valorUnitInput.value) || 0;
    const qtd = Number(qtdaInput.value) || 0;
    totalInfo.textContent = valor > 0 ? `Valor total estimado: R$ ${(valor * qtd).toFixed(2)}` : "";
  }

  if (itemSelect) {
    itemSelect.addEventListener("change", () => {
      const item = itens.find((i) => i.id === itemSelect.value);
      if (item) {
        produtoInput.value = item.nome;
        codAlmoxInput.value = item.codigo;
        valorUnitInput.value = item.valorUnitario ?? 0;
        fornecedorInput.value = item.fornecedor || "";
      }
      updateTotal();
    });
  }
  qtdaInput.addEventListener("input", updateTotal);
  valorUnitInput.addEventListener("input", updateTotal);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.classList.add("hidden");
    btn.disabled = true;
    btn.textContent = "Registrando...";

    try {
      await addDoc(collection(db, "entradas"), {
        itemId: itemSelect?.value || null,
        dataEnt: new Date().toLocaleDateString("pt-BR"),
        dataSort: brDateToSortKey(new Date().toLocaleDateString("pt-BR")),
        dataNF: isoParaBr(form.querySelector("#dataNF").value) || form.querySelector("#dataNF").value,
        nf: form.querySelector("#nf").value.trim(),
        pedProtheus: form.querySelector("#pedProtheus").value.trim(),
        codAlmox: codAlmoxInput.value.trim(),
        produto: produtoInput.value.trim(),
        qtda: Number(qtdaInput.value) || 0,
        unidMedida: form.querySelector("#unidMedida").value.trim() || "UN",
        fornecedor: fornecedorInput.value.trim(),
        nFornecedor: form.querySelector("#nFornecedor").value.trim(),
        centroCusto: form.querySelector("#centroCusto").value.trim() || "Almoxarifado",
        utilizacao: form.querySelector("#utilizacao").value.trim(),
        valorUnit: Number(valorUnitInput.value) || 0,
        responsavelId: session.user.uid,
        responsavelNome: session.colaborador.nome,
        timestamp: serverTimestamp(),
        extras: {},
      });

      // Só ajusta o estoque do item se essa entrada estiver ligada a um item
      // real cadastrado (selecionado no dropdown) — entrada 100% manual, sem
      // item vinculado, não tem o que ajustar.
      if (itemSelect?.value) {
        await updateDoc(doc(db, "itens", itemSelect.value), {
          estoqueAtual: increment(Number(qtdaInput.value) || 0),
        });
      }

      qtdaInput.value = 1;
      msg.className = "success-text";
      msg.textContent = "Entrada registrada com sucesso.";
      updateTotal();
    } catch (err) {
      msg.className = "error-text";
      msg.textContent = "Erro ao registrar entrada: " + err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = "Registrar entrada";
    }
  });
}
