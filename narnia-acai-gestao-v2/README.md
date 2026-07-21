# Nárnia Açaí Gestão — v6.2 Profissional

Aplicativo familiar para vendas, estoque, produtos, despesas, usuários, auditoria, comprovantes e relatórios. A arquitetura permanece simples: **Next.js + Supabase**, adequada para poucos usuários e um bom histórico operacional.

## Acesso

O login é realizado **somente pelo nome cadastrado**. Não existe senha ou PIN.

- O administrador cadastra o nome e o perfil do usuário.
- O sistema normaliza espaços, letras maiúsculas e acentos para facilitar o acesso.
- Usuários desativados não conseguem entrar.
- Sessões continuam protegidas por cookie HttpOnly e podem ser encerradas pelo administrador.

## Principais recursos

- Venda atômica com idempotência, baixa de estoque e auditoria.
- Edição completa, cancelamento e exclusão lógica de vendas.
- Estoque por local, transferências, perdas, histórico e edição direta do saldo físico.
- Produtos com margem, códigos e histórico de custo/preço.
- Despesas com edição, cancelamento e exclusão lógica.
- Usuários com perfil, status e encerramento de sessões.
- Dashboard, relatórios PDF/CSV e comprovantes profissionais.
- Interface responsiva e instalável no celular.

## Requisitos

- Node.js 22.x
- npm 10 ou superior
- Projeto Supabase
- VS Code recomendado

## Instalação

1. Copie `.env.example` para `.env.local` e configure o Supabase.
2. Execute:

```bash
npm ci
```

3. No SQL Editor do Supabase, execute as migrations em ordem:

```text
001_initial.sql
002_professional_hardening.sql
003_sales_receipts_and_reports.sql
004_v6_family_professional.sql
005_edit_delete_and_direct_stock.sql
006_name_only_login.sql
```

4. Gere o SQL do primeiro administrador:

```bash
npm run admin:sql -- "João Marcos"
```

5. Copie o SQL exibido, execute no Supabase e inicie:

```bash
npm run dev
```

## Atualização da v6.1

Após atualizar o código, execute somente:

```text
supabase/migrations/006_name_only_login.sql
```

Essa migration remove os artefatos antigos de PIN sem apagar usuários, sessões, vendas, despesas ou estoque.

## Verificações

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Deploy na Vercel

- Root Directory: pasta do `package.json`.
- Node.js: 22.x.
- Install Command: `npm ci --no-audit --no-fund`.
- Build Command: `npm run build`.
- Variáveis: `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.

## Observações

- Os comprovantes são não fiscais.
- Exclusões de vendas e despesas são lógicas e preservam a auditoria.
- Não edite migrations já aplicadas; use sempre a próxima migration incremental.
