# Correções e melhorias aplicadas — Nárnia Açaí Gestão v6.1

## Estrutura e deploy
- Node.js 22.x padronizado em `package.json`, `.nvmrc`, README e Vercel.
- `package-lock.json` regenerado e normalizado para `registry.npmjs.org`, sem BOM ou URLs internas.
- `npm ci` configurado como instalação reproduzível.
- Rotas autenticadas marcadas como dinâmicas para uso correto de cookies.
- Schemas centralizados fora de arquivos `route.ts`.
- Headers de segurança, CSP e HSTS adicionados.

## Segurança
- Login por nome e PIN de 4 a 6 dígitos.
- PIN armazenado com PBKDF2, salt aleatório e comparação segura.
- Rejeição de PINs previsíveis.
- Rate limit simples por nome e IP.
- Sessões HttpOnly com duração configurável e revogação.
- Proteção contra desativar o último administrador.
- Auditoria de login, falhas, logout e ações administrativas.

## Vendas
- Função SQL `register_sale_v3` atômica.
- Preço obtido do banco, sem confiança no valor enviado pelo navegador.
- Cliente, telefone, entrega, endereço, taxa, valor recebido e troco na mesma transação.
- Limite de desconto para operador.
- Idempotência protegida com advisory lock.
- Lista com filtros, detalhes e cancelamento.
- Cancelamento com estorno de estoque e auditoria.

## Estoque
- Entrada e ajuste idempotentes.
- Transferência com validação de locais/produto ativos e locks em ordem fixa.
- Perdas, avarias e vencimentos somente reduzem saldo.
- Histórico completo de movimentos.
- Alertas corrigidos para ignorar mínimo zero e itens arquivados.
- Locais com endereço, arquivamento e reativação.

## Administração
- Produtos com categoria, sabor, tamanho, código, código de barras, margem, notas e histórico de preço/custo.
- Custo oculto para operador.
- Despesas com categoria, pagamento, data, fornecedor, local, observações, recibo por URL e cancelamento lógico.
- Usuários com perfil, PIN, status e encerramento de sessões.
- Configurações reais para empresa, operação, comprovantes e segurança.
- Auditoria com filtros, detalhes e CSV.

## Relatórios e comprovantes
- Camada única de cálculo para resumo, PDF e CSV.
- Filtros por período, local e forma de pagamento.
- Relatórios completo, vendas, financeiro, estoque, produtos e despesas.
- PDFs paginados com cabeçalho institucional, resumo, tabelas e rodapé.
- Comprovante com cliente, entrega, taxa, pagamento, recebido, troco e status de cancelamento.
- Identificação de comprovante não fiscal.

## Interface e PWA
- Dashboard com gráficos leves e indicadores por perfil.
- Navegação protegida por permissão.
- Interface responsiva para celular e desktop.
- Service worker apenas para arquivos estáticos e tela offline informativa.
- Nenhuma venda ou movimentação é armazenada offline, preservando a consistência do estoque.


## Edição e exclusão de lançamentos — v6.1
- Vendas editáveis com recálculo integral e atualização transacional do estoque.
- Exclusão lógica de vendas, com estorno quando necessário e preservação da auditoria.
- Despesas editáveis e excluíveis sem apagar o histórico.
- Saldo físico editável diretamente por administrador, sempre com motivo obrigatório.
- Novos movimentos: `sale_edit_reversal`, `sale_edit`, `sale_delete_reversal` e `inventory_count`.
- Relatórios normais excluem lançamentos marcados como excluídos.
