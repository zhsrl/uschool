#!/bin/sh
# Заводит школу в привязанном проекте (supabase link). Служебный ключ берётся из CLI на время запуска:
# не печатается и никуда не сохраняется. Запускайте сами: временный пароль админа появится в терминале.
#   ./scripts/create-school.sh <slug> '<Название>' <email админа>
set -eu
cd "$(dirname "$0")/.."
REF=$(cat supabase/.temp/project-ref)
KEY=$(supabase projects api-keys --project-ref "$REF" -o json </dev/null 2>/dev/null | node -e '
  const t = require("fs").readFileSync(0, "utf8");
  const data = JSON.parse(t.slice(t.search(/[[{]/), Math.max(t.lastIndexOf("]"), t.lastIndexOf("}")) + 1));
  const keys = Array.isArray(data) ? data : data.keys ?? data.api_keys;
  process.stdout.write(keys.find((k) => k.name === "service_role").api_key);
')
SUPABASE_URL="https://$REF.supabase.co" SUPABASE_SERVICE_ROLE_KEY="$KEY" node scripts/create-school.mjs "$@"
