// src/lib/sheetUtils.js
// Utilitários compartilhados pelas "planilhas" (entradas/saídas) pra dar
// comportamento de Excel: colunas com largura ajustável no arrasto, com a
// largura salva automaticamente (por navegador, via localStorage).

/** Converte "17/07/2026" (ou "17/07/2026 09:42:00") em "2026-07-17", que ordena
 * corretamente como texto — usado pra guardar junto do registro e permitir
 * orderBy/where cronológico de verdade no Firestore. */
export function brDateToSortKey(brDate) {
  if (!brDate) return "";
  const datePart = String(brDate).trim().split(" ")[0];
  const [dd, mm, yyyy] = datePart.split("/");
  if (!dd || !mm || !yyyy) return "";
  return `${yyyy.padStart(4, "0")}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

export function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Converte "2026-07-17" (formato do <input type="date">) para "17/07/2026" (formato usado no sistema). */
export function isoParaBr(iso) {
  if (!iso) return "";
  const [yyyy, mm, dd] = iso.split("-");
  return `${dd}/${mm}/${yyyy}`;
}

/** Converte "17/07/2026" de volta para "2026-07-17", pra preencher um <input type="date">. */
export function brParaIso(br) {
  if (!br) return "";
  const [dd, mm, yyyy] = br.split("/");
  if (!dd || !mm || !yyyy) return "";
  return `${yyyy}-${mm}-${dd}`;
}

export function buildColgroup(colWidths) {
  return `<colgroup>${colWidths.map((w) => `<col style="width:${w}px">`).join("")}<col style="width:90px"></colgroup>`;
}

export function defaultColWidths(columns) {
  return columns.map((c) => Math.max(90, Math.min(220, c.label.length * 10 + 40)));
}

/** Carrega larguras salvas para essa planilha; se não houver ou não bater com o número de colunas, usa o padrão. */
export function loadColWidths(storageKey, columns) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (Array.isArray(saved) && saved.length === columns.length) return saved;
  } catch {
    // localStorage indisponível ou dado corrompido — segue com o padrão
  }
  return defaultColWidths(columns);
}

export function saveColWidths(storageKey, colWidths) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(colWidths));
  } catch {
    // se o navegador bloquear localStorage, só não persiste — não quebra o app
  }
}

/** Adiciona a "alcinha" de redimensionar em cada cabeçalho de coluna (exceto a última, de ações). */
export function attachColumnResize(tableEl, colWidths, storageKey) {
  const ths = tableEl.querySelectorAll("thead th");
  const cols = tableEl.querySelectorAll("colgroup col");

  ths.forEach((th, i) => {
    if (i >= colWidths.length) return; // não redimensiona a coluna de ações

    const handle = document.createElement("span");
    handle.className = "col-resizer";
    th.appendChild(handle);

    handle.addEventListener("mousedown", (e) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = colWidths[i];

      function onMove(ev) {
        const delta = ev.clientX - startX;
        const novaLargura = Math.max(60, startWidth + delta);
        colWidths[i] = novaLargura;
        if (cols[i]) cols[i].style.width = novaLargura + "px";
      }
      function onUp() {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        if (storageKey) saveColWidths(storageKey, colWidths);
      }
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  });
}
