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
export const company = z.object({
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
export const action = z.discriminatedUnion("type", [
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
export function nextDay(day: string) {
  return new Date(Date.parse(day + "T00:00:00Z") + 86400000)
    .toISOString()
    .slice(0, 10);
}
export const plan: Record<string, string> = {
  "101": "Capital social",
  "103": "Capital personnel",
  "121": "Report créditeur",
  "129": "Report débiteur",
  "131": "Bénéfice",
  "139": "Perte",
  "162": "Emprunts bancaires",
  "231": "Bâtiments",
  "244": "Matériel et mobilier",
  "245": "Matériel de transport",
  "2831": "Amortissement bâtiments",
  "2844": "Amortissement matériel",
  "2845": "Amortissement transport",
  "31": "Marchandises",
  "401": "Fournisseurs",
  "4091": "Avances versées",
  "411": "Clients",
  "4191": "Avances reçues",
  "422": "Personnel",
  "431": "Sécurité sociale",
  "441": "Impôt sur les bénéfices",
  "4431": "TVA sur ventes",
  "4432": "TVA sur services",
  "4441": "TVA due",
  "4449": "Crédit de TVA",
  "4451": "TVA sur immobilisations",
  "4452": "TVA sur achats",
  "4454": "TVA sur services",
  "447": "Retenues à la source",
  "4492": "Avances et acomptes sur impôts",
  "481": "Fournisseurs d’immobilisations",
  "485": "Créances sur cessions",
  "521": "Banque",
  "552": "Monnaie mobile",
  "5711": "Caisse FCFA",
  "571": "Caisse siège",
  "585": "Virements de fonds",
  "601": "Achats de marchandises",
  "6031": "Variation de stock",
  "605": "Autres achats",
  "622": "Locations",
  "624": "Entretien",
  "625": "Assurances",
  "628": "Télécommunications",
  "631": "Frais bancaires",
  "632": "Honoraires et commissions",
  "638": "Autres charges externes",
  "661": "Rémunérations",
  "6813": "Dotations corporelles",
  "6914": "Dépréciation corporelle",
  "701": "Marchandises",
  "706": "Services",
  "812": "Valeur comptable des cessions corporelles",
  "822": "Cessions corporelles",
  "891": "Impôt sur les bénéfices",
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
      result[index].profile = a.profile;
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
    const x = a.stamp;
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
        (y) => y.reference === x.reference || y.receipt === x.receipt,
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
  }
  if (a.type === "removeEmpty") {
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
