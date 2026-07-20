# Nárnia Açaí Gestão — v2.0

Sistema interno mobile-first para vendas, despesas, produtos, estoque, transferências, ajustes, alertas, usuários e auditoria.

## Requisitos

- Node.js 20 ou superior
- Conta/projeto Supabase
- VS Code recomendado

## Instalação

1. Copie `.env.example` para `.env.local`.
2. Preencha as chaves do Supabase.
3. No SQL Editor do Supabase, execute em ordem:
   - `supabase/migrations/001_initial.sql`
   - `supabase/migrations/002_professional_hardening.sql`
   - `supabase/seed.sql`
4. Instale e execute:

```bash
npm install
npm run dev
```

Abra `http://localhost:3000`.

## Primeiro acesso

O seed cria o administrador **João Marcos**. O login continua exclusivamente pelo nome, conforme a regra do projeto. Não existe cadastro público.

## Melhorias da versão 2.0

- Venda com vários produtos, saldo disponível, desconto, observação e idempotência.
- Cancelamento transacional de venda com estorno automático do estoque.
- Estoque detalhado por produto e local.
- Transferência transacional entre estoques.
- Ajustes de inventário, perdas, avarias e vencimentos.
- Criação automática de saldos e alertas para novos produtos e locais.
- Auditoria administrativa.
- Permissões refletidas no menu.
- Logout visível no celular.
- Sessões HttpOnly, revogação, expiração e atualização de atividade.
- Mensagens de erro mais específicas.
- Estados de carregamento, vazio e falha.
- Melhorias de acessibilidade, foco e área de toque.
- Migration incremental, sem apagar dados existentes.
- ESLint, TypeScript estrito, Vitest e build de produção.

## Validação

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Ou execute tudo:

```bash
npm run check
```

## Estrutura

```text
src/
├── app/
│   ├── (app)/                 # telas autenticadas
│   └── api/                   # rotas do servidor
├── components/                # interface reutilizável
└── lib/                       # sessão, permissões, banco e utilitários
supabase/
├── migrations/                # banco versionado
└── seed.sql
tests/                         # testes unitários
e2e/                           # Playwright
```

## Segurança

A service role do Supabase deve existir somente no servidor. Nunca prefixe essa variável com `NEXT_PUBLIC_`. As funções transacionais usam bloqueio de linhas e `search_path` fixo. Como o requisito exige login sem senha, limite o acesso ao endereço do app e mantenha o rate limit configurado em produção.


## Relatórios e comprovantes em PDF

Esta versão inclui:

- Relatórios profissionais em PDF por período: completo, vendas, financeiro e estoque.
- Comprovante de venda em PDF com a identidade visual da Nárnia Açaí.
- Compartilhamento nativo no celular, incluindo WhatsApp quando disponível.
- Nome do cliente opcional.
- Modalidade de retirada ou entrega.
- Endereço obrigatório para pedidos com entrega.

### Migração obrigatória

Antes de usar os novos comprovantes, execute no Supabase SQL Editor:

```sql
supabase/migrations/003_sales_receipts_and_reports.sql
```

Ou copie e execute o conteúdo desse arquivo. Depois faça um novo deploy na Vercel.
