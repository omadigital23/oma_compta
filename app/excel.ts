import {
  annual,
  annexes,
  journal,
  periodBalance,
  totals,
  adjustments,
  status,
  schedule,
  plan,
  type Company,
} from "@/lib/books";
import { forms } from "@/lib/forms";
import write, { type Sheet, type Row } from "write-excel-file/browser";
type Value = string | number;
export function workbook(c: Company, year: number) {
  const sheets: Sheet<Blob>[] = [];
  function add(sheet: string, headers: string[], rows: Value[][]) {
    const header: Row = headers.map((value) => ({
      value,
      fontWeight: "bold",
      backgroundColor: "#10233F",
      color: "#FFFFFF",
    }));
    sheets.push({
      sheet,
      columns: headers.map((h) => ({
        width: /Libellé|Désignation|Rubrique|Intitulé|Détail|Adresse/.test(h)
          ? 48
          : 22,
      })),
      data: [
        header,
        ...rows.map((row) =>
          row.map((x) =>
            typeof x === "number" ? x : { type: String, value: x },
          ),
        ),
      ],
    });
  }
  const all = journal(c),
    period = all.filter((r) => r.date.startsWith(String(year))),
    day = new Date().toISOString().slice(0, 10),
    f = forms(c, year),
    info = c.yearInfo?.find((n) => n.year === year),
    n = annual(c, year);
  add(
    "Identification",
    ["Champ", "Détail"],
    [
      ["Société", c.profile.name],
      ["Adresse", c.profile.address],
      ["NINEA", c.profile.ninea],
      ["RCCM", c.profile.rccm],
      ["Régime", c.profile.regime],
      ["Exercice", year],
      ["Devise", "XOF"],
      [
        "Usage",
        "Préparation à contrôler avant report dans le modèle SEN-ETAFI",
      ],
      [
        "Périmètre",
        "Registres commerciaux et tiers toutes périodes. Livres et états de l’exercice sélectionné.",
      ],
      ["Trésorerie finale", n.cash],
      ...f.checks,
    ],
  );
  for (const s of f.sheets) add(s.name, s.headers, s.rows);
  add(
    "Annexes",
    ["Rubrique", "Détail"],
    [
      ["Inventaire", info?.inventory ?? ""],
      ["Notes", info?.notes ?? ""],
      ...annexes.map((k) => [k, info?.details?.[k] ?? "À examiner"]),
    ],
  );
  add(
    "Journal",
    ["Date", "Origine", "Libellé", "Débit", "Crédit", "Montant"],
    period.map((x) => [
      x.date,
      x.originalDate ?? "",
      x.label,
      x.debit,
      x.credit,
      x.value,
    ]),
  );
  const b = periodBalance(all, year + "-01-01", year + "-12-31");
  add(
    "Balance",
    ["Compte", "Intitulé", "Ouverture", "Débit", "Crédit", "Clôture"],
    b.map((x) => [
      x.code,
      c.accounts?.[x.code] ?? plan[x.code] ?? "",
      x.initial,
      x.debit,
      x.credit,
      x.closing,
    ]),
  );
  add(
    "Grand livre",
    ["Compte", "Date", "Libellé", "Débit", "Crédit", "Solde"],
    b.flatMap((x) => {
      let net = x.initial;
      const rows: Value[][] = [
        [x.code, year + "-01-01", "Ouverture", "", "", net],
      ];
      for (const r of period.filter(
        (r) =>
          !(r.opening && r.date === year + "-01-01") &&
          (r.debit === x.code || r.credit === x.code),
      )) {
        const debit = r.debit === x.code ? r.value : 0,
          credit = r.credit === x.code ? r.value : 0;
        net += debit - credit;
        rows.push([x.code, r.date, r.label, debit, credit, net]);
      }
      return rows;
    }),
  );
  for (const buy of [false, true])
    add(
      buy ? "Achats" : "Ventes",
      [
        "N°",
        "Référence",
        "Date",
        "Échéance",
        "Tiers",
        "NINEA",
        "HT",
        "TVA",
        "Total",
        "Avoirs",
        "Flux net",
        "Retenue",
        "Avance",
        "Solde",
        "État",
      ],
      c.docs
        .filter((d) => d.purchase === buy)
        .map((d) => {
          const t = totals(d),
            a = adjustments(d);
          return [
            d.number,
            d.supplierRef,
            d.date,
            d.due,
            d.party.name,
            d.party.ninea,
            t.ht,
            t.tax,
            t.gross,
            a.credited,
            a.cash,
            a.retained,
            d.prepaid ?? 0,
            d.number ? t.left : "",
            status(d, day),
          ];
        }),
    );
  add(
    "Lignes",
    ["Pièce", "Désignation", "Qté", "Prix", "Remise %"],
    c.docs.flatMap((d) =>
      d.lines.map((l) => [d.number, l.label, l.qty, l.price, l.discount]),
    ),
  );
  add(
    "Avoirs",
    ["N°", "Facture", "Date", "HT", "TVA", "Motif"],
    c.docs.flatMap((d) =>
      (d.credits ?? []).map((x) => [
        x.number,
        d.number,
        x.date,
        x.ht,
        x.tax,
        x.reason,
      ]),
    ),
  );
  add(
    "Règlements",
    ["Pièce", "Date", "Compte", "Montant", "Retenue", "Extourne"],
    c.docs.flatMap((d) => [
      ...d.payments.map((p) => [
        d.number,
        p.date,
        p.account,
        p.value,
        p.retained ?? 0,
        p.reversal?.date ?? "",
      ]),
      ...(d.refunds ?? []).map((p) => [
        d.number,
        p.date,
        p.account,
        -p.value,
        0,
        p.reference,
      ]),
    ]),
  );
  add(
    "Trésorerie",
    ["Date", "Libellé", "Flux", "Montant"],
    n.movements.map((x) => [x.date, x.label, x.group, x.amount]),
  );
  add(
    "Rapprochements",
    ["Banque", "Fin", "Solde", "Date", "Libellé", "Montant"],
    (c.statements ?? []).flatMap((x) =>
      x.lines.map((l) => [
        x.account,
        x.to,
        x.closing,
        l.date,
        l.label,
        l.value,
      ]),
    ),
  );
  add(
    "Tiers",
    ["Rôle", "Nom", "NINEA", "Adresse", "Téléphone", "Email"],
    (c.contacts ?? []).map((x) => [
      x.purchase ? "Fournisseur" : "Client",
      x.name,
      x.ninea,
      x.address,
      x.phone,
      x.email,
    ]),
  );
  add(
    "Devis et pro forma",
    ["Type", "N°", "Client", "Date", "Validité", "Total", "État"],
    (c.offers ?? []).map((x) => [
      x.kind,
      x.doc.number,
      x.doc.party.name,
      x.doc.date,
      x.doc.due,
      totals(x.doc).gross,
      x.cancelled ? "Annulé" : x.converted ? "Converti" : "En cours",
    ]),
  );
  add(
    "Amortissements",
    ["Bien", "Compte", "Année", "Dotation", "Cumul", "Valeur nette", "Statut"],
    c.assets.flatMap((a) =>
      schedule(a)
        .filter(
          (r) =>
            a.posted.includes(r.year) ||
            !a.events?.some(
              (x) => x.kind === "cession" && x.date <= r.year + "-12-31",
            ),
        )
        .map((r) => [
          a.name,
          a.account,
          r.year,
          r.value,
          r.total,
          r.book,
          a.posted.includes(r.year) ? "Validée" : "Prévision",
        ]),
    ),
  );
  add(
    "Plan",
    ["Compte", "Intitulé"],
    Object.entries({ ...plan, ...c.accounts }),
  );
  return write(sheets);
}
export async function exportBooks(
  c: Company,
  year = new Date().getUTCFullYear(),
) {
  await workbook(c, year).toFile("Comptabilite-" + year + ".xlsx");
}
