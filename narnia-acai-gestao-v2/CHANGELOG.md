# Changelog

## 3.2.0 — Login somente pelo nome

### Acesso
- Campo de senha/PIN removido da tela de login.
- Login restaurado para funcionar exclusivamente pelo nome cadastrado.
- Criação e edição de usuários sem senha ou código de acesso.
- Sessões HttpOnly, status de usuário e encerramento administrativo preservados.
- Script do primeiro administrador simplificado para receber apenas o nome.
- Migration incremental `006_name_only_login.sql` remove artefatos legados de autenticação por código sem apagar dados operacionais.

### Estabilidade
- Build limitado a um worker de geração de páginas para maior estabilidade em ambientes com poucos recursos.
- Testes específicos garantem que interface, APIs e cadastro de usuários não exijam código adicional.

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

## 3.0.0 — Nárnia Açaí Gestão v6 Profissional

- Sessões revogáveis e proteção do último administrador.
- Páginas e APIs administrativas protegidas por permissão.
- Venda atômica com preço do banco, limite de desconto e idempotência.
- Comprovantes profissionais e relatórios PDF/CSV.
- Estoque, produtos, despesas, usuários e configurações ampliados.
- Node.js 22.x, `npm ci`, lockfile público e layout autenticado dinâmico.
