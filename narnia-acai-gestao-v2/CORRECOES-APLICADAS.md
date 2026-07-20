# Revisão técnica e correções aplicadas

- Corrigida a fronteira entre Server Components e Client Components nas páginas que usam `DataList`.
- Adicionado teste de regressão para impedir que essas páginas percam a diretiva `"use client"`.
- O dashboard agora redireciona sessões ausentes para `/login` em vez de lançar `UNAUTHORIZED` durante a renderização.
- Login ganhou tratamento de falhas de banco e redirecionamentos seguros.
- Requisições do cliente agora tratam respostas não JSON, sessão expirada e mensagens de erro sem derrubar a página.
- Adicionado `global-error.tsx` para uma recuperação amigável de falhas inesperadas.
- Validado com ESLint, TypeScript, Vitest e build de produção do Next.js em Node 22.
