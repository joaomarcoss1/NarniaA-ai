# Nárnia Açaí Gestão — v6.1 Profissional

Aplicativo familiar para vendas, estoque, produtos, despesas, usuários, auditoria, comprovantes e relatórios. A arquitetura permanece simples: **Next.js + Supabase**, adequada para poucos usuários e um bom histórico operacional, sem microsserviços ou infraestrutura cara.

## Principais recursos

- Login por nome e PIN armazenado com PBKDF2.
- Sessões HttpOnly, expiração configurável e revogação administrativa.
- Permissões reais para administrador e operador.
- Venda atômica com preço obtido do banco, idempotência, baixa de estoque e auditoria.
- Edição completa de vendas com recálculo e ajuste transacional do estoque.
- Cancelamento e exclusão lógica de vendas com estorno do estoque e auditoria.
- Entradas, transferências, ajustes, perdas, avarias e vencimentos idempotentes.
- Produtos com margem, código, código de barras, histórico de custo/preço e arquivamento.
- Locais de estoque com endereço, arquivamento e reativação.
- Despesas completas com edição, cancelamento e exclusão lógica.
- Correção direta do saldo físico do estoque, com motivo e histórico.
- Dashboard com indicadores e gráficos leves.
- Comprovantes profissionais em PDF e relatórios em PDF/CSV.
- Configurações reais de empresa, operação, comprovantes e segurança.
- Histórico de estoque e auditoria pesquisável.
- Interface responsiva e instalável no celular.

## Requisitos

- **Node.js 22.x** (`.nvmrc`: 22.20.0)
- npm 10 ou superior
- Projeto Supabase
- VS Code recomendado

## Instalação local

1. Copie `.env.example` para `.env.local`.
2. Preencha a URL e a **service role** do Supabase. Nunca exponha a service role em variáveis `NEXT_PUBLIC_`.
3. Instale exatamente as dependências do lockfile:

```bash
npm ci
```

4. No SQL Editor do Supabase, execute as migrations em ordem:

```text
supabase/migrations/001_initial.sql
supabase/migrations/002_professional_hardening.sql
supabase/migrations/003_sales_receipts_and_reports.sql
supabase/migrations/004_v6_family_professional.sql
supabase/migrations/005_edit_delete_and_direct_stock.sql
```

5. Gere o SQL do primeiro administrador com um PIN não previsível:

```bash
npm run admin:sql -- "João Marcos" 5279
```

Copie o SQL exibido e execute no Supabase.

6. Inicie o projeto:

```bash
npm run dev
```

Abra `http://localhost:3000`.

## Atualização de uma instalação existente

- Faça backup do banco.
- Atualize o código.
- Se a versão v6 já estiver instalada, execute somente `005_edit_delete_and_direct_stock.sql`.
- Se estiver atualizando diretamente da v5, execute `004_v6_family_professional.sql` e depois `005_edit_delete_and_direct_stock.sql`.
- Defina ou redefina o PIN dos usuários pelo painel administrativo. Para o primeiro acesso, use `npm run admin:sql`.
- Faça novo deploy.

As migrations v6 e v6.1 são incrementais: adicionam colunas, tabelas, índices e funções sem apagar vendas, despesas ou estoque existentes. A exclusão feita pela interface é lógica e preserva a auditoria.

## Verificações

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Ou:

```bash
npm run check
```

## Deploy na Vercel

- Root Directory: pasta onde está este `package.json`.
- Node.js: 22.x.
- Install Command: `npm ci --no-audit --no-fund`.
- Build Command: `npm run build`.
- Configure `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.

O layout autenticado é dinâmico porque depende de cookies de sessão.

## Comprovantes

Os comprovantes incluem empresa, cliente, atendimento, itens, descontos, taxa de entrega, pagamento, valor recebido, troco, status e paginação. Eles são identificados como **comprovantes não fiscais** e não substituem nota fiscal.

## Backup e operação

- Ative backups do Supabase conforme o plano utilizado.
- Exporte relatórios periodicamente.
- Não edite migrations já aplicadas no banco; crie migrations incrementais.
- Revogue usuários que não utilizam mais o sistema.
- Não compartilhe PINs.

## Estrutura

```text
src/app/(app)       páginas autenticadas
src/app/api         APIs do servidor
src/components      módulos de interface
src/lib             sessão, regras, PDFs e relatórios
supabase/migrations banco versionado
scripts             geração de PIN e SQL do administrador
tests               testes unitários e de fronteira
e2e                 testes Playwright
```
