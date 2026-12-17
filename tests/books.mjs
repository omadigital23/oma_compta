import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { apply, balance, journal, totals, schedule } from "../lib/books.ts";
const date = "2025-01-01";
const issuer = {
  name: "Test",
  address: "Test",
  contact: "",
  rccm: "",
  ninea: "X",
  regime: "TVA",
};
const doc = {
  issuer,
  id: "1",
  date,
  due: date,
  account: "706",
  purchase: false,
  supplierRef: "",
  number: "",
  party: issuer,
  note: "",
  rate: 18,
  lines: [{ label: "Test", price: 1000, qty: 1.5, discount: 10 }],
  payments: [],
};
const run = (state, op) => apply(state, 0, op, date);
const start = run([], { type: "create", profile: issuer });
const issue = { type: "save", issue: true, doc };
const sale = run(start, issue);
test("Dossier vierge et brouillon sans écriture", () => {
  const draft = run(start, { ...issue, issue: false });
  assert.deepEqual(start[0].docs, []);
  assert.deepEqual(journal(draft[0]), []);
  assert.equal(run(draft, issue)[0].docs[0].number, "FA-000001");
});
test("Calcul, paiement partiel et blocage du trop-perçu", () => {
  const pay = { type: "pay", id: doc.id, date, value: 1000, account: "521" };
  const paid = run(sale, pay);
  assert.deepEqual(totals(paid[0].docs[0]), {
    ht: 1350,
    tax: 243,
    gross: 1593,
    paid: 1000,
    left: 593,
  });
  assert.throws(() => run(paid, pay));
  assert.throws(() => run(paid, issue));
  assert.equal(
    balance(journal(paid[0])).find((x) => x.code === "411").net,
    593,
  );
});
test("Extourne et interdiction de TVA en CGU", () => {
  const reversed = run(sale, {
    type: "void",
    id: doc.id,
    date,
    reason: "test",
  });
  assert.ok(balance(journal(reversed[0])).every((x) => x.net === 0));
  assert.throws(() =>
    run(
      run(start, { type: "edit", profile: { ...issuer, regime: "CGU" } }),
      issue,
    ),
  );
});
test("Achats et isolation entre sociétés", () => {
  const buy = run(sale, {
    ...issue,
    doc: { ...doc, id: "2", purchase: true, account: "601", supplierRef: "A" },
  });
  assert.equal(
    balance(journal(buy[0])).find((x) => x.code === "401").net,
    -1593,
  );
  assert.equal(
    run(buy, { type: "create", profile: { ...issuer, ninea: "Y" } })[1].docs
      .length,
    0,
  );
});
test("Amortissement avec valeur résiduelle et année bissextile", () => {
  const rows = schedule({
    date: "2024-02-29",
    years: 4,
    value: 123456,
    residual: 50,
  });
  assert.equal(rows.at(-1).book, 50);
  assert.equal(
    rows.reduce((s, r) => s + r.value, 0),
    123406,
  );
});
test("PostgreSQL : accès privé, historique et concurrence", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create schema auth; create table auth.users(id uuid primary key); create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon,authenticated,service_role;",
    );
    await db.exec(readFileSync("schema.sql", "utf8"));
    const id = crypto.randomUUID();
    await db.query("insert into auth.users values($1)", [id]);
    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      await assert.rejects(db.query("select * from public.oma_books"), {
        code: "42501",
      });
      await assert.rejects(db.query("select * from public.oma_access"), {
        code: "42501",
      });
      await db.exec("reset role");
    }
    await db.query("insert into public.oma_access(user_id) values($1)", [id]);
    await db.exec("set role service_role");
    assert.equal(
      (await db.query("select user_id from public.oma_access")).rows[0].user_id,
      id,
    );
    await assert.rejects(db.query("delete from public.oma_access"), {
      code: "42501",
    });
    const write = () =>
      db.query(
        "insert into public.oma_books(owner_id,revision,companies,operation) values($1,1,'[]','create')",
        [id],
      );
    await write();
    await assert.rejects(write(), { code: "23505" });
    await assert.rejects(db.query("delete from public.oma_books"), {
      code: "42501",
    });
    assert.equal(
      (await db.query("select * from public.oma_books")).rows.length,
      1,
    );
  } finally {
    await db.close();
  }
});
