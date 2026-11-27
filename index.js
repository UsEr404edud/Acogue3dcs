/**
 * index.js — servidor da API Açougue Prime.
 *
 * Como rodar:
 *   1) cp dotenv-example.txt .env   (e ajuste as variáveis se quiser)
 *   2) npm install
 *   3) npm run migrate
 *   4) npm start
 */
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

// Sem a senha do JWT o login não funciona; melhor falhar cedo e explicar o motivo.
if (!process.env.JWT_SECRET) {
  console.error('❌ JWT_SECRET não configurada.');
  console.error('   Copie o exemplo e ajuste o arquivo .env:');
  console.error('     cp dotenv-example.txt .env   (Windows: copy dotenv-example.txt .env)');
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 16 || process.env.JWT_SECRET.startsWith('troque_por_uma_frase')) {
  console.warn('⚠️  JWT_SECRET fraca ou igual à do exemplo. Troque por uma senha longa e só sua antes de publicar.');
}

const express = require('express');
const { pool } = require('./db');
const cors = require('cors');

const rotasClientes = require('./rotas/rotasClientes');
const rotasProdutos = require('./rotas/rotasProdutos');

const app = express();
app.disable('x-powered-by');

// ---------------------------------------------------------------------------
// Configurações gerais
// ---------------------------------------------------------------------------
app.use(cors()); // libera o site consumir a API de outro endereço/porta
app.use(express.json({ limit: '10kb' })); // aceita JSON (limitado) no corpo das requisições

// ---------------------------------------------------------------------------
// Rotas da API
// ---------------------------------------------------------------------------
app.use(rotasClientes); // POST /cliente | POST /login | GET /cliente/perfil
app.use(rotasProdutos); // GET /produto | GET /produto/:id | GET /categorias

// Rota de teste/diagnóstico (a raiz "/" fica para o site)
app.get('/status', (_req, res) => {
  res.json({
    nome: 'Açougue Prime — API',
    status: 'online',
    dica: 'Veja o README.md para a lista de rotas, ou abra http://localhost:3000 no navegador',
  });
});

// ---------------------------------------------------------------------------
// Servindo o site (pasta /site) pela própria API.
// O frontend também funciona com qualquer servidor estático (ex.: Live Server)
// ---------------------------------------------------------------------------
app.use(express.static(path.join(__dirname, 'site')));

// ---------------------------------------------------------------------------
// Tratamento de rotas inexistentes e erros
// ---------------------------------------------------------------------------
app.use((req, res) => {
  res.status(404).json({ erro: `Rota não encontrada: ${req.method} ${req.originalUrl}` });
});

app.use((erro, _req, res, _next) => {
  // JSON malformado ou grande demais é erro do cliente (4xx), não do servidor
  if (erro.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido no corpo da requisição.' });
  }
  if (erro.type === 'entity.too.large') {
    return res.status(413).json({ erro: 'Corpo da requisição grande demais.' });
  }
  console.error('Erro inesperado:', erro);
  return res.status(500).json({ erro: 'Erro interno no servidor.' });
});

// ---------------------------------------------------------------------------
// Subida do servidor
// ---------------------------------------------------------------------------
const PORTA = process.env.API_PORT || 3000;

// Só sobe o servidor quando executado direto (node index.js); nos testes, só importa o app.
// Antes de abrir a porta, confere se o MySQL responde para falhar cedo e explicar o motivo.
if (require.main === module) {
  pool
    .query('SELECT 1')
    .then(() => {
      app.listen(PORTA, () => {
        console.log('🥩 Açougue Prime — API no ar!');
        console.log(`   API:  http://localhost:${PORTA}`);
        console.log(`   Site: http://localhost:${PORTA}  (servindo a pasta ./site)`);
      });
    })
    .catch((erro) => {
      console.error(`❌ Não foi possível conectar ao MySQL (${erro.code || erro.message}).`);
      console.error('   Confira o .env (DB_HOST, DB_USER, DB_PASSWORD, DB_DATABASE) e rode "npm run migrate".');
      process.exit(1);
    });
}

module.exports = app;
