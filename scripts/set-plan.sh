#!/bin/sh
# Включает или продлевает тариф школы. Запускает владелец платформы: меняет РАБОЧУЮ базу.
#   ./scripts/set-plan.sh <slug> <lite|pro|white_label> <month|year|forever>
set -eu
cd "$(dirname "$0")/.."
if [ $# -ne 3 ]; then echo "Использование: $0 <slug> <lite|pro|white_label> <month|year|forever>" >&2; exit 1; fi
# Значения подставляются в SQL, поэтому принимаем только ожидаемые.
case $1 in *[!a-z0-9-]*|'') echo "Адрес школы: латиница, цифры и дефис" >&2; exit 1 ;; esac
case $2 in lite|pro|white_label) ;; *) echo "Тариф: lite, pro или white_label" >&2; exit 1 ;; esac
case $3 in month|year|forever) ;; *) echo "Срок: month, year или forever" >&2; exit 1 ;; esac
supabase db query --remote "select public.set_school_plan('$1', '$2', '$3') as paid_until" </dev/null
