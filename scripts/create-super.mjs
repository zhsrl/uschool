// Назначает владельца платформы (роль super). Запускает владелец:
//   ./scripts/create-super.sh <email>
// Лучше отдельный email, не используемый в школах. Повторный запуск безопасен.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.toLowerCase();
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!email || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Использование: ./scripts/create-super.sh <email>");
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

let userId = must(await db.from("profiles").select("id").eq("email", email).maybeSingle())?.id;
if (!userId) {
  const password = randomBytes(16).toString("base64url");
  userId = must(await db.auth.admin.createUser({ email, password, email_confirm: true })).user.id;
  console.log(`Временный пароль (покажется один раз): ${password}`);
}
must(await db.from("platform_admins").upsert({ user_id: userId }));
console.log("Готово. Вход: /super/login. Смените временный пароль.");
