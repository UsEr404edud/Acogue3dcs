/**
 * migrate.js — executor de migrations do banco de dados (MySQL).
 *
 * Uso:
 *   npm run migrate          -> cria o banco (se não existir) e aplica as migrations pendentes
 *   npm run migrate:fresh    -> RESETA as tabelas (apaga tudo) e reexecuta tudo
 *
 * Cada migration fica em /migrations e é aplicada uma única vez, na ordem do
 * número do arquivo (001, 002, ...). O controle fica na tabela "_migracoes".
 */
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const mysql = require('mysql2/promise');
const { pool } = require('./db');

const FRESH = process.argv.includes('--fresh');

const CRIAR_TABELA_MIGRACOES = `
  CREATE TABLE IF NOT EXISTS _migracoes (
    id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    nome         VARCHAR(190) NOT NULL UNIQUE,
    aplicada_em  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`;

// O pool do db.js já aponta para DB_DATABASE, então o banco precisa existir.
// Aqui conectamos SEM banco só para criá-lo na primeira execução.
async function criarBancoSeNaoExistir() {
  const nome = process.env.DB_DATABASE;
  if (!nome || !/^[\w$]+$/.test(nome)) {
    throw new Error('Defina DB_DATABASE no .env (apenas letras, números e _).');
  }
  const conexao = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });
  try {
    await conexao.query(`CREATE DATABASE IF NOT EXISTS \`${nome}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await conexao.end();
  }
}

function obterMigrations() {
  const pasta = path.join(__dirname, 'migrations');
  if (!fs.existsSync(pasta)) return [];

  return fs
    .readdirSync(pasta)
    .filter((arquivo) => /^\d{3}_.*\.js$/.test(arquivo))
    .sort()
    .map((arquivo) => require(path.join(pasta, arquivo)));
}

async function main() {
  if (FRESH && process.env.NODE_ENV === 'production') {
    console.error('✖ --fresh apaga todos os dados e está bloqueado quando NODE_ENV=production.');
    process.exitCode = 1;
    return;
  }

  await criarBancoSeNaoExistir();

  if (FRESH) {
    console.log('⚠️  Modo --fresh: apagando tabelas antigas...');
    await pool.query('DROP TABLE IF EXISTS produtos, clientes, _migracoes');
  }

  await pool.query(CRIAR_TABELA_MIGRACOES);

  const [linhas] = await pool.query('SELECT nome FROM _migracoes');
  const jaAplicadas = new Set(linhas.map((linha) => linha.nome));

  const migrations = obterMigrations();

  if (migrations.length === 0) {
    console.log('Nenhuma migration encontrada em /migrations.');
    return;
  }

  for (const migration of migrations) {
    if (!migration || typeof migration.nome !== 'string' || typeof migration.migrate !== 'function') {
      throw new Error('Migration inválida (precisa exportar "nome" e "migrate()").');
    }

    if (jaAplicadas.has(migration.nome)) {
      console.log(`• ${migration.nome} ... já aplicada (pulando)`);
      continue;
    }

    // Transação: se a migration falhar no meio, os dados inseridos são desfeitos.
    // Atenção: no MySQL, comandos CREATE/DROP TABLE são confirmados na hora e não
    // voltam atrás; por isso as migrations usam "IF NOT EXISTS" e podem rodar de novo.
    const conexao = await pool.getConnection();
    try {
      await conexao.beginTransaction();
      await migration.migrate(conexao);
      await conexao.query('INSERT INTO _migracoes (nome) VALUES (?)', [migration.nome]);
      await conexao.commit();
      console.log(`✔ ${migration.nome} aplicada com sucesso`);
    } catch (erro) {
      await conexao.rollback();
      console.error(`✖ Erro na migration ${migration.nome}:`, erro.message);
      process.exitCode = 1;
      return;
    } finally {
      conexao.release();
    }
  }

  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM _migracoes');
  console.log(`\n✅ Concluído! ${total} migration(s) registradas. Banco "${process.env.DB_DATABASE}" pronto.`);
}

main()
  .catch((erro) => {
    console.error(`✖ Falha na migration (${erro.code || 'erro'}): ${erro.message}`);
    console.error('  Confira se o MySQL está rodando e se o .env está correto.');
    process.exitCode = 1;
  })
  .finally(() => pool.end());
