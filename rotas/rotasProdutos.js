/**
 * Rotas do catálogo.
 *   GET /produto        -> lista filtrada + paginada (10 por página)
 *   GET /produto/:id    -> detalhes de um produto
 *   GET /categorias     -> categorias existentes
 */
const express = require('express');
const { pool } = require('../db');

// DECIMAL chega do MySQL como texto ("89.90"); o site espera número
const formatar = (p) => ({ ...p, preco: Number(p.preco) });

const router = express.Router();

const LIMITE = 10; // quantidade fixa por página

// Converte "20", "20.5" ou "20,5" em número; devolve null se vazio, NaN se inválido
function lerNumero(valor) {
  if (valor === undefined || valor === '') return null;
  if (typeof valor !== 'string') return NaN;
  const n = Number(valor.trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

// Escapa % e _ para que o usuário não use curingas do LIKE
function escaparLike(texto) {
  return texto.replace(/[\\%_]/g, '\\$&');
}

const ORDENACOES = {
  menor_preco: 'preco ASC, id ASC',
  maior_preco: 'preco DESC, id ASC',
};

// ---------------------------------------------------------------------------
// GET /produto
// ---------------------------------------------------------------------------
router.get('/produto', async (req, res, next) => {
  try {
  const { nome, categoria, ordenar, preco_min, preco_max, pagina } = req.query;

  const precoMin = lerNumero(preco_min);
  const precoMax = lerNumero(preco_max);
  if (Number.isNaN(precoMin) || Number.isNaN(precoMax)) {
    return res.status(400).json({ erro: 'preco_min e preco_max devem ser números positivos.' });
  }
  if (precoMin !== null && precoMax !== null && precoMin > precoMax) {
    return res.status(400).json({ erro: 'preco_min não pode ser maior que preco_max.' });
  }

  let paginaAtual = 1;
  if (pagina !== undefined && pagina !== '') {
    paginaAtual = Number(pagina);
    if (!Number.isInteger(paginaAtual) || paginaAtual < 1) {
      return res.status(400).json({ erro: 'pagina deve ser um inteiro maior ou igual a 1.' });
    }
  }

  if (ordenar && !ORDENACOES[ordenar]) {
    return res.status(400).json({ erro: 'ordenar deve ser "menor_preco" ou "maior_preco".' });
  }

  const condicoes = [];
  const parametros = [];

  if (typeof nome === 'string' && nome.trim()) {
    // a collation utf8mb4_unicode_ci já ignora maiúsculas e acentos; "\\" é o escape padrão do LIKE
    condicoes.push('nome LIKE ?');
    parametros.push(`%${escaparLike(nome.trim())}%`);
  }
  if (typeof categoria === 'string' && categoria.trim()) {
    condicoes.push('categoria = ?');
    parametros.push(categoria.trim().toLowerCase());
  }
  if (precoMin !== null) {
    condicoes.push('preco >= ?');
    parametros.push(precoMin);
  }
  if (precoMax !== null) {
    condicoes.push('preco <= ?');
    parametros.push(precoMax);
  }

  const where = condicoes.length ? 'WHERE ' + condicoes.join(' AND ') : '';
  // Sempre desempata por id: a ordem é estável e nenhum item repete/some entre páginas
  const ordem = ORDENACOES[ordenar] || 'id ASC';

  const [[{ qtd: total }]] = await pool.query(`SELECT COUNT(*) AS qtd FROM produtos ${where}`, parametros);
  const totalPaginas = Math.max(1, Math.ceil(total / LIMITE));

  // pool.query (e não execute): LIMIT/OFFSET com parâmetros numéricos dá erro em prepared statements do MySQL 8
  const [linhas] = await pool.query(
    `SELECT id, nome, categoria, preco, emoji, descricao
       FROM produtos ${where}
      ORDER BY ${ordem}
      LIMIT ? OFFSET ?`,
    [...parametros, LIMITE, (paginaAtual - 1) * LIMITE],
  );

  return res.json({ total, pagina: paginaAtual, limite: LIMITE, totalPaginas, produtos: linhas.map(formatar) });
  } catch (erro) {
    return next(erro);
  }
});

// ---------------------------------------------------------------------------
// GET /produto/:id
// ---------------------------------------------------------------------------
router.get('/produto/:id', async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ erro: 'O id do produto deve ser um número inteiro.' });
    }
    const [linhas] = await pool.query(
      'SELECT id, nome, categoria, preco, emoji, descricao FROM produtos WHERE id = ?',
      [Number(req.params.id)],
    );
    if (!linhas.length) {
      return res.status(404).json({ erro: 'Produto não encontrado.' });
    }
    return res.json({ produto: formatar(linhas[0]) });
  } catch (erro) {
    return next(erro);
  }
});

// ---------------------------------------------------------------------------
// GET /categorias
// ---------------------------------------------------------------------------
router.get('/categorias', async (_req, res, next) => {
  try {
    const [linhas] = await pool.query('SELECT DISTINCT categoria FROM produtos ORDER BY categoria');
    return res.json({ categorias: linhas.map((linha) => linha.categoria) });
  } catch (erro) {
    return next(erro);
  }
});

module.exports = router;
