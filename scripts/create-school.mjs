// Заводит школу и её первого администратора. Запускает владелец платформы:
//   node --env-file=.env.admin scripts/create-school.mjs <slug> "<Название>" <email админа>
// В .env.admin: SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY. Файл не коммитить.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [slug, name, rawEmail] = process.argv.slice(2);
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!slug || !name || !rawEmail || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Использование: node --env-file=.env.admin scripts/create-school.mjs <slug> "<Название>" <email>');
  process.exit(1);
}
const email = rawEmail.toLowerCase();
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

const school = must(await db.from("schools").upsert({ slug, name }, { onConflict: "slug" }).select("id").single());
let userId = must(await db.from("profiles").select("id").eq("email", email).maybeSingle())?.id;
if (!userId) {
  const password = randomBytes(12).toString("base64url");
  userId = must(await db.auth.admin.createUser({ email, password, email_confirm: true })).user.id;
  console.log(`Временный пароль администратора (покажется один раз): ${password}`);
}
must(await db.from("school_memberships").upsert({ school_id: school.id, user_id: userId, role: "admin", is_active: true }));
console.log(`Готово: /${slug}/login`);
