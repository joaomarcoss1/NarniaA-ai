# Correções e melhorias aplicadas — versão robusta

## Funcionalidades
- CRUD completo de produtos: cadastro, edição e exclusão segura por arquivamento.
- Proteção contra exclusão de produtos com saldo positivo.
- Criação, edição, renomeação e exclusão segura de estoques.
- Proteção contra exclusão de estoques com saldo positivo.
- Atualização imediata das listas sem depender de recarregamento completo da página.
- Mensagens de sucesso e erro normalizadas, sem objetos técnicos, `undefined` ou textos internos.

## Interface
- Menu lateral com rolagem independente e botão de saída fixo.
- Botões e cartões com dimensões estáveis para evitar deslocamentos durante interação.
- Melhorias responsivas para celular, tablet e desktop.
- Formulários com bloqueio contra cliques duplicados e estados claros de carregamento.
- Tela de inicialização integrada, em tela cheia, usando a identidade visual completa.

## Comprovante
- Cabeçalho recalculado dinamicamente.
- Título completo, responsivo à largura do PDF e sem corte.
- Melhor distribuição entre logo, título e identificação do pedido.

## Dados iniciais
- `supabase/seed.sql` não cria produtos, estoques, vendas ou despesas fictícias.
- Dados já existentes no Supabase não são apagados automaticamente por segurança.

## Validação
- TypeScript validado com `npm run typecheck`.
- Testes de fronteira Next.js mantidos.
