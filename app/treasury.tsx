import { useState } from "react";
import { cashRows, nextDay, plan, sum, type Company } from "@/lib/books";
import { fr, today, money, type Save } from "./documents";
import { Table } from "./reports";
const blank = () => ({ date: today(), label: "", value: 0, match: "" });
export function Treasury({
  c,
  page,
  save,
}: {
  c: Company;
  page: number;
  save: Save;
}) {
  const [code, select] = useState(page === 16 ? "5711" : "521"),
    [from, start] = useState(""),
    [to, end] = useState(today());
  const names = { ...plan, ...c.accounts },
    rows = cashRows(c, code),
    range = rows.filter((x) => x.date >= from && x.date <= to);
  const initial = sum(rows.filter((x) => x.date < from).map((x) => x.value));
  const input = sum(range.map((x) => Math.max(0, x.value))),
    out = sum(range.map((x) => Math.max(0, -x.value)));
  return (
    <>
      <div className="bar">
        <label>
          Compte
          <select value={code} onChange={(e) => select(e.target.value)}>
            {Object.entries(names)
              .filter(
                ([k]) =>
                  k.length >= 3 && (page === 16 ? /^(57|55)/ : /^52/).test(k),
              )
              .map(([k, v]) => (
                <option value={k} key={k}>
                  {k} · {v}
                </option>
              ))}
          </select>
        </label>
        {page !== 17 && (
          <>
            <label>
              Du
              <input
                type="date"
                value={from}
                max={to}
                onChange={(e) => start(e.target.value)}
              />
            </label>
            <label>
              Au
              <input
                type="date"
                required
                min={from}
                max={today()}
                value={to}
                onChange={(e) => end(e.target.value || today())}
              />
            </label>
          </>
        )}
      </div>
      {page === 17 ? (
        <Matching
          key={code + "-" + c.statements?.length}
          c={c}
          code={code}
          save={save}
        />
      ) : (
        <>
          <div className="stats">
            {["Ouverture", "Entrées", "Sorties", "Solde"].map((x, i) => (
              <div key={x}>
                <p>{x}</p>
                <strong>
                  {money([initial, input, out, initial + input - out][i])}
                </strong>
              </div>
            ))}
          </div>
          <details className="hide">
            <summary>Nouvelle opération hors facture</summary>
            <p>
              Enregistrez les paiements de factures depuis leurs fiches. Un
              transfert interne se saisit une seule fois.
            </p>
            <form
              className="grid2"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  f = new FormData(form),
                  inflow = f.get("type") === "in",
                  other = String(f.get("other"));
                if (
                  await save({
                    type: "entry",
                    entry: {
                      date: String(f.get("date")),
                      label: String(f.get("label")),
                      debit: inflow ? code : other,
                      credit: inflow ? other : code,
                      value: Number(f.get("value")),
                    },
                  })
                )
                  form.reset();
              }}
            >
              <label>
                Sens
                <select name="type">
                  <option value="in">Entrée</option>
                  <option value="out">Sortie</option>
                </select>
              </label>
              <label>
                Date
                <input
                  name="date"
                  type="date"
                  required
                  defaultValue={today()}
                  max={today()}
                />
              </label>
              <label>
                Pièce et motif
                <input required name="label" />
              </label>
              <label>
                Montant en F CFA
                <input required name="value" min={1} type="number" />
              </label>
              <label>
                Contrepartie
                <input
                  list="cash-plan"
                  name="other"
                  required
                  pattern="[1-8][0-9]{1,9}"
                />
                <datalist id="cash-plan">
                  {Object.entries(names)
                    .filter(([k]) => k !== code && /^[1-8]\d/.test(k))
                    .map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                </datalist>
              </label>
              <button>Comptabiliser</button>
            </form>
          </details>
          <section>
            <Table
              headers={["Date", "Libellé", "Entrée", "Sortie", "Pointage"]}
              rows={range.map((x) => [
                fr(x.date),
                x.label,
                x.value > 0 ? money(x.value) : "",
                x.value < 0 ? money(-x.value) : "",
                x.matched ? "Pointé" : page === 15 ? "En attente" : "—",
              ])}
            />
          </section>
        </>
      )}
    </>
  );
}
function Matching({ c, code, save }: { c: Company; code: string; save: Save }) {
  const history = (c.statements ?? []).filter((x) => x.account === code),
    last = history.at(-1);
  const [items, set] = useState([blank()]),
    [to, end] = useState(today()),
    [opening, begin] = useState(last?.closing ?? 0),
    [closing, finish] = useState(0),
    [error, warn] = useState("");
  const rows = cashRows(c, code).filter((x) => !x.matched && x.date <= to),
    used = items.map((x) => x.match);
  const delta = opening + sum(items.map((l) => l.value)) - closing;
  const update = (i: number, changes: Partial<ReturnType<typeof blank>>) =>
    set(items.map((x, j) => (j === i ? { ...x, ...changes } : x)));
  return (
    <>
      <section>
        <h2>Pointer un relevé</h2>
        <p>
          Chaque ligne doit correspondre à une écriture. Saisissez les frais
          manquants dans Banque avant de valider.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void save({
              type: "statement",
              item: {
                id: crypto.randomUUID(),
                account: code,
                from: String(f.get("from")),
                to,
                opening,
                closing,
                lines: items,
              },
            });
          }}
        >
          <div className="grid2">
            <label>
              Du
              <input
                name="from"
                type="date"
                required
                readOnly={!!last}
                defaultValue={
                  last ? nextDay(last.to) : today().slice(0, 7) + "-01"
                }
                max={to}
              />
            </label>
            <label>
              Au
              <input
                type="date"
                required
                max={today()}
                value={to}
                onChange={(e) => end(e.target.value)}
              />
            </label>
            <label>
              Solde initial
              <input
                type="number"
                required
                readOnly={!!last}
                defaultValue={opening}
                onChange={(e) => begin(+e.target.value)}
              />
            </label>
            <label>
              Solde final du relevé
              <input
                type="number"
                required
                onChange={(e) => finish(+e.target.value)}
              />
            </label>
          </div>
          <label>
            Importer un CSV · AAAA-MM-JJ ; libellé ; montant signé, sans en-tête
            <input
              type="file"
              accept=".csv"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const data = (await file.text())
                    .trim()
                    .split(/\r?\n/)
                    .map((line) => {
                      const [date, label, val, ...rest] = line
                        .split(";")
                        .map((s) => s.trim());
                      if (
                        rest.length ||
                        !/^\d{4}-\d\d-\d\d$/.test(date) ||
                        !label ||
                        !Number.isSafeInteger(+val) ||
                        !+val
                      )
                        throw Error();
                      return { date, label, value: +val, match: "" };
                    });
                  set(data);
                  warn("");
                } catch {
                  warn("Fichier invalide. Vérifiez le format des lignes.");
                }
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button
            type="button"
            className="soft"
            onClick={() => {
              const taken = new Set<string>();
              set(
                items.map((x) => {
                  const found = rows.filter(
                    (r) =>
                      r.date === x.date &&
                      r.value === x.value &&
                      !taken.has(r.id),
                  );
                  const match = found.length === 1 ? found[0].id : "";
                  if (match) taken.add(match);
                  return { ...x, match };
                }),
              );
            }}
          >
            Pointer les montants uniques à date identique
          </button>
          {items.map((x, i) => (
            <div key={i} className="grid2">
              <label>
                Date
                <input
                  required
                  type="date"
                  max={to}
                  value={x.date}
                  onChange={(e) => update(i, { date: e.target.value })}
                />
              </label>
              <label>
                Libellé
                <input
                  required
                  value={x.label}
                  onChange={(e) => update(i, { label: e.target.value })}
                />
              </label>
              <label>
                Montant signé
                <input
                  required
                  type="number"
                  value={x.value || ""}
                  onChange={(e) =>
                    update(i, { value: +e.target.value, match: "" })
                  }
                />
              </label>
              <label>
                Écriture du journal
                <select
                  required
                  value={x.match}
                  onChange={(e) => update(i, { match: e.target.value })}
                >
                  <option value="">Choisir une écriture</option>
                  {rows
                    .filter(
                      (r) =>
                        r.value === x.value &&
                        (!used.includes(r.id) || r.id === x.match),
                    )
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {fr(r.date)} · {r.label} · {money(r.value)}
                      </option>
                    ))}
                </select>
              </label>
              {items.length > 1 && (
                <button
                  type="button"
                  className="soft"
                  onClick={() => set(items.filter((_, j) => i !== j))}
                >
                  Retirer
                </button>
              )}
            </div>
          ))}
          <div className="bar">
            <button
              type="button"
              className="soft"
              onClick={() => set([...items, blank()])}
            >
              Ajouter une ligne
            </button>
            <strong>Écart du relevé · {money(delta)}</strong>
            <button disabled={!!delta || items.some((x) => !x.match)}>
              Valider le rapprochement
            </button>
          </div>
        </form>
        <h3>Écritures en circulation</h3>
        <Table
          headers={["Date", "Libellé", "Montant"]}
          rows={rows
            .filter((x) => !used.includes(x.id))
            .map((x) => [fr(x.date), x.label, money(x.value)])}
        />
      </section>
      {history.map((x) => (
        <section key={x.id}>
          <h3>
            {fr(x.from)} – {fr(x.to)} · {money(x.closing)}
          </h3>
          <Table
            headers={["Date", "Relevé", "Montant", "Journal"]}
            rows={x.lines.map((l) => [
              fr(l.date),
              l.label,
              money(l.value),
              cashRows(c, code).find((y) => y.id === l.match)?.label ??
                "Écriture à vérifier",
            ])}
          />
          {x === last && (
            <button
              onClick={() => {
                if (
                  confirm("Dépointer ce relevé sans modifier les écritures ?")
                )
                  void save({ type: "undoStatement", id: x.id });
              }}
            >
              Dépointer
            </button>
          )}
        </section>
      ))}
    </>
  );
}
