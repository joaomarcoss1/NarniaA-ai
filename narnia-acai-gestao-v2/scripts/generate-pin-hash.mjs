import crypto from "node:crypto";

const pin = process.argv[2];
if (!/^\d{4,6}$/.test(pin || "")) {
  console.error("Uso: npm run pin:hash -- 123456");
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString("hex");
const digest = crypto.pbkdf2Sync(pin, salt, 210000, 32, "sha256").toString("hex");
console.log(`pbkdf2$210000$${salt}$${digest}`);
