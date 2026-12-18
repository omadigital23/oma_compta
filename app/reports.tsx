import { useState, type ReactNode } from "react";
import {
  plan,
  balance,
  periodBalance,
  nextDay,
  journal,
  schedule,
  sum,
  type Company,
  type Asset,
} from "@/lib/books";
import { money, today, fr, type Save } from "./documents";
export function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: ReactNode[][];
}) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="p-8 text-center">Aucune opération à afficher.</p>
      )}
    </div>
  );
}
export function Assets({ c, save }: { c: Company; save: Save }) {
  const [editing, setEditing] = useState<number>();
  const item = editing === undefined ? undefined : c.assets[editing];
  return (
    <>
      <form
        key={editing ?? "new"}
        id="asset-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          if (
            await save({
              type: "asset",
              index: editing,
              asset: {
                name: String(f.get("name")),
                account: f.get("account") as Asset["account"],
                date: String(f.get("date")),
                years: Number(f.get("years")),
                value: Number(f.get("value")),
                residual: Number(f.get("residual")),
                component: String(f.get("component")),
                posted: [],
              },
            })
          ) {
            form.reset();
            setEditing(undefined);
          }
        }}
      >
        <h2>Amortissement linéaire</h2>
        <label>
          Composant ou référence du bien principal
          <input name="component" defaultValue={item?.component} />
        </label>
        <p>
          Prorata en jours réels. Utilisez une fiche par composant et validez
          l’acquisition une seule fois. Les dotations sont à valider après
          chaque fin d’année.
        </p>
        <div className="grid2">
          <label>
            Bien
            <input required name="name" defaultValue={item?.name} />
          </label>
          <label>
            Catégorie
            <select name="account" defaultValue={item?.account}>
              <option value="244">244 · Matériel de bureau</option>
              <option value="245">245 · Transport</option>
              <option value="231">231 · Bâtiment</option>
            </select>
          </label>
          <label>
            Mise en service
            <input
              required
              type="date"
              name="date"
              defaultValue={item?.date}
              min="1900-01-01"
              max={today()}
            />
          </label>
          <label>
            Coût d’entrée
            <input
              required
              type="number"
              min="1"
              name="value"
              defaultValue={item?.value}
            />
          </label>
          <label>
            Valeur résiduelle
            <input
              required
              type="number"
              min="0"
              defaultValue={item?.residual ?? 0}
              name="residual"
            />
          </label>
          <label>
            Durée en années
            <input
              required
              type="number"
              min="1"
              max="80"
              name="years"
              defaultValue={item?.years}
            />
          </label>
        </div>
        <button>{item ? "Mettre à jour" : "Créer le tableau"}</button>
        {item && (
          <button
            type="button"
            className="soft"
            onClick={() => setEditing(undefined)}
          >
            Annuler
          </button>
        )}
      </form>
      {c.assets.map((a, index) => (
        <section key={index}>
          <h2>
            {a.name} · {a.component}
          </h2>
          {a.events?.map((x, i) => (
            <p key={i}>
              {fr(x.date)} · {x.label} ·{" "}
              {x.items
                .map((t) => t.debit + " / " + t.credit + " " + money(t.value))
                .join(" · ")}
            </p>
          ))}
          {!a.events?.some((x) => x.kind === "cession") && (
            <details className="hide">
              <summary>Acquisition, dépréciation ou cession</summary>
              <p>
                Pour une cession, vérifiez les dotations déjà passées et les
                régularisations de l’exercice. La créance 485 se règle au
                journal.
              </p>
              <form
                className="grid2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    f = new FormData(form),
                    kind = f.get("kind") as
                      "acquisition" | "depreciation" | "cession",
                    value = Number(f.get("value")),
                    tax = Number(f.get("tax")),
                    date = String(f.get("date"));
                  const dot = sum(
                      schedule(a)
                        .filter((r) => a.posted.includes(r.year))
                        .map((r) => r.value),
                    ),
                    loss = sum(
                      (a.events ?? [])
                        .filter((x) => x.kind === "depreciation")
                        .map((x) => x.items[0].value),
                    ),
                    imp = "29" + a.account.slice(1);
                  if (
                    (kind === "depreciation" && tax) ||
                    (kind === "acquisition" && value)
                  )
                    return alert(
                      "Indiquez uniquement la TVA pour l’acquisition et uniquement la perte pour la dépréciation.",
                    );
                  const items = (
                    kind === "acquisition"
                      ? [
                          { debit: a.account, credit: "481", value: a.value },
                          { debit: "4451", credit: "481", value: tax },
                        ]
                      : kind === "depreciation"
                        ? [{ debit: "6914", credit: imp, value }]
                        : [
                            {
                              debit: "28" + a.account.slice(1),
                              credit: a.account,
                              value: dot,
                            },
                            { debit: imp, credit: a.account, value: loss },
                            {
                              debit: "812",
                              credit: a.account,
                              value: a.value - dot - loss,
                            },
                            { debit: "485", credit: "822", value },
                            { debit: "485", credit: "4431", value: tax },
                          ]
                  ).filter((i) => i.value);
                  if (
                    items.length &&
                    confirm(
                      "Valider ces écritures ? " +
                        items
                          .map(
                            (i) =>
                              i.debit +
                              " / " +
                              i.credit +
                              " · " +
                              money(i.value),
                          )
                          .join(", "),
                    ) &&
                    (await save({
                      type: "assetEvent",
                      index,
                      event: {
                        date,
                        kind,
                        label: String(f.get("label")),
                        items,
                      },
                    }))
                  )
                    form.reset();
                }}
              >
                <label>
                  Opération
                  <select name="kind">
                    {!a.events?.length && (
                      <option value="acquisition">
                        Acquisition au coût de la fiche
                      </option>
                    )}
                    <option value="depreciation">Dépréciation</option>
                    <option value="cession">
                      Cession hors activités ordinaires
                    </option>
                  </select>
                </label>
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    required
                    min={a.date}
                    max={today()}
                    defaultValue={today()}
                  />
                </label>
                <label>
                  Pièce et motif
                  <input required name="label" />
                </label>
                <label>
                  Perte ou prix de cession HT
                  <input name="value" type="number" min="0" defaultValue="0" />
                </label>
                <label>
                  TVA applicable
                  <input name="tax" type="number" min="0" defaultValue="0" />
                </label>
                <button>Contrôler et valider</button>
              </form>
            </details>
          )}
          {!a.events?.length && !a.posted.length && editing === undefined && (
            <div className="bar hide">
              <button
                className="soft"
                onClick={() => {
                  setEditing(index);
                  window.scrollTo(0, 0);
                }}
              >
                Modifier
              </button>
              <button
                className="soft"
                onClick={() => {
                  if (
                    confirm(
                      "Supprimer ce tableau sans dotation comptabilisée ?",
                    )
                  )
                    void save({ type: "removeAsset", index });
                }}
              >
                Supprimer
              </button>
            </div>
          )}
          <p>
            {fr(a.date)} · {money(a.value)} · {a.years} ans
          </p>
          <Table
            headers={[
              "Exercice",
              "Dotation",
              "Cumul",
              "Valeur nette",
              "Journal",
            ]}
            rows={schedule(a)
              .filter(
                (r) =>
                  !a.events?.some(
                    (x) =>
                      x.kind === "cession" &&
                      x.date <= r.year + "-12-31" &&
                      !a.posted.includes(r.year),
                  ),
              )
              .map((r) => [
                r.year,
                money(r.value),
                money(r.total),
                money(r.book),
                a.posted.includes(r.year) ? (
                  "Validée"
                ) : editing === undefined &&
                  r.year + "-12-31" <= today() &&
                  r.value ? (
                  <button
                    onClick={() => save({ type: "post", index, year: r.year })}
                  >
                    Comptabiliser
                  </button>
                ) : (
                  "Prévision"
                ),
              ])}
          />
        </section>
      ))}
    </>
  );
}
export function Reports({
  c,
  save,
  page = 2,
}: {
  page?: number;
  c: Company;
  save: Save;
}) {
  const [from, start] = useState(""),
    [to, end] = useState(""),
    [code, select] = useState(
      page === 19 ? (balance(journal(c))[0]?.code ?? "") : "",
    );
  const all = journal(c),
    rows = all.filter(
      (r) => (!from || r.date >= from) && (!to || r.date <= to),
    ),
    b = balance(rows);
  const general = from && to && from > to ? [] : periodBalance(all, from, to);
  const last = c.closures?.at(-1)?.through;
  const first = last ? nextDay(last) : all[0]?.date;
  const through = first
    ? new Date(Date.UTC(+first.slice(0, 4), +first.slice(5, 7), 0))
        .toISOString()
        .slice(0, 10)
    : "";
  const net = (prefix: string) =>
    sum(b.filter((x) => x.code.startsWith(prefix)).map((x) => x.net));
  const ledger = rows.filter((r) => [r.debit, r.credit].includes(code));
  const opening =
    balance(all.filter((r) => r.date < from)).find((x) => x.code === code)
      ?.net ?? 0;
  return (
    <>
      <details className="hide">
        <summary>
          Clôture mensuelle {last ? "· jusqu’au " + fr(last) : ""}
        </summary>
        <p>
          Le verrouillage est irréversible. Vérifiez le journal, les pièces et
          la balance. Les opérations tardives seront reportées au premier jour
          ouvert avec leur date d’origine. La clôture de décembre solde les
          comptes de résultat après validation de l’inventaire et des notes dans
          Exercice.
        </p>
        {through && through < today() ? (
          <button
            onClick={() => {
              if (
                confirm(
                  "Verrouiller définitivement le journal jusqu’au " +
                    fr(through) +
                    " inclus ?",
                )
              )
                void save({ type: "closeMonth", through });
            }}
          >
            Clôturer au {fr(through)}
          </button>
        ) : (
          <p>Aucun mois terminé à clôturer.</p>
        )}
        {c.closures?.map((x) => (
          <p key={x.through}>
            Période au {fr(x.through)} · clôturée le {fr(x.recorded)}
          </p>
        ))}
      </details>
      <details className="hide">
        <summary>+ Saisir une écriture manuelle</summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form);
            if (
              await save({
                type: "entry",
                entry: {
                  date: String(f.get("date")),
                  label: String(f.get("label")),
                  debit: String(f.get("debit")),
                  credit: String(f.get("credit")),
                  value: Number(f.get("value")),
                },
              })
            )
              form.reset();
          }}
        >
          <div className="grid2">
            <label>
              Date
              <input
                type="date"
                name="date"
                defaultValue={today()}
                max={today()}
                required
              />
            </label>
            <label>
              Libellé et référence de pièce
              <input name="label" required />
            </label>
            <label>
              Compte au débit
              <datalist id="plan">
                {Object.entries({ ...plan, ...c.accounts }).filter(([code]) => /^[1-8]\d{1,9}$/.test(code)).map(
                  ([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ),
                )}
              </datalist>
              <input
                list="plan"
                required
                pattern="[1-8][0-9]{1,9}"
                name="debit"
              />
            </label>
            <label>
              Compte au crédit
              <input
                required
                pattern="[1-8][0-9]{1,9}"
                list="plan"
                name="credit"
              />
            </label>
            <label>
              Montant FCFA
              <input required type="number" min="1" name="value" />
            </label>
            <button>Comptabiliser</button>
          </div>
        </form>
      </details>
      {!!c.entries.length && (
        <details className="hide">
          <summary>Corriger une écriture manuelle</summary>
          <Table
            headers={["Date", "Libellé", "Montant", "Correction"]}
            rows={c.entries.map((e, index) => [
              fr(e.date),
              e.label,
              money(e.value),
              e.reversal ? (
                "Extournée le " + fr(e.reversal.date)
              ) : (
                <button
                  key={index}
                  onClick={() => {
                    const reason = prompt(
                      "Motif de l’extourne à la date du jour",
                    );
                    if (reason?.trim())
                      void save({ type: "reverseEntry", reason, index });
                  }}
                >
                  Extourner
                </button>
              ),
            ])}
          />
        </details>
      )}
      <div className="grid2">
        <label>
          Du
          <input
            type="date"
            value={from}
            max={to || today()}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          Au
          <input
            type="date"
            min={from}
            value={to}
            onChange={(e) => end(e.target.value)}
          />
        </label>
      </div>
      {page === 20 && (
        <section>
          <h2>Balance générale</h2>
          <p>
            {from ? "Du " + fr(from) : "Depuis la première écriture"} ·{" "}
            {to ? "Au " + fr(to) : "Toutes dates"} · FCFA
          </p>
          {from && to && from > to && (
            <p role="alert">Corrigez les dates de la période.</p>
          )}
          <Table
            headers={[
              "Compte",
              "Ouverture D",
              "Ouverture C",
              "Mouvements D",
              "Mouvements C",
              "Clôture D",
              "Clôture C",
            ]}
            rows={general.map((x) => [
              x.code,
              money(Math.max(0, x.initial)),
              money(Math.max(0, -x.initial)),
              money(x.debit),
              money(x.credit),
              money(Math.max(0, x.closing)),
              money(Math.max(0, -x.closing)),
            ])}
          />
          <h3>
            Débits {money(sum(b.map((x) => x.debit)))} · Crédits{" "}
            {money(sum(b.map((x) => x.credit)))}
          </h3>
          <p>
            Mouvements comptables indicatifs, hors calcul de déclaration. TVA
            facturée {money(-net("443"))} · TVA enregistrée en 445{" "}
            {money(net("445"))} · Produits moins charges (classes 7 et 6){" "}
            {money(
              -sum(
                balance(rows.filter((r) => !r.closing))
                  .filter((x) => /^[67]/.test(x.code))
                  .map((x) => x.net),
              ),
            )}
          </p>
        </section>
      )}
      {page !== 20 && (
        <section>
          <div className="bar">
            <h2>{code ? "Grand livre · " + code : "Journal général"}</h2>
            <select
              aria-label="Compte du grand livre"
              value={code}
              onChange={(e) => select(e.target.value)}
            >
              {page !== 19 && <option value="">Tous les comptes</option>}
              {balance(all).map((x) => (
                <option key={x.code}>{x.code}</option>
              ))}
            </select>
          </div>
          {code && (
            <p>
              Ouverture {money(opening)} · Clôture {money(opening + netExact())}{" "}
              (débit positif)
            </p>
          )}
          <Table
            headers={[
              "Date comptable",
              "Date d’origine",
              "Pièce",
              "Débit",
              "Crédit",
              "Montant",
            ]}
            rows={(code ? ledger : rows).map((r) => [
              fr(r.date),
              r.originalDate ? fr(r.originalDate) : "—",
              r.label,
              r.debit,
              r.credit,
              money(r.value),
            ])}
          />
        </section>
      )}
    </>
  );
  function netExact() {
    return b.find((x) => x.code === code)?.net ?? 0;
  }
}
