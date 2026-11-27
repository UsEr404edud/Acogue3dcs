/**
 * Limitadores de requisição (proteção contra força bruta no login/cadastro).
 */
const rateLimit = require('express-rate-limit');

function criarLimitador(maximo, mensagem) {
  return rateLimit({
    windowMs: 15 * 60 * 1000, // janela de 15 minutos
    limit: maximo,
    standardHeaders: true,
    legacyHeaders: false,
    message: { erro: mensagem },
  });
}

module.exports = {
  limitarLogin: criarLimitador(20, 'Muitas tentativas de login. Tente novamente em 15 minutos.'),
  limitarCadastro: criarLimitador(30, 'Muitos cadastros a partir deste endereço. Tente novamente mais tarde.'),
};
