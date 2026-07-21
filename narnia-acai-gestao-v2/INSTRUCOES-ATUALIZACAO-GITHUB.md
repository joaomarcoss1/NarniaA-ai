# Atualização pelo PowerShell — v6.2

Extraia este ZIP e confirme que a pasta contém `package.json`.

```powershell
$origem = "C:\CAMINHO\Narnia-Acai-Gestao-v6-2-Login-Somente-Nome"
$repo = "C:\Users\joaom\Downloads\Narnia-Acai-Gestao-v2-profissional"
$destino = "$repo\narnia-acai-gestao-v2"

robocopy $origem $destino /MIR /COPY:DAT /R:2 /W:1 /XD node_modules .next .git

git -C $repo add -A "narnia-acai-gestao-v2"
git -C $repo commit -m "Corrigir login para acesso somente pelo nome"
git -C $repo push origin main
```

## Supabase

Depois de atualizar o código, execute no SQL Editor:

```text
supabase/migrations/006_name_only_login.sql
```

Se o banco ainda estiver na v5, execute antes as migrations `004` e `005`, e finalize com a `006`.

A migration `006` remove apenas os artefatos antigos de código de acesso. Ela não apaga usuários, vendas, despesas, produtos, estoque ou auditoria.
