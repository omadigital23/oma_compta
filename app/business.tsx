import { useState } from "react";
import {
  annual,
  totals,
  sum,
  plan,
  dueDate,
  type Doc,
  type Company,
} from "@/lib/books";
import {
  Editor,
  fresh,
  money,
  today,
  fr,
  RelatedPdf,
  type Save,
} from "./documents";
import { Table } from "./reports";
type Props = {
  c: Company;
  page: number;
  save: Save;
  visit: (p: number, d?: Doc) => void;
};
type Contact = NonNullable<Company["contacts"]>[number];
const norm = (s: string) => s.trim().toLocaleLowerCase("fr");
export function Business({ c, page, save, visit }: Props) {
  const [filter, search] = useState(""),
    [editing, edit] = useState<Contact>(),
    [draft, open] = useState<Doc>(),
    [year, setYear] = useState(+today().slice(0, 4)),
    [limit, more] = useState(60);
  const buy = page === 10,
    docs = c.docs.filter((d) => d.number && !d.voidDate),
    overdue = docs.filter(
      (d) => !d.purchase && d.due < today() && totals(d).left > 0,
    );
  const matches = (...args: string[]) =>
    norm(args.join(" ")).includes(norm(filter));
  const find = (
    <input
      className="hide"
      type="search"
      placeholder="Rechercher…"
      value={filter}
      onChange={(e) => {
        search(e.target.value);
        more(60);
      }}
    />
  );
  if (page === 8) {
    const data = annual(c, year),
      net = (prefix: string) =>
        sum(
          data.profit
            .filter((x) => x.code.startsWith(prefix))
            .map((x) => x.net),
        );
    const due = (b: boolean) =>
      sum(
        docs
          .filter((d) => d.purchase === b)
          .map((d) => Math.max(0, totals(d).left)),
      );
    const months = Array.from({ length: 12 }, (_, i) => {
      const m = year + "-" + String(i + 1).padStart(2, "0"),
        rows = data.movements.filter((x) => x.date.startsWith(m));
      return {
        name: new Date(year, i, 1).toLocaleDateString("fr-FR", {
          month: "short",
        }),
        received: sum(rows.map((r) => Math.max(0, r.amount))),
        spent: sum(rows.map((r) => Math.max(0, -r.amount))),
      };
    });
    const peak = Math.max(1, ...months.flatMap((x) => [x.received, x.spent]));
    return (
      <>
        <div className="bar">
          <h2>Activité de {year}</h2>
          <select
            aria-label="Exercice"
            value={year}
            onChange={(e) => setYear(+e.target.value)}
          >
            {Array.from(
              new Set([
                +today().slice(0, 4),
                ...c.docs.map((d) => +d.date.slice(0, 4)),
                ...c.entries.map((d) => +d.date.slice(0, 4)),
                ...(c.closures?.map((x) => +x.through.slice(0, 4)) ?? []),
                ...c.assets.map((x) => +x.date.slice(0, 4)),
                ...(c.advances?.map((x) => +x.date.slice(0, 4)) ?? []),
              ]),
            )
              .sort((a, b) => b - a)
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
          <button className="hide" onClick={() => visit(0, fresh(c, false))}>
            Nouvelle facture
          </button>
        </div>
        <div className="stats">
          {[
            ["Chiffre d’affaires HT", -net("70")],
            ["Charges ordinaires", net("6")],
            ["Résultat", data.result],
            ["Trésorerie en fin de période", data.cash],
          ].map(([name, v]) => (
            <div key={name}>
              <p>{name}</p>
              <strong>{money(+v || 0)}</strong>
            </div>
          ))}
        </div>
        <section>
          <h2>Trésorerie mensuelle</h2>
          <p>
            Encaissements en bleu · Décaissements en orange · Hors transferts
            internes
          </p>
          <div className="chart">
            {months.map((x) => (
              <div
                key={x.name}
                title={money(x.received) + " / " + money(x.spent)}
              >
                <div>
                  <i style={{ height: (x.received / peak) * 100 + "%" }} />
                  <i style={{ height: (x.spent / peak) * 100 + "%" }} />
                </div>
                {x.name}
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2>Échéances actuelles · toutes périodes</h2>
          <div className="bar">
            <button className="soft" onClick={() => visit(0)}>
              À recevoir · {money(due(false))}
            </button>
            <button className="soft" onClick={() => visit(1)}>
              À payer · {money(due(true))}
            </button>
            <button onClick={() => visit(14)}>
              En retard · {overdue.length}
            </button>
          </div>
          <Table
            headers={["Facture", "Client", "Échéance", "Solde"]}
            rows={overdue.map((d) => [
              <button key={d.id} onClick={() => visit(0, d)}>
                {d.number}
              </button>,
              d.party.name,
              fr(d.due),
              money(totals(d).left),
            ])}
          />
        </section>
      </>
    );
  }
  if (page === 9 || page === 10) {
    const contacts = (c.contacts ?? []).filter((x) => x.purchase === buy);
    const title = buy ? "fournisseur" : "client";
    return (
      <>
        <div className="bar">
          {find}
          <button
            onClick={() =>
              edit({
                id: crypto.randomUUID(),
                purchase: buy,
                name: "",
                ninea: "",
                address: "",
                email: "",
                phone: "",
              })
            }
          >
            Ajouter un {title}
          </button>
        </div>
        {editing && (
          <form
            key={editing.id}
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await save({
                  type: "contact",
                  item: {
                    ...editing,
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                  },
                })
              )
                edit(undefined);
            }}
          >
            <h2>Fiche {title}</h2>
            <div className="grid2">
              {(["name", "address", "ninea", "email", "phone"] as const).map(
                (k, i) => (
                  <label key={k}>
                    {["Nom", "Adresse", "NINEA", "E-mail", "Téléphone"][i]}
                    <input
                      required={i < 2}
                      type={i === 3 ? "email" : "text"}
                      name={k}
                      defaultValue={editing[k]}
                    />
                  </label>
                ),
              )}
            </div>
            <div className="bar">
              <button>Enregistrer</button>
              <button
                type="button"
                className="soft"
                onClick={() => edit(undefined)}
              >
                Annuler
              </button>
            </div>
          </form>
        )}
        <section>
          <Table
            headers={["Nom", "Coordonnées", "NINEA", "Actions"]}
            rows={contacts
              .filter((x) => matches(x.name, x.ninea, x.phone, x.email))
              .map((x) => [
                x.name,
                [x.address, x.email, x.phone].filter(Boolean).join(" · "),
                x.ninea,
                <div key={x.id} className="bar">
                  <button
                    onClick={() =>
                      visit(buy ? 1 : 0, {
                        ...fresh(c, buy),
                        party: {
                          name: x.name,
                          ninea: x.ninea,
                          address: x.address,
                        },
                      })
                    }
                  >
                    {buy ? "Achat" : "Facture"}
                  </button>
                  <button className="soft" onClick={() => edit(x)}>
                    Modifier
                  </button>
                  <button
                    className="soft"
                    onClick={() => {
                      if (
                        confirm(
                          "Retirer cette fiche du répertoire ? Les pièces déjà saisies restent inchangées.",
                        )
                      )
                        void save({ type: "deleteContact", id: x.id });
                    }}
                  >
                    Supprimer
                  </button>
                </div>,
              ])}
          />
        </section>
      </>
    );
  }
  if (page === 11 || page === 12) {
    const kind = page === 11 ? "Devis" : "Pro forma";
    if (draft)
      return (
        <Editor
          kind={kind}
          c={c}
          save={save}
          initial={draft}
          existing={!!draft.number}
          close={() => open(undefined)}
        />
      );
    return (
      <>
        <div className="bar">
          {find}
          <button onClick={() => open(fresh(c, false, true))}>
            Créer · {kind}
          </button>
        </div>
        <section>
          <p>
            Conversion en brouillon sans écriture comptable. Vérifiez l’échéance
            et les taxes avant validation.
          </p>
          <Table
            headers={["N°", "Client", "Validité", "Total", "État", "Actions"]}
            rows={(c.offers ?? [])
              .filter(
                (o) =>
                  o.kind === kind && matches(o.doc.party.name, o.doc.number),
              )
              .map((o) => {
                const d = o.doc,
                  linked = c.docs.find((x) => x.id === o.converted);
                return [
                  d.number,
                  d.party.name,
                  fr(d.due),
                  money(totals(d).gross),
                  linked
                    ? linked.number || "Brouillon créé"
                    : o.cancelled
                      ? "Annulé"
                      : d.due < today()
                        ? "Expiré"
                        : "En cours",
                  <div key={d.id} className="bar">
                    {!o.cancelled && (
                      <button
                        className="soft"
                        onClick={async () => {
                          try {
                            await (
                              await import("./invoice-pdf")
                            ).downloadInvoice(d);
                          } catch {
                            alert("Génération impossible.");
                          }
                        }}
                      >
                        PDF
                      </button>
                    )}
                    {linked ? (
                      <button onClick={() => visit(0, linked)}>
                        Voir la facture
                      </button>
                    ) : (
                      !o.cancelled && (
                        <>
                          <button className="soft" onClick={() => open(d)}>
                            Modifier
                          </button>
                          <button
                            onClick={async () => {
                              if (
                                d.due < today() &&
                                !confirm(
                                  "Validité dépassée. Poursuivre la conversion ?",
                                )
                              )
                                return;
                              const newId = crypto.randomUUID();
                              if (
                                await save({ type: "convert", id: d.id, newId })
                              )
                                visit(0, {
                                  ...d,
                                  number: "",
                                  id: newId,
                                  date: today(),
                                  due: dueDate(today(), c.defaults?.days),
                                  serviceDate: undefined,
                                  note: [d.number, d.note]
                                    .filter(Boolean)
                                    .join("\n"),
                                });
                            }}
                          >
                            Convertir en facture
                          </button>
                          <button
                            className="soft"
                            onClick={() => {
                              if (
                                confirm("Annuler définitivement ce document ?")
                              )
                                void save({ type: "cancelOffer", id: d.id });
                            }}
                          >
                            Annuler
                          </button>
                        </>
                      )
                    )}
                  </div>,
                ];
              })}
          />
        </section>
      </>
    );
  }
  if (page === 13)
    return (
      <section>
        {find}
        <Table
          headers={[
            "Avoir",
            "Facture",
            "Date",
            "Tiers",
            "Montant",
            "Motif",
            "Document",
          ]}
          rows={docs.flatMap((d) =>
            (d.credits ?? [])
              .filter((x) => matches(d.party.name, x.number, d.number))
              .map((x) => [
                x.number,
                <button key={d.id} onClick={() => visit(d.purchase ? 1 : 0, d)}>
                  {d.number}
                </button>,
                fr(x.date),
                d.party.name,
                money(x.ht + x.tax),
                x.reason,
                d.purchase ? (
                  "Fournisseur"
                ) : (
                  <RelatedPdf
                    key={x.number}
                    doc={d}
                    item={{ credit: x.number }}
                  />
                ),
              ]),
          )}
        />
      </section>
    );
  if (page === 14)
    return (
      <section>
        <h2>{overdue.length} facture(s) échue(s)</h2>
        <p>
          Préparez le message puis envoyez-le depuis votre messagerie.
          L’historique est renseigné manuellement.
        </p>
        {overdue.map((d) => {
          const email =
            c.contacts?.find(
              (x) =>
                !x.purchase &&
                (d.party.ninea
                  ? x.ninea === d.party.ninea
                  : norm(x.name) === norm(d.party.name)),
            )?.email ?? "";
          const msg =
            "Bonjour,\n\nSauf erreur de notre part, la facture " +
            d.number +
            " échue le " +
            fr(d.due) +
            " présente un solde de " +
            money(totals(d).left) +
            ". Pourriez-vous nous confirmer la date du règlement ?\n\nSi le règlement est déjà effectué, merci de ne pas tenir compte de ce message.\n\n" +
            c.profile.name;
          return (
            <article key={d.id}>
              <div className="bar">
                <strong>
                  {d.party.name} · {d.number} · {money(totals(d).left)}
                </strong>
                <a
                  href={
                    "mailto:" +
                    email +
                    "?subject=" +
                    encodeURIComponent("Relance · " + d.number) +
                    "&body=" +
                    encodeURIComponent(msg)
                  }
                >
                  Préparer l’e-mail
                </a>
                <button className="soft" onClick={() => visit(0, d)}>
                  Voir
                </button>
                <button
                  onClick={() => {
                    const note = prompt(
                      "Canal et détail de la relance effectuée",
                    );
                    if (note?.trim())
                      void save({
                        type: "reminder",
                        item: { id: d.id, date: today(), note },
                      });
                  }}
                >
                  Noter une relance
                </button>
              </div>
              <details>
                <summary>Texte de la relance</summary>
                <p className="whitespace-pre-wrap">{msg}</p>
              </details>
            </article>
          );
        })}
        <h3>Historique</h3>
        <Table
          headers={["Date", "Facture", "Relance"]}
          rows={(c.reminders ?? []).map((x) => [
            fr(x.date),
            c.docs.find((d) => d.id === x.id)?.number,
            x.note,
          ])}
        />
      </section>
    );
  const accounts = Object.entries({ ...plan, ...c.accounts })
    .filter(([k, n]) => matches(k, n))
    .sort(([a], [b]) => a.localeCompare(b));
  return (
    <section>
      <h2>Plan SYSCOHADA révisé</h2>
      <p>
        Classes 1 à 8 pour le journal général. Classe 9 consultable pour
        référence.
      </p>
      <form
        className="grid2 hide"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          if (
            await save({
              type: "account",
              code: String(f.get("code")),
              name: String(f.get("name")),
            })
          )
            form.reset();
        }}
      >
        <label>
          Subdivision personnalisée
          <input required name="code" pattern="[1-8][0-9]{1,9}" />
        </label>
        <label>
          Libellé
          <input name="name" required />
        </label>
        <button>Ajouter</button>
      </form>
      {find}
      <p>{accounts.length} résultats</p>
      <Table headers={["Numéro", "Intitulé"]} rows={accounts.slice(0, limit)} />
      {limit < accounts.length && (
        <button onClick={() => more(limit + 100)}>Afficher plus</button>
      )}
    </section>
  );
}
