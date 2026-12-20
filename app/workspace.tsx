import { useState, type FormEvent } from "react";
import {
  annual,
  annexes,
  vatMonth,
  missingReceipts,
  plan,
  company,
  journal,
  sum,
  totals,
  type Company,
} from "@/lib/books";
import { money, fr, today, type Save } from "./documents";
import { forms } from "@/lib/forms";
import { Table } from "./reports";
function download(value: unknown, file: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    value instanceof Blob
      ? value
      : new Blob([JSON.stringify(value, null, 2)], {
          type: "application/json",
        }),
  );
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const field = (
  name: string,
  label: string,
  type = "text",
  value?: number | string,
  optional = false,
) => (
  <label>
    {label}
    <input
      name={name}
      type={type}
      required={!optional}
      defaultValue={value}
      max={type === "date" ? today() : undefined}
    />
  </label>
);
function submit(fn: (f: Record<string, string>) => Promise<boolean>) {
  return async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (
      await fn(Object.fromEntries(new FormData(form)) as Record<string, string>)
    )
      form.reset();
  };
}
async function digest(bytes: Uint8Array<ArrayBuffer>) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export function Workspace({
  c,
  page,
  save,
  bytes,
  fetchFile,
}: {
  c: Company;
  page: number;
  save: Save;
  bytes: number;
  fetchFile: (hash: string) => Promise<string>;
}) {
  const [year, select] = useState(+today().slice(0, 4)),
    [month, period] = useState(today().slice(0, 7)),
    [message, notify] = useState("");
  const names = { ...plan, ...c.accounts };
  if (page === 7)
    return (
      <section>
        <h2>Justificatifs</h2>
        <p>
          Capacité des dossiers utilisée à {(bytes / 40000).toFixed(2)} % hors
          justificatifs. Conservez une copie indépendante des fichiers et de
          l’export des sociétés.
        </p>
        <form
          className="grid2 hide"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form),
              file = f.get("file") as File;
            if (!file.size || file.size > 2000000)
              return notify("Choisissez un fichier de 2 Mo maximum.");
            const data = new Uint8Array(await file.arrayBuffer()),
              hash = await digest(data);
            let raw = "";
            for (let i = 0; i < data.length; i += 8192)
              raw += String.fromCharCode(...data.subarray(i, i + 8192));
            if (
              await save({
                type: "evidence",
                item: {
                  file: file.name,
                  size: file.size,
                  date: String(f.get("date")),
                  reference: String(f.get("reference")),
                  hash,
                },
                content: btoa(raw),
              })
            ) {
              form.reset();
              notify("Pièce enregistrée.");
            }
          }}
        >
          {field("reference", "Référence de la pièce")}
          {field("date", "Date", "date", today())}
          <label>
            PDF ou image
            <input
              name="file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              required
            />
          </label>
          <button>Archiver</button>
        </form>
        <Table
          headers={["Date", "Pièce", "Fichier", "Intégrité SHA-256"]}
          rows={(c.evidence ?? []).map((x) => [
            fr(x.date),
            x.reference,
            <button
              key={x.hash}
              onClick={async () => {
                try {
                  const data = Uint8Array.from(
                    atob(await fetchFile(x.hash)),
                    (s) => s.charCodeAt(0),
                  );
                  if ((await digest(data)) !== x.hash) throw Error();
                  download(new Blob([data]), x.file);
                  notify("Empreinte vérifiée.");
                } catch {
                  notify("Fichier inaccessible ou empreinte incorrecte.");
                }
              }}
            >
              {x.file}
            </button>,
            <small key={x.hash} className="break-all">
              {x.hash}
            </small>,
          ])}
        />
        <label>
          Contrôler une sauvegarde JSON sans modifier le dossier
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const value = JSON.parse(await f.text());
                if (value.version !== 1) throw Error();
                const list = company.array().parse(value.companies);
                notify(
                  "Relecture locale réussie · " +
                    list.length +
                    " dossier(s) · " +
                    sum(list.map((x) => journal(x).length)) +
                    " mouvements. Fichiers à conserver séparément.",
                );
              } catch {
                notify("Sauvegarde illisible ou incompatible.");
              }
            }}
          />
        </label>
        <p role="status">{message}</p>
      </section>
    );
  if (page === 6) {
    const tax = vatMonth(c, month),
      f = c.fiscal?.find((x) => x.month === month);
    const invoices = c.docs
      .filter((d) => d.number && !d.voidDate && !d.purchase)
      .flatMap((d) => [
        {
          external: d.issuer.invoicing === "external",
          reference: d.number,
          date: d.date,
          amount: totals(d).gross,
        },
        ...(d.credits ?? []).map((x) => ({
          reference: x.number,
          external: d.issuer.invoicing === "external",
          date: x.date,
          amount: -x.ht - x.tax,
        })),
      ]);
    return (
      <>
        <details className="hide">
          <summary>Nouvelle avance sur prestation</summary>
          <form
            className="grid2"
            onSubmit={submit((x) =>
              save({
                type: "advance",
                advance: {
                  date: x.date,
                  reference: x.reference,
                  name: x.name,
                  purchase: x.direction === "out",
                  ht: +x.ht,
                  tax: +x.tax,
                  account: x.account as "521",
                },
              }),
            )}
          >
            {field("date", "Date", "date", today())}
            {field("reference", "Référence unique")}
            {field("name", "Nom exact du tiers")}
            <label>
              Flux
              <select name="direction">
                <option value="in">Reçu du client</option>
                <option value="out">Versé au fournisseur</option>
              </select>
            </label>
            {field("ht", "Base hors taxe", "number")}
            {field("tax", "TVA applicable", "number", 0)}
            <select name="account">
              <option value="521">Banque</option>
              <option value="5711">Caisse</option>
              <option value="552">Mobile</option>
            </select>
            <button>Comptabiliser</button>
          </form>
        </details>
        <section>
          <h2>Avances</h2>
          <Table
            headers={["Date", "Référence", "Tiers", "Montant", "Imputation"]}
            rows={(c.advances ?? []).map((a) => [
              fr(a.date),
              a.reference,
              a.name,
              money((a.purchase ? -1 : 1) * (a.ht + a.tax)),
              c.docs.find(
                (d) => d.number && !d.voidDate && d.advance === a.reference,
              )?.number ?? "Disponible",
            ])}
          />
        </section>
        <section>
          <h2>Préparation mensuelle · {month}</h2>
          {missingReceipts(c).length > 0 && (
            <details>
              <summary>
                Récépissés manquants toutes périodes (
                {missingReceipts(c).length})
              </summary>
              {missingReceipts(c).join(", ")}. Complétez les références du mois
              avant de verrouiller le dépôt.
            </details>
          )}
          <p>
            Récépissés externes à renseigner sur la période ·{" "}
            {missingReceipts(c, month).length}
          </p>
          <input
            className="hide"
            type="month"
            max={today().slice(0, 7)}
            value={month}
            onChange={(e) => {
              if (e.target.value) period(e.target.value);
            }}
          />
          <p>
            Retenues subies (4492) {money(tax.withheld)} · À reverser (447){" "}
            {money(tax.payable)}
          </p>
          {c.profile.regime === "TVA" && (
            <>
              <p>
                TVA facturée {money(tax.collected)} · TVA sur achats{" "}
                {money(tax.deductible)}
              </p>
              <form
                key={JSON.stringify([month, f])}
                onSubmit={submit(async (x) => {
                  if (
                    x.receipt &&
                    !confirm(
                      "Verrouiller cette préparation avec le récépissé obtenu ?",
                    )
                  )
                    return false;
                  return save({
                    type: "fiscal",
                    info: {
                      month,
                      prior: +x.prior,
                      excluded: +x.excluded,
                      adjustment: +x.adjustment,
                      basis: x.basis,
                      receipt: x.receipt,
                    },
                  });
                })}
              >
                <fieldset disabled={!!f?.receipt} className="grid2">
                  {field("prior", "Crédit antérieur", "number", f?.prior ?? 0)}
                  {field(
                    "excluded",
                    "TVA non déductible",
                    "number",
                    f?.excluded ?? 0,
                  )}
                  {field(
                    "adjustment",
                    "Régularisation signée",
                    "number",
                    f?.adjustment ?? 0,
                  )}
                  {field(
                    "basis",
                    "Justification et exigibilité",
                    "text",
                    f?.basis,
                  )}
                  {field(
                    "receipt",
                    "Récépissé après dépôt externe",
                    "text",
                    f?.receipt,
                    true,
                  )}
                  {!f?.receipt && <button>Enregistrer et calculer</button>}
                </fieldset>
              </form>
              <h3>
                {tax.due < 0 ? "Crédit" : "TVA à payer"} ·{" "}
                {money(Math.abs(tax.due))} ·{" "}
                {f?.receipt
                  ? "Dépôt renseigné"
                  : f
                    ? "Préparation enregistrée"
                    : "Estimation brute"}
              </h3>
            </>
          )}
          <p>
            Vérifiez les comptes, les dates d’exigibilité et les droits à
            déduction. Aucune transmission automatique à la DGID.{" "}
            <a
              href="https://www.dgid.sn/contact"
              target="_blank"
              rel="noreferrer"
            >
              Vérifier les modalités auprès de la DGID
            </a>
          </p>
          <button
            className="hide"
            onClick={() =>
              download(
                {
                  issuer: c.profile,
                  month,
                  tax,
                  preparation: f,
                  ventes: c.docs
                    .filter(
                      (d) =>
                        !d.purchase &&
                        d.number &&
                        (d.date.startsWith(month) ||
                          d.credits?.some((x) => x.date.startsWith(month))),
                    )
                    .map((d) => ({ ...d, totals: totals(d) })),
                  receipts: c.receipts,
                },
                "registre-" + month + ".json",
              )
            }
          >
            Exporter le registre JSON
          </button>
          <Table
            headers={["Date", "Référence", "Montant", "Récépissé externe"]}
            rows={invoices
              .filter((x) => x.date.startsWith(month))
              .map((x) => [
                fr(x.date),
                x.reference,
                money(x.amount),
                c.receipts?.find((r) => r.reference === x.reference)
                  ?.receipt ?? (
                  <form
                    key={x.reference}
                    onSubmit={submit((a) =>
                      save({
                        type: "receipt",
                        stamp: {
                          reference: x.reference,
                          date: a.date,
                          receipt: a.receipt,
                        },
                      }),
                    )}
                  >
                    {field("date", "Date", "date", today())}
                    {field("receipt", "Identifiant")}
                    <button>Associer</button>
                  </form>
                ),
              ])}
          />
        </section>
      </>
    );
  }

  const fiscalForms = forms(c, year),
    n = annual(c, year),
    p = annual(c, year - 1),
    info = c.yearInfo?.find((x) => x.year === year),
    locked = (c.closures?.at(-1)?.through ?? "") >= year + "-12-31";
  const compare = (a: typeof n.accounts, b: typeof p.accounts) => (
    <Table
      headers={["Compte", String(year), String(year - 1)]}
      rows={[...new Set([...a, ...b].map((x) => x.code))]
        .sort()
        .map((code) => [
          code + " " + (names[code] ?? ""),
          money(a.find((x) => x.code === code)?.net ?? 0),
          money(b.find((x) => x.code === code)?.net ?? 0),
        ])}
    />
  );
  return (
    <>
      {!c.opening &&
        !c.docs.length &&
        !c.entries.length &&
        !c.assets.length &&
        !c.advances?.length && (
          <details className="hide" id="initial-series">
            <summary>Reprise initiale et numéro de départ</summary>
            <form
              onSubmit={submit(async (x) => {
                if (!confirm("Valider définitivement la reprise ?"))
                  return false;
                return save({
                  type: "opening",
                  opening: {
                    date: x.date,
                    firstInvoice: +x.first,
                    items: x.items.trim()
                      ? x.items
                          .trim()
                          .split(/\r?\n/)
                          .map((line) => {
                            const [code, net, ...extra] = line
                              .trim()
                              .split(/[;\s]+/);
                            return { code, net: extra.length ? NaN : +net };
                          })
                      : [],
                  },
                });
              })}
            >
              {field("date", "Date de reprise", "date", today())}
              {field("first", "Prochain numéro de facture", "number", 1)}
              <label>
                Un compte par ligne suivi du solde en francs. Débit positif et
                crédit négatif. Laissez vide pour une série sans reprise de
                soldes.
                <textarea name="items" />
              </label>
              <button>Valider la reprise</button>
            </form>
          </details>
        )}

      <section>
        <div className="bar">
          <h2>
            Exercice {year} · {locked ? "Clôturé" : "En cours"}
          </h2>
          <input
            className="hide"
            aria-label="Année"
            type="number"
            min="1901"
            max={today().slice(0, 4)}
            defaultValue={year}
            onChange={(e) => {
              if (+e.target.value >= 1901 && e.target.validity.valid)
                select(+e.target.value);
            }}
          />
          <button
            className="hide"
            onClick={() =>
              download({ year, n, p, info }, "exercice-" + year + ".json")
            }
          >
            Exporter en JSON
          </button>
          <button
            className="hide"
            onClick={async () => {
              try {
                await (await import("./excel")).exportBooks(c, year);
              } catch {
                alert("Export Excel impossible.");
              }
            }}
          >
            Classeur Excel {year}
          </button>
        </div>
        <p>
          États de travail, soldes débiteurs positifs. Vérifiez les
          reclassements et les rubriques avant le dépôt.
        </p>
        <p>
          Préparation du système normal · Les rubriques calculées sont à
          contrôler, notamment les flux indirects et les comptes personnalisés.
          Reportez les montants vérifiés dans le modèle en vigueur sur{" "}
          <a
            href="https://sen-etafi.dgid.sn/etafiV3"
            target="_blank"
            rel="noreferrer"
          >
            SEN-ETAFI
          </a>
          .
        </p>
        {fiscalForms.checks.map(([k, v]) => (
          <p key={k} role={v ? "alert" : undefined}>
            {k} · {money(v)}
          </p>
        ))}
        {fiscalForms.sheets.map((s) => (
          <details key={s.name} className="sheet">
            <summary>{s.name} · N et N−1</summary>
            <Table
              headers={s.headers}
              rows={s.rows.map((row) =>
                row.map((x) => (typeof x === "number" ? money(x) : x)),
              )}
            />
          </details>
        ))}
        <h3>
          Bilan · Actif {money(n.assets)} · Passif avec résultat{" "}
          {money(n.liabilities)}
        </h3>
        {n.assets !== n.liabilities && (
          <strong>Écart de bilan · Vérifiez les clôtures antérieures.</strong>
        )}
        {compare(
          n.accounts.filter((x) => /^[1-5]/.test(x.code)),
          p.accounts.filter((x) => /^[1-5]/.test(x.code)),
        )}
        <h3>
          Résultat {money(n.result)} · Précédent {money(p.result)}
        </h3>
        {compare(n.profit, p.profit)}
        <h3>Flux de trésorerie</h3>
        <Table
          headers={["Flux", String(year), String(year - 1)]}
          rows={[
            "Ouverture",
            "Activité",
            "Investissement",
            "Financement",
            "Fin",
          ].map((g) => [
            g,
            ...[n, p].map((a) =>
              money(
                g === "Ouverture"
                  ? a.opening
                  : g === "Fin"
                    ? a.cash
                    : sum(
                        a.movements
                          .filter((m) => m.group === g)
                          .map((m) => m.amount),
                      ),
              ),
            ),
          ])}
        />
        <h3>Journal de trésorerie · Aide au SMT</h3>
        <Table
          headers={["Date", "Libellé", "Recettes", "Dépenses"]}
          rows={n.movements.map((x) => [
            fr(x.date),
            x.label,
            x.amount > 0 ? money(x.amount) : "",
            x.amount < 0 ? money(-x.amount) : "",
          ])}
        />
        <h3>Livre d’inventaire et notes annexes</h3>
        {info && (
          <div className="whitespace-pre-wrap">
            <h4>Inventaire</h4>
            {info.inventory}
            <h4>Notes</h4>
            {info.notes}
            {Object.entries(info.details ?? {}).map(([k, v]) => (
              <div key={k}>
                <strong>{k}</strong>
                <p>{v}</p>
              </div>
            ))}
          </div>
        )}
        {!locked && (
          <form
            className="hide"
            key={JSON.stringify([year, info])}
            onSubmit={submit((x) =>
              save({
                type: "inventory",
                info: {
                  year,
                  inventory: x.inventory,
                  notes: x.notes,
                  details: Object.fromEntries(
                    annexes.map((k) => [k, x[k]]).filter(([, v]) => v?.trim()),
                  ),
                },
              }),
            )}
          >
            <label>
              Stocks, immobilisations, créances, dettes et écarts
              <textarea
                name="inventory"
                required
                defaultValue={info?.inventory}
              />
            </label>
            <label>
              Méthodes, engagements et faits significatifs
              <textarea name="notes" required defaultValue={info?.notes} />
            </label>
            <details>
              <summary>Préparer les notes par rubrique</summary>
              <p>
                Documentez les postes applicables et justifiez ceux qui sont
                sans objet. Joignez les tableaux détaillés dans Archives.
              </p>
              {annexes.map((k) => (
                <label key={k}>
                  {k}
                  <textarea name={k} defaultValue={info?.details?.[k]} />
                </label>
              ))}
            </details>
            <button>Enregistrer pour {year}</button>
          </form>
        )}
      </section>
    </>
  );
}
