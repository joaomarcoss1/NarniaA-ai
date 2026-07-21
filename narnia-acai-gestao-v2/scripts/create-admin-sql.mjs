const [name] = process.argv.slice(2);
if (!name || name.trim().length < 2) {
  console.error('Uso: npm run admin:sql -- "Nome do administrador"');
  process.exit(1);
}
const displayName = name.trim().replace(/\s+/g, " ");
const normalize = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const escapeSql = (value) => value.replaceAll("'", "''");
console.log(`-- Execute no SQL Editor do Supabase após aplicar as migrations.
insert into public.app_users(display_name, normalized_name, role, is_active)
values ('${escapeSql(displayName)}', '${escapeSql(normalize(displayName))}', 'admin', true)
on conflict (normalized_name) do update
set display_name=excluded.display_name, role='admin', is_active=true, updated_at=now();`);
