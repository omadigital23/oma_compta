import Image from "next/image";
import { useState } from "react";
import { net, totals, type Action, type Company, type Doc } from "@/lib/books";
export const money = (v: number) => v.toLocaleString("fr-FR") + " F CFA";
export const today = () => new Date().toISOString().slice(0, 10);
export const fr = (d: string) => d.split("-").reverse().join("/");
export type Save = (action: Action) => Promise<boolean>;
const blank = () => ({ label: "", qty: 1, price: 0, discount: 0 });
export function fresh(c: Company, purchase: boolean): Doc {
  return {
    id: crypto.randomUUID(),
    number: "",
    date: today(),
    due: today(),
    party: { name: "", address: "", ninea: "" },
    supplierRef: "",
    issuer: c.profile,
    purchase,
    account: purchase ? "601" : "706",
    note: "",
    rate: c.profile.regime === "TVA" ? 18 : 0,
    lines: [blank()],
    payments: [],
  };
}
export function Editor({
  existing,
  initial,
  c,
  save,
  close,
}: {
  existing: boolean;
  initial: Doc;
  c: Company;
  save: Save;
  close: () => void;
}) {
  const [d, set] = useState({
    ...initial,
    issuer: c.profile,
    rate: c.profile.regime === "TVA" ? initial.rate : 0,
  });
  const change = (values: Partial<Doc>) => set({ ...d, ...values });
  const { ht, tax, gross } = totals(d);
  const parties = [
    ...new Map(
      c.docs
        .filter((x) => x.purchase === d.purchase)
        .map((x) => [x.party.name, x.party]),
    ).values(),
  ];
  const vat = c.profile.regime === "TVA";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const issue =
          (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
          "issue";
        if (
          issue &&
          !confirm(
            "Valider définitivement cette pièce de " +
              money(gross) +
              " et comptabiliser les écritures ?",
          )
        )
          return;
        if (await save({ type: "save", doc: d, issue })) close();
      }}
    >
      <div className="bar">
        <h2>
          {existing
            ? "Modifier le brouillon"
            : d.purchase
              ? "Facture fournisseur"
              : "Nouvelle facture"}
        </h2>
        <button
          type="button"
          className="soft"
          onClick={() => {
            if (
              JSON.stringify(initial) === JSON.stringify(d) ||
              confirm("Quitter sans enregistrer les changements ?")
            )
              close();
          }}
        >
          Retour
        </button>
      </div>
      <div className="grid2">
        <label>
          {d.purchase ? "Fournisseur" : "Client"}
          <input
            required
            list="contacts"
            value={d.party.name}
            onChange={(e) =>
              change({
                party: parties.find((p) => p.name === e.target.value) ?? {
                  name: e.target.value,
                  address: parties.some((p) => p.name === d.party.name)
                    ? ""
                    : d.party.address,
                  ninea: parties.some((p) => p.name === d.party.name)
                    ? ""
                    : d.party.ninea,
                },
              })
            }
          />
        </label>
        <datalist id="contacts">
          {parties.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
        </datalist>
        <label>
          Adresse
          <input
            required
            value={d.party.address}
            onChange={(e) =>
              change({ party: { ...d.party, address: e.target.value } })
            }
          />
        </label>
        <label>
          NINEA du tiers (si applicable)
          <input
            value={d.party.ninea}
            onChange={(e) =>
              change({ party: { ...d.party, ninea: e.target.value } })
            }
          />
        </label>
        {d.purchase && (
          <label>
            Référence fournisseur
            <input
              required
              value={d.supplierRef}
              onChange={(e) => change({ supplierRef: e.target.value })}
            />
          </label>
        )}
        <label>
          Nature
          <select
            value={d.account}
            onChange={(e) => change({ account: e.target.value })}
          >
            {(d.purchase
              ? [
                  "601 Marchandises",
                  "622 Locations",
                  "624 Entretien",
                  "625 Assurances",
                  "628 Télécommunications",
                  "638 Autres charges externes",
                ]
              : ["706 Prestations", "701 Marchandises"]
            ).map((v) => (
              <option key={v} value={v.slice(0, 3)}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date de facture
          <input
            required
            type="date"
            max={today()}
            value={d.date}
            onChange={(e) =>
              change({
                date: e.target.value,
                due: d.due < e.target.value ? e.target.value : d.due,
              })
            }
          />
        </label>
        <label>
          Échéance
          <input
            required
            min={d.date}
            type="date"
            value={d.due}
            onChange={(e) => change({ due: e.target.value })}
          />
        </label>
      </div>
      <h3>Lignes en francs CFA</h3>
      {d.lines.map((l, i) => (
        <div className="line" key={i}>
          {(["label", "qty", "price", "discount"] as const).map((k, j) => (
            <label key={k}>
              {
                [
                  "Désignation",
                  "Quantité",
                  vat ? "Prix unitaire HT" : "Prix unitaire",
                  "Remise %",
                ][j]
              }
              <input
                required={j !== 3}
                type={j ? "number" : "text"}
                min={j === 1 ? 0.001 : j === 2 ? 1 : 0}
                max={j === 3 ? 100 : j === 1 ? 1000000 : 1000000000000}
                step={j === 1 ? 0.001 : j === 3 ? 0.01 : 1}
                value={j && l[k] === 0 ? "" : l[k]}
                placeholder="0"
                onChange={(e) =>
                  change({
                    lines: d.lines.map((x, n) =>
                      n === i
                        ? {
                            ...x,
                            [k]: j ? Number(e.target.value) : e.target.value,
                          }
                        : x,
                    ),
                  })
                }
              />
            </label>
          ))}
          <b>{money(net(l))}</b>
          <button
            type="button"
            className="soft"
            disabled={d.lines.length === 1}
            onClick={() => change({ lines: d.lines.filter((_, n) => n !== i) })}
            aria-label="Retirer la ligne"
          >
            ×
          </button>
        </div>
      ))}
      <button
        className="soft"
        type="button"
        onClick={() => change({ lines: [...d.lines, blank()] })}
      >
        + Ajouter une ligne
      </button>
      <div className="grid2 my-5">
        {vat && (
          <label>
            {d.purchase ? "TVA récupérable % (0 si saisie TTC)" : "TVA %"}
            <input
              type="number"
              min="0"
              max="100"
              step=".01"
              required
              value={d.rate}
              onChange={(e) => change({ rate: +e.target.value })}
            />
          </label>
        )}
        <label>
          Conditions de paiement et mentions fiscales
          <textarea
            value={d.note}
            onChange={(e) => change({ note: e.target.value })}
          />
        </label>
      </div>
      <div className="summary">
        {vat && (
          <>
            HT {money(ht)} · TVA {money(tax)}
          </>
        )}
        <h2>Total {money(gross)}</h2>
      </div>
      <div className="bar">
        {existing && (
          <button
            className="soft"
            type="button"
            onClick={() => {
              if (
                confirm("Supprimer définitivement ce brouillon de la liste ?")
              )
                void save({ type: "discard", id: d.id });
            }}
          >
            Supprimer le brouillon
          </button>
        )}
        <button className="soft">
          {existing ? "Mettre à jour" : "Sauver le brouillon"}
        </button>
        <button value="issue">Valider et comptabiliser</button>
      </div>
    </form>
  );
}
export function Detail({
  copy,
  d,
  save,
  close,
}: {
  copy: () => void;
  d: Doc;
  save: Save;
  close: () => void;
}) {
  const { ht, tax, gross, left, paid } = totals(d),
    vat = d.issuer.regime === "TVA";
  return (
    <>
      <div className="bar hide">
        <button className="soft" onClick={close}>
          Retour
        </button>
        <button className="soft" onClick={copy}>
          Dupliquer
        </button>
        <button onClick={() => window.print()}>Imprimer / PDF</button>
      </div>
      <section>
        <div className="bar">
          <h2 className="issuer">
            {d.issuer.sojif && (
              <Image
                unoptimized
                priority
                src="/sojif-mark.svg"
                width={54}
                height={54}
                alt="SOJIF"
              />
            )}
            {d.issuer.name}
          </h2>
          <h2>
            {d.purchase ? "Achat" : "Facture"} {d.number}
          </h2>
        </div>
        <p>
          {d.issuer.address} {d.issuer.contact && " · " + d.issuer.contact}
          {d.issuer.sojif && " · www.sojifconsulting.com"}
        </p>
        <p>
          NINEA {d.issuer.ninea} {d.issuer.rccm && " · RCCM " + d.issuer.rccm}
        </p>
        <div className="grid2 my-8">
          <div>
            <strong>
              {d.purchase ? "Fournisseur" : "Client"} · {d.party.name}
            </strong>
            <p>{d.party.address}</p>
            {d.party.ninea && "NINEA " + d.party.ninea}
          </div>
          <div>
            Date du {fr(d.date)}
            <p>Échéance du {fr(d.due)}</p>
            {d.supplierRef}
          </div>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Désignation</th>
                <th>Qté</th>
                <th>Prix unitaire</th>
                <th>Remise</th>
                <th>Montant</th>
              </tr>
            </thead>
            <tbody>
              {d.lines.map((l, i) => (
                <tr key={i}>
                  <td className="whitespace-normal wrap-anywhere">{l.label}</td>
                  <td>{l.qty}</td>
                  <td>{money(l.price)}</td>
                  <td>{l.discount}%</td>
                  <td>{money(net(l))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="summary">
          {vat && (
            <>
              Total HT {money(ht)}
              <p>
                TVA {d.rate} % · {money(tax)}
              </p>
            </>
          )}
          <h2>
            Total {vat ? "TTC" : ""} {money(gross)}
          </h2>
          {!d.voidDate && (
            <p>
              {d.purchase ? "Décaissé" : "Encaissé"} {money(paid)} · Reste dû{" "}
              {money(left)}
              {!left && " · Payée"}
            </p>
          )}
        </div>
        {d.issuer.regime === "CGU" && <p>Contribution globale unique</p>}
        <p className="whitespace-pre-wrap">{d.note}</p>
        {d.voidDate && (
          <h3>
            Annulée le {fr(d.voidDate)} · {d.voidReason}
          </h3>
        )}
      </section>
      <div className="hide">
        <h3>Reste dû · {money(left)}</h3>
        {d.payments.map((p, i) => (
          <p key={i}>
            {fr(p.date)} · Compte {p.account} · {money(p.value)}
            {p.reversal ? (
              " · Extourné le " +
              fr(p.reversal.date) +
              " · " +
              p.reversal.reason
            ) : (
              <button
                className="soft"
                onClick={() => {
                  const reason = prompt(
                    "Annuler ce règlement par une écriture inverse à la date du jour. Motif obligatoire",
                  );
                  if (reason?.trim())
                    void save({
                      type: "reversePayment",
                      id: d.id,
                      index: i,
                      reason,
                    });
                }}
              >
                Annuler ce règlement
              </button>
            )}
          </p>
        ))}
        {!!left && (
          <form
            key={left}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const repeated = d.payments.some(
                (p) =>
                  !p.reversal &&
                  p.value === Number(f.get("value")) &&
                  p.date === f.get("date") &&
                  p.account === f.get("account"),
              );
              if (
                repeated &&
                !confirm(
                  "Un règlement identique existe déjà. Confirmer un second paiement distinct ?",
                )
              )
                return;
              await save({
                type: "pay",
                confirmRepeat: repeated,
                id: d.id,
                value: Number(f.get("value")),
                date: String(f.get("date")),
                account: f.get("account") as "521" | "571" | "55",
              });
            }}
          >
            <div className="grid2">
              <label>
                Date de règlement
                <input
                  required
                  type="date"
                  min={d.date}
                  max={today()}
                  name="date"
                  defaultValue={today()}
                />
              </label>
              <label>
                Montant
                <input
                  name="value"
                  type="number"
                  required
                  min="1"
                  max={left}
                  defaultValue={left}
                />
              </label>
              <label>
                Trésorerie
                <select name="account">
                  <option value="521">Banque</option>
                  <option value="571">Caisse</option>
                  <option value="55">Monnaie électronique</option>
                </select>
              </label>
              <button>Enregistrer le règlement</button>
            </div>
          </form>
        )}
        {!d.voidDate && !paid && (
          <button
            className="soft"
            onClick={() => {
              const reason = prompt(
                "Motif de l’extourne interne (ne produit pas d’avoir fiscal)",
              );
              if (reason?.trim())
                void save({ type: "void", id: d.id, date: today(), reason });
            }}
          >
            Extourner la pièce
          </button>
        )}
      </div>
    </>
  );
}
