# User Seeder API

The User Seeder service listens on port `6969`.

```text
http://localhost:6969
```

It discovers user tables from PostgreSQL. A table is considered a user table
when it contains both of these columns:

- `user_tag_id`
- `username`

The current database includes user tables such as `auth.users`, `study.users`,
and `chat.user`.

## User payload

The seed endpoint accepts this JSON object:

| Property | JSON type | Required | Database column |
|---|---|---:|---|
| `userTagId` | string | No | `user_tag_id` |
| `username` | string | Yes | `username` |
| `email` | string | No | `email` |
| `avatarUrl` | string or `null` | No | `avatar_url` |

`email` and `avatarUrl` are written only when the target table contains the
corresponding column.

## Endpoint summary

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/seed` | Upsert a user payload into all discovered user tables |
| `GET` | `/user` | Read a user payload from all discovered user tables |

Both endpoints support optional schema and table selectors:

| Parameter aliases | Format | Behavior |
|---|---|---|
| `schema`, `schemas` | `study` or `study,chat` | Include only matching schemas |
| `table`, `tables` | `users` or `users,user` | Include only matching table names |

Aliases can be combined and repeated as comma-separated values. If no schema
or table selector is provided, all discovered user tables are targeted.

## `POST /seed`

Upserts the user payload into the selected tables. When `userTagId` is supplied, existing rows are matched by `user_tag_id`.
When it is omitted, existing rows are matched by `username` and a generated
`userTagId` is used for a new row. Matching rows are updated and missing rows
are inserted.

### Seed all tables

```bash
curl -X POST 'http://localhost:6969/seed' \
  -H 'Content-Type: application/json' \
  -d '{
    "userTagId": "user-123",
    "username": "amine",
    "email": "amine@example.com",
    "avatarUrl": "https://example.com/avatar.png"
  }'
```

`userTagId` may be omitted:

```json
{
  "username": "amine",
  "email": "amine@example.com"
}
```

In that case, the response includes the generated `userTagId`.

Example response:

```json
{
  "status": "success",
  "code": "user_seeded",
  "message": "User data was seeded successfully",
  "userTagId": "user-123",
  "tables": {
    "total": 2,
    "created": 2,
    "updated": 0,
    "results": [
      {
        "schema": "chat",
        "table": "user",
        "status": "created"
      },
      {
        "schema": "study",
        "table": "users",
        "status": "created"
      }
    ]
  }
}
```

### Seed one schema

```bash
curl -X POST 'http://localhost:6969/seed?schema=study' \
  -H 'Content-Type: application/json' \
  -d '{
    "userTagId": "user-123",
    "username": "amine",
    "email": "amine@example.com"
  }'
```

Use `schema=auth` to target the authentication database as well:

```bash
curl -X POST 'http://localhost:6969/seed?schema=auth' \
  -H 'Content-Type: application/json' \
  -d @user.json
```

### Seed multiple schemas

```bash
curl -X POST 'http://localhost:6969/seed?schemas=study,chat' \
  -H 'Content-Type: application/json' \
  -d @user.json
```

### Seed one or more table names

```bash
curl -X POST 'http://localhost:6969/seed?table=users' \
  -H 'Content-Type: application/json' \
  -d @user.json

curl -X POST 'http://localhost:6969/seed?tables=users,user' \
  -H 'Content-Type: application/json' \
  -d @user.json
```

For one exact table when multiple schemas contain the same table name, use a
qualified selector:

```bash
curl -X POST 'http://localhost:6969/seed?table=study.users' \
  -H 'Content-Type: application/json' \
  -d @user.json
```

### Combine schema and table selectors

```bash
curl -X POST \
  'http://localhost:6969/seed?schemas=study,chat&tables=users,user' \
  -H 'Content-Type: application/json' \
  -d @user.json
```

Both filters apply together. For example, `schema=study&table=users` targets
only `study.users`.

### Seed responses

#### `201 Created` or `200 OK`

`201 Created` is returned when at least one row was created. `200 OK` is
returned when every selected row already existed and was updated. The
`tables.results` array identifies the exact schema and table and whether its
row was `created` or `updated`.

#### `400 Bad Request`

Returned when the JSON body cannot be parsed or `username` is missing:

```json
{
  "status": "error",
  "code": "invalid_request",
  "message": "username is required"
}
```

#### `404 Not Found`

Returned when no discovered user table matches the supplied selectors:

```json
{
  "status": "error",
  "code": "no_user_tables",
  "message": "No user tables found"
}
```

#### `500 Internal Server Error` or `503 Service Unavailable`

`503` means the database is unavailable or timed out. `500` means the database
responded but the operation failed. Both responses identify the failed
operation with a machine-readable `code`, a `message`, and `error` details.

## `GET /user`

Reads a user by `userTagId` or `username`. Provide either query parameter:

```text
userTagId=<value>
```

or:

```text
username=<value>
```

### Read all fields from all tables

```bash
curl 'http://localhost:6969/user?userTagId=user-123'
```

Or search by username when the user tag is not available:

```bash
curl 'http://localhost:6969/user?username=amine'
```

Example response:

```json
{
  "status": "success",
  "code": "user_found",
  "message": "User data was found successfully",
  "identity": {
    "field": "userTagId",
    "value": "user-123"
  },
  "tables": 1,
  "data": {
    "study.users": {
      "userTagId": "user-123",
      "username": "amine",
      "email": "amine@example.com",
      "avatarUrl": "https://example.com/avatar.png"
    },
    "chat.user": {
      "userTagId": "user-123",
      "username": "amine",
      "avatarUrl": "https://example.com/avatar.png"
    }
  }
}
```

Only fields that exist in each selected table are returned.

### Read selected schemas or tables

```bash
curl 'http://localhost:6969/user?userTagId=user-123&schema=study'

curl 'http://localhost:6969/user?userTagId=user-123&schemas=study,chat'

curl 'http://localhost:6969/user?userTagId=user-123&table=users'

curl 'http://localhost:6969/user?userTagId=user-123&tables=users,user'

curl 'http://localhost:6969/user?userTagId=user-123&table=auth.users'
```

Schema and table selectors can be combined:

```bash
curl \
  'http://localhost:6969/user?userTagId=user-123&schema=study&table=users'
```

### Read selected payload members

Use `field` or `fields` with a comma-separated list:

```bash
curl \
  'http://localhost:6969/user?userTagId=user-123&fields=username,email'

curl \
  'http://localhost:6969/user?userTagId=user-123&field=avatarUrl'
```

Supported field names are:

- `userTagId`
- `username`
- `email`
- `avatarUrl`

When no field selector is provided, all supported fields present in each table
are returned.

### Read responses

#### `200 OK`

```json
{
  "status": "success",
  "data": {
    "study.users": {
      "username": "amine",
      "email": "amine@example.com"
    }
  }
}
```

#### `400 Bad Request`

Returned when both `userTagId` and `username` are missing:

```json
{
  "status": "error",
  "code": "invalid_request",
  "message": "userTagId or username is required"
}
```

Also returned when an unsupported field is requested:

```json
{
  "status": "error",
  "code": "invalid_request",
  "message": "unsupported user payload member \"displayName\""
}
```

#### `404 Not Found`

The service returns this status when either no selected user table exists or
the user does not exist in any selected table:

```json
{
  "status": "error",
  "code": "no_user_tables",
  "message": "No user tables found"
}
```

or:

```json
{
  "status": "error",
  "code": "user_not_found",
  "message": "User not found"
}
```

#### `500 Internal Server Error` or `503 Service Unavailable`

Returned when table discovery or a read operation fails. `503` indicates that
the database is unavailable; `500` indicates a database operation failure.
Both responses include a machine-readable `code`, a human-readable `message`,
and `error` details.

## Selector behavior

- Selectors are optional.
- No selectors means all discovered user tables.
- `schema` and `schemas` are equivalent aliases.
- `table` and `tables` are equivalent aliases.
- `field` and `fields` are equivalent aliases for `GET /user`.
- `GET /user` accepts either `userTagId` or `username`; `userTagId` takes
  precedence when both are provided.
- Values are trimmed and empty comma-separated values are ignored.
- Table and schema matching is exact and case-sensitive.
- Table selectors can be unqualified (`users`) or exact and qualified
  (`study.users`).
- A qualified selector always targets exactly that schema and table.
- An unqualified table selector targets that table name in every selected
  schema. Use `table=schema.table` when one exact table is required.
- A selector does not create or target arbitrary tables; only discovered user
  tables are eligible.
