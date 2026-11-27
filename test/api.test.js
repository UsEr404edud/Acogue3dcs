const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

// Banco separado só para os testes (criado do zero e apagado no final).
// Usa o usuário/senha do seu .env; precisa do MySQL rodando.
const BANCO_TESTE = 'acougue_prime_teste';
process.env.DB_DATABASE = BANCO_TESTE;
process.env.JWT_SECRET = 'senha-de-teste-bem-longa-123456';
process.env.JWT_EXPIRA = '1h';

const raiz = path.join(__dirname, '..');
const { execFileSync } = require('node:child_process');
execFileSync('node', ['migrate.js', '--fresh'], { cwd: raiz, env: process.env, stdio: 'pipe' });

const { pool } = require('../db');
const app = require('../index');
let servidor, base;

test.before(async () => {
  await new Promise((ok) => { servidor = app.listen(0, ok); });
  base = `http://localhost:${servidor.address().port}`;
});
test.after(async () => {
  servidor.close();
  await pool.query(`DROP DATABASE IF EXISTS ${BANCO_TESTE}`);
  await pool.end();
});

const req = (caminho, opc = {}) =>
  fetch(base + caminho, {
    method: opc.metodo || 'GET',
    headers: { 'Content-Type': 'application/json', ...(opc.token ? { Authorization: 'Bearer ' + opc.token } : {}) },
    body: opc.corpo ? JSON.stringify(opc.corpo) : undefined,
  }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

test('cadastro, duplicado e validações', async () => {
  let r = await req('/cliente', { metodo: 'POST', corpo: { nome: 'Maria', email: 'Maria@Email.com', senha: '123456' } });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.json.cliente.email, 'maria@email.com');
  r = await req('/cliente', { metodo: 'POST', corpo: { nome: 'Maria', email: 'maria@email.com', senha: '123456' } });
  assert.strictEqual(r.status, 409);
  r = await req('/cliente', { metodo: 'POST', corpo: { nome: 'X', email: 'ruim', senha: '123456' } });
  assert.strictEqual(r.status, 400);
  r = await req('/cliente', { metodo: 'POST', corpo: { nome: 'X', email: 'x@x.com', senha: '123' } });
  assert.strictEqual(r.status, 400);
  r = await req('/cliente', { metodo: 'POST', corpo: { nome: 'X', email: 'x@x.com', senha: 'a'.repeat(73) } });
  assert.strictEqual(r.status, 400);
});

test('login, perfil autenticado e token inválido', async () => {
  let r = await req('/login', { metodo: 'POST', corpo: { email: 'maria@email.com', senha: 'errada1' } });
  assert.strictEqual(r.status, 401);
  r = await req('/login', { metodo: 'POST', corpo: { email: 'naoexiste@email.com', senha: '123456' } });
  assert.strictEqual(r.status, 401);
  r = await req('/login', { metodo: 'POST', corpo: { email: 'maria@email.com', senha: '123456' } });
  assert.strictEqual(r.status, 200);
  assert.ok(r.json.token);
  assert.strictEqual(r.json.cliente.nome, 'Maria');
  const perfil = await req('/cliente/perfil', { token: r.json.token });
  assert.strictEqual(perfil.status, 200);
  assert.strictEqual(perfil.json.cliente.email, 'maria@email.com');
  assert.strictEqual(perfil.json.cliente.senha, undefined);
  assert.strictEqual((await req('/cliente/perfil')).status, 401);
  assert.strictEqual((await req('/cliente/perfil', { token: 'lixo' })).status, 401);
});

test('catálogo: paginação fixa de 10', async () => {
  const p1 = await req('/produto?pagina=1');
  const p2 = await req('/produto?pagina=2');
  const p3 = await req('/produto?pagina=3');
  assert.strictEqual(p1.json.total, 23);
  assert.strictEqual(p1.json.totalPaginas, 3);
  assert.strictEqual(p1.json.produtos.length, 10);
  assert.strictEqual(p2.json.produtos.length, 10);
  assert.strictEqual(p3.json.produtos.length, 3);
  const ids = [...p1.json.produtos, ...p2.json.produtos, ...p3.json.produtos].map((p) => p.id);
  assert.strictEqual(new Set(ids).size, 23);
});

test('catálogo: busca sem acento, ordenação, categoria e faixa de preço', async () => {
  let r = await req('/produto?nome=musculo');
  assert.strictEqual(r.json.produtos[0].nome, 'Músculo Bovino');
  r = await req('/produto?nome=FILE');
  assert.ok(r.json.produtos.some((p) => p.nome.includes('Filé')));
  r = await req('/produto?nome=%25');
  assert.strictEqual(r.json.total, 0); // % não vira curinga
  r = await req('/produto?categoria=ave&ordenar=menor_preco');
  const precos = r.json.produtos.map((p) => p.preco);
  assert.deepStrictEqual(precos, [...precos].sort((a, b) => a - b));
  assert.ok(r.json.produtos.every((p) => p.categoria === 'ave'));
  r = await req('/produto?ordenar=maior_preco');
  assert.strictEqual(r.json.produtos[0].nome, 'Picanha Bovina');
  r = await req('/produto?preco_min=20,5&preco_max=30');
  assert.ok(r.json.produtos.every((p) => p.preco >= 20.5 && p.preco <= 30));
  assert.strictEqual((await req('/produto?preco_min=abc')).status, 400);
  assert.strictEqual((await req('/produto?preco_min=50&preco_max=10')).status, 400);
  assert.strictEqual((await req('/produto?pagina=0')).status, 400);
  assert.strictEqual((await req('/produto?ordenar=x')).status, 400);
});

test('produto por id, categorias, 404 e JSON inválido', async () => {
  assert.strictEqual((await req('/produto/1')).json.produto.nome, 'Picanha Bovina');
  assert.strictEqual((await req('/produto/9999')).status, 404);
  assert.strictEqual((await req('/produto/abc')).status, 400);
  const c = await req('/categorias');
  assert.deepStrictEqual(c.json.categorias, ['ave', 'bovina', 'embutido', 'ovino', 'suina']);
  assert.strictEqual((await req('/nada')).status, 404);
  const ruim = await fetch(base + '/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{ruim' });
  assert.strictEqual(ruim.status, 400);
  assert.strictEqual((await req('/status')).json.status, 'online');
});
