import test from "node:test";
import {
  backupMaterial,
  seal as encryptCopy,
  unseal as decryptCopy,
} from "../lib/backup.ts";
test("Clé locale clonée et restauration avec la phrase originale", async () => {
  const phrase = crypto.randomUUID();
  const saved = structuredClone(await backupMaterial(phrase));
  assert.equal(saved.extractable, false);
  const snapshot = { revision: 1, companies: [] };
  const bytes = new Uint8Array(
    await (await encryptCopy(snapshot, async () => "", saved)).arrayBuffer(),
  );
  for (const key of [phrase, saved])
    assert.deepEqual(await decryptCopy(bytes, key), { ...snapshot, files: {} });
  await assert.rejects(decryptCopy(bytes, crypto.randomUUID()));
});
import assert from "node:assert/strict";
import { money } from "../lib/money.ts";
import {
  setupChecks,
  series,
  invoiceChecks,
  validDiscount,
} from "../lib/start.ts";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  apply,
  dueDate,
  filterRows,
  historyRows,
  balance,
  journal,
  totals,
  schedule,
  status,
  periodBalance,
} from "../lib/books.ts";
const date = "2025-01-01";
test("Le zéro comptable perd son signe et les soldes négatifs le gardent", () => {
  assert.equal(money(-0), "0 F CFA");
  assert.equal(money(0), "0 F CFA");
  assert.equal(money(-12500), "-12\u202f500 F CFA");
});
const issuer = {
  invoicing: "local",
  fiscalBasis: "Justificatif de test",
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
test("Remise sur la deuxième ligne, bornes et précision", () => {
  for (const discount of [
    -1, -0.01, 0, 0.01, 2.55, 10.001, 99.99, 100, 100.01, 101,
  ]) {
    const ok = [0, 0.01, 2.55, 99.99, 100].includes(discount);
    const candidate = {
      ...doc,
      lines: [...doc.lines, { ...doc.lines[0], discount }],
    };
    assert.equal(validDiscount(discount), ok);
    assert.equal(
      invoiceChecks(start[0], candidate, date).every((x) => x.done),
      ok,
    );
    const submit = () => run(start, { ...issue, doc: candidate });
    if (ok) assert.doesNotThrow(submit);
    else assert.throws(submit);
  }
});
test("Guide par dossier, siège incomplet, mode en attente et série de reprise", () => {
  const c = start[0];
  const partial = {
    ...c,
    profile: {
      ...issuer,
      address: "Dakar, Sénégal",
      invoicing: "pending",
      fiscalBasis: " ",
    },
  };
  assert.deepEqual(
    setupChecks(partial).map((x) => x.done),
    [true, false, false, false],
  );
  assert.equal(
    setupChecks(c).every((x) => x.done),
    true,
  );
  assert.equal(series(c).canOpen, true);
  assert.equal(series({ ...c, docs: [doc] }).canOpen, false);
  assert.equal(
    series({ ...c, opening: { date, firstInvoice: 47, items: [] } }).next,
    "FA-000047",
  );
  assert.equal(series(sale[0]).issued, true);
  assert.equal(series(sale[0]).next, "FA-000002");
  assert.equal(
    series({ ...c, docs: [{ ...sale[0].docs[0], purchase: true }] }).issued,
    false,
  );
});
test("Guide de saisie, champs manquants et exonération conditionnelle", () => {
  const c = start[0];
  assert.ok(invoiceChecks(c, doc, date).every((x) => x.done));
  const incomplete = {
    ...doc,
    due: "2024-01-01",
    rate: 0,
    lines: [],
    party: { ...issuer, address: "" },
  };
  assert.deepEqual(
    invoiceChecks(c, incomplete, date).map((x) => x.done),
    [false, false, false, false],
  );
  assert.equal(
    invoiceChecks(c, { ...doc, rate: 0, exemption: "référence" }, date).every(
      (x) => x.done,
    ),
    true,
  );
  assert.equal(
    invoiceChecks(
      { ...c, profile: { ...issuer, regime: "CGU" } },
      { ...doc, rate: 0 },
      date,
    ).length,
    3,
  );
});
test("Délais et catalogue par dossier, y compris lors des conversions", () => {
  const settings = {
    days: 30,
    validity: 12,
    services: [{ label: "Consultation", price: 5000, primary: true }],
  };
  const setup = { type: "defaults", settings };
  const s = run([...sale, ...start], setup);
  assert.equal(s[1].defaults, undefined);
  assert.deepEqual(s[0].docs, sale[0].docs);
  assert.equal(dueDate("2024-02-28", 1), "2024-02-29");
  assert.equal(dueDate("2026-12-29", 5), "2027-01-03");
  assert.equal(dueDate(date), date);
  for (const kind of ["Devis", "Pro forma"]) {
    const offers = run(run(start, setup), {
      type: "offer",
      kind,
      doc: { ...doc, due: dueDate(date, 12) },
    });
    const converted = run(offers, {
      type: "convert",
      id: doc.id,
      newId: "converted",
    });
    assert.equal(converted[0].docs[0].due, "2025-01-31");
    assert.equal(converted[0].offers[0].doc.due, "2025-01-13");
    assert.equal(
      historyRows(converted[0], date).find((r) => r.kind === kind).doc.id,
      "converted",
    );
  }
  for (const bad of [
    { days: 366 },
    { validity: -1 },
    {
      services: [
        ...settings.services,
        { label: "consultation", price: 100, primary: false },
      ],
    },
    {
      services: [
        ...settings.services,
        { label: "Autre", price: 1, primary: true },
      ],
    },
  ])
    assert.throws(() =>
      run(start, { ...setup, settings: { ...settings, ...bad } }),
    );
});
test("Historique des paiements et avoirs, recherche et dates inclusives", () => {
  const d = {
    ...sale[0].docs[0],
    party: { ...issuer, name: "École de Dakar" },
    payments: [
      { date, account: "521", value: 600 },
      {
        date: "2025-01-02",
        account: "521",
        value: 40,
        reversal: { date: "2025-01-03", reason: "Erreur" },
      },
    ],
    credits: [
      {
        date: "2025-01-04",
        number: "AV-000001",
        reason: "Rabais",
        ht: 100,
        tax: 18,
        source: "",
      },
    ],
  };
  const rows = historyRows({ ...sale[0], docs: [d] }, "2025-01-05");
  assert.equal(rows.length, 5);
  assert.equal(rows[0].value, 118);
  assert.equal(
    filterRows(rows, "ecole", "Avoir", "2025-01-04", "2025-01-04").length,
    1,
  );
  assert.equal(filterRows(rows, "Dakar", "Avoir", "", "2025-01-03").length, 0);
  assert.equal(filterRows(rows, "RE-FA-000001-01", "", "", "")[0].value, 600);
  assert.equal(
    filterRows(rows, "", "Encaissement", "2025-01-02", "")[0].item,
    undefined,
  );
  assert.equal(
    filterRows(rows, "FA-000001", "Facture client", "", "")[0].doc.id,
    doc.id,
  );
});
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
test("Cycle de vente, statut à échéance et correction du règlement", () => {
  const draft = run(start, { ...issue, issue: false });
  assert.deepEqual(run(draft, { type: "discard", id: "1" }), start);
  assert.throws(() => run(sale, { type: "discard", id: "1" }));
  assert.throws(() => run(sale, { type: "removeEmpty" }));
  assert.deepEqual(run(start, { type: "removeEmpty" }), []);
  const pay = { type: "pay", id: "1", account: "521", date, value: 500 };
  const partial = run(sale, pay);
  assert.equal(status(draft[0].docs[0], date), "Brouillon");
  assert.equal(status(sale[0].docs[0], date), "En attente");
  assert.equal(status(partial[0].docs[0], date), "Partielle");
  assert.equal(status(partial[0].docs[0], "2025-01-02"), "En retard");
  assert.throws(() => run(partial, pay));
  const duplicate = run(partial, { ...pay, confirmRepeat: true });
  const undo = { type: "reversePayment", id: "1", index: 1, reason: "Doublon" };
  const fix = run(duplicate, undo);
  assert.throws(() => run(fix, undo));
  assert.equal(totals(fix[0].docs[0]).left, 1093);
  const full = run(fix, { ...pay, value: 1093 });
  assert.equal(status(full[0].docs[0], date), "Payée");
  assert.equal(balance(journal(full[0])).find((x) => x.code === "411").net, 0);
});
test("Correction manuelle et protection des dotations", () => {
  const entry = {
    type: "entry",
    entry: { debit: "571", credit: "521", value: 8500, date, label: "Retrait" },
  };
  const correction = { type: "reverseEntry", index: 0, reason: "Erreur" };
  const corrected = run(run(start, entry), correction);
  assert.ok(balance(journal(corrected[0])).every((x) => x.net === 0));
  assert.throws(() => run(corrected, correction));
  const item = {
    type: "asset",
    asset: {
      value: 50000,
      account: "244",
      date: "2023-01-01",
      name: "Matériel",
      years: 3,
      residual: 0,
      posted: [],
    },
  };
  const updated = run(run(start, item), {
    ...item,
    index: 0,
    asset: { ...item.asset, years: 4 },
  });
  assert.equal(updated[0].assets[0].years, 4);
  assert.deepEqual(run(updated, { type: "removeAsset", index: 0 }), start);
  const locked = run(updated, { type: "post", year: 2023, index: 0 });
  assert.throws(() => run(locked, { type: "removeAsset", index: 0 }));
  assert.throws(() => run(locked, { ...item, index: 0 }));
});
test("Référence fournisseur normalisée et identité figée", () => {
  const buy = {
    ...issue,
    doc: { ...doc, account: "601", purchase: true, supplierRef: " A-02 " },
  };
  const state = run(start, buy);
  assert.throws(() =>
    run(state, { ...buy, doc: { ...buy.doc, id: "2", supplierRef: "a-02" } }),
  );
  const changed = run(state, {
    type: "edit",
    profile: { ...issuer, name: "Autre", sojif: true },
  });
  assert.equal(changed[0].docs[0].issuer.name, issuer.name);
  assert.equal(changed[0].docs[0].issuer.sojif, undefined);
});
test("Article 20 • Annulation négative sans gonfler les flux, historique intact", () => {
  const cancelled = run(sale, {
    type: "void",
    id: "1",
    date,
    reason: "Erreur",
  });
  const rows = journal(cancelled[0]);
  assert.deepEqual(
    rows.slice(-2).map((r) => [r.debit, r.credit, r.value]),
    [
      ["411", "706", -1350],
      ["411", "4432", -243],
    ],
  );
  assert.ok(balance(rows).every((r) => r.credit === 0 && r.debit === 0));
  const old = structuredClone(cancelled[0]);
  delete old.docs[0].negativeVoid;
  assert.equal(journal(old).at(-1).debit, "4432");
  assert.throws(
    () =>
      apply(
        sale,
        0,
        { type: "void", id: "1", date: "2026-01-01", reason: "Erreur" },
        "2026-01-01",
      ),
    /antérieur/,
  );
  const pay = run(sale, {
    type: "pay",
    date,
    id: "1",
    value: 200,
    account: "552",
  });
  const undo = run(pay, {
    type: "reversePayment",
    id: "1",
    index: 0,
    reason: "Erreur",
  });
  const last = journal(undo[0]).at(-1);
  assert.deepEqual([last.debit, last.credit, last.value], ["552", "411", -200]);
});
test("Article 19 • Soldes initiaux, mouvements et soldes finaux", () => {
  const next = "2025-02-05";
  const paid = apply(
    sale,
    0,
    { type: "pay", date: next, id: "1", value: 1000, account: "5711" },
    next,
  );
  const b = periodBalance(journal(paid[0]), "2025-02-01", "2025-02-28");
  assert.deepEqual(
    b.find((r) => r.code === "411"),
    { code: "411", initial: 1593, debit: 0, credit: 1000, closing: 593 },
  );
  assert.equal(b.find((r) => r.code === "706").closing, -1350);
  assert.equal(
    b.reduce((s, r) => s + r.closing, 0),
    0,
  );
});
test("Article 22 • Verrouillage et report de la date de valeur", () => {
  const next = "2025-03-15",
    close = { type: "closeMonth", through: "2025-01-31" };
  const exec = (data, action) => apply(data, 0, action, next);
  const locked = exec(sale, close);
  assert.throws(() => exec(locked, close));
  assert.throws(() => exec(locked, { ...close, through: "2025-03-31" }));
  assert.throws(() => exec(locked, { ...issue, doc: { ...doc, id: "late" } }));
  const late = exec(locked, {
    type: "pay",
    id: "1",
    date: "2025-01-20",
    account: "521",
    value: 500,
  });
  const ledger = journal(late[0]);
  assert.deepEqual(
    ledger.filter((r) => r.date <= close.through),
    journal(sale[0]),
  );
  assert.equal(ledger.at(-1).date, "2025-02-01");
  assert.equal(ledger.at(-1).originalDate, "2025-01-20");
  const second = exec(late, { ...close, through: "2025-02-28" });
  assert.deepEqual(journal(second[0]), ledger);
});
test("TVA • Les conditions de paiement ne justifient pas une exonération", () => {
  const exempt = {
    ...issue,
    doc: { ...doc, rate: 0, note: "Paiement à réception" },
  };
  assert.throws(() => run(start, exempt), /référence/);
  assert.equal(
    totals(
      run(start, {
        ...exempt,
        doc: { ...exempt.doc, exemption: "Référence de test" },
      })[0].docs[0],
    ).tax,
    0,
  );
});
import { annual, vatMonth, adjustments, company } from "../lib/books.ts";
test("Reprise, avance, retenue et clôture de douze mois", () => {
  let s = start;
  const doIt = (a) => (s = apply(s, 0, a, "2026-01-02"));
  doIt({
    type: "opening",
    opening: {
      date,
      firstInvoice: 42,
      items: [
        { code: "521", net: 10000 },
        { code: "101", net: -10000 },
      ],
    },
  });
  doIt({
    type: "advance",
    advance: {
      date,
      reference: "A",
      name: issuer.name,
      purchase: false,
      ht: 10000,
      tax: 1800,
      account: "521",
    },
  });
  const invoice = {
    ...doc,
    advance: "A",
    lines: [{ label: "Mission", qty: 1, price: 100000, discount: 0 }],
  };
  doIt({ ...issue, doc: invoice });
  assert.equal(s[0].docs[0].number, "FA-000042");
  assert.throws(() => doIt({ ...issue, doc: { ...invoice, id: "2" } }));
  doIt({
    type: "pay",
    id: "1",
    date,
    account: "521",
    value: 101200,
    retained: 5000,
    certificate: "R",
  });
  assert.equal(totals(s[0].docs[0]).left, 0);
  assert.equal(vatMonth(s[0], "2025-01").due, 18000);
  assert.equal(vatMonth(s[0], "2025-01").withheld, 5000);
  doIt({
    type: "receipt",
    stamp: { date, reference: "FA-000042", receipt: "DEP" },
  });
  for (let m = 1; m <= 12; m++) {
    const op = {
      type: "closeMonth",
      through: new Date(Date.UTC(2025, m, 0)).toISOString().slice(0, 10),
    };
    if (m === 12) {
      assert.throws(() => doIt(op));
      doIt({
        type: "inventory",
        info: { year: 2025, inventory: "Rapproché", notes: "Néant" },
      });
    }
    doIt(op);
  }
  const fiscal = {
    type: "fiscal",
    info: {
      month: "2025-01",
      prior: 1000,
      excluded: 0,
      adjustment: 0,
      basis: "Crédit",
      receipt: "R1",
    },
  };
  doIt(fiscal);
  assert.throws(() => doIt(fiscal));
  assert.equal(vatMonth(s[0], "2025-01").due, 17000);
  const restored = company.parse(JSON.parse(JSON.stringify(s[0])));
  assert.deepEqual(journal(restored), journal(s[0]));
  const n = annual(restored, 2025),
    p = annual(restored, 2026);
  assert.equal(n.cash, 123000);
  assert.equal(n.result, 100000);
  assert.equal(n.assets, n.liabilities);
  assert.equal(p.opening, n.cash);
  assert.equal(p.result, 0);
  assert.equal(p.assets, p.liabilities);
  assert.equal(p.accounts.find((x) => x.code === "131").net, -100000);
});
test("Avoirs partiel et total, remboursement et contrôle du solde", () => {
  const credit = {
    type: "credit",
    date,
    id: "1",
    ht: 500,
    source: "",
    reason: "Retour",
  };
  let s = run(sale, {
    type: "pay",
    date,
    id: "1",
    account: "521",
    value: 1593,
  });
  s = run(s, credit);
  assert.equal(status(s[0].docs[0], date), "À rembourser");
  assert.equal(totals(s[0].docs[0]).left, -590);
  assert.throws(() => run(s, { ...credit, ht: 851 }));
  s = run(s, { ...credit, ht: 850 });
  const op = {
    type: "refund",
    id: "1",
    refund: { date, reference: "RET", account: "521", value: 1593 },
  };
  s = run(s, op);
  assert.throws(() => run(s, op));
  assert.equal(status(s[0].docs[0], date), "Avoir total");
  assert.equal(adjustments(s[0].docs[0]).cash, 0);
  assert.ok(balance(journal(s[0])).every((x) => !x.net));
});
test("Achat avec retenue et avoir fournisseur identifié", () => {
  let s = run(start, {
    ...issue,
    doc: { ...doc, purchase: true, account: "622", supplierRef: "P" },
  });
  s = run(s, {
    type: "pay",
    date,
    id: "1",
    account: "521",
    retained: 50,
    certificate: "R",
    value: 1000,
  });
  assert.equal(vatMonth(s[0], "2025-01").payable, 50);
  const cr = {
    type: "credit",
    date,
    id: "1",
    ht: 100,
    source: "",
    reason: "Retour",
  };
  assert.throws(() => run(s, cr));
  s = run(s, { ...cr, source: "AV1" });
  assert.equal(totals(s[0].docs[0]).left, 425);
});
test("Immobilisation, perte de valeur et sortie", () => {
  let s = run(start, {
    type: "asset",
    asset: {
      name: "Bureau",
      date,
      value: 100000,
      residual: 0,
      account: "244",
      years: 5,
      posted: [],
    },
  });
  const event = (kind, items) =>
    (s = run(s, {
      type: "assetEvent",
      index: 0,
      event: { date, label: kind, kind, items },
    }));
  event("acquisition", [{ debit: "244", credit: "481", value: 100000 }]);
  event("depreciation", [{ debit: "6914", credit: "2944", value: 10000 }]);
  event("cession", [
    { debit: "2944", credit: "244", value: 10000 },
    { debit: "812", credit: "244", value: 90000 },
    { debit: "485", credit: "822", value: 75000 },
  ]);
  assert.equal(annual(s[0], 2025).result, -25000);
  assert.throws(() =>
    apply(s, 0, { type: "post", year: 2025, index: 0 }, "2026-01-01"),
  );
});
import { createHash } from "node:crypto";
import ts from "typescript";
import { z } from "zod";
import { action } from "../lib/books.ts";
test("Archivage privé isolé, contrôle du contenu et relecture", async () => {
  let handler,
    state = { revision: 1, companies: start },
    blob;
  const files = {
    upload: async (path, bytes) => {
      blob = new Blob([bytes]);
      return { error: null };
    },
    download: async () => ({ data: blob }),
  };
  const db = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "owner", email_confirmed_at: date } },
      }),
    },
    storage: {
      from: () => files,
      getBucket: async () => ({ data: { public: false } }),
    },
    from(table) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        order() {
          return this;
        },
        limit() {
          return this;
        },
        maybeSingle: async () => ({
          data: table === "oma_access" ? {} : state,
        }),
        insert: async (next) => {
          state = next;
          return { error: null };
        },
      };
    },
  };
  const source = readFileSync(
    "supabase/functions/oma-books/index.ts",
    "utf8",
  ).replace(/^import .*$/gm, "");
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("Deno", "createClient", "action", "apply", "z", js)(
    {
      serve(fn) {
        handler = fn;
      },
      env: { get: (k) => (k === "SUPABASE_SECRET_KEYS" ? "{}" : "test") },
    },
    () => db,
    action,
    apply,
    z,
  );
  const call = (body) =>
    handler(
      new Request("https://example.invalid", {
        method: "POST",
        headers: { authorization: "Bearer offline" },
        body: JSON.stringify(body),
      }),
    );
  const original = db.auth.getUser;
  db.auth.getUser = async () => ({
    data: {
      user: {
        id: "owner",
        email_confirmed_at: date,
        factors: [{ status: "verified" }],
      },
    },
  });
  for (const [aal, sub, status] of [
    ["aal1", "owner", 403],
    ["aal2", "other", 403],
    ["aal2", "owner", 200],
  ]) {
    db.auth.getClaims = async () => ({ data: { claims: { aal, sub } } });
    assert.equal((await call({ read: true })).status, status);
  }
  db.auth.getUser = original;
  const hash = createHash("sha256").update("abc").digest("hex");
  const payload = {
    revision: 1,
    index: 0,
    action: {
      type: "evidence",
      item: { date, file: "preuve.pdf", reference: "R", hash, size: 3 },
      content: btoa("bad"),
    },
  };
  assert.equal((await call(payload)).status, 400);
  assert.equal((await call({ download: hash })).status, 404);
  payload.action.content = btoa("abc");
  assert.equal((await call(payload)).status, 200);
  assert.equal((await call(payload)).status, 409);
  assert.equal(
    (await (await call({ download: hash })).json()).content,
    btoa("abc"),
  );
  assert.equal(JSON.stringify(state).includes(btoa("abc")), false);
});

test("Export PDF A4 court et multipage sans fenêtre d’impression", async () => {
  const src = readFileSync("app/invoice-pdf.ts", "utf8");
  const pdfExports = {};
  const { createRequire } = await import("node:module");
  const local = createRequire(import.meta.url);
  const books = await import("../lib/books.ts");
  new Function(
    "exports",
    "require",
    ts.transpileModule(src, {
      compilerOptions: {
        esModuleInterop: true,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )(pdfExports, (k) => (k === "@/lib/books" ? books : local(k)));
  const logo = readFileSync("public/sojif-mark.svg", "utf8");
  const linked = {
    ...sale[0].docs[0],
    payments: [{ date, account: "521", value: 300 }],
    credits: [
      {
        date,
        number: "AV-001",
        ht: 100,
        tax: 18,
        reason: "Remise",
        source: "",
      },
    ],
  };
  for (const item of [{ credit: "AV-001" }, { payment: 0 }]) {
    const data = await pdfExports.invoicePdf(linked, logo, item).getBuffer();
    assert.ok(Buffer.from(data).toString("latin1").startsWith("%PDF-"));
  }
  assert.throws(() =>
    pdfExports.invoicePdf(linked, logo, { credit: "absent" }),
  );
  assert.throws(() =>
    pdfExports.invoicePdf(
      {
        ...linked,
        payments: [
          { ...linked.payments[0], reversal: { date, reason: "Erreur" } },
        ],
      },
      logo,
      { payment: 0 },
    ),
  );
  for (const n of [2, 70]) {
    const d = {
      ...sale[0].docs[0],
      issuer: { ...issuer, sojif: true },
      lines: Array.from({ length: n }, () => doc.lines[0]),
    };
    const buf = Buffer.from(
      await pdfExports.invoicePdf(d, logo).getBuffer(),
    ).toString("latin1");
    assert.ok(buf.startsWith("%PDF-"));
    const pages = buf.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
    assert.ok(n === 2 ? pages === 1 : pages > 1);
  }
});

import { seal } from "../lib/backup.ts";
import { recover } from "../restore.mjs";
test("Reprise sur une base vierge avec pièce jointe et contrôle d’intégrité", async () => {
  const bytes = Buffer.from("justificatif de test"),
    hash = createHash("sha256").update(bytes).digest("hex");
  const paid = run(sale, {
    type: "pay",
    date,
    id: "1",
    account: "521",
    value: 1593,
  });
  const credited = run(paid, {
    type: "credit",
    date,
    id: "1",
    ht: 500,
    source: "",
    reason: "Retour",
  });
  const two = run(credited, {
    type: "create",
    profile: { ...issuer, ninea: "Z" },
  });
  const data = run(two, {
    type: "evidence",
    content: bytes.toString("base64"),
    item: {
      hash,
      date,
      size: bytes.length,
      file: "test.pdf",
      reference: "FA-000001",
    },
  });
  const secret = crypto.randomUUID();
  const snapshot = { companies: data, revision: 3 };
  const archive = new Uint8Array(
    await (
      await seal(snapshot, async () => bytes.toString("base64"), secret)
    ).arrayBuffer(),
  );
  let db = new PGlite();
  const owner = crypto.randomUUID();
  try {
    await db.exec(
      "create schema auth; create table auth.users(id uuid primary key); create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon,authenticated,service_role;create table objects(hash text primary key,content bytea)",
    );
    await db.exec(readFileSync("schema.sql", "utf8"));
    await db.query("insert into auth.users values($1)", [owner]);
    await db.query("insert into oma_access(user_id) values($1)", [owner]);
    const target = {
      async requireEmpty() {
        if ((await db.query("select 1 from oma_books")).rows.length)
          throw Error("Non vide");
      },
      async put(k, v) {
        await db.query("insert into objects values($1,$2)", [k, v]);
      },
      async get(k) {
        return (
          await db.query("select content from objects where hash=$1", [k])
        ).rows[0].content;
      },
      async insert(companies) {
        await db.query(
          "insert into oma_books(owner_id,revision,companies,operation) values($1,1,$2,'restore')",
          [owner, JSON.stringify(companies)],
        );
      },
      async read() {
        return (await db.query("select companies from oma_books")).rows[0]
          .companies;
      },
    };
    await assert.rejects(recover(archive, crypto.randomUUID(), target));
    const damaged = archive.slice();
    damaged[40] ^= 1;
    await assert.rejects(recover(damaged, secret, target));
    await assert.rejects(seal(snapshot, async () => "YQ==", secret));
    assert.deepEqual(await recover(archive, secret, target), {
      dossiers: 2,
      fichiers: 1,
    });
    const dump = await db.dumpDataDir();
    await db.close();
    db = new PGlite({ loadDataDir: dump });
    const restored = await target.read();
    assert.deepEqual(restored, data);
    assert.deepEqual(statements(restored[0], 2025), statements(data[0], 2025));
    assert.equal(
      run(restored, { ...issue, doc: { ...doc, id: "2" } })[0].docs.at(-1)
        .number,
      "FA-000002",
    );
    assert.deepEqual(journal((await target.read())[0]), journal(data[0]));
    assert.deepEqual(Buffer.from(await target.get(hash)), bytes);
    await assert.rejects(recover(archive, secret, target), /Non vide/);
  } finally {
    await db.close();
  }
});
import { exposed } from "../lib/password.ts";
test("Vérification des fuites par préfixe et rejet des réponses invalides", async () => {
  const p = crypto.randomUUID(),
    h = createHash("sha1").update(p).digest("hex").toUpperCase();
  for (const count of [0, 3]) {
    assert.equal(
      await exposed(p, async (url, opts) => {
        assert.equal(
          url,
          "https://api.pwnedpasswords.com/range/" + h.slice(0, 5),
        );
        assert.equal(opts.credentials, "omit");
        assert.equal(opts.headers["Add-Padding"], "true");
        return new Response(h.slice(5) + ":" + count);
      }),
      count > 0,
    );
  }
  await assert.rejects(exposed(p, async () => new Response("<html>")));
});
test("Ventes en attente de vérification, brouillons conservés et identité exacte", () => {
  for (const fields of [
    { invoicing: "pending" },
    { fiscalBasis: "" },
    { address: "Dakar, Sénégal" },
  ]) {
    const s = run([], { type: "create", profile: { ...issuer, ...fields } });
    assert.throws(() => run(s, issue));
    assert.equal(run(s, { ...issue, issue: false })[0].docs[0].number, "");
  }
});

import { diff } from "../lib/audit.ts";
test("Contrôles avant émission, modification et historique", () => {
  for (const bad of [
    { price: 0 },
    { qty: 0.0001 },
    { discount: 1.111 },
    { price: 0.1 },
  ]) {
    const invalid = {
      ...doc,
      lines: [...doc.lines, { ...doc.lines[0], ...bad }],
    };
    assert.ok(invoiceChecks(start[0], invalid, date).some((x) => !x.done));
    assert.throws(() => run(start, { ...issue, doc: invalid }));
  }
  const changed = run(sale, {
    type: "edit",
    profile: { ...issuer, regime: "CGU" },
  });
  assert.equal(changed[0].profile.invoicing, "pending");
  assert.equal(changed[0].docs[0].issuer.regime, "TVA");
  assert.throws(
    () => run(changed, { ...issue, doc: { ...doc, id: "new" } }),
    /Régime/,
  );
  assert.ok(diff(sale, changed).rows.some((x) => x.includes("TVA → CGU")));
  assert.deepEqual(diff(sale, structuredClone(sale)).rows, []);
  assert.ok(diff([], Array(210).fill({ name: "x" })).truncated);
});
test("Récépissés externes et avoirs", () => {
  const invoice = run(
    run(start, { type: "edit", profile: { ...issuer, invoicing: "external" } }),
    issue,
  );
  const reference = invoice[0].docs[0].number;
  assert.deepEqual(missingReceipts(invoice[0], "2025-01"), [reference]);
  const received = run(invoice, {
    type: "receipt",
    stamp: { date, reference, receipt: " DEP " },
  });
  assert.throws(
    () => run(received, { type: "void", id: "1", date, reason: "Retour" }),
    /avoir/,
  );
  const corrected = run(received, {
    type: "credit",
    date,
    id: "1",
    ht: 500,
    source: "",
    reason: "Retour",
  });
  assert.equal(missingReceipts(corrected[0]).length, 1);
  assert.throws(() =>
    run(corrected, {
      type: "receipt",
      stamp: {
        date,
        reference: missingReceipts(corrected[0])[0],
        receipt: "dep",
      },
    }),
  );
  for (const c of [invoice, received, corrected]) {
    const f = statements(c[0], 2025);
    for (const k of ["resultGap", "cashLedgerGap", "delta", "assetGap"])
      assert.equal(f[k], 0, k);
  }
});
import { missingReceipts, statements, cashRows, plan } from "../lib/books.ts";
test("Répertoires indépendants, modification et suppression sans changer la facture", () => {
  const item = {
    id: "a",
    name: "Test",
    address: "rue",
    purchase: false,
    email: "client@example.invalid",
    phone: "",
    ninea: "X",
  };
  let s = run(sale, { type: "contact", item });
  assert.throws(() => run(s, { type: "contact", item: { ...item, id: "b" } }));
  s = run(s, { type: "contact", item: { ...item, id: "b", purchase: true } });
  s = run(s, { type: "contact", item: { ...item, name: "Client suivant" } });
  assert.equal(s[0].contacts.length, 2);
  s = run(s, { type: "deleteContact", id: "a" });
  assert.equal(s[0].contacts.length, 1);
  assert.deepEqual(s[0].docs, sale[0].docs);
});
test("Pro forma et devis sans comptabilisation, conversion unique puis validation", () => {
  for (const kind of ["Devis", "Pro forma"]) {
    let s = run(start, { type: "offer", kind, doc });
    assert.equal(
      s[0].offers[0].doc.number,
      kind === "Devis" ? "DV-000001" : "PF-000001",
    );
    assert.equal(journal(s[0]).length, 0);
    assert.throws(() => run(s, { type: "removeEmpty" }));
    const convert = { type: "convert", id: doc.id, newId: "invoice" };
    assert.throws(() =>
      run(run(s, { type: "cancelOffer", id: doc.id }), convert),
    );
    s = run(s, convert);
    assert.throws(() => run(s, convert));
    assert.equal(journal(s[0]).length, 0);
    s = run(run(s, { type: "discard", id: "invoice" }), convert);
    s = run(s, { ...issue, doc: s[0].docs[0] });
    assert.equal(s[0].docs[0].number, "FA-000001");
    assert.deepEqual(balance(journal(s[0])), balance(journal(sale[0])));
  }
});
test("Relance seulement à échéance dépassée et solde positif", () => {
  const a = {
    type: "reminder",
    item: { id: "1", date: "2025-01-02", note: "Appel" },
  };
  assert.throws(() => run(sale, a));
  const s = apply(sale, 0, a, "2025-01-02");
  assert.equal(s[0].reminders.length, 1);
  assert.deepEqual(journal(s[0]), journal(sale[0]));
  const paid = run(s, {
    type: "pay",
    id: "1",
    date,
    account: "521",
    value: 1593,
  });
  assert.throws(() => apply(paid, 0, a, "2025-01-02"));
});
test("Banque, caisse, rapprochement partiel, doublons et dépointage", () => {
  let s = run(sale, {
    type: "pay",
    id: "1",
    date,
    account: "521",
    value: 1593,
  });
  s = run(s, {
    type: "entry",
    entry: { date, label: "Retrait", debit: "5711", credit: "521", value: 500 },
  });
  const initial = cashRows(s[0], "521");
  const line = {
    date,
    value: 1593,
    label: "Versement",
    match: initial.find((x) => x.value === 1593).id,
  };
  const item = {
    id: "A",
    account: "521",
    from: date,
    to: date,
    opening: 0,
    closing: 1593,
    lines: [line],
  };
  const match = (item) => ({ type: "statement", item });
  assert.throws(() => run(s, match({ ...item, closing: 0 })));
  assert.throws(() =>
    run(s, match({ ...item, closing: 3186, lines: [line, line] })),
  );
  s = run(s, match(item));
  assert.equal(cashRows(s[0], "521").filter((x) => x.matched).length, 1);
  assert.throws(() => run(s, match(item)));
  assert.equal(cashRows(s[0], "5711")[0].value, 500);
  assert.equal(annual(s[0], 2025).cash, 1593);
  assert.equal(
    cashRows(run(s, { type: "undoStatement", id: "A" })[0], "521").some(
      (x) => x.matched,
    ),
    false,
  );
});
test("Référentiel, bilan, résultat et flux du système normal", () => {
  assert.ok(Object.keys(plan).length > 1300);
  assert.ok(plan["1011"] && plan["5711"]);
  const s = run(sale, {
    type: "pay",
    id: "1",
    date,
    account: "521",
    value: 1000,
  });
  const f = statements(s[0], 2025);
  assert.equal(f.delta, 0);
  assert.equal(f.flowGap, 0);
  assert.equal(f.cashGap, 0);
  assert.equal(f.values.BI, 593);
  assert.equal(f.values.BZ, 1593);
  assert.equal(f.values.DK, 243);
  assert.equal(f.values.XB, 1350);
  assert.equal(f.values.XI, 1350);
  assert.equal(f.values.ZH, 1000);
});
