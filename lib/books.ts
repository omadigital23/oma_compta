import { z } from "zod";
const required = z.string().trim().min(1);
const date = z.iso.date();
const amount = z.int().min(0).max(1e12);
const account = z.string().regex(/^[1-8]\d{1,9}$/);
export const profile = z.object({
  name: required,
  address: required,
  ninea: required,
  rccm: z.string(),
  contact: z.string(),
  regime: z.enum(["TVA", "CGU", "Sans TVA"]),
});
const party = z.object({
  name: required,
  address: required,
  ninea: z.string(),
});
const line = z.object({
  label: required,
  qty: z.number().positive().max(1e6),
  price: amount,
  discount: z.number().min(0).max(100),
});
const document = z.object({
  id: required,
  number: z.string(),
  supplierRef: z.string(),
  purchase: z.boolean(),
  issuer: profile,
  party,
  date,
  due: date,
  lines: z.array(line).nonempty(),
  rate: z.number().min(0).max(100),
  note: z.string(),
  account,
  payments: z.array(z.object({ date, account, value: amount.positive() })),
  voidDate: date.optional(),
  voidReason: z.string().optional(),
});
const asset = z.object({
  name: required,
  date,
  value: amount.positive(),
  residual: amount,
  years: z.int().min(1).max(80),
  account: z.enum(["244", "245", "231"]),
  posted: z.array(z.int()),
});
const operation = z.object({
  date,
  label: required,
  debit: account,
  credit: account,
  value: amount.positive(),
});
export const company = z.object({
  profile,
  docs: z.array(document),
  assets: z.array(asset),
  entries: z.array(operation),
});

export type Company = z.infer<typeof company>;
export type Doc = z.infer<typeof document>;
export type Asset = z.infer<typeof asset>;
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export function net(l: Doc["lines"][number]) {
  // Quantités au millième, remises au centième de point.
  if (
    !Number.isSafeInteger(l.price) ||
    !Number.isSafeInteger(Math.round(l.qty * 1000))
  )
    return 0;
  const numerator =
    BigInt(Math.round(l.qty * 1000)) *
    BigInt(l.price) *
    BigInt(10000 - Math.round(l.discount * 100));
  return Number((numerator + BigInt(5000000)) / BigInt(10000000));
}
export function totals(d: Doc) {
  const ht = sum(d.lines.map(net)),
    tax = Number(
      (BigInt(ht) * BigInt(Math.round(d.rate * 100)) + 5000n) / 10000n,
    );
  const gross = ht + tax,
    paid = sum(d.payments.map((p) => p.value));
  return { ht, tax, gross, paid, left: d.voidDate ? 0 : gross - paid };
}
export function schedule(a: Asset) {
  const [year, month, day] = a.date.split("-").map(Number);
  const start = Date.UTC(year, month - 1, day);
  const end = Date.UTC(year + a.years, month - 1, day);
  let previous = 0;
  const rows = [];
  for (let y = year; Date.UTC(y, 0, 1) < end; y++) {
    const fraction = Math.min(
      1,
      (Date.UTC(y + 1, 0, 1) - start) / (end - start),
    );
    const total = Math.round((a.value - a.residual) * fraction);
    rows.push({
      year: y,
      value: total - previous,
      total,
      book: a.value - total,
    });
    previous = total;
  }
  return rows;
}
export function validate(c: Company) {
  company.parse(c);
  const numbers = new Set<string>();
  for (const d of c.docs) {
    const { gross, paid } = totals(d);
    if (
      d.lines.some(
        (l) =>
          l.qty !== Math.round(l.qty * 1000) / 1000 ||
          l.discount !== Math.round(l.discount * 100) / 100,
      ) ||
      d.rate !== Math.round(d.rate * 100) / 100
    )
      throw Error("Trop de décimales.");
    if (
      !gross ||
      gross > 1e12 ||
      paid > gross ||
      d.due < d.date ||
      d.payments.some((p) => p.date < d.date) ||
      (!d.number && d.payments.length) ||
      (d.voidDate && (paid || d.voidDate < d.date))
    )
      throw Error("Vérifiez les dates, les montants et les règlements.");
    if (d.issuer.regime !== "TVA" && d.rate)
      throw Error("TVA incompatible avec le régime.");
    if (d.number && numbers.has(d.number)) throw Error("Numéro déjà utilisé.");
    numbers.add(d.number);
  }
  for (const a of c.assets)
    if (a.residual >= a.value)
      throw Error("La valeur résiduelle doit être inférieure au coût.");
  for (const e of c.entries)
    if (e.debit === e.credit)
      throw Error("Choisissez deux comptes différents.");
}
export function journal(c: Company) {
  const rows = [...c.entries];
  for (const d of c.docs) {
    if (!d.number) continue;
    const { ht, tax } = totals(d),
      buy = d.purchase;
    const label = d.number + " · " + d.party.name;
    const pair = (debit: string, credit: string, value: number) => {
      rows.push({ date: d.date, label, debit, credit, value });
      if (d.voidDate)
        rows.push({
          date: d.voidDate,
          label: "Extourne " + label,
          debit: credit,
          credit: debit,
          value,
        });
    };
    if (buy) {
      pair(d.account, "401", ht);
      if (tax) pair(d.account === "601" ? "4452" : "4454", "401", tax);
    } else {
      pair("411", d.account, ht);
      if (tax) pair("411", d.account === "701" ? "4431" : "4432", tax);
    }
    for (const p of d.payments)
      rows.push({
        date: p.date,
        label: "Règlement " + label,
        value: p.value,
        debit: buy ? "401" : p.account,
        credit: buy ? p.account : "411",
      });
  }
  for (const a of c.assets)
    for (const r of schedule(a))
      if (a.posted.includes(r.year) && r.value)
        rows.push({
          date: r.year + "-12-31",
          label: "Dotation · " + a.name,
          debit: "6813",
          credit: "28" + a.account.slice(1),
          value: r.value,
        });
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
export function balance(rows: ReturnType<typeof journal>) {
  return [...new Set(rows.flatMap((r) => [r.debit, r.credit]))]
    .sort()
    .map((code) => {
      const debit = sum(
        rows.filter((r) => r.debit === code).map((r) => r.value),
      );
      const credit = sum(
        rows.filter((r) => r.credit === code).map((r) => r.value),
      );
      return { code, debit, credit, net: debit - credit };
    });
}
export const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create"), profile }),
  z.object({ type: z.literal("edit"), profile }),
  z.object({ type: z.literal("save"), doc: document, issue: z.boolean() }),
  z.object({
    type: z.literal("pay"),
    id: required,
    date,
    value: amount.positive(),
    account: z.enum(["521", "571", "55"]),
  }),
  z.object({ type: z.literal("void"), id: required, date, reason: required }),
  z.object({ type: z.literal("entry"), entry: operation }),
  z.object({ type: z.literal("asset"), asset }),
  z.object({ type: z.literal("post"), index: z.int(), year: z.int() }),
]);
export type Action = z.infer<typeof action>;
export function apply(
  companies: Company[],
  index: number,
  input: Action,
  today: string,
) {
  const a = action.parse(input);
  const result = structuredClone(companies);
  if (a.type === "create" || a.type === "edit") {
    if (
      result.some(
        (c, i) =>
          (a.type === "create" || i !== index) &&
          c.profile.ninea.toUpperCase() === a.profile.ninea.toUpperCase(),
      )
    )
      throw Error("Ce NINEA existe déjà.");
    if (a.type === "create")
      result.push({ profile: a.profile, docs: [], assets: [], entries: [] });
    else {
      if (
        !result[index] ||
        (result[index].docs.some((d) => d.number) &&
          a.profile.ninea !== result[index].profile.ninea)
      )
        throw Error("NINEA verrouillé après validation.");
      result[index].profile = a.profile;
    }
    return result;
  }
  const c = result[index];
  if (!c) throw Error("Dossier absent.");
  if (a.type === "save") {
    const d = a.doc;
    const old = c.docs.findIndex((x) => x.id === d.id);
    if (old >= 0 && c.docs[old].number) throw Error("Pièce déjà validée.");
    if (
      !(
        d.purchase ? ["601", "622", "624", "625", "628", "638"] : ["701", "706"]
      ).includes(d.account)
    )
      throw Error("Compte incorrect.");
    d.issuer = c.profile;
    d.payments = [];
    delete d.voidDate;
    delete d.voidReason;
    d.number = "";
    if (d.date > today || d.date < "1900-01-01")
      throw Error("Date de pièce non valable.");
    if (!d.rate && !d.purchase && c.profile.regime !== "CGU" && !d.note.trim())
      throw Error("Précisez la référence légale de l’exonération.");
    if (
      d.purchase &&
      (!d.supplierRef.trim() ||
        c.docs.some(
          (x) =>
            x.id !== d.id &&
            x.purchase &&
            x.party.name.toLowerCase() === d.party.name.toLowerCase() &&
            x.supplierRef === d.supplierRef,
        ))
    )
      throw Error("Référence fournisseur absente ou déjà enregistrée.");
    if (a.issue) {
      const issued = c.docs.filter(
        (x) => x.purchase === d.purchase && x.number,
      );
      if (!d.purchase && issued.some((x) => x.date > d.date))
        throw Error("Une facture plus récente existe déjà.");
      d.number =
        (d.purchase ? "AC-" : "FA-") +
        String(issued.length + 1).padStart(6, "0");
    }
    if (old >= 0) c.docs[old] = d;
    else c.docs.push(d);
  }
  if (a.type === "pay" || a.type === "void") {
    const d = c.docs.find((x) => x.id === a.id);
    if (!d?.number || d.voidDate || a.date > today)
      throw Error("Opération impossible.");
    if (a.type === "pay")
      d.payments.push({ date: a.date, value: a.value, account: a.account });
    else {
      d.voidDate = a.date;
      d.voidReason = a.reason;
    }
  }
  if (a.type === "entry") {
    if (a.entry.date > today) throw Error("Date future.");
    c.entries.push(a.entry);
  }
  if (
    a.type === "asset" &&
    (a.asset.date > today || a.asset.date < "1900-01-01")
  )
    throw Error("Date de mise en service incorrecte.");
  if (a.type === "asset") c.assets.push({ ...a.asset, posted: [] });
  if (a.type === "post") {
    const item = c.assets[a.index];
    if (
      !item ||
      item.posted.includes(a.year) ||
      !schedule(item).some((r) => r.year === a.year && r.value) ||
      a.year + "-12-31" > today
    )
      throw Error("Dotation indisponible.");
    item.posted.push(a.year);
  }
  validate(c);
  return result;
}
