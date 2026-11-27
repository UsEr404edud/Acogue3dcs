/**
 * Rotas de clientes e autenticação.
 *   POST /cliente         -> cadastro
 *   POST /login           -> login (devolve token JWT)
 *   GET  /cliente/perfil  -> dados do cliente logado (exige token)
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { pool } = require('../db');
const autenticar = require('../middlewares/autenticar');
const { limitarLogin, limitarCadastro } = require('../middlewares/limitador');

const router = express.Router();

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SENHA_MIN = 6;
const SENHA_MAX_BYTES = 72; // limite do bcrypt: o que passar disso é ignorado

// Hash falso para gastar o mesmo tempo quando o e-mail não existe
// (evita descobrir quais e-mails estão cadastrados pelo tempo de resposta)
const HASH_FALSO = bcrypt.hashSync('senha-falsa-para-igualar-tempo', 10);

// Consultas (o mysql2 devolve [linhas, campos]; pegamos só a primeira linha)
async function buscarPorEmail(email) {
  const [linhas] = await pool.execute('SELECT * FROM clientes WHERE email = ?', [email]);
  return linhas[0];
}
async function buscarPorId(id) {
  // DATE_FORMAT mantém a data como texto "AAAA-MM-DD HH:MM:SS", que é o que o site exibe
  const [linhas] = await pool.execute(
    "SELECT id, nome, email, DATE_FORMAT(criado_em, '%Y-%m-%d %H:%i:%s') AS criado_em FROM clientes WHERE id = ?",
    [id],
  );
  return linhas[0];
}

function texto(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

// ---------------------------------------------------------------------------
// POST /cliente
// ---------------------------------------------------------------------------
router.post('/cliente', limitarCadastro, async (req, res, next) => {
  try {
    const nome = texto(req.body?.nome);
    const email = texto(req.body?.email).toLowerCase();
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';

    if (!nome || nome.length > 100) {
      return res.status(400).json({ erro: 'Informe um nome (até 100 caracteres).' });
    }
    if (!email || email.length > 254 || !REGEX_EMAIL.test(email)) {
      return res.status(400).json({ erro: 'Informe um e-mail válido.' });
    }
    if (senha.length < SENHA_MIN) {
      return res.status(400).json({ erro: `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.` });
    }
    if (Buffer.byteLength(senha, 'utf8') > SENHA_MAX_BYTES) {
      return res.status(400).json({ erro: `A senha é grande demais (máximo ${SENHA_MAX_BYTES} bytes).` });
    }

    if (await buscarPorEmail(email)) {
      return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
    }

    const hash = await bcrypt.hash(senha, 10);

    let resultado;
    try {
      [resultado] = await pool.execute('INSERT INTO clientes (nome, email, senha) VALUES (?, ?, ?)', [nome, email, hash]);
    } catch (erro) {
      // duas requisições simultâneas com o mesmo e-mail: o UNIQUE do banco segura
      if (erro.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
      }
      throw erro;
    }

    return res.status(201).json({
      mensagem: 'Cliente cadastrado com sucesso.',
      cliente: { id: resultado.insertId, nome, email },
    });
  } catch (erro) {
    return next(erro);
  }
});

// ---------------------------------------------------------------------------
// POST /login
// ---------------------------------------------------------------------------
router.post('/login', limitarLogin, async (req, res, next) => {
  try {
    const email = texto(req.body?.email).toLowerCase();
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';

    if (!email || !senha) {
      return res.status(400).json({ erro: 'Informe e-mail e senha.' });
    }

    const cliente = await buscarPorEmail(email);
    // compara sempre (mesmo sem cliente) para manter o tempo de resposta parecido
    const senhaConfere = await bcrypt.compare(senha, cliente ? cliente.senha : HASH_FALSO);

    if (!cliente || !senhaConfere) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }

    const token = jwt.sign(
      { sub: cliente.id, nome: cliente.nome },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRA || '4h' },
    );

    return res.json({
      token,
      cliente: { id: cliente.id, nome: cliente.nome, email: cliente.email },
    });
  } catch (erro) {
    return next(erro);
  }
});

// ---------------------------------------------------------------------------
// GET /cliente/perfil  (autenticada)
// ---------------------------------------------------------------------------
router.get('/cliente/perfil', autenticar, async (req, res, next) => {
  try {
    const cliente = await buscarPorId(req.cliente.sub);
    if (!cliente) {
      return res.status(404).json({ erro: 'Cliente não encontrado.' });
    }
    return res.json({ cliente });
  } catch (erro) {
    return next(erro);
  }
});

module.exports = router;
