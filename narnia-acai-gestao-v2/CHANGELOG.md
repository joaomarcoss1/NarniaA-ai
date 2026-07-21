# Changelog

## 3.1.0 — Edição, exclusão segura e saldo direto

### Vendas
- Edição completa de produtos, quantidades, preços, desconto, pagamento, data, cliente, entrega e local.
- Função transacional `update_sale_v1`, que devolve os itens antigos e baixa os novos na mesma operação.
- Exclusão lógica com estorno automático do estoque e preservação integral da auditoria.
- Filtro de lançamentos excluídos e identificação no comprovante.

### Despesas
- Edição completa de valor, data, categoria, pagamento, local, fornecedor, comprovante e observações.
- Exclusão lógica separada do cancelamento, com motivo obrigatório e auditoria.
- Filtro específico para despesas excluídas.

### Estoque
- Edição direta do saldo real por produto e local, exclusiva para administrador.
- Registro automático da diferença como movimento `inventory_count`.
- Histórico ampliado para edições e exclusões de venda.

### Segurança e dados
- Novas permissões administrativas para editar/excluir vendas e despesas e definir saldo.
- Relatórios comuns ignoram lançamentos excluídos.
- Migration incremental `005_edit_delete_and_direct_stock.sql`.

## 3.0.0 — Nárnia Açaí Gestão v6 Profissional

### Segurança
- Login obrigatório por nome e PIN PBKDF2.
- Rate limit simples por nome e IP.
- Revogação de sessões e proteção do último administrador.
- Páginas e APIs administrativas protegidas por permissão.
- Headers CSP, HSTS e políticas de navegador.

### Vendas e comprovantes
- Venda atômica `register_sale_v3` com preço do banco e limite de desconto.
- Cliente, telefone, entrega, taxa, valor recebido e troco na mesma transação.
- Filtros, detalhes e cancelamento de vendas.
- Comprovantes profissionais, paginação, dados configuráveis e selo de cancelamento.

### Estoque
- Entrada, transferência e ajuste com idempotência reforçada.
- Perdas, avarias e vencimentos somente reduzem saldo.
- Validação de produto/local ativo e locks em ordem fixa.
- Histórico de movimentos, alertas corrigidos e locais reativáveis.

### Administração
- Produtos completos, margens e histórico de preço/custo.
- Despesas completas com cancelamento lógico.
- Usuários com PIN, perfil, status e encerramento de sessões.
- Configurações de empresa, operação e segurança.
- Auditoria com filtros e exportação.

### Relatórios e interface
- Camada única de cálculo para tela, PDF e CSV.
- Relatórios de vendas, financeiro, estoque, produtos e despesas.
- Dashboard com gráficos leves.
- Navegação mobile/desktop consistente por perfil.

### Build
- Node.js 22.x padronizado.
- `npm ci` e lockfile público.
- Layout autenticado dinâmico.
