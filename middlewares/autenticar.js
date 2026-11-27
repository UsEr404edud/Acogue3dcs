/**
 * Middleware de autenticação JWT.
 *
 * Espera o token no cabeçalho da requisição:
 *     Authorization: Bearer <token>
 *
 * Se o token for válido, o payload vai para "req.cliente" e a requisição segue.
 * Se não, responde 401 imediatamente.
 */
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('Variável de ambiente JWT_SECRET não configurada. Consulte dotenv-example.txt');
}

module.exports = function autenticar(req, res, next) {
  const cabecalho = req.headers.authorization || '';

  // Espera o formato "Bearer <token>"
  const [tipo, token] = cabecalho.trim().split(/\s+/);

  if (!token || tipo !== 'Bearer') {
    return res.status(401).json({
      erro: 'Acesso não autorizado: envie um token no formato "Authorization: Bearer <token>".',
    });
  }

  try {
    // Aceita só o algoritmo que nós mesmos usamos para assinar
    req.cliente = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    return next();
  } catch (erro) {
    const mensagem =
      erro.name === 'TokenExpiredError'
        ? 'Sessão expirada. Faça login novamente.'
        : 'Token inválido. Faça login novamente.';
    return res.status(401).json({ erro: mensagem });
  }
};
