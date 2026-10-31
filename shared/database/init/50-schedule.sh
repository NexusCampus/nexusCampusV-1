#!/bin/sh
set -eu

psql -v ON_ERROR_STOP=1 \
    --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -v dbname="$POSTGRES_DB" \
    -v svc_pw="$SCHEDULE_DB_PASSWORD" <<'EOSQL'

CREATE ROLE schedule_user LOGIN PASSWORD :'svc_pw';
GRANT CONNECT ON DATABASE :"dbname" TO schedule_user;
GRANT USAGE ON SCHEMA public TO schedule_user;

CREATE SCHEMA schedule AUTHORIZATION migrator;
GRANT USAGE ON SCHEMA schedule TO schedule_user;

ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA schedule
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO schedule_user;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA schedule
    GRANT USAGE, SELECT ON SEQUENCES TO schedule_user;

EOSQL
