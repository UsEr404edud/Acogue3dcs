/**
 * Migration 001 — criação das tabelas do Açougue Prime (MySQL).
 * Usa utf8mb4 (aceita emojis) e utf8mb4_unicode_ci: a busca por nome ignora
 * maiúsculas e acentos ("musculo" acha "Músculo").
 */
const nome = '001_criar_tabelas';

/**
 * @param {import('mysql2/promise').PoolConnection} conn
 */
async function migrate(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS clientes (
      id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      nome       VARCHAR(100) NOT NULL,
      email      VARCHAR(254) NOT NULL UNIQUE,
      senha      VARCHAR(100) NOT NULL, -- guardaremos o hash gerado pelo bcrypt
      criado_em  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS produtos (
      id         INT UNSIGNED  NOT NULL AUTO_INCREMENT PRIMARY KEY,
      nome       VARCHAR(120)  NOT NULL,
      categoria  VARCHAR(30)   NOT NULL, -- bovina | suina | ave | ovino | embutido
      preco      DECIMAL(10,2) NOT NULL, -- valor por kg
      emoji      VARCHAR(16)   NOT NULL DEFAULT '🥩',
      descricao  VARCHAR(500)  NOT NULL DEFAULT '',
      criado_em  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_produtos_nome (nome),
      INDEX idx_produtos_categoria (categoria),
      INDEX idx_produtos_preco (preco)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
}

module.exports = { nome, migrate };
