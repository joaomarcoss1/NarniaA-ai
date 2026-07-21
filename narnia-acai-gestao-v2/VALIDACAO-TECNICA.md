# Validação técnica da versão v6.2

## Comandos executados

```bash
npm ci --no-audit --no-fund
npm run typecheck
npm run lint
npm test
npm run build
```

## Resultado

- `npm ci`: aprovado com 455 pacotes instalados.
- TypeScript (`tsc --noEmit`): aprovado.
- ESLint: aprovado.
- Vitest: 5 arquivos e 10 testes aprovados.
- Next.js 15.5.20: build de produção aprovado com status 0.
- 25 páginas estáticas processadas e rotas autenticadas classificadas como dinâmicas.
- `package-lock.json`: JSON válido, UTF-8 sem BOM e zero referências a registros internos ou Artifactory.
- Login, cadastro e edição de usuários validados sem campo de senha ou PIN.

## Validações estruturais

- A rota de login consulta apenas o nome normalizado e o status do usuário.
- A interface de login contém somente o campo de nome.
- As APIs de usuários não recebem nem gravam senha ou PIN.
- A migration `006_name_only_login.sql` preserva usuários e dados operacionais.
- Edição/exclusão de vendas, edição/exclusão de despesas e definição direta de saldo continuam protegidas por permissão administrativa.
- Nenhum `node_modules`, `.next`, `.env.local` ou cache é incluído no ZIP.

## Limites da validação

- As migrations SQL foram revisadas estaticamente, mas não executadas no Supabase real por ausência das credenciais do projeto.
- O E2E Playwright foi atualizado, porém não executado contra um banco real configurado.
- A validação do build utilizou variáveis Supabase de teste apenas para a etapa de compilação; nenhuma consulta real foi realizada.
