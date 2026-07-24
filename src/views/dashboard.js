// src/views/dashboard.js
// Visão geral: estatísticas do dia e últimos lançamentos (saídas + entradas).
// Dado real do Firestore. Como o volume de lançamentos é grande (a planilha
// histórica importada tem dezenas de milhares de linhas), usamos apenas os
// 50 mais recentes por timestamp de gravação para a lista, e comparamos a
// DATA do próprio lançamento (não o timestamp de gravação) para "hoje".

import { collection, getDocs, query, orderBy, limit } from "firebase/firestore";
import { db } from "../lib/firebase.js";

export async function renderDashboard(container) {
  container.innerHTML = `<h1>Visão geral</h1><p class="loading">Carregando dados...</p>`;

  try {
    const [saidasSnap, entradasSnap, itensSnap, colaboradoresSnap] = await Promise.all([
      getDocs(query(collection(db, "saidas"), orderBy("dataSort", "desc"), limit(50))),
      getDocs(query(collection(db, "entradas"), orderBy("dataSort", "desc"), limit(50))),
      getDocs(collection(db, "itens")),
      getDocs(collection(db, "colaboradores")),
    ]);

    const saidas = saidasSnap.docs.map((d) => ({ id: d.id, tipo: "saida", ...d.data() }));
    const entradas = entradasSnap.docs.map((d) => ({ id: d.id, tipo: "entrada", ...d.data() }));

    const hojeStr = new Date().toLocaleDateString("pt-BR");
    const saidasHoje = saidas.filter((s) => (s.dataOcorrencia || "").startsWith(hojeStr)).length;
    const entradasHoje = entradas.filter((e) => (e.dataEnt || "").startsWith(hojeStr)).length;

    const itens = itensSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const itensBaixos = itens
      .filter((i) => (i.estoqueAtual ?? 0) < (i.estoqueMinimo ?? 10))
      .sort((a, b) => (a.estoqueAtual ?? 0) - (b.estoqueAtual ?? 0));

    const setores = new Set(colaboradoresSnap.docs.map((d) => d.data().setor).filter(Boolean));

    const recentes = [...saidas, ...entradas]
      .sort((a, b) => (b.dataSort || "").localeCompare(a.dataSort || ""))
      .slice(0, 8);

    container.innerHTML = `
      <h1>Visão geral</h1>
      <div class="stats-row">
        <div class="stat-card"><p class="stat-num">${saidasHoje}</p><p class="stat-label">Saídas hoje</p></div>
        <div class="stat-card"><p class="stat-num">${entradasHoje}</p><p class="stat-label">Entradas hoje</p></div>
        <div class="stat-card"><p class="stat-num">${itensSnap.size}</p><p class="stat-label">Itens cadastrados</p></div>
        <div class="stat-card"><p class="stat-num">${setores.size}</p><p class="stat-label">Setores ativos</p></div>
      </div>

      ${
        itensBaixos.length > 0
          ? `
        <div class="alert-box">
          <p class="alert-title">⚠ ${itensBaixos.length} ${itensBaixos.length === 1 ? "item em estoque baixo" : "itens em estoque baixo"}</p>
          <div class="alert-list">
            ${itensBaixos
              .map(
                (i) => `
              <div class="alert-item">
                <span>${i.nome} <span class="mono" style="color:var(--text-muted);">· cod ${i.codigo}</span></span>
                <span class="mono">${i.estoqueAtual ?? 0} / mín. ${i.estoqueMinimo ?? 10}</span>
              </div>
            `
              )
              .join("")}
          </div>
          <p class="section-desc" style="margin-top:8px; margin-bottom:0;">Ajuste o alerta mínimo de cada item em "Itens e QR code".</p>
        </div>
      `
          : ""
      }

      <p class="section-title">Últimos lançamentos</p>
      ${
        recentes.length === 0
          ? `<p class="empty-text">Nenhum lançamento registrado ainda.</p>`
          : `
        <table class="table">
          <thead>
            <tr><th>Tipo</th><th>Produto</th><th>Qtd</th><th>Responsável</th><th>Setor/Fornecedor</th><th>Data</th></tr>
          </thead>
          <tbody>
            ${recentes
              .map(
                (r) => `
              <tr>
                <td><span class="tag ${r.tipo === "saida" ? "out" : "in"}">${
                  r.tipo === "saida" ? "Saída" : "Entrada"
                }</span></td>
                <td>${r.produto || "-"}</td>
                <td>${(r.tipo === "saida" ? r.quantidade : r.qtda) ?? "-"}</td>
                <td>${r.nome || r.responsavelNome || "-"}</td>
                <td>${r.maquinaSetor || r.fornecedor || "-"}</td>
                <td>${r.dataOcorrencia || r.dataEnt || "-"}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      `
      }
    `;
  } catch (err) {
    container.innerHTML = `<h1>Visão geral</h1><p class="error-text">Erro ao carregar dados: ${err.message}</p>`;
  }
}
