import { useState } from "react";
import { historyRows, filterRows, type Company, type Doc } from "@/lib/books";
import { RelatedPdf, fr, today, money, type Save } from "./documents";
import { Table } from "./reports";

export function Defaults({ c, save }: { c: Company; save: Save }) {
  const [services, set] = useState(c.defaults?.services ?? []);
  const [message, notify] = useState("");
  const vat = c.profile.regime === "TVA";
  return (
    <details className="hide">
      <summary>Délais et prestations habituelles</summary>
      <form
        onChange={() => notify("")}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const items = services.map((s) => ({
            ...s,
            label: s.label.trim().replace(/\s+/g, " "),
          }));
          if (
            new Set(items.map((s) => s.label.toLowerCase())).size !==
            items.length
          )
            return notify("Chaque prestation doit avoir un nom différent.");
          if (items.some((s) => !s.label))
            return notify("Renseignez le nom de chaque prestation.");
          const ok = await save({
            type: "defaults",
            settings: {
              days: Number(f.get("days")),
              validity: Number(f.get("validity")),
              services: items,
            },
          });
          if (ok) {
            set(items);
            notify("Réglages enregistrés pour " + c.profile.name + ".");
          }
        }}
      >
        <h2>Documents de vente · {c.profile.name}</h2>
        <p>
          Nombre de jours calendaires à ajouter à la date du document. Saisissez
          0 pour le jour même. Les documents déjà enregistrés restent inchangés.
        </p>
        <div className="grid2">
          <label>
            Délai de paiement (jours)
            <input
              type="number"
              name="days"
              required
              min="0"
              max="365"
              defaultValue={c.defaults?.days ?? 0}
            />
          </label>
          <label>
            Validité des devis et pro forma (jours)
            <input
              type="number"
              name="validity"
              required
              min="0"
              max="365"
              defaultValue={c.defaults?.validity ?? 0}
            />
          </label>
        </div>
        <h3>Prestations habituelles</h3>
        <p>
          Le prix est en francs CFA{vat ? " hors taxe" : ""}. Cochez une
          prestation pour la proposer dès l’ouverture d’un document vierge. Les
          autres restent disponibles dans la liste.
        </p>
        {services.map((s, i) => (
          <fieldset key={i}>
            <legend>Prestation {i + 1}</legend>
            <div className="grid2">
              <label>
                Nom de la prestation
                <input
                  required
                  maxLength={160}
                  value={s.label}
                  onChange={(e) =>
                    set(
                      services.map((x, j) =>
                        j === i ? { ...x, label: e.target.value } : x,
                      ),
                    )
                  }
                />
              </label>
              <label>
                Prix habituel{vat ? " HT" : ""}
                <input
                  type="number"
                  min="0"
                  max="1000000000000"
                  required
                  value={s.price || ""}
                  onChange={(e) =>
                    set(
                      services.map((x, j) =>
                        j === i ? { ...x, price: Number(e.target.value) } : x,
                      ),
                    )
                  }
                />
              </label>
            </div>
            <div className="bar">
              <label className="logoOption">
                <input
                  type="checkbox"
                  checked={s.primary}
                  onChange={(e) =>
                    set(
                      services.map((x, j) => ({
                        ...x,
                        primary: j === i && e.target.checked,
                      })),
                    )
                  }
                />
                Proposer par défaut
              </label>
              <button
                type="button"
                className="soft"
                onClick={() => {
                  set(services.filter((_, j) => i !== j));
                  notify("");
                }}
              >
                Retirer
              </button>
            </div>
          </fieldset>
        ))}
        <div className="bar">
          <button
            type="button"
            className="soft"
            disabled={services.length >= 100}
            onClick={() => {
              set([...services, { label: "", price: 0, primary: false }]);
              notify("");
            }}
          >
            Ajouter une prestation
          </button>
          <button>Enregistrer les réglages</button>
        </div>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}

export function History({ c, visit }: { c: Company; visit: (d: Doc) => void }) {
  const [q, search] = useState(""),
    [kind, choose] = useState(""),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [limit, more] = useState(50);
  const all = historyRows(c, today()),
    rows = filterRows(all, q, kind, from, to);
  return (
    <section>
      <h2>Historique des documents et règlements</h2>
      <p>
        Les dates correspondent aux opérations. Les statuts sont ceux
        d’aujourd’hui. Les factures affichent le montant initial avant avoirs et
        règlements.
      </p>
      <div className="grid2 hide" onChange={() => more(50)}>
        <label>
          Client, fournisseur ou référence
          <input
            type="search"
            placeholder="Nom, NINEA, numéro ou motif"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label>
          Type de document
          <select value={kind} onChange={(e) => choose(e.target.value)}>
            <option value="">Tous les types</option>
            {[...new Set(all.map((r) => r.kind))].sort().map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Du
          <input
            type="date"
            value={from}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          Au
          <input type="date" value={to} onChange={(e) => end(e.target.value)} />
        </label>
      </div>
      <div className="bar">
        <button
          className="soft hide"
          onClick={() => {
            search("");
            choose("");
            start("");
            end("");
            more(50);
          }}
        >
          Effacer les filtres
        </button>
        <span role="status">
          {to && from > to
            ? "La date de fin précède le début de période."
            : rows.length + " résultat" + (rows.length === 1 ? "" : "s")}
        </span>
      </div>
      <Table
        headers={[
          "Date",
          "Type",
          "Référence",
          "Tiers",
          "Détail",
          "Montant",
          "Document",
        ]}
        rows={rows.slice(0, limit).map((r) => [
          fr(r.date),
          r.kind,
          r.ref,
          r.name,
          r.detail,
          r.value === undefined ? "—" : money(r.value),
          <div key="actions" className="bar hide">
            {r.doc && (
              <button className="soft" onClick={() => visit(r.doc!)}>
                {r.doc.number ? "Voir la facture" : "Voir le brouillon"}
              </button>
            )}
            {r.item && r.doc && !r.doc.purchase && !r.doc.voidDate && (
              <RelatedPdf doc={r.doc} item={r.item} />
            )}
            {r.offer && (
              <button
                className="soft"
                onClick={async () => {
                  try {
                    await (
                      await import("./invoice-pdf")
                    ).downloadInvoice(r.offer!);
                  } catch {
                    alert("Téléchargement impossible.");
                  }
                }}
              >
                PDF
              </button>
            )}
          </div>,
        ])}
      />
      {rows.length > limit && (
        <button onClick={() => more(rows.length)}>
          Afficher tout avant impression
        </button>
      )}
    </section>
  );
}
