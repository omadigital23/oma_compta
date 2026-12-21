import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { seal, unseal } from "../lib/backup.ts";
import { createHash } from "node:crypto";

test("Serveur hors session, permissions, rotation, intégrité, export et suppression", async () => {
  const db = new PGlite();
  const owner = crypto.randomUUID(),
    other = crypto.randomUUID();
  const q = async (op, args = {}, user = owner) =>
    (
      await db.query("select public.oma_backup($1,$2,$3) as r", [
        user,
        op,
        JSON.stringify(args),
      ])
    ).rows[0].r;
  try {
    await db.exec(
      "create schema auth;create table auth.users(id uuid primary key);create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to service_role,anon,authenticated;",
    );
    await db.exec(readFileSync("schema.sql", "utf8"));
    await db.exec(
      readFileSync("server-backups.sql", "utf8").split("-- Scheduler")[0],
    );
    await db.query("insert into auth.users values($1)", [owner]);
    await db.query("insert into oma_access(user_id) values($1)", [owner]);
    await db.exec("set role authenticated");
    await assert.rejects(q("list"), /permission denied/);
    await assert.rejects(
      db.query("select * from oma_private.copies"),
      /permission denied/,
    );
    await db.exec("reset role;set role service_role");
    await assert.rejects(q("list", {}, other), /access/);
    assert.equal((await q("run")).failure, "empty");
    const insert = (n, data) =>
      db.query("insert into oma_books values($1,$2,$3,'create')", [
        owner,
        n,
        JSON.stringify(data),
      ]);
    await insert(1, [{ docs: [] }]);
    assert.equal((await q("tick")).copies.length, 1);
    assert.equal((await q("list")).hours, 24);
    await q("settings", { hours: 0, keep: 2 });
    await insert(2, [{ docs: [], assets: [] }]);
    await q("tick");
    assert.equal((await q("list")).copies[0].revision, 1);
    await assert.rejects(q("settings", { hours: 4, keep: 0 }));
    await q("settings", { hours: 1, keep: 2 });
    await q("tick");
    assert.deepEqual(
      (await q("list")).copies.map((x) => x.revision),
      [2, 1],
    );
    await db.exec(
      "update oma_private.settings set checked=now()-interval '2 hours'",
    );
    await q("tick");
    assert.equal((await q("list")).copies.length, 2);
    const bytes = Buffer.from("test isolated"),
      hash = createHash("sha256").update(bytes).digest("hex");
    await insert(3, [{ evidence: [{ hash, size: bytes.length }] }]);
    assert.equal((await q("run")).failure, "files");
    await assert.rejects(q("file_put", { hash, data: "YQ==" }));
    await q("file_put", { hash, data: bytes.toString("base64") });
    const result = await q("run");
    assert.equal(result.failure, null);
    assert.deepEqual(
      result.copies.map((x) => x.revision),
      [3, 2],
    );
    const id = result.copies[0].id;
    await assert.rejects(q("file", { id: result.copies[1].id, hash }));
    const snapshot = await q("read", { id });
    const phrase = crypto.randomUUID();
    const blob = await seal(
      snapshot,
      async (hash) => (await q("file", { id, hash })).content,
      phrase,
    );
    assert.equal(
      (await unseal(new Uint8Array(await blob.arrayBuffer()), phrase)).files[
        hash
      ],
      bytes.toString("base64"),
    );
    await q("settings", { hours: 168, keep: 1 });
    assert.equal((await q("list")).copies.length, 1);
    assert.equal((await q("delete", { id })).copies.length, 0);
    await assert.rejects(q("read", { id }));
    assert.equal(
      (await db.query("select count(*)::int n from oma_books")).rows[0].n,
      3,
    );
  } finally {
    await db.close();
  }
});
