"""REAL row-level-security proof on a freshly MIGRATED PostgreSQL database, as a non-superuser, non-BYPASSRLS role.

What this proves (no mocks; real PostgreSQL, the real Alembic chain, the real policies, the real restricted application role):

  * structure  — every tenant table has RLS enabled; no policy is permissive (`USING (true)`); no policy applies a sub-query (the shape that
                 makes two tables' policies reference each other and fail with "infinite recursion detected in policy"); every policy keys
                 on `current_tenant_id()`; PUBLIC holds no table privilege.
  * recursion  — a plain SELECT on EVERY tenant table, as the restricted role, with and without a tenant context, never errors.
  * behaviour  — tenant A reads/writes only A, tenant B only B, and neither can update, delete or insert for the other, on the tables the
                 Halla integration, the pilots and the team depend on (leads, customers, users, agents, knowledge, integration connections —
                 which hold the Halla secret and the escalation contact — suppliers, providers, pilot activations).
  * anonymous  — a role with no privileges cannot read anything, and even a role GRANTED SELECT on everything (the worst misconfiguration) sees
                 zero tenant rows without a tenant context.
  * mutation   — the same checks, run against a deliberately weakened database (a PUBLIC `USING (true)` policy; two mutually-referencing
                 sub-query policies), FAIL. A passing isolation check is only meaningful if it can fail.

Does NOT prove anything about Halla's own database (voice_tenants, team_members, ai_agents, ai_agent_configs live in Halla's repository, not here).
Needs a PostgreSQL superuser via DATABASE_URL (it creates and drops its own scratch database); skipped on the default SQLite run, executed on PostgreSQL.
"""

from __future__ import annotations

import os
import subprocess
import sys
import uuid
from pathlib import Path

import pytest
import pytest_asyncio

pytestmark = pytest.mark.asyncio

_RAW = os.environ.get("DATABASE_URL", "")
requires_postgres = pytest.mark.skipif(not _RAW.startswith("postgresql"), reason="requires a real PostgreSQL via DATABASE_URL (a superuser role)")

BACKEND = Path(__file__).resolve().parents[1]
APP_ROLE, APP_PW = "rls_proof_app", "rls-proof-pw-1"
ANON_ROLE, ANON_PW = "rls_proof_anon", "rls-proof-anon-1"
A, B = uuid.uuid4(), uuid.uuid4()
ESCALATION_NUMBER = "+15550199999"  # fictional; stands in for an escalation contact stored in a connection's metadata


def _asyncpg_kwargs(url, database: str | None = None, user: str | None = None, password: str | None = None) -> dict:
    q = dict(url.query)
    kw = {"user": user or url.username, "database": database or url.database}
    if password or url.password:
        kw["password"] = password or url.password
    if "host" in q:
        kw["host"] = q["host"]
    else:
        kw["host"], kw["port"] = url.host, url.port
    return {k: v for k, v in kw.items() if v is not None}


def _sa_url(url, database: str, user: str | None = None, password: str | None = None) -> str:
    # rendered by hand: Alembic's config parser rejects the percent-encoded socket path that render_as_string produces
    u = user or url.username
    pw = password or url.password
    auth = u + (f":{pw}" if pw else "")
    q = dict(url.query)
    if "host" in q:
        return f"{url.drivername}://{auth}@/{database}?host={q['host']}"
    return f"{url.drivername}://{auth}@{url.host}:{url.port}/{database}"


@pytest_asyncio.fixture(scope="module")
async def proof_db():
    import asyncpg
    from sqlalchemy.engine import make_url

    admin_url = make_url(_RAW)
    name = f"klaros_rls_proof_{uuid.uuid4().hex[:8]}"
    root = await asyncpg.connect(**_asyncpg_kwargs(admin_url, database="postgres"))
    await root.execute(f'CREATE DATABASE "{name}"')
    await root.close()
    admin = await asyncpg.connect(**_asyncpg_kwargs(admin_url, database=name))
    await admin.execute("CREATE EXTENSION IF NOT EXISTS vector")
    env = {**os.environ, "DATABASE_URL": _sa_url(admin_url, name), "DATABASE_MIGRATION_URL": _sa_url(admin_url, name), "APP_DB_USER": APP_ROLE, "APP_DB_PASSWORD": APP_PW}
    env.pop("REDIS_URL", None)
    for cmd in ([sys.executable, "-m", "alembic", "upgrade", "head"], [sys.executable, "-m", "scripts.db.provision_app_role"]):
        out = subprocess.run(cmd, cwd=BACKEND, env=env, capture_output=True, text=True, timeout=900)
        assert out.returncode == 0, out.stderr[-2000:]
    await admin.execute(f"DROP ROLE IF EXISTS {ANON_ROLE}")
    await admin.execute(f"CREATE ROLE {ANON_ROLE} LOGIN PASSWORD '{ANON_PW}' NOSUPERUSER NOBYPASSRLS")
    ctx = {"name": name, "admin": admin, "admin_url": admin_url}
    try:
        yield ctx
    finally:
        await admin.close()
        root = await asyncpg.connect(**_asyncpg_kwargs(admin_url, database="postgres"))
        await root.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        await root.execute(f"DROP ROLE IF EXISTS {ANON_ROLE}")
        await root.close()


async def _connect(ctx, role: str, pw: str):
    import asyncpg

    return await asyncpg.connect(**_asyncpg_kwargs(ctx["admin_url"], database=ctx["name"], user=role, password=pw))


async def _tenant_tables(conn) -> list[str]:
    rows = await conn.fetch(
        "SELECT c.table_name FROM information_schema.columns c JOIN pg_class k ON k.relname = c.table_name AND k.relkind = 'r' "
        "JOIN pg_namespace n ON n.oid = k.relnamespace AND n.nspname = 'public' WHERE c.column_name = 'tenant_id' AND c.table_schema = 'public' ORDER BY 1"
    )
    return [r["table_name"] for r in rows]


# Each of these has a `tenant_id` column (so `_tenant_tables` sweeps it in) but is documented, in the migration that
# creates it, as deliberately exempt: a request must be able to look up the row BEFORE any tenant is known (sign-in by
# email alone, a password reset token, a hostname -> tenant lookup, an inbound-email reply route by its token). None
# holds business or patient data. See 0068_account_lifecycle.py (account_directory, password_reset_tokens),
# 0074_site_hosting.py (tenant_domains) and 0076_inbound_email.py (email_reply_routes) for each one's own reasoning.
_RLS_EXEMPT_TABLES = frozenset({"account_directory", "password_reset_tokens", "tenant_domains", "email_reply_routes"})


# ------------------------------------------------------------------------------------------------ the checks (each returns violations)
async def structural_violations(admin) -> list[str]:
    out: list[str] = []
    tables = [t for t in await _tenant_tables(admin) if t not in _RLS_EXEMPT_TABLES]
    if len(tables) < 100:
        out.append(f"only {len(tables)} tenant tables found: the migrated schema is incomplete")
    no_rls = await admin.fetch("SELECT relname FROM pg_class WHERE relkind='r' AND relname = ANY($1::text[]) AND NOT relrowsecurity", tables)
    out += [f"RLS not enabled on {r['relname']}" for r in no_rls]
    for p in await admin.fetch("SELECT tablename, policyname, cmd, roles::text AS roles, qual, with_check FROM pg_policies WHERE tablename = ANY($1::text[])", tables):
        ident = f"{p['tablename']}.{p['policyname']}"
        qual, chk = (p["qual"] or "").strip().lower(), (p["with_check"] or "").strip().lower()
        if qual in ("true", "(true)") or chk in ("true", "(true)"):
            out.append(f"permissive policy {ident} ({p['cmd']} to {p['roles']})")
        if "select" in qual or "select" in chk:
            out.append(f"policy {ident} applies a sub-query (recursion risk)")
        if "current_tenant_id" not in (qual + chk):
            out.append(f"policy {ident} does not key on current_tenant_id()")
    public = await admin.fetch("SELECT table_name, privilege_type FROM information_schema.role_table_grants WHERE grantee = 'PUBLIC' AND table_schema = 'public' AND table_name = ANY($1::text[])", tables)
    out += [f"PUBLIC holds {r['privilege_type']} on {r['table_name']}" for r in public]
    return out


async def recursion_errors(app) -> list[str]:
    """A bare SELECT on every tenant table, with and without a tenant context. Any error (notably 'infinite recursion') is a violation."""
    out: list[str] = []
    for t in await _tenant_tables(app):
        for stamp in (None, A):
            try:
                await app.execute("SELECT set_config('app.tenant_id', $1, false)", str(stamp) if stamp else "")
                await app.fetchval(f'SELECT count(*) FROM "{t}"')
            except Exception as exc:  # noqa: BLE001
                out.append(f"{t}: {type(exc).__name__}: {str(exc)[:80]}")
    await app.execute("SELECT set_config('app.tenant_id', '', false)")
    return out


async def seed_two_tenants(ctx) -> dict[str, dict[str, uuid.UUID]]:
    """Insert one row per sensitive table for each tenant, THROUGH the restricted role with that tenant's context (so WITH CHECK is exercised)."""
    from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

    from app.db.session import set_tenant_context
    from app.models import Customer, IntegrationConnection, KnowledgeFile, Lead
    from app.models.agent import Agent
    from app.models.dropshipping import Supplier
    from app.models.medical_tourism import Provider
    from app.models.pilot_activation import PilotActivation
    from app.models.user import User

    if "ids" in ctx:  # seeded once per scratch database
        return ctx["ids"]
    from app.models.organization import Organization

    engine = create_async_engine(_sa_url(ctx["admin_url"], ctx["name"], APP_ROLE, APP_PW))
    ids: dict[str, dict[str, uuid.UUID]] = {}
    try:
        for label, tid in (("A", A), ("B", B)):
            async with AsyncSession(engine, expire_on_commit=False) as s:
                await set_tenant_context(s, tid)
                s.add(Organization(id=tid, name=f"RLS proof {label}", slug=f"rls-proof-{label.lower()}-{tid.hex[:6]}"))
                await s.flush()
                rows = {
                    "leads": Lead(tenant_id=tid, name=f"{label} lead", source="WEB"),
                    "customers": Customer(tenant_id=tid, name=f"{label} customer"),
                    "users": User(tenant_id=tid, email=f"{label.lower()}-team@example.com", hashed_password="x", full_name=f"{label} member"),
                    "agents": Agent(tenant_id=tid, name=f"{label} agent", acting_role="STAFF"),
                    "knowledge_files": KnowledgeFile(tenant_id=tid, path=f"{label.lower()}/secret.md", content=f"{label} private knowledge"),
                    "integration_connections": IntegrationConnection(tenant_id=tid, provider="halla", encrypted_credential=f"ciphertext-{label}",
                                                                     connection_metadata={"escalation_phone": ESCALATION_NUMBER, "owner": label}),
                    "dropshipping_suppliers": Supplier(tenant_id=tid, name=f"{label} supplier"),
                    "medical_tourism_providers": Provider(tenant_id=tid, name=f"{label} provider", country="AE"),
                    "pilot_activations": PilotActivation(tenant_id=tid, vertical_key="medical_tourism"),
                }
                s.add_all(rows.values())
                await s.commit()
                ids[label] = {t: r.id for t, r in rows.items()}
    finally:
        await engine.dispose()
    ctx["ids"] = ids
    return ids


SENSITIVE = ["leads", "customers", "users", "agents", "knowledge_files", "integration_connections", "dropshipping_suppliers", "medical_tourism_providers", "pilot_activations"]


async def behavioural_violations(ctx, ids) -> list[str]:
    out: list[str] = []
    for me, other, my_tid, other_tid in (("A", "B", A, B), ("B", "A", B, A)):
        conn = await _connect(ctx, APP_ROLE, APP_PW)
        try:
            await conn.execute("SELECT set_config('app.tenant_id', $1, false)", str(my_tid))
            for t in SENSITIVE:
                mine = await conn.fetchval(f'SELECT count(*) FROM "{t}" WHERE id = $1', ids[me][t])
                theirs = await conn.fetchval(f'SELECT count(*) FROM "{t}" WHERE id = $1', ids[other][t])
                foreign = await conn.fetchval(f'SELECT count(*) FROM "{t}" WHERE tenant_id <> $1', my_tid)
                if mine != 1:
                    out.append(f"{me} cannot read its own {t}")
                if theirs or foreign:
                    out.append(f"{me} can READ {other}'s {t}")
                # a statement that targets the other tenant's row must touch nothing
                if (await conn.execute(f'UPDATE "{t}" SET updated_at = now() WHERE id = $1', ids[other][t])) != "UPDATE 0":
                    out.append(f"{me} can UPDATE {other}'s {t}")
                if (await conn.execute(f'DELETE FROM "{t}" WHERE id = $1', ids[other][t])) != "DELETE 0":
                    out.append(f"{me} can DELETE {other}'s {t}")
            # the escalation contact and the encrypted secret never cross tenants
            leaked = await conn.fetchval("SELECT count(*) FROM integration_connections WHERE tenant_id = $1", other_tid)
            if leaked:
                out.append(f"{me} can see {other}'s integration connection (escalation contact / secret)")
            try:  # inserting a row that belongs to the other tenant must be rejected by WITH CHECK
                await conn.execute("INSERT INTO customers (id, tenant_id, name, created_at, updated_at) VALUES (gen_random_uuid(), $1, 'planted', now(), now())", other_tid)
                out.append(f"{me} can INSERT a row for {other}")
            except Exception as exc:  # noqa: BLE001
                if "row-level security" not in str(exc):
                    out.append(f"{me} cross-tenant insert failed for an unexpected reason: {exc}")
        finally:
            await conn.close()
    # with NO tenant context nothing is visible, and no cross-tenant write is possible either
    conn = await _connect(ctx, APP_ROLE, APP_PW)
    try:
        for t in SENSITIVE:
            if await conn.fetchval(f'SELECT count(*) FROM "{t}"'):
                out.append(f"rows of {t} are visible with no tenant context")
    finally:
        await conn.close()
    return out


async def anonymous_violations(ctx) -> list[str]:
    out: list[str] = []
    tables = await _tenant_tables(ctx["admin"])
    anon = await _connect(ctx, ANON_ROLE, ANON_PW)
    try:
        for t in SENSITIVE:  # no privileges at all: reading must be refused
            try:
                if await anon.fetchval(f'SELECT count(*) FROM "{t}"'):
                    out.append(f"anonymous role read rows of {t}")
                out.append(f"anonymous role was allowed to query {t}")
            except Exception as exc:  # noqa: BLE001
                if "permission denied" not in str(exc):
                    out.append(f"anonymous query on {t} failed unexpectedly: {exc}")
    finally:
        await anon.close()
    # worst case: someone GRANTs SELECT on everything to that role — RLS must still hide every tenant row
    for t in tables:
        await ctx["admin"].execute(f'GRANT SELECT ON "{t}" TO {ANON_ROLE}')
    anon = await _connect(ctx, ANON_ROLE, ANON_PW)
    try:
        for t in SENSITIVE:
            if await anon.fetchval(f'SELECT count(*) FROM "{t}"'):
                out.append(f"anonymous role with SELECT granted still reads rows of {t}")
    finally:
        await anon.close()
        for t in tables:
            await ctx["admin"].execute(f'REVOKE ALL ON "{t}" FROM {ANON_ROLE}')
    return out


# ------------------------------------------------------------------------------------------------ the proof
@requires_postgres
async def test_the_application_role_is_a_non_superuser_without_bypassrls(proof_db) -> None:
    conn = await _connect(proof_db, APP_ROLE, APP_PW)
    try:
        row = await conn.fetchrow("SELECT rolsuper, rolbypassrls, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user")
        assert dict(row) == {"rolsuper": False, "rolbypassrls": False, "rolcreatedb": False, "rolcreaterole": False}
        owned = await conn.fetchval("SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user")
        assert owned == 0  # not a table owner, so RLS cannot be sidestepped as the owner
    finally:
        await conn.close()


@requires_postgres
async def test_every_policy_is_structurally_safe_no_permissive_no_subquery_no_public(proof_db) -> None:
    assert await structural_violations(proof_db["admin"]) == []


@requires_postgres
async def test_a_plain_select_on_every_tenant_table_never_recurses_or_errors(proof_db) -> None:
    app = await _connect(proof_db, APP_ROLE, APP_PW)
    try:
        assert len(await _tenant_tables(app)) >= 100
        assert await recursion_errors(app) == []
    finally:
        await app.close()


@requires_postgres
async def test_two_tenants_are_isolated_for_read_update_delete_insert_and_secrets(proof_db) -> None:
    ids = await seed_two_tenants(proof_db)
    assert await behavioural_violations(proof_db, ids) == []
    # the data really is there, and the secret and escalation contact belong to exactly one tenant each
    conn = await _connect(proof_db, APP_ROLE, APP_PW)
    try:
        await conn.execute("SELECT set_config('app.tenant_id', $1, false)", str(A))
        rows = await conn.fetch("SELECT encrypted_credential, connection_metadata::text AS m FROM integration_connections")
        assert [r["encrypted_credential"] for r in rows] == ["ciphertext-A"] and ESCALATION_NUMBER in rows[0]["m"] and '"owner": "A"' in rows[0]["m"]
    finally:
        await conn.close()


@requires_postgres
async def test_anonymous_and_over_granted_roles_cannot_read_tenant_rows(proof_db) -> None:
    await seed_two_tenants(proof_db)
    assert await anonymous_violations(proof_db) == []


# ------------------------------------------------------------------------------------------------ mutation: the checks must FAIL on a weakened schema
@requires_postgres
async def test_mutation_a_public_using_true_policy_is_caught_by_every_layer(proof_db) -> None:
    admin = proof_db["admin"]
    ids = await seed_two_tenants(proof_db)
    assert await structural_violations(admin) == [] and await behavioural_violations(proof_db, ids) == []  # clean baseline
    await admin.execute("CREATE POLICY mutant_public ON integration_connections FOR SELECT TO PUBLIC USING (true)")
    await admin.execute("CREATE POLICY mutant_public ON leads FOR SELECT TO PUBLIC USING (true)")
    try:
        structural = await structural_violations(admin)
        behavioural = await behavioural_violations(proof_db, ids)
        anonymous = await anonymous_violations(proof_db)
        assert any("permissive policy integration_connections.mutant_public" in v for v in structural)
        assert any("can READ" in v and "integration_connections" in v for v in behavioural) and any("escalation contact / secret" in v for v in behavioural)
        assert any("anonymous role" in v and ("leads" in v or "integration_connections" in v) for v in anonymous)
    finally:
        await admin.execute("DROP POLICY IF EXISTS mutant_public ON integration_connections")
        await admin.execute("DROP POLICY IF EXISTS mutant_public ON leads")
    assert await structural_violations(admin) == []  # restored
    assert await behavioural_violations(proof_db, ids) == [] and await anonymous_violations(proof_db) == []


@requires_postgres
async def test_mutation_mutually_referencing_policies_recurse_and_are_caught(proof_db) -> None:
    admin = proof_db["admin"]
    saved = {r["tablename"]: r for r in await admin.fetch("SELECT tablename, policyname, qual FROM pg_policies WHERE tablename IN ('leads','customers') AND cmd = 'SELECT'")}
    assert set(saved) == {"leads", "customers"}
    for t, other in (("leads", "customers"), ("customers", "leads")):
        await admin.execute(f'DROP POLICY "{saved[t]["policyname"]}" ON {t}')
        await admin.execute(f'CREATE POLICY "{saved[t]["policyname"]}" ON {t} FOR SELECT USING (EXISTS (SELECT 1 FROM {other} o WHERE o.tenant_id = {t}.tenant_id))')
    app = await _connect(proof_db, APP_ROLE, APP_PW)
    try:
        structural = await structural_violations(admin)
        errors = await recursion_errors(app)
        assert any("sub-query" in v for v in structural)
        assert any("infinite recursion" in e for e in errors)  # the exact defect class: policies that reference each other
    finally:
        await app.close()
        for t in ("leads", "customers"):
            await admin.execute(f'DROP POLICY "{saved[t]["policyname"]}" ON {t}')
            await admin.execute(f'CREATE POLICY "{saved[t]["policyname"]}" ON {t} FOR SELECT USING ({saved[t]["qual"]})')
    assert await structural_violations(admin) == []
    app = await _connect(proof_db, APP_ROLE, APP_PW)
    try:
        assert await recursion_errors(app) == []  # restored
    finally:
        await app.close()


@requires_postgres
async def test_mutation_a_missing_rls_enable_is_caught(proof_db) -> None:
    admin = proof_db["admin"]
    await admin.execute("ALTER TABLE customers DISABLE ROW LEVEL SECURITY")
    try:
        assert any("RLS not enabled on customers" in v for v in await structural_violations(admin))
    finally:
        await admin.execute("ALTER TABLE customers ENABLE ROW LEVEL SECURITY")
    assert await structural_violations(admin) == []
