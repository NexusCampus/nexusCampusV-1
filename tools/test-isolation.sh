#!/usr/bin/env bash
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel)"; set -a; . "$ROOT/.env"; set +a
q(){ docker compose -f "$ROOT/docker-compose.yml" --env-file "$ROOT/.env" exec -T postgres \
     psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "$1"; }
chk(){ [ "$(q "$2")" = "$3" ] && echo "PASS $1" || { echo "FAIL $1"; exit 1; }; }

for r in chat:chat_user study:study_user fake:fake_service_user schedule:schedule_user; do
  s=${r%%:*}; u=${r##*:}
  chk "$u own schema usage"   "select has_schema_privilege('$u','$s','USAGE')" t
  chk "$u public no create"   "select has_schema_privilege('$u','public','CREATE')" f
  for o in chat study fake schedule; do
    [ "$o" = "$s" ] || chk "$u blocked from $o" "select has_schema_privilege('$u','$o','USAGE')" f
  done
done

# runtime: role sees only own tables
rq(){ docker compose -f "$ROOT/docker-compose.yml" --env-file "$ROOT/.env" exec -T \
      -e PGPASSWORD="$2" postgres psql -h 127.0.0.1 -U "$1" -d "$POSTGRES_DB" -tAc "$3"; }
for p in "chat:chat_user:$CHAT_DB_PASSWORD" "study:study_user:$STUDY_DB_PASSWORD" "schedule:schedule_user:$SCHEDULE_DB_PASSWORD" "fake:fake_service_user:$FAKE_DB_PASSWORD"; do
  IFS=: read -r s u pw <<< "$p"
  own=$(rq "$u" "$pw" "select count(*) from information_schema.tables where table_schema='$s'")
  [ "$own" -gt 0 ] && echo "PASS $s sees own tables" || { echo "FAIL $s own tables"; exit 1; }
  for o in chat study fake schedule; do
    [ "$o" = "$s" ] && continue
    n=$(rq "$u" "$pw" "select count(*) from information_schema.tables where table_schema='$o'")
    [ "$n" = 0 ] && echo "PASS $s blind to $o" || { echo "FAIL $s sees $o"; exit 1; }
  done
done

# write test: own schema ok, other schema denied
rq chat_user "$CHAT_DB_PASSWORD" "select count(*) from chat.guild" >/dev/null && echo "PASS chat_user select chat.guild"
out=$(rq chat_user "$CHAT_DB_PASSWORD" 'select count(*) from study."Note"' 2>&1 || true)
echo "$out" | grep -q "permission denied" && echo "PASS chat_user denied study.Note" || { echo "FAIL chat_user reached study.Note: $out"; exit 1; }

chk "no service tables in public" "select count(*) from information_schema.tables where table_schema='public'" 0

# ---------- dynamic isolation: survives schema/migration/init changes ----------
SVCS=$(ls "$ROOT/prisma/schema")
sql(){ docker compose -f "$ROOT/docker-compose.yml" --env-file "$ROOT/.env" exec -T postgres \
       psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tA 2>&1 <<<"$1" || true; }
ok(){     echo "$2" | grep -q ERROR && { echo "FAIL $1: $(echo "$2" | grep ERROR || echo "statement succeeded, expected denial")"; exit 1; } || echo "PASS $1"; }
denied(){ echo "$2" | grep -Eq 'permission denied|must be owner' && echo "PASS $1" || { echo "FAIL $1: $(echo "$2" | grep ERROR || echo "statement succeeded, expected denial")"; exit 1; }; }
role_of(){ sql "select string_agg(r.rolname,',') from pg_roles r where r.rolname not in ('postgres','migrator') and r.rolname !~ '^pg_' and has_schema_privilege(r.rolname,'$1','USAGE')"; }
probe(){ sql "begin; set local role migrator; create table $1.__iso(id serial primary key, v text); set local role $2; $3; rollback;"; }
total(){ sql "$1" | grep -E '^[0-9]+$' | tail -1; }
NOT_SYS="schemaname not in ('pg_catalog','information_schema')"

for s in $SVCS; do
  u=$(role_of "$s")
  [[ -n $u && $u != *,* ]] && echo "PASS $s: exactly one runtime role ($u)" || { echo "FAIL $s: runtime roles='$u'"; exit 1; }

  # structure of the role
  chk "$s: $u not super/bypassrls/createdb/createrole" "select count(*) from pg_roles where rolname='$u' and (rolsuper or rolbypassrls or rolcreatedb or rolcreaterole)" 0
  chk "$s: $u member of no role" "select count(*) from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname='$u'" 0
  chk "$s: PUBLIC has no usage" "select count(*) from pg_namespace where nspname='$s' and has_schema_privilege('public',nspname,'USAGE')" 0
  chk "$s: no grants beyond migrator and $u" "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace, aclexplode(c.relacl) a where n.nspname='$s' and c.relkind in ('r','S','v') and a.grantee not in (select oid from pg_roles where rolname in ('migrator','$u'))" 0

  # new table in own schema: DML + sequence work (default privileges alive)
  ok "$s: new table usable by $u (DML + sequence)" "$(probe "$s" "$u" "insert into $s.__iso(v) values ('x'); update $s.__iso set v='y'; select count(*) from $s.__iso; delete from $s.__iso")"

  # no DDL for the runtime role
  denied "$s: $u cannot create table in $s"  "$(sql "begin; set local role $u; create table $s.__iso(id int); rollback;")"
  denied "$s: $u cannot drop own-schema table" "$(probe "$s" "$u" "drop table $s.__iso")"
  denied "$s: $u cannot alter own-schema table" "$(probe "$s" "$u" "alter table $s.__iso add column z int")"
  denied "$s: $u cannot create in public"    "$(sql "begin; set local role $u; create table public.__iso(id int); rollback;")"
  denied "$s: $u cannot create schema"       "$(sql "begin; set local role $u; create schema __iso; rollback;")"

  # no access to any other schema, including tables created after init
  for o in $SVCS; do
    [ "$o" = "$s" ] && continue
    denied "$s->$o: select"  "$(probe "$o" "$u" "select count(*) from $o.__iso")"
    denied "$s->$o: insert"  "$(probe "$o" "$u" "insert into $o.__iso(v) values ('x')")"
    denied "$s->$o: delete"  "$(probe "$o" "$u" "delete from $o.__iso")"
    denied "$s->$o: ddl"     "$(probe "$o" "$u" "create table $o.__iso2(id int)")"
  done

  # dropping one schema never touches the others
  b=$(total "select count(*) from pg_tables where schemaname<>'$s' and $NOT_SYS")
  a=$(total "begin; drop schema $s cascade; select count(*) from pg_tables where schemaname<>'$s' and $NOT_SYS; rollback;")
  [ -n "$b" ] && [ "$b" = "$a" ] && echo "PASS $s: drop leaves other schemas intact" || { echo "FAIL $s: drop affected others ($b vs $a)"; exit 1; }
done

chk "probe leftovers" "select count(*) from pg_tables where tablename like '\_\_iso%'" 0
