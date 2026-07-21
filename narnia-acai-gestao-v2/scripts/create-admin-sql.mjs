import crypto from "node:crypto";

const [name, pin] = process.argv.slice(2);
if (!name || !/^\d{4,6}$/.test(pin || "")) {
  console.error('Uso: npm run admin:sql -- "Nome do administrador" 5279');
  process.exit(1);
}
if (/^(\d)\1+$/.test(pin) || ["1234", "12345", "123456", "4321", "54321", "654321", "0000", "1111"].includes(pin)) {
  console.error("Escolha um PIN menos previsível.");
  process.exit(1);
}
const normalize = (value) => value.trim().replace(/\s+/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const escapeSql = (value) => value.replaceAll("'", "''");
const salt = crypto.randomBytes(16).toString("hex");
const digest = crypto.pbkdf2Sync(pin, salt, 210000, 32, "sha256").toString("hex");
const hash = `pbkdf2$210000$${salt}$${digest}`;
console.log(`-- Execute no SQL Editor do Supabase após aplicar as migrations.\ninsert into public.app_users(display_name, normalized_name, role, is_active, pin_hash)\nvalues ('${escapeSql(name.trim().replace(/\s+/g, " "))}', '${escapeSql(normalize(name))}', 'admin', true, '${hash}')\non conflict (normalized_name) do update\nset display_name=excluded.display_name, role='admin', is_active=true, pin_hash=excluded.pin_hash, updated_at=now();`);
