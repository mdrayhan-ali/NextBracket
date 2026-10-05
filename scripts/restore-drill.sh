#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 || ! -s "$1" ]]; then
  printf 'Usage: %s <non-empty-custom-format-backup.dump>\n' "$0" >&2
  exit 2
fi

compose=(docker compose)

suffix="$(date -u +%Y%m%d%H%M%S)"
restore_db="nb_restore_drill_${suffix}"
created=0
cleanup() {
  if [[ "$created" -eq 1 ]]; then
    "${compose[@]}" exec -T postgres sh -c \
      'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres "$@"' -- \
      -c "DROP DATABASE IF EXISTS \"$restore_db\"" >/dev/null
  fi
}
trap cleanup EXIT

"${compose[@]}" exec -T postgres sh -c \
  'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres "$@"' -- \
  -c "CREATE DATABASE \"$restore_db\""
created=1

cat "$1" | "${compose[@]}" exec -T postgres \
  sh -c 'pg_restore --exit-on-error --no-owner --no-privileges -U "$POSTGRES_USER" -d "$1"' -- "$restore_db"

role_count="$("${compose[@]}" exec -T postgres sh -c \
  'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -Atc "$2"' -- \
  "$restore_db" "SELECT count(*) FROM target_roles WHERE slug = 'backend-dev'")"
question_count="$("${compose[@]}" exec -T postgres sh -c \
  'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -Atc "$2"' -- \
  "$restore_db" 'SELECT count(*) FROM exam_questions')"

if [[ "$role_count" -lt 1 ]]; then
  printf 'Restore drill failed: expected seeded Backend Developer goal was not restored.\n' >&2
  exit 1
fi

printf 'Restore drill passed: database=%s backend_goals=%s exam_questions=%s\n' \
  "$restore_db" "$role_count" "$question_count"
