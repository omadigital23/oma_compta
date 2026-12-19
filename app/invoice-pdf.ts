import pdf from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type {
  Content,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";
import { adjustments, net, totals, type Doc } from "@/lib/books";
pdf.addVirtualFileSystem(fonts);
const ink = "#10233F",
  blue = "#1D4ED8",
  muted = "#485E77",
  line = "#DCE5EF";
const amount = (n: number) =>
  (n === 0 ? 0 : n).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ");
const date = (s: string) => s.split("-").reverse().join("/");
const tag = (text: string): Content => ({
  text,
  bold: true,
  fontSize: 8,
  characterSpacing: 1,
  color: blue,
  marginBottom: 6,
});
export function invoicePdf(d: Doc, logo: string) {
  const i = d.issuer,
    p = d.party,
    t = totals(d),
    a = adjustments(d),
    vat = i.regime === "TVA",
    offer = d.number.startsWith("DV-") || d.number.startsWith("PF-"),
    title = offer
      ? d.number.startsWith("DV-")
        ? "DEVIS"
        : "PRO FORMA"
      : d.purchase
        ? "ACHAT"
        : "FACTURE";
  const rule: Content = {
    canvas: [
      {
        type: "line",
        x1: 0,
        x2: 511,
        y1: 0,
        y2: 0,
        lineWidth: 1,
        lineColor: line,
      },
    ],
    margin: [0, 16],
  };
  const rows: TableCell[][] = [];
  function pair(label: string, n: number, strong = false) {
    rows.push(
      [label, amount(n) + (strong ? " F CFA" : "")].map(
        (text, j) =>
          ({
            text,
            alignment: j ? "right" : "left",
            bold: strong,
            color: strong ? "white" : ink,
            fillColor: strong ? ink : "#F1F5FA",
            fontSize: strong ? 11 : 9,
            margin: [4, 4],
          }) as TableCell,
      ),
    );
  }
  if (vat) {
    pair("Total HT", t.ht);
    pair("TVA " + d.rate + " %", t.tax);
  }
  pair(vat || i.regime === "CGU" ? "Total TTC" : "Total", t.gross, true);
  if (!offer && !d.voidDate) {
    if (a.credited) pair("Avoirs", a.credited);
    if (d.prepaid) pair("Avance", d.prepaid);
    if (a.retained) pair("Retenue", a.retained);
    if (a.cash || a.refunded)
      pair(d.purchase ? "Décaissé net" : "Encaissé net", a.cash);
    pair(t.left < 0 ? "À rembourser" : "Reste dû", Math.abs(t.left));
  }
  const notes = [
    offer && "Document commercial provisoire · Ne vaut pas facture.",
    !d.purchase &&
      i.invoicing === "external" &&
      "Document de gestion · Facturation électronique à traiter sur le dispositif externe.",
    d.exemption && "TVA · " + d.exemption,
    i.regime === "CGU" && "Contribution globale unique",
    d.advance && "Avance · " + d.advance,
    d.note,
  ]
    .filter(Boolean)
    .join("\n");
  const def: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [42, 46, 42, 66],
    info: { title: title + " " + d.number, author: i.name },
    defaultStyle: { fontSize: 10, color: ink, lineHeight: 1.22 },
    footer: (page, count) => ({
      margin: [42, 0],
      stack: [
        {
          canvas: [
            {
              type: "line",
              x1: 0,
              x2: 511,
              y1: 0,
              y2: 0,
              lineWidth: 1,
              lineColor: line,
            },
          ],
        },
        {
          columns: [
            { text: d.number + "   /   F CFA", bold: true, color: blue },
            { text: "Page " + page + " sur " + count, alignment: "right" },
          ],
          marginTop: 10,
          color: muted,
          fontSize: 8,
        },
      ],
    }),
    content: [
      {
        columns: [
          ...(i.sojif ? [{ svg: logo, width: 44, height: 44 }] : []),
          {
            width: "*",
            stack: [
              { text: i.name, bold: true, fontSize: 17 },
              { text: i.address, color: muted },
            ],
          },
          {
            width: 170,
            alignment: "right",
            stack: [
              { text: title, bold: true, fontSize: 23, characterSpacing: 1 },
              { text: d.number, bold: true, color: blue, fontSize: 12 },
            ],
          },
        ],
        columnGap: 12,
      },
      {
        text: [i.contact, i.sojif && "www.sojifconsulting.com"]
          .filter(Boolean)
          .join("   ·   "),
        marginTop: 9,
        color: muted,
        fontSize: 9,
      },
      {
        text: "NINEA " + i.ninea + (i.rccm ? "   ·   RCCM " + i.rccm : ""),
        fontSize: 9,
        color: muted,
        marginTop: 3,
      },
      rule,
      {
        columns: [
          {
            stack: [
              tag(d.purchase ? "FOURNISSEUR" : "FACTURÉ À"),
              { text: p.name, fontSize: 13, bold: true },
              p.address,
              p.ninea ? "NINEA " + p.ninea : "",
            ],
          },
          {
            width: 208,
            stack: [
              tag("DATES ET RÉFÉRENCES"),
              "Émission   " + date(d.date),
              (offer ? "Validité   " : "Échéance   ") + date(d.due),
              d.serviceDate
                ? "Prestation / livraison   " + date(d.serviceDate)
                : "",
              d.supplierRef,
            ],
          },
        ],
        columnGap: 20,
      },
      {
        text: d.voidDate
          ? "ANNULÉE LE " + date(d.voidDate) + " · " + d.voidReason
          : !t.left
            ? a.credited === t.gross
              ? "AVOIR TOTAL"
              : "PAYÉE"
            : "",
        bold: true,
        color: d.voidDate ? "#BB2834" : blue,
        marginTop: 8,
      },
      {
        margin: [0, 14, 0, 16],
        table: {
          widths: ["*", 46, 80, 46, 85],
          headerRows: 1,
          body: [
            ["Désignation", "Qté", "Prix unitaire", "Remise", "Montant"].map(
              (text, j) =>
                ({
                  text,
                  alignment: j ? "right" : "left",
                  fillColor: ink,
                  color: "white",
                  bold: true,
                  fontSize: 9,
                }) as TableCell,
            ),
            ...d.lines.map((l) =>
              [
                l.label,
                l.qty.toLocaleString("fr-FR"),
                amount(l.price),
                l.discount + " %",
                amount(net(l)),
              ].map(
                (text, j) =>
                  ({
                    text,
                    alignment: j ? "right" : "left",
                    fontSize: 9,
                    bold: j === 4,
                  }) as TableCell,
              ),
            ),
          ],
        },
        layout: {
          hLineWidth: () => 0.6,
          hLineColor: () => line,
          vLineWidth: () => 0,
          paddingTop: () => 9,
          paddingBottom: () => 9,
          paddingLeft: () => 7,
          paddingRight: () => 7,
        },
      },
      {
        columns: [
          { stack: [tag("DEVISE"), "Franc CFA (XOF)"] },
          {
            width: 262,
            table: { widths: ["*", "*"], body: rows, dontBreakRows: true },
            layout: "noBorders",
            unbreakable: true,
          },
        ],
      },
      ...(notes
        ? [rule, tag("MENTIONS ET CONDITIONS"), { text: notes, color: muted }]
        : []),
    ],
  };
  return pdf.createPdf(def);
}
export async function downloadInvoice(d: Doc) {
  let logo = "";
  if (d.issuer.sojif) {
    const response = await fetch("/sojif-mark.svg");
    if (!response.ok) throw Error();
    logo = await response.text();
  }
  await invoicePdf(d, logo).download(d.number + ".pdf");
}
