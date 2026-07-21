# Atualização pelo PowerShell

Extraia este ZIP e confirme que a pasta contém `package.json`.

## Substituir o conteúdo do repositório local existente

```powershell
$origem = "C:\CAMINHO\Narnia-Acai-Gestao-v6-1-Profissional"
$repo = "C:\Users\joaom\Downloads\Narnia-Acai-Gestao-v2-profissional"
$destino = "$repo\narnia-acai-gestao-v2"

robocopy $origem $destino /MIR /COPY:DAT /R:2 /W:1 /XD node_modules .next .git

git -C $repo add "narnia-acai-gestao-v2"
git -C $repo commit -m "Atualizar Nárnia Açaí Gestão para v6.1 profissional"
git -C $repo push origin main
```

Antes do deploy:

- se a v6 já está instalada, execute apenas `supabase/migrations/005_edit_delete_and_direct_stock.sql`;
- se o banco ainda está na v5, execute primeiro `004_v6_family_professional.sql` e depois `005_edit_delete_and_direct_stock.sql`.

O `/MIR` remove do destino arquivos antigos que não existem mais na v6.1. Ele não remove o `.git` porque essa pasta foi excluída do Robocopy.
