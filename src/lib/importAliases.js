// src/lib/importAliases.js
// Leitura tolerante de cabeçalhos de planilha: remove acentos, espaços,
// pontuação e maiúsculas antes de comparar, e aceita várias formas comuns
// de escrever o mesmo campo (ex: "Código", "Cod.", "SKU" → codigo).
// Usado por todo importador do sistema (itens, colaboradores, saídas, entradas).

export function normalizeHeader(h) {
  return String(h ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove acentos (á->a, ç->c, ã->a...)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ""); // remove espaços, pontos, parênteses, /, etc.
}

/** Retorna o valor da primeira coluna da linha cujo cabeçalho bate com algum dos aliases. */
export function matchColumn(row, aliases) {
  const normalizedAliases = aliases.map(normalizeHeader);
  for (const rawKey of Object.keys(row)) {
    if (normalizedAliases.includes(normalizeHeader(rawKey))) {
      const val = row[rawKey];
      return val === null || val === undefined ? "" : String(val).trim();
    }
  }
  return "";
}

/**
 * Converte texto numérico pra number, aceitando tanto "12.50" quanto "12,50"
 * (vírgula decimal, formato brasileiro) e removendo separador de milhar
 * ("1.234,56" ou "1,234.56"). Sem isso, Number("12,50") vira NaN e some
 * silenciosamente como 0 — foi a causa de itens "sem valor" na importação.
 */
export function parseNumeroBr(valor) {
  if (valor === null || valor === undefined || valor === "") return 0;
  let s = String(valor).trim();
  if (s === "") return 0;

  const temVirgula = s.includes(",");
  const temPonto = s.includes(".");

  if (temVirgula && temPonto) {
    // "1.234,56" -> ponto é separador de milhar, vírgula é decimal
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (temVirgula) {
    // "12,50" -> vírgula é decimal
    s = s.replace(",", ".");
  }
  // só ponto ("12.50") já funciona nativamente, não precisa mexer

  const n = Number(s);
  return Number.isNaN(n) ? 0 : n;
}

export const ITEM_ALIASES = {
  codigo: ["codigo", "cod", "sku", "codproduto", "codigointerno", "codigoitem", "codalmox"],
  nome: ["nome", "nomedoitem", "descricao", "produto", "item", "nomeproduto", "descricaodoproduto", "nomeitem"],
  categoria: ["categoria", "tipo", "grupo", "classe", "familia"],
  valorUnitario: ["valorunitario", "valorunit", "valoruni", "preco", "precounitario", "valor", "vlrunitario", "precodocusto"],
  fornecedor: ["fornecedor", "fornecedorpadrao", "fornecedorprincipal"],
  estoqueAtual: ["estoqueatual", "estoque", "quantidade", "qtd", "qtde", "saldo", "saldoatual", "estoqueinicial"],
  estoqueMinimo: ["estoqueminimo", "alertaminimo", "minimo", "estoquemin", "qtdminima", "estoquedeseguranca"],
};

export const COLABORADOR_ALIASES = {
  uid: ["uid", "id", "idusuario"],
  nome: ["nome", "nomecompleto", "colaborador", "funcionario"],
  email: ["email", "emailcorporativo", "e-mail"],
  setor: ["setor", "departamento", "area", "centrocusto"],
  papel: ["papel", "funcao", "cargo", "perfil", "role"],
};

export const SAIDA_ALIASES = {
  dataOcorrencia: ["data", "dataocorrencia", "dataretirada", "dt", "datasaida"],
  codigo: ["codigo", "cod", "codalmox"],
  produto: ["produto", "descricao", "item", "descricaodoproduto", "material"],
  maquinaSetor: ["maquinasetor", "maquina", "setor", "maquinaousetor", "setorresponsavel", "centrocusto", "departamento"],
  quantidade: ["quantidade", "qtd", "qtde"],
  medida: ["medida", "unidade", "unidmedida", "un", "unid"],
  valorUnitario: ["valorunitario", "valorunit", "preco", "precounitario"],
  valorTotal: ["valortotal", "total", "vlrtotal"],
  nome: ["nomecolaborador", "responsavel", "colaborador", "retiradopor", "solicitante"],
  obs: ["obs", "observacao", "observacoes", "comentario"],
  situacao: ["situacao", "status"],
  estoque: ["estoque", "saldo", "saldoatual"],
};

export const ENTRADA_ALIASES = {
  dataEnt: ["dataent", "dataentrada", "data"],
  dataNF: ["datanf", "datadanf", "dataafiscal"],
  nf: ["nf", "notafiscal", "numeronf", "nfe"],
  pedProtheus: ["pedprotheus", "pedido", "pedidoprotheus", "ped"],
  codAlmox: ["codalmox", "codigo", "codigoalmoxarifado", "cod"],
  produto: ["produto", "descricao", "item", "descricaodoproduto", "material"],
  qtda: ["qtda", "quantidade", "qtd", "qtde"],
  unidMedida: ["unidmedida", "unidade", "medida", "un", "unid"],
  fornecedor: ["fornecedor", "fornecedorpadrao", "razaosocial"],
  nFornecedor: ["nfornecedor", "numerofornecedor", "codigofornecedor", "cnpjfornecedor"],
  centroCusto: ["centrocusto", "centro", "cc", "departamento"],
  utilizacao: ["utilizacao", "uso", "aplicacao", "finalidade"],
  valorUnit: ["valorunit", "valorunitario", "preco", "precounitario"],
  valorTotal: ["valortotal", "total", "vlrtotal"],
};
