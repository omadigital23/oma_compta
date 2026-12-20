import { z } from "zod";
const required = z.string().trim().min(1);
const date = z.iso.date();
const amount = z.int().min(0).max(1e12);
const account = z.string().regex(/^[1-8]\d{1,9}$/);
export const profile = z.object({
  invoicing: z.enum(["pending", "external", "local"]).optional(),
  fiscalBasis: z.string().trim().optional(),
  name: required,
  address: required,
  ninea: required,
  rccm: z.string(),
  contact: z.string(),
  sojif: z.boolean().optional(),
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
const correction = z.object({
  date,
  reason: required,
  negative: z.literal(true).optional(),
});
const positive = amount.positive();
const cash = z.enum(["521", "571", "55", "552", "5711"]);
const credit = z.object({
  date,
  number: required,
  reason: required,
  ht: positive,
  tax: amount,
  source: z.string(),
});
const refund = z.object({
  date,
  value: positive,
  account: cash,
  reference: required,
});
const advance = z.object({
  date,
  reference: required,
  name: required,
  purchase: z.boolean(),
  account: cash,
  ht: positive,
  tax: amount,
});
const yearInfo = z.object({
  year: z.int().min(1900).max(9999),
  inventory: required,
  details: z.record(z.string(), z.string()).optional(),
  notes: required,
});
const fiscal = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  prior: amount,
  excluded: amount,
  adjustment: z.int().min(-1e12).max(1e12),
  basis: required,
  receipt: z.string(),
});
const assetEvent = z.object({
  date,
  kind: z.enum(["acquisition", "depreciation", "cession"]),
  label: required,
  items: z
    .array(z.object({ debit: account, credit: account, value: positive }))
    .min(1),
});
const opening = z.object({
  date,
  firstInvoice: z.int().positive().max(999999999),
  items: z.array(
    z.object({
      code: z.string().regex(/^[1-5]\d{1,9}$/),
      net: z.int().min(-1e12).max(1e12),
    }),
  ),
});
const evidence = z.object({
  file: required,
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  reference: required,
  date,
  size: z.int().positive(),
});
const stamp = z.object({ reference: required, date, receipt: required });
const document = z.object({
  credits: z.array(credit).optional(),
  refunds: z.array(refund).optional(),
  advance: required.optional(),
  prepaid: amount.optional(),
  serviceDate: date.optional(),
  postedOn: date.optional(),
  exemption: z.string().optional(),
  negativeVoid: z.literal(true).optional(),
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
  payments: z.array(
    z.object({
      retained: amount.optional(),
      certificate: z.string().optional(),
      postedOn: date.optional(),
      date,
      account,
      value: amount.positive(),
      reversal: correction.optional(),
    }),
  ),
  voidDate: date.optional(),
  voidReason: z.string().optional(),
});
const asset = z.object({
  events: z.array(assetEvent).optional(),
  component: z.string().optional(),
  name: required,
  date,
  value: amount.positive(),
  residual: amount,
  years: z.int().min(1).max(80),
  account: z.enum(["244", "245", "231"]),
  posted: z.array(z.int()),
  deferred: z.record(z.string(), date).optional(),
});
const operation = z.object({
  date,
  label: required,
  debit: account,
  credit: account,
  value: amount.positive(),
});
const contact = party.extend({
  id: required,
  purchase: z.boolean(),
  email: z.union([z.literal(""), z.email()]),
  phone: z.string(),
});
const offer = z.object({
  kind: z.enum(["Devis", "Pro forma"]),
  doc: document,
  converted: z.string().optional(),
  cancelled: z.boolean().optional(),
});
const statement = z.object({
  id: required,
  account: account,
  from: date,
  to: date,
  opening: z.int(),
  closing: z.int(),
  lines: z
    .array(
      z.object({
        date,
        label: required,
        value: z.int().refine((x) => !!x),
        match: z.string(),
      }),
    )
    .min(1),
});
const reminder = z.object({ date, id: required, note: required });
const defaults = z
  .object({
    days: z.int().min(0).max(365),
    validity: z.int().min(0).max(365),
    services: z
      .array(
        z.object({
          label: required.max(160),
          price: amount,
          primary: z.boolean(),
        }),
      )
      .max(100),
  })
  .refine(
    (x) =>
      x.services.filter((s) => s.primary).length <= 1 &&
      new Set(
        x.services.map((s) =>
          s.label.trim().toLowerCase().replace(/\s+/g, " "),
        ),
      ).size === x.services.length,
  );
export const company = z.object({
  defaults: defaults.optional(),
  contacts: z.array(contact).optional(),
  offers: z.array(offer).optional(),
  reminders: z.array(reminder).optional(),
  statements: z.array(statement).optional(),
  opening: opening.optional(),
  advances: z.array(advance).optional(),
  yearInfo: z.array(yearInfo).optional(),
  fiscal: z.array(fiscal).optional(),
  evidence: z.array(evidence).optional(),
  receipts: z.array(stamp).optional(),
  accounts: z.record(account, required).optional(),

  closures: z
    .array(
      z.object({
        through: date,
        recorded: date,
        annual: z.boolean().optional(),
      }),
    )
    .optional(),
  profile,
  docs: z.array(document),
  assets: z.array(asset),
  entries: z.array(
    operation.extend({
      postedOn: date.optional(),
      reversal: correction.optional(),
    }),
  ),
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
export function adjustments(d: Doc) {
  const credits = d.credits ?? [],
    payments = d.payments.filter((p) => !p.reversal);
  const creditedHT = sum(credits.map((x) => x.ht)),
    creditedTax = sum(credits.map((x) => x.tax)),
    refunded = sum((d.refunds ?? []).map((x) => x.value)),
    retained = sum(payments.map((x) => x.retained ?? 0));
  return {
    creditedHT,
    creditedTax,
    credited: creditedHT + creditedTax,
    refunded,
    retained,
    cash: sum(payments.map((x) => x.value)) - refunded,
  };
}
export function totals(d: Doc) {
  const ht = sum(d.lines.map(net)),
    tax = Number(
      (BigInt(ht) * BigInt(Math.round(d.rate * 100)) + 5000n) / 10000n,
    );
  const gross = ht + tax,
    adj = adjustments(d),
    paid = adj.cash + adj.retained + (d.prepaid ?? 0);
  return {
    ht,
    tax,
    gross,
    paid,
    left: d.voidDate ? 0 : gross - paid - adj.credited,
  };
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
    let total = Math.round((a.value - a.residual) * fraction);
    let loss = 0;
    for (const e of a.events ?? []) {
      if (e.kind !== "depreciation" || e.date > y + "-12-31") continue;
      const day = Date.parse(e.date) + 86400000;
      loss += e.items[0].value;
      if (day < end)
        total -= Math.round(
          e.items[0].value *
            Math.min(1, (Date.UTC(y + 1, 0, 1) - day) / (end - day)),
        );
    }
    total = Math.max(previous, Math.min(total, a.value - loss));
    rows.push({
      year: y,
      value: total - previous,
      total,
      book: a.value - total - loss,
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
      paid < 0 ||
      adjustments(d).credited > gross ||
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
export type Row = z.infer<typeof operation> & {
  closing?: boolean;
  opening?: boolean;
  originalDate?: string;
};
function dates(original: string, postedOn?: string) {
  return postedOn
    ? { date: postedOn, originalDate: original }
    : { date: original };
}
export function journal(c: Company) {
  const rows: Row[] = c.entries.map((e) => ({
    ...e,
    ...dates(e.date, e.postedOn),
  }));
  if (c.opening) {
    const debits = c.opening.items
        .filter((x) => x.net > 0)
        .map((x) => ({ ...x })),
      credits = c.opening.items.filter((x) => x.net < 0).map((x) => ({ ...x }));
    let i = 0,
      j = 0;
    while (i < debits.length && j < credits.length) {
      const d = debits[i],
        k = credits[j],
        value = Math.min(d.net, -k.net);
      rows.push({
        date: c.opening.date,
        label: "Reprise initiale",
        debit: d.code,
        credit: k.code,
        value,
        opening: true,
      });
      d.net -= value;
      k.net += value;
      if (!d.net) i++;
      if (!k.net) j++;
    }
  }
  for (const a of c.advances ?? []) {
    const label = "Avance " + a.reference + " · " + a.name;
    rows.push({
      date: a.date,
      label,
      debit: a.purchase ? "4091" : a.account,
      credit: a.purchase ? a.account : "4191",
      value: a.ht,
    });
    if (a.tax)
      rows.push({
        date: a.date,
        label,
        debit: a.purchase ? "4454" : a.account,
        credit: a.purchase ? a.account : "4432",
        value: a.tax,
      });
  }
  for (const e of c.entries)
    if (e.reversal)
      rows.push({
        date: e.reversal.date,
        label: "Extourne · " + e.label + " · " + e.reversal.reason,
        debit: e.reversal.negative ? e.debit : e.credit,
        credit: e.reversal.negative ? e.credit : e.debit,
        value: e.reversal.negative ? -e.value : e.value,
      });
  for (const d of c.docs) {
    if (!d.number) continue;
    const { ht, tax } = totals(d),
      buy = d.purchase;
    const label = d.number + " · " + d.party.name;
    const corrections: Row[] = [];
    const pair = (debit: string, credit: string, value: number) => {
      rows.push({ ...dates(d.date, d.postedOn), label, debit, credit, value });
      if (d.voidDate)
        (d.negativeVoid ? corrections : rows).push({
          date: d.voidDate,
          label: "Extourne " + label + " · " + (d.voidReason ?? ""),
          debit: d.negativeVoid ? debit : credit,
          credit: d.negativeVoid ? credit : debit,
          value: d.negativeVoid ? -value : value,
        });
    };
    if (buy) {
      pair(d.account, "401", ht);
      if (tax) pair(d.account === "601" ? "4452" : "4454", "401", tax);
    } else {
      pair("411", d.account, ht);
      if (tax) pair("411", d.account === "701" ? "4431" : "4432", tax);
    }
    rows.push(...corrections);
    const vatCode = buy
      ? d.account === "601"
        ? "4452"
        : "4454"
      : d.account === "701"
        ? "4431"
        : "4432";
    const a = d.advance
      ? c.advances?.find((x) => x.reference === d.advance)
      : undefined;
    if (a) {
      const label = "Imputation " + a.reference + " · " + d.number;
      rows.push({
        label,
        ...dates(d.date, d.postedOn),
        debit: buy ? "401" : "4191",
        credit: buy ? "4091" : "411",
        value: a.ht,
      });
      if (a.tax)
        rows.push({
          label,
          ...dates(d.date, d.postedOn),
          debit: buy ? "401" : "4432",
          credit: buy ? "4454" : "411",
          value: a.tax,
        });
    }
    for (const cr of d.credits ?? []) {
      const ref = cr.number + " sur " + label + " · " + cr.reason;
      rows.push({
        date: cr.date,
        label: ref,
        debit: buy ? "401" : d.account,
        credit: buy ? d.account : "411",
        value: cr.ht,
      });
      if (cr.tax)
        rows.push({
          date: cr.date,
          label: ref,
          debit: buy ? "401" : vatCode,
          credit: buy ? vatCode : "411",
          value: cr.tax,
        });
    }
    for (const r of d.refunds ?? [])
      rows.push({
        date: r.date,
        label: "Remboursement " + r.reference + " · " + label,
        debit: buy ? r.account : "411",
        credit: buy ? "401" : r.account,
        value: r.value,
      });
    for (const p of d.payments) {
      rows.push({
        ...dates(p.date, p.postedOn),
        label: "Règlement " + label,
        value: p.value,
        debit: buy ? "401" : p.account,
        credit: buy ? p.account : "411",
      });
      if (p.retained) {
        const w = {
          ...dates(p.date, p.postedOn),
          label: "Retenue " + p.certificate + " · " + label,
          debit: buy ? "401" : "4492",
          credit: buy ? "447" : "411",
          value: p.retained,
        };
        rows.push(w);
        if (p.reversal)
          rows.push({
            ...w,
            date: p.reversal.date,
            originalDate: undefined,
            value: -w.value,
            label: "Correction " + w.label,
          });
      }
      if (p.reversal)
        rows.push({
          date: p.reversal.date,
          label: "Extourne règlement " + label + " · " + p.reversal.reason,
          value: p.reversal.negative ? -p.value : p.value,
          debit: p.reversal.negative
            ? buy
              ? "401"
              : p.account
            : buy
              ? p.account
              : "411",
          credit: p.reversal.negative
            ? buy
              ? p.account
              : "411"
            : buy
              ? "401"
              : p.account,
        });
    }
  }
  for (const a of c.assets)
    for (const r of schedule(a))
      if (a.posted.includes(r.year) && r.value)
        rows.push({
          ...dates(r.year + "-12-31", a.deferred?.[r.year]),
          label: "Dotation · " + a.name,
          debit: "6813",
          credit: "28" + a.account.slice(1),
          value: r.value,
        });
  for (const asset of c.assets)
    for (const event of asset.events ?? [])
      for (const item of event.items)
        rows.push({
          ...item,
          date: event.date,
          label: event.label + " · " + asset.name,
        });
  for (const close of c.closures ?? []) {
    if (!close.annual) continue;
    const year = close.through.slice(0, 4);
    const accounts = balance(
      rows.filter((r) => r.date.startsWith(year) && !r.closing),
    ).filter((x) => /^[678]/.test(x.code) && x.net);
    const result = sum(accounts.map((x) => -x.net)) >= 0 ? "131" : "139";
    for (const x of accounts)
      rows.push({
        date: close.through,
        closing: true,
        label: "Clôture " + year,
        debit: x.net > 0 ? result : x.code,
        credit: x.net > 0 ? x.code : result,
        value: Math.abs(x.net),
      });
  }
  return rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(!!a.closing) - Number(!!b.closing) ||
      Number(!!b.opening) - Number(!!a.opening),
  );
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
// Le solde signé est positif au débit. Inclure les comptes sans mouvement sur la période.
export function periodBalance(
  all: ReturnType<typeof journal>,
  from = "",
  to = "",
) {
  if (from && to && from > to) throw Error("Période inversée.");
  const opening = new Map(
    balance(
      all.filter((r) => r.date < from || (r.opening && r.date === from)),
    ).map((x) => [x.code, x.net]),
  );
  const movement = new Map(
    balance(
      all.filter(
        (r) =>
          r.date >= from &&
          !(r.opening && r.date === from) &&
          (!to || r.date <= to),
      ),
    ).map((x) => [x.code, x]),
  );
  return [...new Set([...opening.keys(), ...movement.keys()])]
    .sort()
    .map((code) => {
      const initial = opening.get(code) ?? 0,
        debit = movement.get(code)?.debit ?? 0,
        credit = movement.get(code)?.credit ?? 0;
      return {
        code,
        initial,
        debit,
        credit,
        closing: initial + debit - credit,
      };
    });
}
function checkCorrection(original: string, when: string, today: string) {
  if (
    original.slice(0, 4) !== today.slice(0, 4) ||
    when.slice(0, 4) !== today.slice(0, 4)
  )
    throw Error(
      "Exercice antérieur. Analysez l’erreur et les notes annexes avant tout ajustement.",
    );
}
export function cashRows(c: Company, account: string) {
  const used = new Set(
    (c.statements ?? [])
      .filter((x) => x.account === account)
      .flatMap((x) => x.lines.map((l) => l.match)),
  );
  const seq = new Map<string, number>();
  return journal(c)
    .filter((r) => [r.debit, r.credit].includes(account))
    .map((r) => {
      const base = JSON.stringify([
          r.date,
          r.label,
          r.debit,
          r.credit,
          r.value,
        ]),
        n = seq.get(base) ?? 0;
      seq.set(base, n + 1);
      const id = base + "#" + n;
      return {
        id,
        date: r.date,
        label: r.label,
        value: r.debit === account ? r.value : -r.value,
        matched: !!r.opening || used.has(id),
      };
    });
}
export const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("defaults"), settings: defaults }),
  z.object({ type: z.literal("contact"), item: contact }),
  z.object({ type: z.literal("deleteContact"), id: required }),
  z.object({
    type: z.literal("offer"),
    doc: document,
    kind: z.enum(["Devis", "Pro forma"]),
  }),
  z.object({ type: z.literal("cancelOffer"), id: required }),
  z.object({ type: z.literal("convert"), id: required, newId: required }),
  z.object({ type: z.literal("reminder"), item: reminder }),
  z.object({ type: z.literal("statement"), item: statement }),
  z.object({ type: z.literal("undoStatement"), id: required }),
  z.object({ type: z.literal("opening"), opening }),
  z.object({ type: z.literal("advance"), advance }),
  z.object({ type: z.literal("inventory"), info: yearInfo }),
  z.object({ type: z.literal("fiscal"), info: fiscal }),
  z.object({ type: z.literal("receipt"), stamp }),
  z.object({
    type: z.literal("evidence"),
    content: z.string().min(1).max(2666668),
    item: evidence,
  }),
  z.object({ type: z.literal("account"), code: account, name: required }),
  z.object({
    type: z.literal("credit"),
    id: required,
    ht: positive,
    date,
    reason: required,
    source: z.string(),
  }),
  z.object({ type: z.literal("refund"), id: required, refund }),
  z.object({
    type: z.literal("assetEvent"),
    index: z.int().nonnegative(),
    event: assetEvent,
  }),

  z.object({ type: z.literal("closeMonth"), through: date }),
  z.object({ type: z.literal("discard"), id: required }),
  z.object({ type: z.literal("removeEmpty") }),
  z.object({
    type: z.literal("reversePayment"),
    id: required,
    index: z.int().nonnegative(),
    reason: required,
  }),
  z.object({
    type: z.literal("reverseEntry"),
    index: z.int().nonnegative(),
    reason: required,
  }),
  z.object({ type: z.literal("removeAsset"), index: z.int().nonnegative() }),
  z.object({ type: z.literal("create"), profile }),
  z.object({ type: z.literal("edit"), profile }),
  z.object({ type: z.literal("save"), doc: document, issue: z.boolean() }),
  z.object({
    type: z.literal("pay"),
    retained: amount.optional(),
    certificate: z.string().optional(),
    confirmRepeat: z.boolean().optional(),
    id: required,
    date,
    value: amount.positive(),
    account: z.enum(["521", "571", "55", "552", "5711"]),
  }),
  z.object({ type: z.literal("void"), id: required, date, reason: required }),
  z.object({ type: z.literal("entry"), entry: operation }),
  z.object({
    type: z.literal("asset"),
    index: z.int().nonnegative().optional(),
    asset,
  }),
  z.object({ type: z.literal("post"), index: z.int(), year: z.int() }),
]);
export type Action = z.infer<typeof action>;
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function dueDate(day: string, days = 0) {
  if (!day || !days) return day;
  return new Date(Date.parse(day + "T00:00:00Z") + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function nextDay(day: string) {
  return new Date(Date.parse(day + "T00:00:00Z") + 86400000)
    .toISOString()
    .slice(0, 10);
}
// Nomenclature SYSCOHADA révisée, codes et intitulés réglementaires. Source et portée dans README.md.
export const plan: Record<string, string> = {
  "101": "Capital social",
  "103": "Capital personnel",
  "121": "REPORT A NOUVEAU CREDITEUR",
  "129": "REPORT A NOUVEAU DEBITEUR",
  "131": "RESULTAT NET : BENEFICE",
  "139": "RESULTAT NET : PERTE",
  "162": "EMPRUNTS ET DETTES AUPRES DES ETABLISSEMENTS DE CREDIT",
  "231":
    "BÂTIMENTS INDUSTRIELS, AGRICOLES, ADMINISTRATIFS ET COMMERCIAUX SUR SOL PROPRE",
  "244": "MATERIEL ET MOBILIER",
  "245": "MATERIEL DE TRANSPORT",
  "2831":
    "Amortissements des bâtiments industriels, agricoles, administratifs et commerciaux sur sol propre",
  "2844": "Amortissements du matériel et mobilier",
  "2845": "Amortissements du matériel de transport",
  "31": "Marchandises",
  "401": "FOURNISSEURS, DETTES EN COMPTE",
  "4091": "Fournisseurs, avances et acomptes versés",
  "411": "CLIENTS",
  "4191": "Clients, avances et acomptes reçus",
  "422": "PERSONNEL, REMUNERATIONS DUES",
  "431": "SECURITE SOCIALE",
  "441": "ETAT, IMPÔT SUR LES BENEFICES",
  "4431": "T.V.A. facturée sur ventes",
  "4432": "T.V.A. facturée sur prestations de services",
  "4441": "Etat, T.V.A. due",
  "4449": "Etat, crédit de T.V.A. à reporter",
  "4451": "T.V.A. récupérable sur immobilisations",
  "4452": "T.V.A. récupérable sur achats",
  "4454": "T.V.A. récupérable sur services extérieurs et autres charges",
  "447": "ETAT, IMPÔTS RETENUS A LA SOURCE",
  "4492": "Etat, avances et acomptes versés sur impôts",
  "481": "FOURNISSEURS D'INVESTISSEMENTS",
  "485": "CREANCES SUR CESSIONS D'IMMOBILISATIONS",
  "521": "BANQUES LOCALES",
  "552": "MONNAIE ELECTRONIQUE- TELEPHONE PORTABLE",
  "5711": "Caisse en monnaie nationale",
  "571": "CAISSE SIEGE SOCIAL",
  "585": "VIREMENTS DE FONDS",
  "601": "ACHATS DE MARCHANDISES (1)",
  "6031": "Variations des stocks de marchandises",
  "605": "AUTRES ACHATS",
  "622": "LOCATIONS ET CHARGES LOCATIVES",
  "624": "ENTRETIEN, REPARATIONS ET MAINTENANCE",
  "625": "PRIMES D'ASSURANCE",
  "628": "FRAIS DE TELECOMMUNICATIONS",
  "631": "FRAIS BANCAIRES",
  "632": "REMUNERATIONS D'INTERMEDIAIRES ET DE CONSEILS",
  "638": "AUTRES CHARGES EXTERNES",
  "661": "REMUNERATIONS DIRECTES VERSEES AU PERSONNEL NATIONAL",
  "6813": "Dotations aux amortissements des immobilisations corporelles",
  "6914": "des immobilisations corporelles",
  "701": "VENTES DE MARCHANDISES",
  "706": "SERVICES VENDUS",
  "812": "IMMOBILISATIONS CORPORELLES",
  "822": "IMMOBILISATIONS CORPORELLES",
  "891": "IMPÔTS SUR LES BENEFICES DE L'EXERCICE",
  "1": "COMPTES DE RESSOURCES DURABLES",
  "2": "COMPTES D'ACTIF IMMOBILISÉ",
  "3": "COMPTES DE STOCKS",
  "4": "COMPTES DE TIERS",
  "5": "COMPTES DE TRÉSORERIE",
  "6": "COMPTES DE CHARGES DES ACTIVITÉS ORDINAIRES",
  "7": "COMPTES DE PRODUITS DES ACTIVITÉS ORDINAIRES",
  "8": "COMPTES DES AUTRES CHARGES ET DES AUTRES PRODUITS",
  "9": "COMPTES DES ENGAGEMENTS HORS BILAN ET COMPTES DE LA COMPTABILITÉ ANALYTIQUE DE GESTION",
  "11": "Réserves",
  "12": "Report à nouveau",
  "13": "Résultat net de l'exercice",
  "14": "Subventions d'investissement",
  "15": "Provisions réglementées et fonds assimilés",
  "16": "Emprunts et dettes assimilées",
  "17": "Dettes de location acquisition",
  "18": "Dettes liées à des participations et comptes de liaison des établissements et sociétés en participation",
  "19": "Provisions pour risques et charges",
  "21": "Immobilisations incorporelles",
  "22": "Terrains",
  "23": "Bâtiments, installations techniques et agencements",
  "24": "Matériel, Mobilier et Actifs biologiques",
  "25": "Avances et acomptes versés sur immobilisations",
  "26": "Titres de participation",
  "27": "Autres immobilisations financières",
  "28": "Amortissements",
  "29": "Dépréciations",
  "32": "Matières premières et fournitures liées",
  "33": "Autres approvisionnements",
  "34": "Produits en cours",
  "35": "Services en cours",
  "36": "Produits finis",
  "37": "Produits intermédiaires et résiduels",
  "38": "Stocks en cours de route, en consignation ou en dépôt",
  "39": "Dépréciations des stocks et encours de production",
  "40": "Fournisseurs et comptes rattachés",
  "41": "Clients et comptes rattachés",
  "42": "Personnel",
  "43": "Organismes sociaux",
  "44": "Etat et Collectivités publiques",
  "45": "Organismes internationaux",
  "46": "Apporteurs, Associés et Groupe",
  "47": "Débiteurs et créditeurs divers",
  "48": "Créances et dettes hors activités ordinaires",
  "49": "Dépréciations et provisions pour risques à court terme (Tiers)",
  "50": "Titres de placement",
  "51": "Valeurs à encaisser",
  "52": "Banques",
  "53": "Etablissements financiers et assimilés",
  "54": "Instrument de trésorerie est crédité par le débit du compte de la classe 6. Cette perte est étalée au prorata de la comptabilisation des produits et charges de l'élément couvert par le biais du compte 476",
  "55": "Instruments de monnaie électronique",
  "56": "Banques, crédits de trésorerie et d'escompte",
  "57": "Caisse",
  "58": "Régies d'avances, accréditifs et virements internes",
  "59": "Dépréciations et provisions pour risques à court terme (Trésorerie)",
  "60": "(sauf 603) Achats",
  "61": "Transports",
  "62": "SERVICES EXTÉRIEURS",
  "63": "AUTRES SERVICES EXTÉRIEURS",
  "64": "Impôts et taxes",
  "65": "Autres charges (sauf 659)",
  "66": "Charges de personnel par le crédit du compte 78 – Transferts de charges.",
  "67": "Frais financiers et charges assimilées",
  "68": "Dotations aux amortissements",
  "69": "Dotations aux provisions et aux dépréciations",
  "70": "Ventes",
  "71": "Subventions d'exploitation",
  "72": "Production immobilisée",
  "73": "Variations des stocks de biens et services produits",
  "75": "Autres produits (sauf compte 759)",
  "77": "Revenus financiers et produits assimilés",
  "78": "Transferts de charges",
  "79": "Reprises de provisions, dépréciations et autres",
  "81": "Valeurs comptables des cessions d'immobilisations",
  "82": "Produits des cessions d'immobilisations",
  "83": "Charges hors activités ordinaires",
  "84": "Produits hors activités ordinaires",
  "85": "Dotations hors activités ordinaires",
  "86": "Reprises de charges, provisions et dépréciations HAO",
  "87": "Participation des travailleurs",
  "88": "Subventions d'équilibre",
  "89": "Impôts sur le résultat",
  "92": "COMPTES REFLECHIS",
  "93": "COMPTES DE RECLASSEMENTS",
  "94": "COMPTES DE COÛTS",
  "95": "COMPTES DE STOCKS",
  "96": "COMPTES D'ECARTS SUR COÛTS PREETABLIS",
  "97": "COMPTES DE DIFFERENCES DE TRAITEMENT COMPTABLE",
  "98": "COMPTES DE RESULTATS",
  "99": "COMPTES DE LIAISONS INTERNES",
  "102": "Capital par dotation",
  "104": "Compte de l'exploitant",
  "105": "Primes liées au capital social",
  "106": "Ecarts de réévaluation",
  "109": "Apporteurs, capital souscrit, non appelé",
  "111": "RESERVE LEGALE",
  "112": "RESERVES STATUTAIRES OU CONTRACTUELLES",
  "113": "RESERVES REGLEMENTEES",
  "118": "AUTRES RESERVES",
  "130": "RESULTAT EN INSTANCE D'AFFECTATION",
  "132": "MARGE COMMERCIALE (M.C.)",
  "133": "VALEUR AJOUTEE (V.A.)",
  "134": "EXCEDENT BRUT D'EXPLOITATION (E.B.E.)",
  "135": "RESULTAT D'EXPLOITATION (R.E.)",
  "136": "RESULTAT FINANCIER (R.F.)",
  "137": "RESULTAT DES ACTIVITES ORDINAIRES (R.A.O.)",
  "138": "RESULTAT HORS ACTIVITES ORDINAIRES (R.H.A.O.)",
  "141": "SUBVENTIONS D'EQUIPEMENT",
  "148": "AUTRES SUBVENTIONS D'INVESTISSEMENT",
  "151": "AMORTISSEMENTS DEROGATOIRES",
  "152": "PLUS-VALUES DE CESSION A REINVESTIR",
  "153": "FONDS REGLEMENTES",
  "154": "PROVISION SPECIALE DE REEVALUATION",
  "155": "PROVISIONS REGLEMENTEES RELATIVES AUX IMMOBILISATIONS",
  "156": "PROVISIONS REGLEMENTEES RELATIVES AUX STOCKS",
  "157": "PROVISIONS POUR INVESTISSEMENT",
  "158": "AUTRES PROVISIONS ET FONDS REGLEMENTES",
  "161": "EMPRUNTS OBLIGATAIRES",
  "163": "AVANCES REÇUES DE L'ETAT",
  "164": "AVANCES REÇUES ET COMPTES COURANTS BLOQUES",
  "165": "DEPÔTS ET CAUTIONNEMENTS REÇUS",
  "166": "INTERÊTS COURUS",
  "167": "AVANCES ASSORTIES DE CONDITIONS PARTICULIERES",
  "168": "AUTRES EMPRUNTS ET DETTES",
  "172": "DETTES DE LOCATION ACQUISITION/CREDIT- BAIL IMMOBILIER",
  "173": "DETTES DE LOCATION ACQUISITION/ CREDIT- BAIL MOBILIER",
  "174": "DETTES DE LOCATION ACQUISITION /LOCATION VENTE",
  "176": "INTERÊTS COURUS",
  "178": "DETTES D'AUTRES CONTRATS DE LOCATION ACQUISITION",
  "181": "DETTES LIEES A DES PARTICIPATIONS",
  "182": "DETTES LIEES A DES SOCIETES EN PARTICIPATION",
  "183": "INTERÊTS COURUS SUR DETTES LIEES A DES PARTICIPATIONS",
  "184": "COMPTES PERMANENTS BLOQUES DES ETABLISSEMENTS ET SUCCURSALES",
  "185": "COMPTES PERMANENTS NON BLOQUES DES ETABLISSEMENTS ET SUCCURSALES",
  "186": "COMPTES DE LIAISON CHARGES",
  "187": "COMPTES DE LIAISON PRODUITS",
  "188": "COMPTES DE LIAISON DES SOCIETES EN PARTICIPATION",
  "191": "PROVISIONS POUR LITIGES",
  "192": "PROVISIONS POUR GARANTIES DONNEES AUX CLIENTS",
  "193": "PROVISIONS POUR PERTES SUR MARCHES A ACHEVEMENT FUTUR",
  "194": "PROVISIONS POUR PERTES DE CHANGE",
  "195": "PROVISIONS POUR IMPÔTS",
  "196": "PROVISIONS POUR PENSIONS ET OBLIGATIONS SIMILAIRES",
  "197": "PROVISIONS POUR RESTRUCTURATION",
  "198": "AUTRES PROVISIONS POUR RISQUES ET CHARGES",
  "211": "FRAIS DE DEVELOPPEMENT",
  "212": "BREVETS, LICENCES, CONCESSIONS ET DROITS SIMILAIRES",
  "213": "LOGICIELS ET SITES INTERNET",
  "214": "MARQUES",
  "215": "FONDS COMMERCIAL",
  "216": "DROIT AU BAIL",
  "217": "INVESTISSEMENTS DE CREATION",
  "218": "AUTRES DROITS ET VALEURS INCORPORELS",
  "219": "IMMOBILISATIONS INCORPORELLES EN COURS",
  "221": "TERRAINS AGRICOLES ET FORESTIERS",
  "222": "TERRAINS NUS",
  "223": "TERRAINS BÂTIS",
  "224": "TRAVAUX DE MISE EN VALEUR DES TERRAINS",
  "225": "TERRAINS CARRIERES TREFONDS",
  "226": "TERRAINS AMENAGES",
  "227": "TERRAINS MIS EN CONCESSION",
  "228": "AUTRES TERRAINS",
  "229": "AMENAGEMENTS DE TERRAINS EN COURS",
  "232":
    "BÂTIMENTS INDUSTRIELS AGRICOLES, ADMINISTRATIFS ET COMMERCIAUX SUR SOL D'AUTRUI",
  "233": "OUVRAGES D'INFRASTRUCTURE",
  "234": "INSTALLATIONS TECHNIQUES",
  "235": "AMENAGEMENTS DE BUREAUX",
  "237": "BÂTIMENTS INDUSTRIELS, AGRICOLES ET COMMERCIAUX MIS EN CONCESSION",
  "238": "AUTRES INSTALLATIONS ET AGENCEMENTS",
  "239": "BÂTIMENTS ET INSTALLATIONS EN COURS",
  "241": "MATERIEL ET OUTILLAGE INDUSTRIEL ET COMMERCIAL",
  "242": "MATERIEL ET OUTILLAGE AGRICOLE",
  "243": "MATERIEL D'EMBALLAGE RECUPERABLE ET IDENTIFIABLE",
  "246": "ACTIFS BIOLOGIQUES",
  "247": "AGENCEMENTS, AMENAGEMENTS DU MATERIEL ET ACTIFS BIOLOGIQUES",
  "248": "AUTRES MATERIELS ET MOBILIERS",
  "249": "MATERIEL ET ACTIFS BIOLOGIQUES EN COURS",
  "251": "AVANCES ET ACOMPTES VERSÉS SUR IMMOBILISATIONS INCORPORELLES",
  "252": "AVANCES ET ACOMPTES VERSÉS SUR IMMOBILISATIONS CORPORELLES",
  "261": "TITRES DE PARTICIPATION DANS DES SOCIETES SOUS CONTRÔLE EXCLUSIF",
  "262": "TITRES DE PARTICIPATION DANS DES SOCIETES SOUS CONTRÔLE CONJOINT",
  "263":
    "TITRES DE PARTICIPATION DANS DES SOCIETES CONFERANT UNE INFLUENCE NOTABLE",
  "265": "PARTICIPATIONS DANS DES ORGANISMES PROFESSIONNELS",
  "266": "PARTS DANS DES GROUPEMENTS D'INTERÊT ECONOMIQUE (G.I.E.)",
  "268": "AUTRES TITRES DE PARTICIPATION",
  "271": "PRÊTS ET CREANCES",
  "272": "PRÊTS AU PERSONNEL",
  "273": "CREANCES SUR L'ETAT",
  "274": "TITRES IMMOBILISES",
  "275": "DEPÔTS ET CAUTIONNEMENTS VERSES",
  "276": "INTERÊTS COURUS",
  "277": "CREANCES RATTACHEES A DES PARTICIPATIONS ET AVANCES A DES G.I.E.",
  "278": "IMMOBILISATIONS FINANCIERES DIVERSES",
  "281": "AMORTISSEMENTS DES IMMOBILISATIONS INCORPORELLES",
  "282": "AMORTISSEMENTS DES TERRAINS",
  "283":
    "AMORTISSEMENTS DES BÂTIMENTS, INSTALLATIONS TECHNIQUES ET AGENCEMENTS",
  "284": "AMORTISSEMENTS DU MATERIEL",
  "291": "DEPRECIATIONS DES IMMOBILISATIONS NCORPORELLES",
  "292": "DEPRECIATIONS DES TERRAINS",
  "293": "DEPRECIATIONS DES BÂTIMENTS, INSTALLATIONS TECHNIQUES ET AGENCEMENTS",
  "294": "DEPRECIATIONS DU MATERIEL, DU MOBILIER ET DE L'ACTIF BIOLOGIQUE",
  "295": "DEPRECIATIONS DES AVANCES ET ACOMPTES VERSES SUR IMMOBILISATIONS",
  "296": "DEPRECIATIONS DES TITRES DE PARTICIPATION",
  "297": "DEPRECIATIONS DES AUTRES IMMOBILISATIONS FINANCIERES",
  "311": "MARCHANDISES A",
  "312": "MARCHANDISES B",
  "318": "MARCHANDISES HORS ACTIVITES ORDINAIRES (H.A.O.)",
  "321": "MATIERES A",
  "322": "MATIERES B",
  "323": "FOURNITURES (A, B)",
  "331": "MATIERES CONSOMMABLES",
  "333": "FOURNITURES DE MAGASIN",
  "334": "FOURNITURES DE BUREAU",
  "335": "EMBALLAGES",
  "338": "AUTRES MATIERES",
  "341": "PRODUITS EN COURS",
  "342": "TRAVAUX EN COURS",
  "343": "PRODUITS INTERMEDIAIRES EN COURS",
  "344": "PRODUITS RESIDUELS EN COURS",
  "351": "ETUDES EN COURS",
  "352": "PRESTATIONS DE SERVICES EN COURS",
  "361": "PRODUITS FINIS A",
  "362": "PRODUITS FINIS B",
  "371": "PRODUITS INTERMEDIAIRES",
  "372": "PRODUITS RESIDUELS",
  "381": "MARCHANDISES EN COURS DE ROUTE",
  "382": "MATIERES PREMIERES ET FOURNITURES LIEES EN COURS DE ROUTE",
  "383": "AUTRES APPROVISIONNEMENTS EN COURS DE ROUTE",
  "386": "PRODUITS FINIS EN COURS DE ROUTE",
  "387": "STOCK EN CONSIGNATION OU EN DEPÔT",
  "388": "STOCK PROVENANT D'IMMOBILISATIONS MISES HORS SERVICE OU AU REBUT",
  "391": "DEPRECIATIONS DES STOCKS DE MARCHANDISES",
  "392": "DEPRECIATIONS DES STOCKS DE MATIERES PREMIERES ET FOURNITURES LIEES",
  "393": "DEPRECIATIONS DES STOCKS D'AUTRES APPROVISIONNEMENTS",
  "394": "DEPRECIATIONS DES PRODUITS EN COURS",
  "395": "DEPRECIATIONS DES SERVICES EN COURS",
  "396": "DEPRECIATIONS DES STOCKS DE PRODUITS FINIS",
  "397": "DEPRECIATIONS DES STOCKS DE PRODUITS INTERMEDIAIRES ET RESIDUELS",
  "398":
    "DEPRECIATIONS DES STOCKS EN COURS DE ROUTE, EN CONSIGNATION OU EN DEPÔT",
  "402": "FOURNISSEURS, EFFETS A PAYER",
  "404": "Fournisseurs, acquisitions courantes d'immobilisations",
  "408": "FOURNISSEURS, FACTURES NON PARVENUES",
  "409": "FOURNISSEURS DEBITEURS",
  "412": "CLIENTS, EFFETS A RECEVOIR EN PORTEFEUILLE",
  "414": "CREANCES SUR CESSIONS COURANTES D'IMMOBILISATIONS",
  "415": "CLIENTS, EFFETS ESCOMPTES NON ECHUS",
  "416": "CREANCES CLIENTS LITIGIEUSES OU DOUTEUSES",
  "418": "CLIENTS, PRODUITS A RECEVOIR",
  "419": "CLIENTS CREDITEURS",
  "421": "PERSONNEL, AVANCES ET ACOMPTES",
  "423": "PERSONNEL, OPPOSITIONS, SAISIES-ARRÊTS",
  "424": "PERSONNEL,ŒUVRES SOCIALES INTERNES",
  "425": "REPRESENTANTS DU PERSONNEL",
  "426": "PERSONNEL, PARTICIPATION AUX BENEFICES ET AU CAPITAL",
  "427": "PERSONNEL-DEPÔTS",
  "428": "PERSONNEL, CHARGES A PAYER ET PRODUITS A RECEVOIR",
  "432": "CAISSES DE RETRAITE COMPLEMENTAIRE",
  "433": "AUTRES ORGANISMES SOCIAUX",
  "438": "ORGANISMES SOCIAUX, CHARGES A PAYER ET PRODUITS A RECEVOIR",
  "442": "ETAT, AUTRES IMPÔTS ET TAXES",
  "443": "ETAT, T.V.A. FACTUREE",
  "444": "ETAT, T.V.A. DUE OU CREDIT DE T.V.A.",
  "445": "ETAT, T.V.A. RECUPERABLE",
  "446": "ETAT, AUTRES TAXES SUR LE CHIFFRE D'AFFAIRES",
  "448": "ETAT, CHARGES A PAYER ET PRODUITS A RECEVOIR",
  "449": "ETAT, CREANCES ET DETTES DIVERSES",
  "451": "OPERATIONS AVEC LES ORGANISMES AFRICAINS",
  "452": "OPERATIONS AVEC LES AUTRES ORGANISMES INTERNATIONAUX",
  "458":
    "ORGANISMES INTERNATIONAUX, FONDS DE DOTATION ET SUBVENTIONS A RECEVOIR",
  "461": "APPORTEURS, OPERATIONS SUR LE CAPITAL",
  "462": "ASSOCIES(1), COMPTES COURANTS",
  "463": "ASSOCIES(1), OPERATIONS FAITES EN COMMUN",
  "465": "ASSOCIES(1), DIVIDENDES A PAYER",
  "466": "GROUPE, COMPTES COURANTS",
  "467": "APPORTEURS, RESTANT DÛ SUR CAPITAL APPELE",
  "471": "DEBITEURS ET CREDITEURS DIVERS",
  "472": "VERSEMENTS RESTANT A EFFECTUER SUR TITRES DE PLACEMENT NON LIBERES",
  "473": "INTERMEDIAIRES – OPERATIONS FAITES POUR LE COMPTE DE TIERS",
  "474": "REPARTITION PERIODIQUE DES CHARGES ET DES PRODUITS",
  "475": "COMPTE TRANSITOIRE, AJUSTEMENT SPECIAL LIE A LA REVISION SYSCOHADA",
  "476": "CHARGES CONSTATEES D'AVANCE",
  "477": "PRODUITS CONSTATES D'AVANCE",
  "478": "ECARTS DE CONVERSION-ACTIF",
  "479": "ECARTS DE CONVERSION- PASSIF",
  "482": "FOURNISSEURS D'INVESTISSEMENTS EFFETS A PAYER",
  "484": "AUTRES DETTES HORS ACTIVITES ORDINAIRES (H.A.O.)",
  "488": "AUTRES CREANCES HORS ACTIVITES ORDINAIRES (H.A.O.)",
  "490": "DÉPRÉCIATIONS DES COMPTES FOURNISSEURS",
  "491": "DEPRECIATIONS DES COMPTES CLIENTS",
  "492": "DEPRECIATIONS DES COMPTES PERSONNEL",
  "493": "DEPRECIATIONS DES COMPTES ORGANISMES SOCIAUX",
  "494": "DÉPRÉCIATIONS DES COMPTES ÉTAT ET COLLECTIVITÉS PUBLIQUES",
  "495": "DEPRECIATIONS DES COMPTES ORGANISMES INTERNATIONAUX",
  "496": "DEPRECIATIONS DES COMPTES APPORTEURS ASSOCIES ET GROUPE",
  "497": "DEPRECIATIONS DES COMPTES DEBITEURS DIVERS",
  "498": "DEPRECIATIONS DES COMPTES DE CREANCES H.A.O.",
  "499": "PROVISIONS POUR RISQUES A COURT TERME",
  "501": "TITRES DU TRESOR ET BONS DE CAISSE A COURT TERME",
  "502": "ACTIONS",
  "503": "OBLIGATIONS",
  "504": "BONS DE SOUSCRIPTION",
  "505": "TITRES NEGOCIABLES HORS REGION",
  "506": "INTERÊTS COURUS",
  "508": "AUTRES VALEURS ASSIMILEES",
  "511": "EFFETS A ENCAISSER",
  "512": "EFFETS A L'ENCAISSEMENT",
  "513": "CHEQUES A ENCAISSER",
  "514": "CHEQUES A L'ENCAISSEMENT",
  "515": "CARTES DE CREDIT A ENCAISSER",
  "518": "AUTRES VALEURS A L'ENCAISSEMENT",
  "522": "BANQUES AUTRES ETATS REGION",
  "523": "BANQUES AUTRES ETATS ZONE MONETAIRE",
  "524": "BANQUES HORS ZONE MONETAIRE",
  "525": "BANQUES DEPOT A TERME",
  "526": "BANQUES, INTERET COURUS",
  "531": "CHEQUES POSTAUX",
  "532": "TRESOR",
  "533": "SOCIETES DE GESTION ET D'INTERMEDIATION (S.G.I.)",
  "536": "ETABLISSEMENTS FINANCIERS, INTERETS COURUS",
  "538": "AUTRES ORGANISMES FINANCIERS",
  "541": "OPTIONS DE TAUX D'INTERÊT",
  "542": "OPTIONS DE TAUX DE CHANGE",
  "543": "OPTIONS DE TAUX BOURSIERS",
  "544": "INSTRUMENTS DE MARCHES A TERME",
  "545": "AVOIRS D'OR ET AUTRES METAUX PRECIEUX(1)",
  "551": "MONNAIE ELECTRONIQUE- CARTE CARBURANT",
  "553": "MONNAIE ELECTRONIQUE- CARTE PEAGE",
  "554": "PORTE-MONNAIE ELECTRONIQUE",
  "558": "AUTRES INSTRUMENTS DE MONNAIE ELECTRONIQUE",
  "561": "CREDITS DE TRESORERIE",
  "564": "ESCOMPTE DE CREDITS DE CAMPAGNE",
  "565": "ESCOMPTE DE CREDITS ORDINAIRES",
  "566": "CREDITS DE TRESORERIE, INTERETS COURUS",
  "572": "CAISSE SUCCURSALE A",
  "573": "CAISSE SUCCURSALE B",
  "581": "REGIES D'AVANCE",
  "582": "ACCREDITIFS",
  "588": "AUTRES VIREMENTS INTERNES",
  "590": "DÉPRÉCIATIONS DES TITRES DE PLACEMENT",
  "591": "DEPRECIATIONS DES TITRES ET VALEURS A ENCAISSER",
  "592": "DEPRECIATIONS DES COMPTES BANQUES",
  "593": "DEPRECIATIONS DES COMPTES ETABLISSEMENTS FINANCIERS ET ASSIMILES",
  "594": "DEPRECIATIONS DES COMPTES D'INSTRUMENTS DE TRESORERIE",
  "599": "PROVISIONS POUR RISRQUES A COURT TERME A CARACTERE FINANCIER",
  "602": "ACHATS DE MATIERES PREMIERES ET FOURNITURES LIEES (1)",
  "603":
    "Variations des stocks de biens achetés donnent la mesure des différences entre la valeur brute des stocks de biens achetés, telle qu'elle est constatée à la clôture de l'exercice, et la valeur brute correspondante à l'ouverture de l'exercice.",
  "604": "ACHATS STOCKES DE MATIERES ET FOURNITURES CONSOMMABLES",
  "608": "ACHATS D'EMBALLAGES",
  "612": "TRANSPORTS SUR VENTES",
  "613": "TRANSPORTS POUR LE COMPTE DE TIERS",
  "614": "TRANSPORTS DU PERSONNEL",
  "616": "TRANSPORT DE PLIS",
  "618": "AUTRES FRAIS DE TRANSPORT",
  "621": "SOUS-TRAITANCE GENERALE",
  "623": "REDEVANCES DE LOCATION ACQUISITION",
  "626": "ETUDES, RECHERCHES ET DOCUMENTATION",
  "627": "PUBLICITE, PUBLICATIONS, RELATIONS PUBLIQUES",
  "633": "FRAIS DE FORMATION DU PERSONNEL",
  "634":
    "REDEVANCES POUR BREVETS, LICENCES, MARQUES, LOGICIELS, SITES, CONCESSIONS ET DROITS ET VALEURS SIMILAIRES",
  "635": "COTISATIONS",
  "637": "REMUNERATIONS DE PERSONNEL EXTERIEUR A L'ENTITE",
  "641": "IMPÔTS ET TAXES DIRECTS",
  "645": "IMPÔTS ET TAXES INDIRECTS",
  "646": "DROITS D'ENREGISTREMENT",
  "647": "PENALITES ET AMENDES FISCALES",
  "648": "AUTRES IMPÔTS ET TAXES",
  "651": "PERTES SUR CREANCES CLIENTS ET AUTRES DEBITEURS",
  "652": "QUOTE-PART DE RESULTAT SUR OPERATIONS FAITES EN COMMUN",
  "654": "VALEURS COMPTABLES DES CESSIONS COURANTES D'IMMOBILISATIONS",
  "658": "CHARGES DIVERSES",
  "659":
    "CHARGES POUR DÉPRÉCIATIONS ET PROVISIONS POUR RISQUES A COURT TERME D'EXPLOITATION",
  "662": "REMUNERATIONS DIRECTES VERSEES AU PERSONNEL NON NATIONAL",
  "663": "INDEMNITES FORFAITAIRES VERSEES AU PERSONNEL",
  "664": "CHARGES SOCIALES",
  "666": "RÉMUNÉRATION ET CHARGES SOCIALES DE L'EXPLOITANT INDIVIDUEL",
  "667": "Rémunération transférée de personnel extérieur.",
  "668": "AUTRES CHARGES SOCIALES",
  "671": "INTERÊTS DES EMPRUNTS",
  "672": "INTERÊTS DANS LOYERS DE LOCATION ACQUISITION",
  "673": "ESCOMPTES ACCORDES",
  "674": "AUTRES INTERÊTS",
  "675": "ESCOMPTES DES EFFETS DE COMMERCE",
  "676": "PERTES DE CHANGE",
  "677": "PERTES SUR TITRES DE PLACEMENT",
  "678": "PERTES SUR RISQUES FINANCIERS",
  "679":
    "CHARGES POUR DEPRECIATIONS ET PROVISIONS POUR RISQUES A COURT TERME FINANCIERES",
  "681": "DOTATIONS AUX AMORTISSEMENTS D'EXPLOITATION",
  "687": "DOTATIONS AUX AMORTISSEMENTS A CARACTERE FINANCIER",
  "691": "DOTATIONS AUX PROVISIONS ET AUX DEPRECIATIONS D'EXPLOITATION",
  "697": "DOTATIONS AUX PROVISIONS ET AUX DEPRECIATIONS FINANCIERES",
  "702": "VENTES DE PRODUITS FINIS",
  "703": "VENTES DE PRODUITS INTERMEDIAIRES",
  "704": "VENTES DE PRODUITS RESIDUELS",
  "705": "TRAVAUX FACTURES",
  "707": "PRODUITS ACCESSOIRES",
  "711": "SUR PRODUITS A L'EXPORTATION",
  "712": "SUR PRODUITS A L'IMPORTATION",
  "713": "SUR PRODUITS DE PEREQUATION",
  "718": "AUTRES SUBVENTIONS D'EXPLOITATION",
  "721": "Immobilisations incorporelles",
  "722": "Immobilisations corporelles",
  "724": "Production auto-consommée",
  "726": "Immobilisations financières (1)",
  "734": "VARIATIONS DES STOCKS DE PRODUITS EN COURS",
  "735": "VARIATIONS DES EN-COURS DE SERVICES",
  "736": "VARIATIONS DES STOCKS DE PRODUITS FINIS",
  "737": "VARIATIONS DES STOCKS DE PRODUITS INTERMEDIAIRES ET RESIDUELS",
  "752": "QUOTE-PART DE RESULTAT SUR OPERATIONS FAITES EN COMMUN",
  "754": "PRODUITS DES CESSIONS COURANTES D'IMMOBILISATIONS",
  "758": "PRODUITS DIVERS",
  "759":
    "REPRISES DE CHARGES POUR DEPRECIATIONS ET PROVISIONS A COURT TERME D'EXPLOITATION",
  "771": "INTERETS DE PRÊTS ET CREANCES DIVERSES",
  "772": "REVENUS DE PARTICIPATIONS ET AUTRES CREANCES IMMOBILISES",
  "773": "ESCOMPTES OBTENUS",
  "774": "REVENUS DE PLACEMENT",
  "775": "INTERETS DANS LOYERS DE LOCATION ACQUISITION",
  "776": "GAINS DE CHANGE",
  "777": "GAINS SUR CESSIONS DE TITRES DE PLACEMENT",
  "778": "GAINS SUR RISQUES FINANCIERS",
  "779":
    "REPRISES DE CHARGES POUR DÉPRÉCIATIONS ET PROVISIONS POUR RISQUES À COURT TERME FINANCIERES",
  "781": "TRANSFERTS DE CHARGES D'EXPLOITATION",
  "787": "TRANSFERTS DE CHARGES FINANCIERES",
  "791": "REPRISES DE PROVISIONS ET DE DEPRECIATIONS D'EXPLOITATION",
  "797": "Reprises de provisions et de dépréciations financières",
  "798": "REPRISES D'AMORTISSEMENTS (1)",
  "799": "REPRISES DE SUBVENTIONS D'INVESTISSEMENT",
  "811": "IMMOBILISATIONS INCORPORELLES",
  "816": "IMMOBILISATIONS FINANCIERES",
  "821": "IMMOBILISATIONS INCORPORELLES",
  "826": "IMMOBILISATIONS FINANCIERES",
  "831": "CHARGES H.A.O. CONSTATEES",
  "833": "CHARGES LIEES AUX OPERATIONS DE RESTRUCTURATION",
  "834": "PERTES SUR CRÉANCES H.A.O.",
  "835": "DONS ET LIBÉRALITÉS ACCORDÉS",
  "836": "Abandons de créances consentis",
  "837": "CHARGES LIEES AUX OPERATIONS DE LIQUIDATION",
  "839":
    "CHARGES POUR DEPRECIATIONS ET PROVISIONS POUR RISQUES A COURT TERME H.A.O.",
  "841": "PRODUITS H.A.O. CONSTATES",
  "843": "PRODUITS LIES AUX OPERATIONS DE RESTRUCTURATION",
  "845": "DONS ET LIBÉRALITÉS OBTENUS",
  "846": "ABANDONS DE CREANCES OBTENUS",
  "847": "PRODUITS LIES AUX OPERATIONS DE LIQUIDATION",
  "848": "TRANSFERTS DE CHARGES H.A.O.",
  "849":
    "REPRISES DE CHARGES POUR DEPRECIATIONS ET PROVISIONS POUR RISQUES A COURT TERME H.A.O.",
  "851": "DOTATIONS AUX PROVISIONS REGLEMENTEES",
  "852": "DOTATIONS AUX AMORTISSEMENTS H.A.O.",
  "853": "DOTATIONS AUX DEPRECIATIONS H.A.O.",
  "854": "DOTATIONS AUX PROVISIONS POUR RISQUES ET CHARGES H.A.O.",
  "858": "AUTRES DOTATIONS H.A.O.",
  "861": "REPRISES DE PROVISIONS REGLEMENTEES",
  "862": "REPRISES D'AMORTISSEMENTS H.A.O.",
  "863": "REPRISES DE DEPRECIATIONS H.A.O.",
  "864": "REPRISES DE PROVISIONS POUR RISQUES ET CHARGES H.A.O.",
  "868": "AUTRES REPRISES H.A.O.",
  "871": "PARTICIPATION LÉGALE AUX BÉNÉFICES",
  "872": "PARTICIPATION CONTRACTUELLE AUX BÉNÉFICES",
  "878": "AUTRES PARTICIPATIONS",
  "881": "ETAT",
  "884": "COLLECTIVITÉS PUBLIQUES",
  "886": "GROUPE",
  "888": "AUTRES",
  "892": "RAPPELS D'IMPÔTS SUR RESULTATS ANTERIEURS",
  "895": "IMPÔT MINIMUM FORFAITAIRE (I.M.F.)",
  "899": "DÉGREVEMENTS ET ANNULATIONS D'IMPÔTS SUR RÉSULTATS ANTÉRIEURS",
  "914": "Contreparties des comptes 901 à 904",
  "915": "Contreparties des comptes 905 à 908",
  "1011": "Capital souscrit, non appelé",
  "1012": "Capital souscrit, appelé, non versé",
  "1013": "Capital souscrit, appelé, versé, non amorti",
  "1014": "Capital souscrit, appelé, versé, amorti",
  "1018": "Capital souscrit, soumis à des conditions particulières",
  "1021": "Dotation initiale",
  "1022": "Dotations complémentaires",
  "1028": "Autres dotations",
  "1041": "Apports temporaires",
  "1042": "Opérations courantes",
  "1043": "Rémunérations, impôts, et autres charges personnelles",
  "1047": "Prélèvements d'autoconsommation",
  "1048": "Autres prélèvements",
  "1051": "Primes d'émission",
  "1052": "Primes d'apport",
  "1053": "Primes de fusion",
  "1054": "Primes de conversion",
  "1058": "Autres primes",
  "1061": "Ecarts de réévaluation légale",
  "1062": "Ecarts de réévaluation libre",
  "1131": "Réserves de plus-values nettes à long terme",
  "1132":
    "Réserves d'attribution gratuite d'actions au personnel salarié et aux dirigeants",
  "1133": "Réserves consécutives à l'octroi de subventions d'investissement",
  "1134": "Réserves de valeurs mobilières donnant accès au capital",
  "1138": "Autres réserves réglementées",
  "1181": "Réserves facultatives",
  "1188": "Réserves diverses",
  "1291": "Perte nette à reporter",
  "1292": "Perte-Amortissements réputés différés",
  "1301": "Résultat en instance d'affectation : Bénéfice",
  "1309": "Résultat en instance d'affectation : Perte",
  "1381": "Résultat de fusion,",
  "1382": "Résultat d'apport partiel d'actif",
  "1383": "Résultat de scission",
  "1384": "Résultat de liquidation",
  "1411": "Etat",
  "1412": "Régions",
  "1413": "Départements",
  "1414": "Communes et collectivités publiques décentralisées",
  "1415": "Entités publiques ou mixtes",
  "1416": "Entreprises et organismes privés",
  "1417": "Organismes internationaux",
  "1418": "Autres",
  "1531": "Fonds national",
  "1532": "Prélèvement pour le Budget",
  "1551": "Reconstitution des gisements miniers et pétroliers",
  "1561": "Hausse de prix",
  "1562": "Fluctuation des cours",
  "1611": "Emprunts obligataires ordinaires",
  "1612": "Emprunts obligataires convertibles en actions",
  "1613": "Emprunts obligataires remboursables en actions",
  "1618": "Autres emprunts obligataires",
  "1651": "Dépôts",
  "1652": "Cautionnements",
  "1661": "sur emprunts obligataires",
  "1662": "sur emprunts et dettes auprès des établissements de crédit",
  "1663": "sur avances reçues de l'Etat",
  "1664": "sur avances reçues et comptes courants bloqués",
  "1665": "sur dépôts et cautionnements reçus",
  "1667": "sur avances assorties de conditions particulières",
  "1668": "sur autres emprunts et dettes",
  "1671": "Avances bloquées pour augmentation du capital",
  "1672": "Avances conditionnées par l'Etat",
  "1673": "Avances conditionnées par les autres organismes africains",
  "1674": "Avances conditionnées par les organismes internationaux",
  "1676": "Droits du concédant exigibles en nature",
  "1681": "Rentes viagères capitalisées",
  "1682": "Billets de fonds",
  "1683": "Dettes consécutives à des titres empruntés",
  "1685": "Emprunts participatifs",
  "1686": "Participation des travailleurs aux bénéfices",
  "1762": "sur dettes de location acquisition/crédit-bail immobilier",
  "1763": "sur dettes de location acquisition/crédit-bail mobilier",
  "1764": "sur dettes de location acquisition/location vente",
  "1768": "sur autres dettes de location acquisition",
  "1811": "Dettes liées à des participations (groupe)",
  "1812": "Dettes liées à des participations (hors groupe)",
  "1961":
    "Provisions pour pensions et obligations similaires – engagement de retraite",
  "1962": "Actif du régime de retraite",
  "1981": "Provisions pour amendes et pénalités",
  "1983": "Provisions de propre assureur",
  "1984": "Provisions pour démantèlement et remise en état",
  "1985":
    "Provisions de droits à déduction (Chèques cadeau, cartes de fidélité…)",
  "1988": "Autres provisions pour risques et charges",
  "2121": "Brevets",
  "2122": "Licences",
  "2123": "Concessions de service public",
  "2128": "Autres concessions et droits similaires",
  "2131": "Logiciels",
  "2132": "Sites internet",
  "2181": "Frais de prospection et d'évaluation de ressources minérales",
  "2182": "Coûts d'obtention du contrat",
  "2183": "Fichiers clients, notices, titres de journaux et magazines",
  "2188": "Divers droits et valeurs incorporelles",
  "2191": "Frais de développement",
  "2193": "Logiciels",
  "2198": "Autres droits et valeurs incorporels",
  "2211": "Terrains d'exploitation agricole",
  "2212": "Terrains d'exploitation forestière",
  "2218": "Autres terrains",
  "2221": "Terrains à bâtir",
  "2228": "Autres terrains nus",
  "2231": "pour bâtiments industriels et agricoles",
  "2232": "pour bâtiments administratifs et commerciaux",
  "2234": "pour bâtiments affectés aux autres opérations professionnelles",
  "2235": "pour bâtiments affectés aux autres opérations non professionnelles",
  "2238": "Autres terrains bâtis",
  "2241": "Plantations d'arbres et d'arbustes",
  "2245": "Améliorations du fonds",
  "2248": "Autres travaux",
  "2251": "Carrières",
  "2261": "Parkings",
  "2281": "Terrains des immeubles de placement",
  "2285": "Terrains des logements affectés au personnel",
  "2286": "Terrain location-acquisition",
  "2288": "Autres",
  "2291": "Terrains agricoles et forestiers",
  "2292": "Terrains nus",
  "2295": "Terrains de carrières – tréfonds",
  "2298": "Autres terrains",
  "2311": "Bâtiments industriels",
  "2312": "Bâtiments agricoles",
  "2313": "Bâtiments administratifs et commerciaux",
  "2314": "Bâtiments affectés au logement du personnel",
  "2315": "Immeubles de placement",
  "2316": "Bâtiments de location acquisition",
  "2321": "Bâtiments industriels",
  "2322": "Bâtiments agricoles",
  "2323": "Bâtiments administratifs et commerciaux",
  "2324": "Bâtiments affectés au logement du personnel",
  "2325": "Immeubles de placement",
  "2326": "Bâtiment de location-acquisition",
  "2331": "Voies de terre",
  "2332": "Voies de fer",
  "2333": "Voies d'eau",
  "2334": "Barrages, Digues",
  "2335": "Pistes d'aérodrome",
  "2338": "Autres",
  "2341": "Installations complexes spécialisées sur sol propre",
  "2342": "Installations complexes spécialisées sur sol d'autrui",
  "2343": "Installations à caractère spécifique sur sol propre",
  "2344": "Installations à caractère spécifique sur sol d'autrui",
  "2345": "Aménagements et agencements des bâtiments",
  "2351": "Installations générales",
  "2358": "Autres",
  "2391": "Bâtiments en cours",
  "2392": "Installations en cours",
  "2393": "Aménagements et agencements",
  "2411": "Matériel industriel",
  "2412": "Outillage industriel",
  "2413": "Matériel commercial",
  "2414": "Outillage commercial",
  "2416": "Matériel et outillage de location acquisition",
  "2421": "Matériel agricole",
  "2422": "Outillage agricole",
  "2426": "Matériel et outillage agricole de location – acquisition",
  "2441": "Matériel de bureau",
  "2442": "Matériel informatique",
  "2443": "Matériel bureautique",
  "2444": "Mobilier de bureau",
  "2446": "Matériel et mobilier de location- acquisition",
  "2447": "Matériel et mobilier des logements affectés au personnel",
  "2451": "Matériel automobile",
  "2452": "Matériel ferroviaire",
  "2453": "Matériel fluvial, lagunaire",
  "2454": "Matériel naval",
  "2455": "Matériel aérien",
  "2456": "Matériel de transport de location-acquisition",
  "2457": "Matériel hippomobile",
  "2458": "Autres (vélo, mobylette, moto)",
  "2461": "Cheptel, animaux de trait",
  "2462": "Cheptel, animaux reproducteurs",
  "2463": "Animaux de garde",
  "2465": "Plantations agricoles",
  "2468": "Autres",
  "2471": "Agencements et aménagements du matériel",
  "2472": "Agencements et aménagements des actifs biologiques",
  "2481": "Collections et œuvres d'art",
  "2491": "Matériel et outillage industriel et commercial",
  "2492": "Matériel et outillage agricole",
  "2493": "Matériel d'emballage récupérable et identifiable",
  "2494": "Matériel et mobilier de bureau",
  "2495": "Matériel de transport",
  "2496": "Actifs biologiques",
  "2497": "Agencements et aménagements du matériel et des actifs biologiques",
  "2498": "Autres matériels",
  "2711": "Prêts participatifs",
  "2712": "Prêts aux associés",
  "2713": "Billets de fonds",
  "2714": "Créances de location financement",
  "2715": "Titres prêtés",
  "2721": "Prêts immobiliers",
  "2722": "Prêts mobiliers et d'installation",
  "2728": "Autres prêts (frais d'études)",
  "2731": "Retenues de garantie",
  "2733": "Fonds réglementé",
  "2734": "Créances sur le concédant",
  "2738": "Autres",
  "2741": "Titres immobilisés de l'activité de portefeuille (T.I.A.P.)",
  "2742": "Titres participatifs",
  "2743": "Certificats d'investissement",
  "2744": "Parts de fonds commun de placement (F.C.P.)",
  "2745": "Obligations",
  "2746": "Actions ou parts propres",
  "2748": "Autres titres immobilisés",
  "2751": "Dépôts pour loyers d'avance",
  "2752": "Dépôts pour l'électricité",
  "2753": "Dépôts pour l'eau",
  "2754": "Dépôts pour le gaz",
  "2755": "Dépôts pour le téléphone, le télex, la télécopie",
  "2756": "Cautionnements sur marchés publics",
  "2757": "Cautionnements sur autres opérations",
  "2758": "Autres dépôts et cautionnements",
  "2761": "Prêts et créances non commerciales",
  "2762": "Prêts au personnel",
  "2763": "Créances sur l'Etat",
  "2764": "Titres immobilisés",
  "2765": "Dépôts et cautionnements versés",
  "2766": "Créances de location financement",
  "2767": "Créances rattachées à des participations",
  "2768": "Immobilisations financières diverses",
  "2771": "Créances rattachées à des participations (groupe)",
  "2772": "Créances rattachées à des participations (hors groupe)",
  "2773": "Créances rattachées à des sociétés en participation",
  "2774": "Avances à des groupements d'intérêt économique (G.I.E.)",
  "2781": "Créances diverses groupe",
  "2782": "Créances diverses hors groupe",
  "2784": "Banques dépôt à terme",
  "2785": "Or et métaux précieux (1)",
  "2811": "Amortissements des frais de développement",
  "2812":
    "Amortissements des brevets, licences, concessions et droits similaires",
  "2813": "Amortissements des logiciels et sites internet",
  "2814": "Amortissements des marques",
  "2815": "Amortissements du fonds commercial",
  "2816": "Amortissements du droit au bail",
  "2817": "Amortissements des investissements de création",
  "2818": "Amortissements des autres droits et valeurs incorporels",
  "2821": "Amortissements des terrains agricoles et forestiers",
  "2824": "Amortissements des travaux de mise en valeur des terrains",
  "2825": "Amortissements des terrains de gisement",
  "2832":
    "Amortissements des bâtiments industriels, agricoles, administratifs et commerciaux sur sol d'autrui",
  "2833": "Amortissements des ouvrages d'infrastructure",
  "2834":
    "Amortissements des aménagements, agencements et installations techniques",
  "2835": "Amortissements des aménagements de bureaux",
  "2837":
    "Amortissements de bâtiments industriels, agricoles et commerciaux mis en concession",
  "2838": "Amortissements des autres installations et agencements",
  "2841": "Amortissements du matériel et outillage industriel et commercial",
  "2842": "Amortissements du matériel et outillage agricole",
  "2843": "Amortissements du matériel d'emballage récupérable et identifiable",
  "2846": "Amortissements des actifs biologiques",
  "2847":
    "Amortissements des agencements et aménagements du matériel et des actifs biologiques",
  "2848": "Amortissements des autres matériels",
  "2911": "Dépréciations des frais de développement",
  "2912":
    "Dépréciations des brevets, licences, marques concessions et droits similaires",
  "2913": "Dépréciations des logiciels et sites internet",
  "2914": "Dépréciations des marques",
  "2915": "Dépréciations du fonds commercial",
  "2916": "Dépréciations du droit au bail",
  "2917": "Dépréciations des investissements de création",
  "2918": "Dépréciations des autres droits et valeurs incorporels",
  "2919": "Dépréciations des immobilisations incorporelles en cours",
  "2921": "Dépréciations des terrains agricoles et forestiers",
  "2922": "Dépréciations des terrains nus",
  "2923": "Dépréciations des terrains bâtis",
  "2924": "Dépréciations des travaux de mise en valeur des terrains",
  "2925": "Dépréciations des terrains de gisement",
  "2926": "Dépréciations des terrains aménagés",
  "2927": "Dépréciations des terrains mis en concession",
  "2928": "Dépréciations des autres terrains",
  "2929": "Dépréciations des aménagements de terrains en cours",
  "2931":
    "Dépréciations des bâtiments industriels, agricoles, administratifs et commerciaux sur sol propre",
  "2932":
    "Dépréciations des bâtiments industriels, agricoles, administratifs et commerciaux sur sol d'autrui",
  "2933": "Dépréciations des ouvrages d'infrastructures",
  "2934":
    "Dépréciations des aménagements, agencements et installations techniques",
  "2935": "Dépréciations des aménagements de bureaux",
  "2937":
    "Dépréciations des bâtiments industriels, agricoles et commerciaux mis en concession",
  "2938": "Dépréciations des autres installations et agencements",
  "2939": "Dépréciations des bâtiments et installations en cours",
  "2941": "Dépréciations du matériel et outillage industriel et commercial",
  "2942": "Dépréciations du matériel et outillage agricole",
  "2943": "Dépréciations du matériel d'emballage récupérable et identifiable",
  "2944": "Dépréciations du matériel et mobilier",
  "2945": "Dépréciations du matériel de transport",
  "2946": "Dépréciations des actifs biologiques",
  "2947":
    "Dépréciations des agencements et aménagements du matériel et des actifs biologiques",
  "2948": "Dépréciations des autres matériels",
  "2949": "Dépréciations du matériel en cours",
  "2951":
    "Dépréciations des avances et acomptes versés sur immobilisations incorporelles",
  "2952":
    "Dépréciations des avances et acomptes versés sur immobilisations corporelles",
  "2961":
    "Dépréciations des titres de participation dans des sociétés sous contrôle exclusif",
  "2962":
    "Dépréciations des titres de participation dans les sociétés sous contrôle conjoint",
  "2963":
    "Dépréciations des titres de participation dans les sociétés conférant une influence notable",
  "2965": "Dépréciations des participations dans des organismes professionnels",
  "2966": "Dépréciations des parts dans des G.I.E.",
  "2968": "Dépréciations des autres titres de participation",
  "2971": "Dépréciations des prêts et créances",
  "2972": "Dépréciations des prêts au personnel",
  "2973": "Dépréciations des créances sur l'Etat",
  "2974": "Dépréciations des titres immobilisés",
  "2975": "Dépréciations des dépôts et cautionnements versés",
  "2977":
    "Dépréciations des créances rattachées à des participations et avances à des G.I.E.",
  "2978": "Dépréciations des créances financières diverses",
  "3111": "Marchandises A1",
  "3112": "Marchandises A2",
  "3121": "Marchandises B1",
  "3122": "Marchandises B2",
  "3351": "Emballages perdus",
  "3352": "Emballages récupérables non identifiables",
  "3353": "Emballages à usage mixte",
  "3358": "Autres emballages",
  "3411": "Produits en cours P1",
  "3412": "Produits en cours P2",
  "3421": "Travaux en cours T1",
  "3422": "Travaux en cours T2",
  "3431": "Produits intermédiaires A",
  "3432": "Produits intermédiaires B",
  "3441": "Produits résiduels A",
  "3442": "Produits résiduels B",
  "3511": "Etudes en cours E1",
  "3512": "Etudes en cours E2",
  "3521": "Prestations de services S1",
  "3522": "Prestations de services S2",
  "3711": "Produits intermédiaires A",
  "3712": "Produits intermédiaires B",
  "3721": "Déchets",
  "3722": "Rebuts",
  "3723": "Matières de récupération",
  "3871": "Stock en consignation",
  "3872": "Stock en dépôt",
  "4011": "Fournisseurs",
  "4012": "Fournisseurs-Groupe",
  "4013": "Fournisseurs sous-traitants",
  "4017": "Fournisseurs, retenues de garantie",
  "4021": "Fournisseurs, Effets à payer",
  "4022": "Fournisseurs-Groupe, Effets à payer",
  "4023": "Fournisseurs sous-traitants, Effets à payer",
  "4041": "Fournisseurs dettes en compte, immobilisations incorporelles",
  "4042": "Fournisseurs dettes en compte, immobilisations corporelles",
  "4046": "Fournisseurs effets à payer, immobilisations incorporelles",
  "4047": "Fournisseurs effets à payer, immobilisations corporelles",
  "4081": "Fournisseurs",
  "4082": "Fournisseurs-Groupe",
  "4083": "Fournisseurs sous-traitants",
  "4086": "Fournisseurs, intérêts courus",
  "4092": "Fournisseurs-Groupe, avances et acomptes versés",
  "4093": "Fournisseurs sous-traitants, avances et acomptes versés",
  "4094": "Fournisseurs, créances pour emballages et matériels à rendre",
  "4098": "Rabais, Remises, Ristournes et autres avoirs à obtenir",
  "4111": "Clients",
  "4112": "Clients-Groupe",
  "4114": "Clients, Etat et collectivités publiques",
  "4115": "Clients, organismes internationaux",
  "4116": "Clients ventes avec réserves de propriété",
  "4117": "Clients, retenues de garantie",
  "4118": "Clients, dégrèvements de Taxes sur la Valeur Ajoutée (T.V.A.)",
  "4121": "Clients, Effets à recevoir",
  "4122": "Clients-Groupe, Effets à recevoir",
  "4124": "Etat et collectivités publiques, Effets à recevoir",
  "4125": "Organismes internationaux, Effets à recevoir",
  "4126": "clients ventes avec réserves de propriété, effets à recevoir",
  "4141": "Créances en compte",
  "4142": "Effets à recevoir",
  "4146": "Effets à recevoir, immobilisations incorporelles",
  "4147": "Effets à recevoir, immobilisations corporelles",
  "4161": "Créances litigieuses",
  "4162": "Créances douteuses",
  "4181": "Clients, factures à établir",
  "4186": "Clients, intérêts courus",
  "4192": "Clients-Groupe, avances et acomptes reçus",
  "4194": "Clients, dettes pour emballages et matériels consignés",
  "4198": "Rabais, Remises, Ristournes et autres avoirs à accorder",
  "4211": "Personnel, avances",
  "4212": "Personnel, acomptes",
  "4213": "Frais avancés et fournitures au personnel",
  "4231": "Personnel, oppositions",
  "4232": "Personnel, saisies-arrêts",
  "4233": "Personnel, avis à tiers détenteur",
  "4241": "Assistance médicale",
  "4242": "Allocations familiales",
  "4245": "Organismes sociaux rattachés à l'entité",
  "4248": "Autres œuvres sociales internes",
  "4251": "Délégués du personnel",
  "4252": "Syndicats et Comités d'entreprise, d'établissement",
  "4258": "Autres représentants du personnel",
  "4261": "Participation aux bénéfices",
  "4264": "Participation au capital",
  "4281": "Dettes provisionnées pour congés à payer",
  "4286": "Autres charges à payer",
  "4287": "Produits à recevoir",
  "4311": "Prestations familiales",
  "4312": "Accidents du travail",
  "4313": "Caisse de retraite obligatoire",
  "4314": "Caisse de retraite facultative",
  "4318": "Autres cotisations sociales",
  "4331": "Mutuelle",
  "4332": "Assurances retraite",
  "4333": "Assurances et organismes de santé",
  "4381": "Charges sociales sur gratifications à payer",
  "4382": "Charges sociales sur congés à payer",
  "4386": "Autres charges à payer",
  "4387": "Produits à recevoir",
  "4421": "Impôts et taxes d'Etat",
  "4422": "Impôts et taxes pour les collectivités publiques",
  "4423": "Impôts et taxes recouvrables sur des obligataires",
  "4424": "Impôts et taxes recouvrables sur des associés",
  "4426": "Droits de douane",
  "4428": "Autres impôts et taxes",
  "4433": "T.V.A. facturée sur travaux",
  "4434": "T.V.A. facturée sur production livrée à soi-même",
  "4435": "T.V.A. sur factures à établir",
  "4453": "T.V.A. récupérable sur transport",
  "4455": "T.V.A. récupérable sur factures non parvenues",
  "4456": "T.V.A. transférée par d'autres entités",
  "4471": "Impôt général sur le revenu",
  "4472": "Impôts sur salaires",
  "4473": "Contribution nationale",
  "4474": "Contribution nationale de solidarité",
  "4478": "Autres impôts et contributions",
  "4486": "Charges à payer",
  "4487": "Produits à recevoir",
  "4491": "Etat, obligations cautionnées",
  "4493": "Etat, fonds de dotation à recevoir",
  "4494": "Etat, subventions d'équipement à recevoir",
  "4495": "Etat, subventions d'exploitation à recevoir",
  "4496": "Etat, subventions d'équilibre à recevoir",
  "4497": "Etat avances sur subventions",
  "4499": "Etat, fonds réglementé provisionné",
  "4581": "Organismes internationaux, fonds de dotation à recevoir",
  "4582": "Organismes internationaux, subventions à recevoir",
  "4611": "Apporteurs, apports en nature",
  "4612": "Apporteurs, apports en numéraire",
  "4613": "Apporteurs, capital souscrit appelé non versé",
  "4614": "Apporteurs, capital appelé non versé",
  "4615": "Apporteurs, versements reçus sur augmentation de capital",
  "4616": "Apporteurs, versements anticipés",
  "4617": "Apporteurs défaillants",
  "4618": "Apporteurs, autres apports",
  "4619": "Apporteurs, capital à rembourser",
  "4621": "Principal",
  "4626": "Intérêts courus",
  "4711": "Débiteurs divers",
  "4712": "Créditeurs divers",
  "4713": "Obligataires",
  "4714": "Créances sur cessions de titres de placement",
  "4715": "Rémunérations d'administrateurs",
  "4716": "Compte du factor",
  "4717": "Débiteurs divers- retenues de garantie",
  "4718": "Apport, compte de restructuration",
  "4719": "Bons de souscription d'actions et d'obligations",
  "4731": "Mandants",
  "4732": "Mandataires",
  "4733": "Commettants",
  "4734": "Commissionnaires",
  "4746": "Charges",
  "4747": "Produits",
  "4751": "Compte actif",
  "4752": "Compte passif",
  "4781": "Diminution des créances",
  "4782": "Augmentation des dettes",
  "4788": "Différences compensées par couverture de change",
  "4791": "Augmentation des créances",
  "4792": "Diminution des dettes",
  "4798": "Différences compensées par couverture de change",
  "4811": "Immobilisations incorporelles",
  "4812": "Immobilisations corporelles",
  "4813":
    "Versements restant à effectuer sur titres de participation et titres immobilisés non libérés",
  "4817": "Retenues de garantie",
  "4818": "Factures non parvenues",
  "4851": "en compte",
  "4852": "Effets à recevoir",
  "4857": "Retenues de garantie",
  "4858": "Factures à établir",
  "4911": "Créances litigieuses",
  "4912": "Créances douteuses",
  "4962": "Associés, comptes courants",
  "4963": "Associés, opérations faites en commun",
  "4966": "Groupe, comptes courants",
  "4981": "Créances sur cessions d'immobilisations",
  "4982": "Créances sur cessions de titres de placement",
  "4983": "Autres créances H.A.O.",
  "4991": "sur opérations d'exploitation",
  "4998": "sur opérations H.A.O.",
  "5011": "Titres du Trésor à court terme",
  "5012": "Titres d'organismes financiers",
  "5013": "Bons de caisse à court terme",
  "5016": "Frais d'acquisition des titres du trésor et bons de caisse",
  "5021": "Actions ou parts propres",
  "5022": "Actions cotées",
  "5023": "Actions non cotées",
  "5024": "Actions démembrées (certificats d'investissement ; droits de vote)",
  "5025": "Autres actions",
  "5026": "Frais d'acquisition des actions",
  "5031": "Obligations émises par la société et rachetées par elle",
  "5032": "Obligations cotées",
  "5033": "Obligations non cotées",
  "5035": "Autres obligations",
  "5036": "Frais d'acquisition des obligations",
  "5042": "Bons de souscription d'actions",
  "5043": "Bons de souscription d'obligations",
  "5061": "Titres du Trésor et bons de caisse à court terme",
  "5062": "Actions",
  "5063": "Obligations",
  "5181": "Warrants",
  "5182": "Billets de fonds",
  "5185": "Chèques de voyage",
  "5186": "Coupons échus",
  "5187": "Intérêts échus des obligations",
  "5211": "Banque X",
  "5212": "Banque Y",
  "5361": "Etablissements financiers, intérêts courus, charges à payer",
  "5367": "Etablissements financiers, intérêts courus produits à recevoir",
  "5561": "Banques, intérêts courus, charges à payer",
  "5667": "Banques, intérêts courus, produits à recevoir",
  "5712": "en devises",
  "5721": "en monnaie nationale",
  "5722": "en devises",
  "5731": "en monnaie nationale",
  "5732": "en devises",
  "6011": "dans la Région",
  "6012": "hors Région (1)",
  "6013": "aux entités du groupe dans la Région",
  "6014": "aux entités du groupe hors Région",
  "6015": "Frais sur achats (2)",
  "6019": "Rabais, Remises et Ristournes obtenus (non ventilés)",
  "6021": "dans la Région (1)",
  "6022": "hors Région",
  "6023": "aux entités du groupe dans la Région",
  "6024": "aux entités du groupe hors Région",
  "6025": "Frais sur Achats (2)",
  "6029": "Rabais, Remises et Ristournes obtenus (non ventilés)",
  "6032": "Variations des stocks de matières premières et fournitures liées",
  "6033": "Variations des stocks d'autres approvisionnements",
  "6041": "Matières consommables",
  "6042": "Matières combustibles",
  "6043": "Produits d'entretien",
  "6044": "Fournitures d'atelier et d'usine",
  "6045": "Frais sur Achats (2)",
  "6046": "Fournitures de magasin",
  "6047": "Fournitures de bureau",
  "6049": "Rabais, Remises et Ristournes obtenus (non ventilés)",
  "6051": "Fournitures non stockables-Eau",
  "6052": "Fournitures non stockables- Electricité",
  "6053": "Fournitures non stockables- Autres énergies",
  "6054": "Fournitures d'entretien non stockables",
  "6055": "Fournitures de bureau non stockables",
  "6056": "Achats de petit matériel et outillage",
  "6057": "Achats d'études et prestations de service",
  "6058": "Achats de travaux, matériels et équipements",
  "6059": "Rabais, Remises et Ristournes obtenus (non ventilés)",
  "6081": "Emballages perdus",
  "6082": "Emballages récupérables non identifiables",
  "6083": "Emballages à usage mixte",
  "6085": "Frais sur achats (2)",
  "6089": "Rabais, Remises et Ristournes obtenus (non ventilés)",
  "6181": "Voyages et déplacements",
  "6182": "Transports entre établissements ou chantiers",
  "6183": "Transports entre établissements ou chantiers",
  "6221": "Locations de terrains",
  "6222": "Locations de bâtiments",
  "6223": "Locations de matériels et outillages",
  "6224": "Malis sur emballages",
  "6225": "Locations d'emballages",
  "6226": "Fermages et loyers du foncier",
  "6228": "Locations et charges locatives diverses",
  "6232": "Crédit-bail immobilier",
  "6233": "Crédit-bail mobilier",
  "6234": "location vente",
  "6235": "Autres contrats de location acquisition",
  "6241": "Entretien et réparations des biens immobiliers",
  "6242": "Entretien et réparations des biens mobiliers",
  "6243": "Maintenance",
  "6248": "Autres entretiens et réparations",
  "6251": "Assurances multirisques",
  "6252": "Assurances matériel de transport",
  "6253": "Assurances risques d'exploitation",
  "6254": "Assurances responsabilité du producteur",
  "6255": "Assurances insolvabilité clients",
  "6257": "Assurances transports sur ventes",
  "6258": "Autres primes d'assurances",
  "6261": "Etudes et recherches",
  "6265": "Documentation générale",
  "6266": "Documentation technique",
  "6271": "Annonces, insertions",
  "6272": "Catalogues, imprimés publicitaires",
  "6273": "Echantillons",
  "6274": "Foires et expositions",
  "6275": "Publications",
  "6276": "Cadeaux à la clientèle",
  "6277": "Frais de colloques, séminaires, conférences",
  "6278": "Autres charges de publicité et relations publiques",
  "6281": "Frais de téléphone",
  "6282": "Frais de télex",
  "6283": "Frais de télécopie",
  "6288": "Autres frais de télécommunications",
  "6311": "Frais sur titres (, vente, garde)",
  "6312": "Frais sur effets",
  "6313": "Location de coffres",
  "6314": "Commissions d' affacturage",
  "6315": "Commissions sur cartes de crédit",
  "6316": "Frais d'émission d'emprunts",
  "6317": "Frais sur instruments monétaires électroniques.",
  "6318": "Autres frais bancaires",
  "6322": "Commissions et courtages sur ventes",
  "6324": "Honoraires des professions règlementées",
  "6325": "Frais d'actes et de contentieux",
  "6327": "Rémunérations des autres prestataires de services",
  "6328": "Divers frais",
  "6342": "Redevances pour brevets, licences",
  "6343": "Redevances pour logiciels",
  "6344": "Redevances pour marques",
  "6345": "Redevances pour sites",
  "6346": "Redevances pour concessions, droits et valeurs similaires",
  "6351": "Cotisations",
  "6358": "Concours divers",
  "6371": "Personnel intérimaire",
  "6372": "Personnel détaché ou prêté à l'entité",
  "6381": "Frais de recrutement du personnel",
  "6382": "Frais de déménagement",
  "6383": "Réceptions",
  "6384": "Missions",
  "6411": "Impôts fonciers et taxes annexes",
  "6412": "Patentes, licences et taxes annexes",
  "6413": "Taxes sur appointements et salaires",
  "6414": "Taxes d'apprentissage",
  "6415": "Formation professionnelle continue",
  "6418": "Autres impôts et taxes directs",
  "6461": "Droits de mutation",
  "6462": "Droits de timbre",
  "6463": "Taxes sur les véhicules de société",
  "6464": "Vignettes",
  "6468": "Autres droits",
  "6471": "Pénalités d'assiette, impôts directs",
  "6472": "Pénalités d'assiette, impôts indirects",
  "6473": "Pénalités de recouvrement, impôts directs",
  "6474": "Pénalités de recouvrement, impôts indirects",
  "6478": "Autres amendes pénales et fiscales",
  "6511": "Clients",
  "6515": "Autres débiteurs",
  "6521": "Quote-part transférée de bénéfices (comptabilité du gérant)",
  "6525":
    "Pertes imputées par transfert (comptabilité des associés non gérants)",
  "6581": "Indemnités de fonction et autres rémunérations d'administrateurs",
  "6582": "Dons",
  "6583": "Mécénat",
  "6588": "Autres charges diverses",
  "6591": "sur risques à court terme",
  "6593": "sur stocks",
  "6594": "sur créances",
  "6598":
    "Autres charges pour dépréciations et provisions pour risques à court terme",
  "6611": "Appointements, salaires et commissions",
  "6612": "Primes et gratifications",
  "6613": "Congés payés",
  "6614": "Indemnités de préavis, de licenciement et de recherche d'embauche",
  "6615": "Indemnités de maladie versées aux travailleurs",
  "6616": "Supplément familial",
  "6617": "Avantages en nature",
  "6618": "Autres rémunérations directes",
  "6621": "Appointements, salaires et commissions",
  "6622": "Primes et gratifications",
  "6623": "Congés payés",
  "6624": "Indemnités de préavis, de licenciement et de recherche d'embauche",
  "6625": "Indemnités de maladie versées aux travailleurs",
  "6626": "Supplément familial",
  "6627": "Avantages en nature",
  "6628": "Autres rémunérations directes",
  "6631": "Indemnités de logement",
  "6632": "Indemnités de représentation",
  "6633": "Indemnités d'expatriation",
  "6638": "Autres indemnités et avantages divers",
  "6641": "Charges sociales sur rémunération du personnel national",
  "6642": "Charges sociales sur rémunération du personnel non national",
  "6661": "Rémunération du travail de l'exploitant",
  "6662": "Charges sociales",
  "6671": "Personnel intérimaire",
  "6672": "Personnel détaché ou prêté à l'entité",
  "6681": "Versements aux Syndicats et Comités d'entreprise, d'établissement",
  "6682": "Versements aux Comités d'hygiène et de sécurité",
  "6683": "Versements aux autres œuvres sociales",
  "6684": "Médecine du travail et pharmacie",
  "6685": "Assurances et organismes de santé",
  "6686": "Assurances retraite et fonds de pension",
  "6711": "Emprunts obligataires",
  "6712": "Emprunts auprès des établissements de crédit",
  "6713": "Dettes liées à des participations",
  "6714": "Primes de remboursement des obligations",
  "6721":
    "Intérêts dans loyers de location acquisition / crédit-bail immobilier",
  "6722": "Intérêts dans loyers de location acquisition / crédit-bail mobilier",
  "6723": "Intérêts dans loyers de location acquisition / location vente",
  "6724": "Intérêts dans loyers des autres contrats",
  "6741": "Avances reçues et dépôts créditeurs",
  "6742": "Comptes courants bloqués",
  "6743": "Intérêts sur obligations cautionnées",
  "6744": "Intérêts sur dettes commerciales",
  "6745": "Intérêts bancaires et sur opérations de trésorerie et d'escompte",
  "6748": "Intérêts sur dettes diverses",
  "6771": "Pertes sur cessions de titres de placement",
  "6772":
    "Malis provenant d'attribution gratuite d'actions au personnel salarié et aux dirigeants",
  "6781": "sur rentes viagères",
  "6782": "sur opérations financières",
  "6784": "sur instruments de trésorerie",
  "6791":
    "charges pour dépréciation sur risques financiers et le crédit du compte 594 dépréciations des comptes d'instruments financiers.",
  "6795": "sur titres de placement",
  "6798":
    "Autres charges pour dépréciations et provisions pour risques à court terme financières",
  "6812": "Dotations aux amortissements des immobilisations incorporelles",
  "6911": "pour risques et charges",
  "6913": "des immobilisations incorporelles",
  "6971": "pour risques et charges",
  "6972": "des immobilisations financières",
  "7011": "dans la Région (1)",
  "7012": "hors Région (1)",
  "7013": "aux entités du groupe dans la Région",
  "7014": "aux entités du groupe hors Région",
  "7015": "sur internet",
  "7021": "dans la Région (1)",
  "7022": "hors Région (1)",
  "7023": "aux entités du groupe dans la Région",
  "7024": "aux entités du groupe hors Région",
  "7025": "sur internet",
  "7031": "dans la Région (1)",
  "7032": "hors Région (1)",
  "7033": "aux entités du groupe dans la Région",
  "7034": "aux entités du groupe hors Région",
  "7035": "sur internet",
  "7041": "dans la Région (1)",
  "7042": "hors Région (1)",
  "7043": "aux entités du groupe dans la Région",
  "7044": "aux entités du groupe hors Région",
  "7045": "sur internet",
  "7051": "dans la Région (1)",
  "7052": "hors Région (1)",
  "7053": "aux entités du groupe dans la Région",
  "7054": "aux entités du groupe hors Région",
  "7055": "sur internet",
  "7061": "dans la Région (1)",
  "7062": "hors Région (1)",
  "7063": "aux entités du groupe dans la Région",
  "7064": "aux entités du groupe hors Région",
  "7065": "sur internet",
  "7071": "Ports, emballages perdus et autres frais facturés",
  "7072": "Commissions et courtages (2)",
  "7073": "Locations (2)",
  "7074": "Bonis sur reprises et cessions d'emballage",
  "7075": "Mise à disposition de personnel (2)",
  "7076":
    "Redevances pour brevets, logiciels, marques et droits similaires (2)",
  "7077": "Services exploités dans l'intérêt du personnel",
  "7078": "Autres produits accessoires",
  "7181": "Versées par l'Etat et les collectivités publiques",
  "7182": "Versées par les organismes internationaux",
  "7183": "Versées par des tiers",
  "7341": "Produits en cours",
  "7342": "Travaux en cours",
  "7351": "Etudes en cours",
  "7352": "Prestations de services en cours",
  "7371": "Produits intermédiaires",
  "7372": "Produits résiduels",
  "7521": "Quote-part transférée de pertes (comptabilité du gérant)",
  "7525":
    "Bénéfices attribués par transfert (comptabilité des associés non gérants)",
  "7581": "Indemnités de fonction et autres rémunérations",
  "7582": "Indemnités d'assurances reçues",
  "7588": "Autres produits divers",
  "7591": "sur risques à court terme",
  "7593": "sur les stocks",
  "7594": "sur les créances",
  "7598":
    "sur autres charges pour dépréciations et provisions pour risques à court terme",
  "7712": "Intérêts de prêts",
  "7713": "Intérêts sur créances diverses",
  "7721": "Revenus des titres de participation",
  "7722": "Revenus des autres titres immobilisés",
  "7745": "Revenus des obligations",
  "7746": "Revenus des titres de placement",
  "7781": "sur rentes viagères",
  "7782": "sur opérations financières",
  "7784": "sur instruments de trésorerie",
  "7791": "sur risques financiers",
  "7795": "sur titres de placement",
  "7798":
    "sur Autres charges pour dépréciations et provisions pour risques à court terme financières",
  "7911": "pour risques et charges",
  "7913": "des immobilisations incorporelles",
  "7914": "des immobilisations corporelles",
  "7971": "pour risques et charges",
  "7972": "des immobilisations financières",
  "8911": "Activités exercées dans l'Etat",
  "8912": "Activités exercées dans les autres Etats de la Région",
  "8913": "Activités exercées hors Région",
  "8991": "Dégrèvements",
  "8994": "Annulations pour pertes rétroactives",
  "9011": "Crédits confirmés obtenus",
  "9012": "Emprunts restant à encaisser",
  "9013": "Facilités de financement renouvelables",
  "9014": "Facilités d'émission",
  "9018": "Autres engagements de financement obtenus",
  "9021": "Avals obtenus",
  "9022": "Cautions, garanties obtenues",
  "9023": "Hypothèques obtenues",
  "9024": "Effets endossés par des tiers",
  "9028": "Autres garanties obtenues",
  "9031": "Achats de marchandises à terme",
  "9032": "Achats à terme de devises",
  "9033": "Commandes fermes des clients",
  "9038": "Autres engagements réciproques",
  "9041": "Abandons de créances conditionnels",
  "9043": "Ventes avec clause de réserve de propriété",
  "9048": "Divers engagements obtenus",
  "9051": "Crédits accordés non décaissés",
  "9058": "Autres engagements de financement accordés",
  "9061": "Avals accordés",
  "9062": "Cautions, garanties accordées",
  "9063": "Hypothèques accordées",
  "9064": "Effets endossés par l'entité",
  "9068": "Autres garanties accordées",
  "9071": "Ventes de marchandises à terme",
  "9072": "Ventes à terme de devises",
  "9073": "Commandes fermes aux fournisseurs",
  "9078": "Autres engagements réciproques",
  "9081": "Annulations conditionnelles de dettes",
  "9083": "Achats avec clause de réserve de propriété",
  "9088": "Divers engagements accordés",
  "9151": "Contrepartie du compte 9051 (crédits accordés non décaissés)",
  "9183":
    "Contrepartie du compte 9083 (achats avec clause de réserve de propriété)",
};
export function annual(c: Company, year: number) {
  const from = year + "-01-01",
    end = year + "-12-31",
    rows = journal(c).filter(
      (r) => r.date <= end && !(r.closing && r.date >= from),
    );
  const accounts = balance(rows),
    current = rows.filter((r) => r.date >= from && !r.opening);
  const profit = balance(current).filter((x) => /^[678]/.test(x.code));
  const result = sum(profit.map((x) => -x.net));
  const assets = sum(
    accounts
      .filter(
        (x) => /^[23]/.test(x.code) || (/^[45]/.test(x.code) && x.net > 0),
      )
      .map((x) => x.net),
  );
  const liabilities =
    result -
    sum(
      accounts
        .filter((x) => /^1/.test(x.code) || (/^[45]/.test(x.code) && x.net < 0))
        .map((x) => x.net),
    );
  const cash = (code: string) => /^5[2-7]/.test(code);
  const flows = rows.flatMap((r) => {
    if (cash(r.debit) === cash(r.credit)) return [];
    const incoming = cash(r.debit),
      other = incoming ? r.credit : r.debit;
    return [
      {
        ...r,
        amount: incoming ? r.value : -r.value,
        group:
          r.opening || r.date < from
            ? "Ouverture"
            : /^(2|48)/.test(other)
              ? "Investissement"
              : /^1/.test(other)
                ? "Financement"
                : "Activité",
      },
    ];
  });
  const movements = flows.filter((x) => x.group !== "Ouverture");
  return {
    accounts,
    profit,
    result,
    assets,
    liabilities,
    movements,
    opening: sum(
      flows.filter((x) => x.group === "Ouverture").map((x) => x.amount),
    ),
    cash: sum(flows.map((x) => x.amount)),
  };
}
export function missingReceipts(c: Company, period = "") {
  const registered = new Set(c.receipts?.map((r) => r.reference));
  return c.docs
    .filter(
      (d) =>
        d.number &&
        !d.purchase &&
        !d.voidDate &&
        d.issuer.invoicing === "external",
    )
    .flatMap((d) => [d, ...(d.credits ?? [])])
    .filter((x) => x.date.startsWith(period) && !registered.has(x.number))
    .map((x) => x.number);
}
export function vatMonth(c: Company, month: string) {
  const rows = journal(c).filter(
    (r) =>
      !r.opening &&
      r.date.startsWith(month) &&
      !/^444/.test(r.debit) &&
      !/^444/.test(r.credit),
  );
  const b = balance(rows),
    net = (prefix: string) =>
      sum(b.filter((x) => x.code.startsWith(prefix)).map((x) => x.net));
  const info = c.fiscal?.find((f) => f.month === month);
  return {
    collected: -net("443"),
    deductible: net("445"),
    due:
      -net("443") -
      net("445") +
      (info?.excluded ?? 0) +
      (info?.adjustment ?? 0) -
      (info?.prior ?? 0),
    withheld: net("4492"),
    payable: -net("447"),
  };
}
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
      result[index].profile =
        result[index].profile.regime === a.profile.regime
          ? a.profile
          : { ...a.profile, invoicing: "pending", fiscalBasis: "" };
    }
    return result;
  }
  const c = result[index];
  if (!c) throw Error("Dossier absent.");

  const closed = c.closures?.at(-1)?.through;
  const defer = (day: string) =>
    closed && day <= closed ? nextDay(closed) : undefined;
  const openDate = (day: string) => {
    if (
      day < "1900-01-01" ||
      day > today ||
      defer(day) ||
      (c.opening && day < c.opening.date)
    )
      throw Error("Choisissez une date valide dans une période ouverte.");
  };
  if (a.type === "defaults") {
    c.defaults = a.settings;
    return result;
  }
  if (a.type === "contact") {
    const x = a.item,
      old = c.contacts?.find((y) => y.id === x.id);
    if (old && old.purchase !== x.purchase)
      throw Error("Nature du tiers incorrecte.");
    if (
      c.contacts?.some(
        (y) =>
          y.id !== x.id &&
          y.purchase === x.purchase &&
          (normalize(y.name) === normalize(x.name) ||
            (!!x.ninea.trim() && normalize(y.ninea) === normalize(x.ninea))),
      )
    )
      throw Error("Ce tiers existe déjà.");
    c.contacts = [...(c.contacts ?? []).filter((y) => y.id !== x.id), x];
  }
  if (a.type === "deleteContact") {
    if (!c.contacts?.some((x) => x.id === a.id))
      throw Error("Tiers introuvable.");
    c.contacts = c.contacts.filter((x) => x.id !== a.id);
  }
  if (a.type === "offer") {
    const o = c.offers?.find((x) => x.doc.id === a.doc.id);
    if (
      o?.converted ||
      o?.cancelled ||
      (o && o.kind !== a.kind) ||
      a.doc.purchase ||
      c.docs.some((x) => x.id === a.doc.id)
    )
      throw Error("Document non modifiable.");
    const draft = apply(
      [c],
      0,
      { type: "save", issue: false, doc: { ...a.doc, advance: undefined } },
      today,
    )[0].docs.at(-1)!;
    draft.number =
      o?.doc.number ??
      (a.kind === "Devis" ? "DV-" : "PF-") +
        String(
          (c.offers ?? []).filter((x) => x.kind === a.kind).length + 1,
        ).padStart(6, "0");
    if (o) o.doc = draft;
    else c.offers = [...(c.offers ?? []), { kind: a.kind, doc: draft }];
  }
  if (a.type === "convert" || a.type === "cancelOffer") {
    const o = c.offers?.find((x) => x.doc.id === a.id);
    if (!o || o.converted || o.cancelled) throw Error("Document indisponible.");
    if (a.type === "cancelOffer") o.cancelled = true;
    else {
      if (
        c.docs.some((x) => x.id === a.newId) ||
        c.offers?.some((x) => x.doc.id === a.newId) ||
        o.doc.issuer.regime !== c.profile.regime
      )
        throw Error("Identifiant en double ou régime modifié.");
      const d = {
        ...o.doc,
        date: today,
        due: dueDate(today, c.defaults?.days),
        serviceDate: undefined,
        id: a.newId,
        note: [o.doc.number, o.doc.note].filter(Boolean).join("\n"),
      };
      c.docs = apply(
        [c],
        0,
        { type: "save", issue: false, doc: d },
        today,
      )[0].docs;
      o.converted = a.newId;
    }
  }
  if (a.type === "reminder") {
    const d = c.docs.find((x) => x.id === a.item.id);
    if (
      !d?.number ||
      d.purchase ||
      d.voidDate ||
      d.due >= a.item.date ||
      a.item.date > today ||
      totals(d).left <= 0
    )
      throw Error("Cette facture ne peut pas être relancée.");
    c.reminders = [...(c.reminders ?? []), a.item];
  }
  if (a.type === "statement") {
    const x = a.item,
      prior = c.statements?.filter((y) => y.account === x.account).at(-1);
    if (
      !/^52/.test(x.account) ||
      x.from > x.to ||
      x.to > today ||
      c.statements?.some((y) => y.id === x.id) ||
      (prior && (nextDay(prior.to) !== x.from || x.opening !== prior.closing))
    )
      throw Error(
        "Vérifiez le compte, les dates et le solde de départ du relevé.",
      );
    const available = new Map(
      cashRows(c, x.account)
        .filter((y) => !y.matched && y.date <= x.to)
        .map((y) => [y.id, y.value]),
    );
    if (x.opening + sum(x.lines.map((l) => l.value)) !== x.closing)
      throw Error("Le solde final ne correspond pas aux lignes du relevé.");
    for (const l of x.lines) {
      if (
        l.date < x.from ||
        l.date > x.to ||
        available.get(l.match) !== l.value ||
        !available.delete(l.match)
      )
        throw Error(
          "Vérifiez les dates et pointez chaque ligne une seule fois avec le même montant signé.",
        );
    }
    const outstanding = sum([...available.values()]);
    const book = sum(
      cashRows(c, x.account)
        .filter((y) => y.date <= x.to)
        .map((y) => y.value),
    );
    if (book - outstanding !== x.closing)
      throw Error("Rapprochez aussi le solde initial du compte bancaire.");
    c.statements = [...(c.statements ?? []), x];
  }
  if (a.type === "undoStatement") {
    const x = c.statements?.find((y) => y.id === a.id);
    if (
      !x ||
      (closed && x.to <= closed) ||
      c.statements?.some((y) => y.account === x.account && y.to > x.to)
    )
      throw Error("Seul le dernier relevé non clôturé est modifiable.");
    c.statements = c.statements?.filter((y) => y.id !== a.id);
  }
  if (a.type === "opening") {
    const o = a.opening;
    openDate(o.date);
    if (
      c.opening ||
      closed ||
      c.docs.length ||
      journal(c).length ||
      c.assets.length
    )
      throw Error("Reprise réservée à un dossier vide.");
    if (
      o.items.some((x) => !x.net) ||
      new Set(o.items.map((x) => x.code)).size !== o.items.length ||
      sum(o.items.map((x) => x.net)) !== 0
    )
      throw Error("Comptes distincts et balance équilibrée obligatoires.");
    c.opening = o;
  }
  if (a.type === "account") {
    if (plan[a.code] || c.accounts?.[a.code]) throw Error("Compte déjà créé.");
    c.accounts = { ...c.accounts, [a.code]: a.name };
  }
  if (a.type === "advance") {
    const x = a.advance;
    openDate(x.date);
    if (
      c.advances?.some(
        (y) => normalize(x.reference) === normalize(y.reference),
      ) ||
      x.tax > x.ht ||
      (c.profile.regime !== "TVA" && x.tax)
    )
      throw Error("Référence en double ou taxe incompatible.");
    c.advances = [...(c.advances ?? []), x];
  }
  if (a.type === "inventory") {
    const x = a.info;
    if ((closed && closed >= x.year + "-12-31") || x.year > +today.slice(0, 4))
      throw Error("Exercice non modifiable.");
    c.yearInfo = [...(c.yearInfo ?? []).filter((y) => y.year !== x.year), x];
  }
  if (a.type === "fiscal") {
    const x = a.info,
      prev = c.fiscal?.find((y) => y.month === x.month);
    if (x.month > today.slice(0, 7) || prev?.receipt)
      throw Error("Période future ou dépôt déjà enregistré.");
    if (x.receipt.trim() && (!closed || closed.slice(0, 7) < x.month))
      throw Error("Clôturez le mois avant de verrouiller le dépôt.");
    if (x.receipt.trim() && missingReceipts(c, x.month).length)
      throw Error(
        "Complétez les récépissés externes du mois avant de verrouiller le dépôt.",
      );
    x.receipt = x.receipt.trim();
    c.fiscal = [...(c.fiscal ?? []).filter((y) => y.month !== x.month), x];
  }
  if (a.type === "evidence") {
    if (
      a.item.date > today ||
      !/\.(pdf|jpg|jpeg|png)$/i.test(a.item.file) ||
      a.item.size > 2000000 ||
      c.evidence?.some((x) => x.hash === a.item.hash)
    )
      throw Error("Pièce déjà enregistrée ou date invalide.");
    c.evidence = [...(c.evidence ?? []), a.item];
  }
  if (a.type === "receipt") {
    const x = { ...a.stamp, receipt: a.stamp.receipt.trim() };
    if (!x.receipt) throw Error("Identifiant de récépissé requis.");
    const exists = c.docs.some(
      (d) =>
        d.number &&
        !d.purchase &&
        !d.voidDate &&
        ((d.number === x.reference && d.date <= x.date) ||
          d.credits?.some(
            (cr) => cr.number === x.reference && cr.date <= x.date,
          )),
    );
    if (
      !exists ||
      x.date > today ||
      c.receipts?.some(
        (y) =>
          y.reference === x.reference ||
          normalize(y.receipt) === normalize(x.receipt),
      )
    )
      throw Error("Référence inconnue, date invalide ou dépôt en double.");
    c.receipts = [...(c.receipts ?? []), x];
  }
  if (a.type === "credit" || a.type === "refund") {
    const d = c.docs.find((x) => x.id === a.id);
    const day = a.type === "credit" ? a.date : a.refund.date;
    openDate(day);
    if (!d?.number || d.voidDate || day < (d.postedOn ?? d.date))
      throw Error("Pièce invalide ou date antérieure à la facture.");
    const t = totals(d),
      adj = adjustments(d);
    if (a.type === "credit") {
      const all = c.docs.flatMap((x) => x.credits ?? []);
      if (all.some((x) => x.date > day) || a.ht > t.ht - adj.creditedHT)
        throw Error(
          "Date d’avoir antérieure au dernier avoir ou montant trop élevé.",
        );
      if (
        d.purchase &&
        (!a.source.trim() ||
          c.docs.some(
            (other) =>
              other.purchase &&
              normalize(other.party.name) === normalize(d.party.name) &&
              other.credits?.some(
                (x) => normalize(x.source) === normalize(a.source),
              ),
          ))
      )
        throw Error("Indiquez une référence fournisseur unique.");
      const remaining = t.tax - adj.creditedTax;
      const tax =
        a.ht === t.ht - adj.creditedHT
          ? remaining
          : Math.min(remaining, Math.round((a.ht * d.rate) / 100));
      if (t.gross - adj.credited - a.ht - tax < adj.retained)
        throw Error("Régularisez la retenue avant cet avoir.");
      const number = "AV-" + String(all.length + 1).padStart(6, "0");
      d.credits = [
        ...(d.credits ?? []),
        {
          date: day,
          ht: a.ht,
          tax,
          reason: a.reason,
          number,
          source: a.source.trim(),
        },
      ];
    } else {
      if (
        a.refund.value > -t.left ||
        d.credits?.some((x) => x.date > day) ||
        d.payments.some((x) => x.date > day) ||
        d.refunds?.some(
          (x) =>
            x.date > day ||
            normalize(x.reference) === normalize(a.refund.reference),
        )
      )
        throw Error(
          "Remboursement supérieur au crédit, référence répétée ou date incohérente.",
        );
      d.refunds = [...(d.refunds ?? []), a.refund];
    }
  }
  if (a.type === "assetEvent") {
    const x = c.assets[a.index],
      e = a.event;
    openDate(e.date);
    if (
      !x ||
      e.date < x.date ||
      x.events?.some((y) => y.kind === "cession" || y.date > e.date) ||
      e.items.some((i) => i.debit === i.credit)
    )
      throw Error("Opération immobilisée non valide.");
    if (
      e.kind === "acquisition" &&
      (x.events?.length ||
        e.items[0].debit !== x.account ||
        e.items[0].value !== x.value)
    )
      throw Error("Coût d’entrée incohérent ou acquisition en double.");
    const amort = "28" + x.account.slice(1),
      loss = "29" + x.account.slice(1);
    const dot = sum(
      schedule(x)
        .filter((r) => x.posted.includes(r.year))
        .map((r) => r.value),
    );
    const impairment = sum(
      (x.events ?? [])
        .filter((y) => y.kind === "depreciation")
        .map((y) => y.items[0].value),
    );
    const v = x.value - dot - impairment;
    if (
      e.kind === "acquisition" &&
      (e.items[0].credit !== "481" ||
        e.items.length > 2 ||
        e.items.slice(1).some((i) => i.debit !== "4451" || i.credit !== "481"))
    )
      throw Error("Acquisition invalide.");
    if (
      e.kind === "depreciation" &&
      (e.items.length !== 1 ||
        e.items[0].debit !== "6914" ||
        e.items[0].credit !== loss ||
        e.items[0].value > v)
    )
      throw Error("Dépréciation incorrecte.");
    if (e.kind === "cession") {
      const price = e.items.find((i) => i.credit === "822")?.value ?? 0,
        tax = e.items.find((i) => i.credit === "4431")?.value ?? 0;
      const expected = [
        { debit: amort, credit: x.account, value: dot },
        { debit: loss, credit: x.account, value: impairment },
        { debit: "812", credit: x.account, value: v },
        { debit: "485", credit: "822", value: price },
        { debit: "485", credit: "4431", value: tax },
      ].filter((i) => i.value);
      if (tax > price || JSON.stringify(expected) !== JSON.stringify(e.items))
        throw Error("Valeur de sortie incorrecte.");
    }
    if (
      c.profile.regime !== "TVA" &&
      e.items.some((i) => i.debit === "4451" || i.credit === "4431")
    )
      throw Error("TVA incompatible.");
    if (e.kind === "cession" && x.posted.some((y) => y + "-12-31" > e.date))
      throw Error("Dotations postérieures à la sortie.");
    if (e.kind === "depreciation") {
      const old = schedule(x);
      const updated = schedule({ ...x, events: [...(x.events ?? []), e] });
      if (
        old.some(
          (r, i) => x.posted.includes(r.year) && updated[i].value !== r.value,
        ) ||
        updated.some((r) => r.book < 0)
      )
        throw Error(
          "La dépréciation modifierait une dotation validée ou excéderait la valeur nette.",
        );
    }
    x.events = [...(x.events ?? []), e];
  }
  if (a.type === "closeMonth") {
    const day = a.through;
    if (
      day < "1900-01-01" ||
      day >= today ||
      !nextDay(day).endsWith("-01") ||
      (closed && nextDay(closed).slice(0, 7) !== day.slice(0, 7))
    )
      throw Error("Sélectionnez la fin du prochain mois terminé.");
    if (
      !closed &&
      (!journal(c).some((r) => r.date <= day) ||
        journal(c).some((r) => r.date.slice(0, 7) < day.slice(0, 7)))
    )
      throw Error("Commencez par le premier mois du journal.");
    if (
      c.assets.some((item) =>
        schedule(item).some(
          (r) =>
            r.value &&
            !item.events?.some(
              (e) => e.kind === "cession" && e.date <= r.year + "-12-31",
            ) &&
            r.year + "-12-31" <= day &&
            !item.posted.includes(r.year),
        ),
      )
    )
      throw Error("Vérifiez les dotations échues avant la clôture.");
    if (c.docs.some((d) => !d.number && d.date <= day))
      throw Error("Validez ou retirez les brouillons de la période.");
    const annual = day.endsWith("-12-31");
    if (annual && !c.yearInfo?.some((y) => y.year === Number(day.slice(0, 4))))
      throw Error(
        "Complétez le livre d’inventaire et les notes avant la clôture annuelle.",
      );
    c.closures = [
      ...(c.closures ?? []),
      { through: day, recorded: today, annual },
    ];
  }
  if (a.type === "discard") {
    const pos = c.docs.findIndex((d) => d.id === a.id);
    if (pos < 0 || c.docs[pos].number)
      throw Error("Seul un brouillon peut être supprimé.");
    c.docs.splice(pos, 1);
    for (const x of c.offers ?? [])
      if (x.converted === a.id) delete x.converted;
  }
  if (a.type === "removeEmpty") {
    if (c.contacts?.length || c.offers?.length || c.statements?.length)
      throw Error("Le dossier contient des données.");
    if (
      closed ||
      c.evidence?.length ||
      c.opening ||
      c.advances?.length ||
      c.yearInfo?.length ||
      c.fiscal?.length ||
      c.accounts ||
      c.docs.length ||
      c.assets.length ||
      c.entries.length
    )
      throw Error("Seul un dossier vide peut être supprimé.");
    result.splice(index, 1);
    return result;
  }
  if (a.type === "reversePayment") {
    const d = c.docs.find((x) => x.id === a.id),
      p = d?.payments[a.index];
    if (!d?.number || d.voidDate || !p || p.reversal || d.refunds?.length)
      throw Error("Règlement indisponible.");
    checkCorrection(p.date, today, today);
    p.reversal = { date: today, reason: a.reason, negative: true };
  }
  if (a.type === "reverseEntry") {
    const e = c.entries[a.index];
    if (!e || e.reversal) throw Error("Écriture indisponible.");
    checkCorrection(e.date, today, today);
    e.reversal = { date: today, reason: a.reason, negative: true };
  }
  if (a.type === "removeAsset") {
    if (
      !c.assets[a.index] ||
      c.assets[a.index].events?.length ||
      c.assets[a.index].posted.length
    )
      throw Error("Immobilisation déjà comptabilisée ou introuvable.");
    c.assets.splice(a.index, 1);
  }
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
    if (old >= 0 && c.docs[old].purchase !== d.purchase)
      throw Error("Nature de pièce incompatible.");
    d.supplierRef = d.purchase ? d.supplierRef.trim() : "";
    if (d.lines.some((l) => l.price <= 0))
      throw Error("Saisissez un prix positif pour chaque ligne.");
    if (d.issuer.regime !== c.profile.regime)
      throw Error("Régime modifié. Rouvrez la pièce et vérifiez la TVA.");
    d.issuer = c.profile;
    d.payments = [];
    delete d.credits;
    delete d.refunds;
    delete d.prepaid;
    if (d.serviceDate && d.serviceDate > today)
      throw Error("Date de réalisation future.");
    delete d.postedOn;
    delete d.voidDate;
    delete d.voidReason;
    delete d.negativeVoid;
    d.number = "";
    if (d.rate || d.purchase || c.profile.regime === "CGU") delete d.exemption;
    if (d.date > today || d.date < "1900-01-01")
      throw Error("Date de pièce non valable.");
    if (
      !d.rate &&
      !d.purchase &&
      c.profile.regime !== "CGU" &&
      a.issue &&
      !d.exemption?.trim()
    )
      throw Error("Précisez la référence légale de l’exonération.");
    if (
      d.purchase &&
      (!d.supplierRef.trim() ||
        c.docs.some(
          (x) =>
            x.id !== d.id &&
            x.purchase &&
            !x.voidDate &&
            (normalize(x.party.name) === normalize(d.party.name) ||
              (!!d.party.ninea.trim() &&
                normalize(x.party.ninea) === normalize(d.party.ninea))) &&
            normalize(x.supplierRef) === normalize(d.supplierRef),
        ))
    )
      throw Error("Référence fournisseur absente ou déjà enregistrée.");
    if (a.issue) {
      if (!d.purchase) {
        if (
          !c.profile.invoicing ||
          c.profile.invoicing === "pending" ||
          !c.profile.fiscalBasis?.trim()
        )
          throw Error(
            "Complétez la vérification fiscale dans Sociétés. Vous pouvez conserver un brouillon.",
          );
        if (/^dakar[\s,–-]*s[ée]n[ée]gal$/i.test(c.profile.address.trim()))
          throw Error(
            "Indiquez l’adresse exacte du siège dans Sociétés avant la validation.",
          );
      }
      if (c.opening && d.date < c.opening.date)
        throw Error("Pièce antérieure à la reprise.");
      if (d.advance) {
        const adv = c.advances?.find((x) => x.reference === d.advance);
        const t = totals(d);
        if (
          !adv ||
          adv.date > d.date ||
          adv.purchase !== d.purchase ||
          adv.ht > t.ht ||
          adv.tax > t.tax ||
          normalize(adv.name) !== normalize(d.party.name) ||
          c.docs.some(
            (x) => x.number && !x.voidDate && x.advance === d.advance,
          ) ||
          (!d.purchase && d.account !== "706") ||
          (d.purchase && d.account === "601")
        )
          throw Error("Avance incompatible ou déjà imputée.");
        d.prepaid = adv.ht + adv.tax;
      }
      if (!d.purchase && defer(d.date))
        throw Error("Une nouvelle facture doit être datée en période ouverte.");
      if (defer(d.date)) d.postedOn = defer(d.date);
      const issued = c.docs.filter(
        (x) => x.purchase === d.purchase && x.number,
      );
      if (!d.purchase && issued.some((x) => x.date > d.date))
        throw Error("Une facture plus récente existe déjà.");
      d.number =
        (d.purchase ? "AC-" : "FA-") +
        String(
          issued.length + (d.purchase ? 1 : (c.opening?.firstInvoice ?? 1)),
        ).padStart(6, "0");
    }
    if (old >= 0) c.docs[old] = d;
    else c.docs.push(d);
  }
  if (a.type === "pay" || a.type === "void") {
    const d = c.docs.find((x) => x.id === a.id);
    if (
      !d?.number ||
      d.voidDate ||
      a.date > today ||
      (a.type === "void" &&
        d.payments.some((p) => p.reversal && p.reversal.date > a.date))
    )
      throw Error("Opération impossible.");
    if (a.type === "void" && c.receipts?.some((r) => r.reference === d.number))
      throw Error("Récépissé enregistré. Utilisez un avoir.");
    if (a.type === "pay") {
      if (
        a.value + (a.retained ?? 0) > totals(d).left ||
        (a.retained && !a.certificate?.trim())
      )
        throw Error("Solde insuffisant ou justificatif de retenue absent.");
      if (
        !a.confirmRepeat &&
        d.payments.some(
          (p) =>
            !p.reversal &&
            p.date === a.date &&
            p.account === a.account &&
            p.value === a.value,
        )
      )
        throw Error("Règlement identique déjà enregistré. Vérifiez la pièce.");
      d.payments.push({
        ...(defer(a.date) ? { postedOn: defer(a.date) } : {}),
        date: a.date,
        value: a.value,
        account: a.account,
        ...(a.retained
          ? { retained: a.retained, certificate: a.certificate?.trim() }
          : {}),
      });
    } else {
      if (
        d.credits?.length ||
        c.receipts?.some((x) => x.reference === d.number)
      )
        throw Error("Pièce avec avoir ou dépôt enregistré.");
      if (defer(a.date)) throw Error("Date de correction clôturée.");
      checkCorrection(d.date, a.date, today);
      d.negativeVoid = true;
      d.voidDate = a.date;
      d.voidReason = a.reason;
    }
  }
  if (a.type === "entry") {
    for (const code of [a.entry.debit, a.entry.credit])
      if (!plan[code] && !c.accounts?.[code])
        throw Error(
          "Ajoutez le compte " + code + " dans Exercice avant la saisie.",
        );
    if (c.opening && a.entry.date < c.opening.date)
      throw Error("Date antérieure à la reprise.");
    if (a.entry.date < "1900-01-01" || a.entry.date > today)
      throw Error("Date invalide ou future.");
    c.entries.push(
      defer(a.entry.date)
        ? { ...a.entry, postedOn: defer(a.entry.date) }
        : a.entry,
    );
  }
  if (
    a.type === "asset" &&
    (a.asset.date > today || a.asset.date < "1900-01-01")
  )
    throw Error("Date de mise en service incorrecte.");
  if (a.type === "asset") {
    const item = { ...a.asset, posted: [] };
    delete item.deferred;
    delete item.events;
    if (a.index === undefined) c.assets.push(item);
    else {
      if (
        !c.assets[a.index] ||
        c.assets[a.index].events?.length ||
        c.assets[a.index].posted.length
      )
        throw Error("Tableau déjà comptabilisé ou introuvable.");
      c.assets[a.index] = item;
    }
  }
  if (a.type === "post") {
    const item = c.assets[a.index];
    if (
      !item ||
      item.events?.some(
        (e) => e.kind === "cession" && e.date <= a.year + "-12-31",
      ) ||
      item.posted.includes(a.year) ||
      !schedule(item).some((r) => r.year === a.year && r.value) ||
      a.year + "-12-31" > today
    )
      throw Error("Dotation indisponible.");
    if (
      sum(
        schedule(item)
          .filter((r) => item.posted.includes(r.year) || r.year === a.year)
          .map((r) => r.value),
      ) +
        sum(
          (item.events ?? [])
            .filter((e) => e.kind === "depreciation")
            .map((e) => e.items[0].value),
        ) >
      item.value
    )
      throw Error("Révisez le plan après dépréciation.");
    const delayed = defer(a.year + "-12-31");
    if (delayed) item.deferred = { ...item.deferred, [a.year]: delayed };
    item.posted.push(a.year);
  }
  validate(c);
  return result;
}

export function historyRows(c: Company, day: string) {
  type Row = {
    date: string;
    kind: string;
    ref: string;
    name: string;
    detail: string;
    value?: number;
    doc?: Doc;
    offer?: Doc;
    item?: { credit: string } | { payment: number };
  };
  const rows: Row[] = [];
  for (const d of c.docs) {
    const ref = d.number || "Brouillon",
      name = d.party.name,
      base = { name, ref, doc: d };
    rows.push({
      ...base,
      date: d.date,
      kind: d.purchase ? "Facture fournisseur" : "Facture client",
      detail: [status(d, day), d.supplierRef].filter(Boolean).join(" · "),
      value: totals(d).gross,
    });
    if (d.voidDate)
      rows.push({
        ...base,
        date: d.voidDate,
        kind: "Extourne de facture",
        detail: d.voidReason ?? "",
      });
    d.payments.forEach((p, index) => {
      const detail = "Compte " + p.account + (p.reversal ? " · Extourné" : "");
      rows.push({
        ...base,
        date: p.date,
        kind: d.purchase ? "Décaissement" : "Encaissement",
        detail,
        value: p.value,
        item: p.reversal ? undefined : { payment: index },
      });
      if (p.reversal)
        rows.push({
          ...base,
          date: p.reversal.date,
          kind: "Extourne de règlement",
          detail: p.reversal.reason,
          value: p.value,
        });
    });
    for (const x of d.credits ?? [])
      rows.push({
        ...base,
        ref: x.number + " · " + ref,
        date: x.date,
        kind: "Avoir",
        detail: x.reason,
        value: x.ht + x.tax,
        item: { credit: x.number },
      });
    for (const x of d.refunds ?? [])
      rows.push({
        ...base,
        date: x.date,
        kind: "Remboursement",
        detail: x.reference,
        value: x.value,
      });
  }
  for (const o of c.offers ?? []) {
    const d = o.doc;
    rows.push({
      date: d.date,
      kind: o.kind,
      name: d.party.name,
      ref: d.number,
      detail: o.cancelled
        ? "Annulé"
        : o.converted
          ? "Converti"
          : d.due < day
            ? "Expiré"
            : "En cours",
      value: totals(d).gross,
      offer: o.cancelled ? undefined : d,
      doc: c.docs.find((x) => x.id === o.converted),
    });
  }
  for (const r of c.reminders ?? []) {
    const doc = c.docs.find((x) => x.id === r.id);
    rows.push({
      doc,
      date: r.date,
      kind: "Relance",
      name: doc?.party.name ?? "",
      ref: doc?.number ?? "",
      detail: r.note,
    });
  }
  for (const a of c.advances ?? [])
    rows.push({
      date: a.date,
      kind: "Avance",
      name: a.name,
      ref: a.reference,
      detail: "Compte " + a.account,
      value: a.ht + a.tax,
    });
  for (const x of c.evidence ?? []) {
    const doc = c.docs.find(
      (d) =>
        d.number && (d.number === x.reference || d.supplierRef === x.reference),
    );
    rows.push({
      date: x.date,
      kind: "Justificatif",
      name: doc?.party.name ?? "",
      ref: x.reference,
      detail: x.file,
      doc,
    });
  }
  return rows.reverse().sort((a, b) => b.date.localeCompare(a.date));
}
export function filterRows(
  rows: ReturnType<typeof historyRows>,
  query: string,
  kind: string,
  from: string,
  to: string,
) {
  const fold = (s: string) =>
    normalize(s)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const term = fold(query);
  return rows.filter(
    (r) =>
      (!kind || r.kind === kind) &&
      (!from || r.date >= from) &&
      (!to || r.date <= to) &&
      fold(
        [
          r.name,
          r.ref,
          r.detail,
          r.doc?.party.ninea,
          r.item && "payment" in r.item
            ? "RE-" + r.ref + "-" + String(r.item.payment + 1).padStart(2, "0")
            : "",
        ].join(" "),
      ).includes(term),
  );
}
export function status(d: Doc, day: string) {
  const t = totals(d);
  return !d.number
    ? "Brouillon"
    : d.voidDate
      ? "Annulée"
      : t.left < 0
        ? "À rembourser"
        : adjustments(d).credited === t.gross
          ? "Avoir total"
          : !t.left
            ? "Payée"
            : d.due < day
              ? "En retard"
              : t.paid
                ? "Partielle"
                : "En attente";
}

export const annexes = [
  "1 Sûretés réelles",
  "2 Méthodes et informations obligatoires",
  "3A Immobilisations brutes",
  "3B Location-acquisition",
  "3C Amortissements",
  "3D Cessions",
  "3E Réévaluations",
  "4 Participations et immobilisations financières",
  "5 Actif circulant HAO",
  "6 Stocks et en-cours",
  "7 Clients",
  "8 Autres créances",
  "8A Étalement de charges",
  "9 Titres de placement",
  "10 Valeurs à encaisser",
  "11 Disponibilités",
  "12 Conversion et transferts",
  "13 Capital",
  "14 Primes et réserves",
  "15A Subventions et provisions réglementées",
  "15B Autres fonds propres",
  "16A Dettes financières",
  "16B Retraites",
  "16C Engagements éventuels",
  "17 Fournisseurs",
  "18 Dettes sociales et fiscales",
  "19 Dettes diverses et provisions",
  "20 Concours bancaires",
  "21 Ventes et produits",
  "22 Achats",
  "23 Transports",
  "24 Services extérieurs",
  "25 Impôts et taxes",
  "26 Autres charges",
  "27A Personnel",
  "27B Effectifs",
  "28 Provisions et pertes de valeur",
  "29 Financement",
  "30 Hors activités ordinaires",
  "31 Affectation du résultat",
  "32 Production",
  "33 Achats de production",
  "34 Indicateurs clés",
  "35 Informations sociales et environnementales",
  "36 Codes et activité",
];
export function statements(c: Company, year: number) {
  const n = annual(c, year);
  const values: Record<string, number> = {},
    gross: Record<string, number> = {},
    loss: Record<string, number> = {};
  const add = (k: string, v: number) => {
    values[k] = (values[k] ?? 0) + v;
  };
  const total = (key: string, keys: string) => {
    const pick = (xs: Record<string, number>) =>
      sum(keys.split(" ").map((k) => xs[k] ?? 0));
    values[key] = pick(values);
    gross[key] = pick(gross);
    loss[key] = pick(loss);
  };
  const group = (k: string, v: number) => {
    if (k.startsWith("1"))
      return k.startsWith("109")
        ? "CB"
        : k.startsWith("105")
          ? "CD"
          : k.startsWith("106")
            ? "CE"
            : k.startsWith("118")
              ? "CG"
              : (
                  {
                    "10": "CA",
                    "11": "CF",
                    "12": "CH",
                    "13": "CH",
                    "14": "CL",
                    "15": "CM",
                    "16": "DA",
                    "17": "DB",
                    "18": "DA",
                    "19": "DC",
                  } as Record<string, string>
                )[k.slice(0, 2)];
    if (/^21/.test(k))
      return /^211/.test(k)
        ? "AE"
        : /^21[23]/.test(k)
          ? "AF"
          : /^21[56]/.test(k)
            ? "AG"
            : "AH";
    if (/^22/.test(k)) return "AJ";
    if (/^23/.test(k)) return /^23[1-4]/.test(k) ? "AK" : "AL";
    if (/^24/.test(k)) return /^245/.test(k) ? "AN" : "AM";
    if (/^25/.test(k)) return "AP";
    if (/^26/.test(k)) return "AR";
    if (/^2/.test(k)) return "AS";
    if (/^3/.test(k)) return "BB";
    if (/^478/.test(k)) return "BU";
    if (/^479/.test(k)) return "DV";
    if (/^4/.test(k))
      return v >= 0
        ? /^48/.test(k)
          ? "BA"
          : /^409/.test(k)
            ? "BH"
            : /^41/.test(k)
              ? "BI"
              : "BJ"
        : /^48/.test(k)
          ? "DH"
          : /^419/.test(k)
            ? "DI"
            : /^40/.test(k)
              ? "DJ"
              : /^4[234]/.test(k)
                ? "DK"
                : /^49/.test(k)
                  ? "DN"
                  : "DM";
    return /^50/.test(k)
      ? "BQ"
      : /^51/.test(k)
        ? "BR"
        : /^565/.test(k)
          ? "DQ"
          : v < 0
            ? "DR"
            : "BS";
  };
  for (const { code, net } of n.accounts.filter((a) => /^[1-5]/.test(a.code))) {
    const contra = /^(28|29|39|49[0-8]|59[0-8])/.test(code);
    const k = contra ? code[0] + code.slice(2) : code;
    const ref = group(k, contra ? 1 : net) ?? "DM";
    add(ref, /^[CD]/.test(ref) ? -net : net);
    if (contra) loss[ref] = (loss[ref] ?? 0) - net;
    else gross[ref] = (gross[ref] ?? 0) + net;
  }
  add("CJ", n.result);
  for (const [ref, keys] of Object.entries({
    AD: "AE AF AG AH",
    AI: "AJ AK AL AM AN",
    AQ: "AR AS",
    AZ: "AD AI AP AQ",
    BG: "BH BI BJ",
    BK: "BA BB BG",
    BT: "BQ BR BS",
    BZ: "AZ BK BT BU",
    CP: "CA CB CD CE CF CG CH CJ CL CM",
    DD: "DA DB DC",
    DF: "CP DD",
    DP: "DH DI DJ DK DM DN",
    DT: "DQ DR",
    DZ: "DF DP DT DV",
  }))
    total(ref, keys);
  const rules: Record<string, RegExp> = {
    TA: /^701/,
    TB: /^70[234]/,
    TC: /^70[56]/,
    TD: /^70/,
    TE: /^73/,
    TF: /^72/,
    TG: /^71/,
    TI: /^781/,
    TL: /^797/,
    TM: /^787/,
    TJ: /^79/,
    TK: /^77/,
    TH: /^7/,
    RA: /^601/,
    RB: /^6031/,
    RC: /^602/,
    RD: /^6032/,
    RF: /^603/,
    RE: /^60/,
    RG: /^61/,
    RH: /^6[23]/,
    RI: /^64/,
    RJ: /^65/,
    RK: /^66/,
    RN: /^697/,
    RM: /^67/,
    RL: /^6/,
    TN: /^82/,
    RO: /^81/,
    RQ: /^87/,
    RS: /^89/,
    TO: /^8[468]/,
    RP: /^8/,
  };
  for (const a of n.profit)
    add(Object.keys(rules).find((k) => rules[k].test(a.code)) ?? "RP", -a.net);
  for (const [ref, keys] of Object.entries({
    XA: "TA RA RB",
    XB: "TA TB TC TD",
    XC: "XB RA RB TE TF TG TH TI RC RD RE RF RG RH RI RJ",
    XD: "XC RK",
    XE: "XD TJ RL",
    XF: "TK TL TM RM RN",
    XG: "XE XF",
    XH: "TN TO RO RP",
    XI: "XG XH RQ RS",
  }))
    total(ref, keys);
  values.ZA = n.opening;
  for (const x of n.movements) {
    const r = x.amount > 0 ? x.credit : x.debit;
    if (/^(21|22|23|24|25|26|27|481|482|485|486)/.test(r))
      add(
        x.amount > 0
          ? /^2[67]/.test(r)
            ? "FJ"
            : "FI"
          : /^21/.test(r)
            ? "FF"
            : /^2[67]/.test(r)
              ? "FH"
              : "FG",
        x.amount,
      );
    else if (/^(10|14|16|17|18|465)/.test(r))
      add(
        /^465/.test(r)
          ? "FN"
          : /^10/.test(r)
            ? x.amount > 0
              ? "FK"
              : "FM"
            : /^14/.test(r)
              ? "FL"
              : x.amount < 0
                ? "FQ"
                : /^16/.test(r)
                  ? "FO"
                  : "FP",
        x.amount,
      );
    else add("ZB", x.amount);
  }
  for (const [ref, keys] of Object.entries({
    ZC: "FF FG FH FI FJ",
    ZD: "FK FL FM FN",
    ZE: "FO FP FQ",
    ZF: "ZD ZE",
    ZG: "ZB ZC ZF",
    ZH: "ZA ZG",
  }))
    total(ref, keys);
  const opening = periodBalance(journal(c), year + "-01-01", year + "-12-31");
  for (const x of opening) {
    const change = x.closing - x.initial;
    if (/^3/.test(x.code)) add("FC", -change);
    if (/^4/.test(x.code) && !/^48[1256]/.test(x.code)) {
      add(
        /^48/.test(x.code) ? "FB" : "FD",
        Math.max(x.initial, 0) - Math.max(x.closing, 0),
      );
      add("FE", Math.min(x.initial, 0) - Math.min(x.closing, 0));
    }
  }
  values.FA =
    n.result -
    sum(["RL", "RN", "TJ", "TL", "TN", "RO"].map((k) => values[k] ?? 0));
  return {
    values,
    gross,
    loss,
    delta: values.BZ - values.DZ,
    resultGap: values.XI - n.result,
    assetGap: gross.BZ - loss.BZ - values.BZ,
    cashLedgerGap: values.BT - values.DT - n.cash,
    openingCash: n.opening,
    closingCash: n.cash,
    flowGap:
      (values.ZB ?? 0) -
      sum(["FA", "FB", "FC", "FD", "FE"].map((k) => values[k] ?? 0)),
    cashGap: values.ZH - values.BT + values.DT,
  };
}
