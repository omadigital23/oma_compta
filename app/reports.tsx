import { useState, type ReactNode } from "react";
import {
  balance,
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
        <p>
          Prorata en jours réels. Enregistrez l’acquisition séparément au
          journal. Les dotations sont à valider après chaque fin d’année.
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
          <h2>{a.name}</h2>
          {!a.posted.length && editing === undefined && (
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
            rows={schedule(a).map((r) => [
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
export function Reports({ c, save }: { c: Company; save: Save }) {
  const [from, start] = useState(""),
    [to, end] = useState(""),
    [code, select] = useState("");
  const all = journal(c),
    rows = all.filter(
      (r) => (!from || r.date >= from) && (!to || r.date <= to),
    ),
    b = balance(rows);
  const net = (prefix: string) =>
    sum(b.filter((x) => x.code.startsWith(prefix)).map((x) => x.net));
  const ledger = rows.filter((r) => [r.debit, r.credit].includes(code));
  const opening =
    balance(all.filter((r) => r.date < from)).find((x) => x.code === code)
      ?.net ?? 0;
  return (
    <>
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
              <input required pattern="[1-8][0-9]{1,9}" name="debit" />
            </label>
            <label>
              Compte au crédit
              <input required pattern="[1-8][0-9]{1,9}" name="credit" />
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
      <section>
        <h2>Balance des mouvements</h2>
        <Table
          headers={[
            "Compte",
            "Débit",
            "Crédit",
            "Solde débiteur",
            "Solde créditeur",
          ]}
          rows={b.map((x) => [
            x.code,
            money(x.debit),
            money(x.credit),
            money(Math.max(x.net, 0)),
            money(Math.max(-x.net, 0)),
          ])}
        />
        <h3>
          Débits {money(sum(b.map((x) => x.debit)))} · Crédits{" "}
          {money(sum(b.map((x) => x.credit)))}
        </h3>
        <p>
          TVA facturée {money(-net("443"))} · TVA récupérable{" "}
          {money(net("445"))} · Produits moins charges (classes 7 et 6){" "}
          {money(-net("7") - net("6"))}
        </p>
      </section>
      <section>
        <div className="bar">
          <h2>{code ? "Grand livre · " + code : "Journal général"}</h2>
          <select value={code} onChange={(e) => select(e.target.value)}>
            <option value="">Tous les comptes</option>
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
          headers={["Date", "Pièce", "Débit", "Crédit", "Montant"]}
          rows={(code ? ledger : rows).map((r) => [
            fr(r.date),
            r.label,
            r.debit,
            r.credit,
            money(r.value),
          ])}
        />
      </section>
    </>
  );
  function netExact() {
    return b.find((x) => x.code === code)?.net ?? 0;
  }
}
