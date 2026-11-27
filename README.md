# 🥩 Açougue Prime — E-commerce de carnes (API + Site)

Projeto completo de um e-commerce sobre **carne**, com API autenticada por **JWT**,
banco de dados **MySQL** com **script de migration** e um **site** com cadastro e
login funcionais, que guarda o **nome** e o **token** do cliente logado no **LocalStorage**.

**Stack:** Node.js + Express · MySQL (mysql2) · bcryptjs · jsonwebtoken · express-rate-limit · HTML/CSS/JS puro

---

## 📁 Estrutura do repositório (uma única pasta = um único repo!)

```
acougue-prime/
├── index.js                     # servidor da API (Express) — raiz do repo
├── db.js                        # conexão com o banco usando variáveis do .env
├── migrate.js                   # executor do script de migration
├── migrations/
│   ├── 001_criar_tabelas.js     # cria as tabelas clientes e produtos
│   └── 002_popular_produtos.js  # popula o catálogo de carnes (23 produtos)
├── middlewares/
│   ├── autenticar.js            # middleware que valida o token JWT
│   └── limitador.js             # limite de tentativas (login/cadastro)
├── rotas/
│   ├── rotasClientes.js         # POST /cliente · POST /login · GET /cliente/perfil
│   └── rotasProdutos.js         # GET /produto (filtros) · GET /produto/:id · GET /categorias
├── site/                        # FRONT-END (pasta "site")
│   ├── index.html               # página inicial (destaques do catálogo)
│   ├── cadastro.html            # cadastro de cliente
│   ├── login.html               # login (salva nome + token no LocalStorage)
│   ├── produtos.html            # catálogo completo com filtros + paginação
│   ├── carrinho.html            # sacola de compras
│   ├── css/estilo.css
│   └── js/ (api.js · cards.js · navbar.js)
├── .env                         # variáveis de ambiente (NÃO versionar)
├── dotenv-example.txt           # exemplo do .env (pedido no trabalho)
├── .gitignore
├── package.json
└── README.md
```

---

## 🚀 Como rodar do zero

```bash
# 1) Clone o repositório e entre na pasta
git clone <sua-url-aqui> acougue-prime
cd acougue-prime

# 2) Tenha o MySQL instalado e rodando na sua máquina, e instale as dependências
npm install

# 3) Crie seu .env a partir do exemplo
cp dotenv-example.txt .env        # no Windows: copy dotenv-example.txt .env
# (edite DB_PASSWORD com a senha do seu MySQL e JWT_SECRET com uma frase sua)

# 4) Rode o script de migration (cria o banco, as tabelas e popula o catálogo)
npm run migrate

# 5) Inicie a API
npm start
```

Com a API no ar:

| O que | Onde |
| --- | --- |
| **Site completo** | <http://localhost:3000> (a API também serve a pasta `site/`) |
| Status da API | <http://localhost:3000/status> responde um JSON |
| Teste rápido de rota | <http://localhost:3000/produto> |

> Se preferir rodar o site num servidor estático separado
> (ex: *Live Server* do VS Code na porta 5500), funciona do mesmo jeito,
> porque as chamadas do front vão para `http://localhost:3000`.

---

## 🔐 Variáveis de ambiente (.env)

A conexão do banco (`db.js`) e o servidor usam **apenas variáveis de ambiente**.
Exemplo completo disponível em `dotenv-example.txt`:

| Variável | Descrição | Exemplo |
| --- | --- | --- |
| `API_PORT` | porta que a API escuta | `3000` |
| `DB_HOST` | endereço do MySQL | `127.0.0.1` |
| `DB_PORT` | porta do MySQL | `3306` |
| `DB_USER` | usuário do MySQL | `root` |
| `DB_PASSWORD` | senha do MySQL | `sua_senha` |
| `DB_DATABASE` | nome do banco (criado pelo `npm run migrate` se não existir) | `teste3dsc` |
| `JWT_SECRET` | segredo usado para assinar/validar o JWT | `uma-frase-longa-e-secreta` |
| `JWT_EXPIRA` | tempo de vida do token | `4h` |

---

## 🗄️ Banco de dados (migration)

O script de migration roda com `npm run migrate`:

- `migrations/001_criar_tabelas.js` — cria as tabelas `clientes` e `produtos`;
- `migrations/002_popular_produtos.js` — popula 23 produtos (carnes) no catálogo.

O `npm run migrate` também **cria o banco** (`DB_DATABASE`) na primeira vez.
Cada migration roda **uma única vez** e a lista de migrations aplicadas fica na
tabela interna `_migracoes`. Comandos úteis:

```bash
npm run migrate          # aplica o que estiver pendente
npm run migrate:fresh    # reset total + reexecuta (cuidado: apaga dados!)
```

> Dica: para visualizar o banco, use o **MySQL Workbench**, o **DBeaver** ou uma
> extensão MySQL do VS Code, conectando em `127.0.0.1:3306` e abrindo o banco `teste3dsc`.
>
> Problemas comuns: `ER_ACCESS_DENIED_ERROR` = usuário/senha do `.env` errados;
> `ECONNREFUSED` = o MySQL não está rodando.

---

## 📮 Rotas da API

### Cadastro e autenticação

| Método | Rota | Corpo | Observações |
| --- | --- | --- | --- |
| `POST` | `/cliente` | `{ "nome": "Maria", "email": "maria@email.com", "senha": "123456" }` | Senha guardada com hash **bcrypt** (mín. 6, máx. 72 bytes) · `409` se o e-mail já existe |
| `POST` | `/login` | `{ "email": "maria@email.com", "senha": "123456" }` | Devolve `{ token, cliente }` · limite de 20 tentativas / 15 min por IP (`429`) |
| `GET` | `/cliente/perfil` | — | ⚠️ **Exige autenticação:** `Authorization: Bearer <token>` |

### Catálogo

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/produto` | Lista filtrada e paginada (ver parâmetros abaixo) |
| `GET` | `/produto/:id` | Detalhes de um produto (404 se não existir) |
| `GET` | `/categorias` | Lista de categorias existentes (uso pelo filtro do site) |

### `/produto` — parâmetros de consulta (query)

| Parâmetro | Para que serve | Exemplo |
| --- | --- | --- |
| `nome` | busca por nome (ignora acentos e maiúsculas: `file` acha "Filé") | `?nome=picanha` |
| `ordenar` | ordenação por preço: `menor_preco` ou `maior_preco` | `?ordenar=menor_preco` |
| `categoria` | filtro por categoria | `?categoria=bovina` (categorias: `bovina`, `suina`, `ave`, `ovino`, `embutido`) |
| `preco_min` / `preco_max` | faixa de preço (R$/kg); aceita vírgula (`20,5`) | `?preco_min=20&preco_max=70` |
| `pagina` | mudança de offset da paginação | `?pagina=2` |

A consulta é **limitada a uma quantidade fixa de 10 produtos por página**, sempre em ordem estável (desempate por `id`, então nenhum produto se repete ou some entre páginas):

- `?pagina=1` → produtos de **1º ao 10º**
- `?pagina=2` → produtos do **11º ao 20º**
- `?pagina=3` → produtos do **21º em diante**

Parâmetros podem ser **combinados**, por exemplo:

```
GET /produto?categoria=ave&ordenar=menor_preco&preco_min=15&preco_max=25&pagina=1
```

Resposta (resumida):

```json
{
  "total": 23,
  "pagina": 1,
  "limite": 10,
  "totalPaginas": 3,
  "produtos": [
    { "id": 1, "nome": "Picanha Bovina", "categoria": "bovina", "preco": 89.9, "emoji": "🥩", "descricao": "..." }
  ]
}
```

### Exemplo de chamada autenticada (curl)

```bash
# login (recebe o token)
curl -X POST http://localhost:3000/login \
  -H "Content-Type: application/json" \
  -d '{"email":"maria@email.com","senha":"123456"}'

# perfil com o token
curl http://localhost:3000/cliente/perfil \
  -H "Authorization: Bearer COLE_O_TOKEN_AQUI"
```

---

## 🖥️ Site — o que o front-end faz

- 📥 **Cadastro** (`cadastro.html`): cria cliente na rota `POST /cliente`.
- 🔑 **Login** (`login.html`): chama `POST /login` e grava no **LocalStorage**:
  - `token` → o token JWT do cliente;
  - `usuarioNome` → nome do cliente logado.
- 👤 **Minha conta** (modal no menu): busca `GET /cliente/perfil` com o token
  salvo, mostrando id, nome, e-mail e data do cadastro.
- 🛒 **Produtos** (`produtos.html`): busca por **nome**, **ordenação por menor/maior
  preço**, **filtro por categoria**, **faixa de preço mínimo e máximo** e
  **paginação** (10 itens por página).
- 🍖 **Sacola** (`carrinho.html`): carrinho guardado no LocalStorage, com
  quantidades, subtotal/total e finalização (exige login).
- ✅ Menu reflete a sessão: visitante vê "Entrar / Criar conta";
  logado vê "Olá, {nome} 👋" + botão **Sair** (limpa o LocalStorage).

---

## 📦 Publicando no GitHub (passo a passo)

1. Crie um repositório **vazio** no GitHub chamado, por exemplo, `acougue-prime`
   (em <https://github.com/new>; sem README automático).
2. Na pasta do projeto:

```bash
git init
git add .
git commit -m "E-commerce de carnes: API JWT + site (cadastro/login/filtros)"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/acougue-prime.git
git push -u origin main
```

3. Finalmente, envie o link do repositório para avaliação:
   `https://github.com/SEU-USUARIO/acougue-prime`

> ⚠️ O `.gitignore` já impede que o `.env` e a pasta `node_modules/`
> subam para o GitHub — só o código vai para o repositório.

---

## ✅ Checklist do trabalho

- [x] Cadastro e login funcionando no front-end
- [x] LocalStorage guarda **nome** e **token** do cliente logado
- [x] Repositório único: API na **raiz**, site na pasta **`site/`**
- [x] `GET /produto` com busca por nome, ordenação por menor/maior preço, filtro de categoria, faixa de preço e paginação (limite fixo de 10)
- [x] API com **JWT**: `POST /cliente`, `POST /login`, `GET /cliente/perfil` (autenticada)
- [x] Script de **migration** do banco (MySQL)
- [x] Conexão (`db.js`) com variáveis de ambiente do `.env`
- [x] Exemplo do `.env` salvo como **`dotenv-example.txt`**
- [x] E-commerce de **alimento (carne)** com API + banco de dados
