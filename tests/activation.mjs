import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
test("Inscription privée contrôlée après les mises à jour de Supabase Auth", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create schema auth;create role anon;create role authenticated;create role service_role bypassrls;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);",
    );
    for (const file of ["schema.sql", "single-account.sql"])
      await db.exec(
        readFileSync(file, "utf8").replace(
          "__owner_email__",
          "owner@example.invalid",
        ),
      );
    const email = "owner@example.invalid";
    async function register(address, admin, confirmed) {
      const id = crypto.randomUUID();
      try {
        await db.exec("begin");
        await db.query("insert into auth.users(id,email) values ($1,$2)", [
          id,
          address,
        ]);
        if (admin)
          await db.query(
            "update auth.users set raw_app_meta_data=jsonb_build_object('oma_setup','owner') where id=$1",
            [id],
          );
        if (confirmed)
          await db.query(
            "update auth.users set email_confirmed_at=now() where id=$1",
            [id],
          );
        await db.exec("commit");
        return id;
      } catch (e) {
        await db.exec("rollback");
        throw e;
      }
    }
    await assert.rejects(register(email, false, true), /Private application/);
    await assert.rejects(register(email, true, false), /Private application/);
    await assert.rejects(
      register("other@example.invalid", true, true),
      /Private application/,
    );
    const id = await register(email, true, true);
    assert.deepEqual(
      (await db.query("select user_id from public.oma_access")).rows,
      [{ user_id: id }],
    );
    await assert.rejects(register(email, true, true), { code: "23505" });
  } finally {
    await db.close();
  }
});
