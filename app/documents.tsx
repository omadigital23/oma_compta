import Image from "next/image";
import type { Related } from "./invoice-pdf";
import { useState } from "react";
import {
  adjustments,
  net,
  totals,
  type Action,
  type Company,
  type Doc,
} from "@/lib/books";
import { money } from "@/lib/money";
export { money };
export function RelatedPdf({ doc, item }: { doc: Doc; item: Related }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="soft hide"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await (await import("./invoice-pdf")).downloadInvoice(doc, item);
        } catch {
          alert("Téléchargement impossible. Veuillez réessayer.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy
        ? "Création du PDF…"
        : "payment" in item
          ? "Reçu de paiement PDF"
          : "Avoir PDF"}
    </button>
  );
}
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
  kind,
  existing,
  initial,
  c,
  save,
  close,
}: {
  kind?: "Devis" | "Pro forma";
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
      [
        ...c.docs.filter((x) => x.purchase === d.purchase).map((x) => x.party),
        ...(c.contacts ?? []).filter((x) => x.purchase === d.purchase),
      ].map((x) => [x.name, x] as const),
    ).values(),
  ];
  const vat = c.profile.regime === "TVA";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (kind) {
          if (await save({ type: "offer", doc: d, kind })) close();
          return;
        }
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
          {kind ??
            (existing
              ? "Modifier le brouillon"
              : d.purchase
                ? "Facture fournisseur"
                : "Nouvelle facture")}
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
          {kind ? "Date du document" : "Date de facture"}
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
          {kind ? "Validité jusqu’au" : "Échéance"}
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
        {!d.purchase && !d.rate && c.profile.regime !== "CGU" && (
          <label>
            Référence légale de l’exonération ou de la non-application de TVA
            (obligatoire à la validation)
            <input
              value={d.exemption ?? ""}
              onChange={(e) => change({ exemption: e.target.value })}
            />
          </label>
        )}
        <label>
          Date de livraison ou prestation
          <input
            type="date"
            max={today()}
            value={d.serviceDate ?? ""}
            onChange={(e) =>
              change({ serviceDate: e.target.value || undefined })
            }
          />
        </label>
        {!kind && c.advances?.length ? (
          <label>
            Avance sur prestation
            <select
              value={d.advance ?? ""}
              onChange={(e) => change({ advance: e.target.value || undefined })}
            >
              <option value="">Aucune</option>
              {c.advances
                .filter(
                  (a) =>
                    a.purchase === d.purchase &&
                    !c.docs.some(
                      (x) =>
                        x.number && !x.voidDate && x.advance === a.reference,
                    ),
                )
                .map((a) => (
                  <option key={a.reference} value={a.reference}>
                    {a.reference} · {a.name} · {money(a.ht + a.tax)}
                  </option>
                ))}
            </select>
          </label>
        ) : null}
        <label>
          Conditions de paiement et mentions complémentaires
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
        {!kind && existing && (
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
          {kind
            ? "Enregistrer · " + kind
            : existing
              ? "Mettre à jour"
              : "Sauver le brouillon"}
        </button>
        {kind ? (
          <p>Sans écriture comptable</p>
        ) : !d.purchase &&
          (!c.profile.invoicing ||
            c.profile.invoicing === "pending" ||
            !c.profile.fiscalBasis?.trim()) ? (
          <p>
            Validation en attente. Enregistrez votre brouillon, puis complétez
            la vérification fiscale dans Sociétés.
          </p>
        ) : (
          <button value="issue">Valider et comptabiliser</button>
        )}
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
  const adj = adjustments(d);
  const [selected, choose] = useState("");
  const [generating, setGenerating] = useState(false);
  const [failure, setFailure] = useState(false);
  const cr = d.credits?.find((x) => x.number === selected);
  if (cr)
    return (
      <>
        <div className="bar hide">
          <button onClick={() => choose("")}>Retour</button>
          {!d.purchase && !d.voidDate && (
            <RelatedPdf doc={d} item={{ credit: cr.number }} />
          )}
          <button onClick={() => window.print()}>Imprimer / PDF</button>
        </div>
        <section>
          <h2>
            {d.issuer.name} · Avoir {cr.number}
          </h2>
          <p>
            {d.issuer.address} · {d.issuer.contact} · NINEA {d.issuer.ninea} ·{" "}
            {d.issuer.rccm}
          </p>
          <h3>
            {fr(cr.date)} · {cr.source}
          </h3>
          <p>
            {d.purchase ? "Fournisseur" : "Client"} · {d.party.name} ·{" "}
            {d.party.address} · {d.party.ninea}
          </p>
          <p>
            Rectification de {d.number} {d.supplierRef} du {fr(d.date)}
          </p>
          <h3>{cr.reason}</h3>
          {d.issuer.regime === "TVA" && (
            <p>
              HT {money(cr.ht)} · TVA {d.rate} % · {money(cr.tax)}
            </p>
          )}
          <p>
            {d.exemption}
            {d.issuer.regime === "CGU" && "Contribution globale unique"}
          </p>
          <h2>Total à déduire {money(cr.ht + cr.tax)}</h2>
        </section>
      </>
    );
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
        <button className="soft" onClick={() => window.print()}>
          Imprimer
        </button>
        <button
          disabled={generating}
          onClick={async () => {
            setGenerating(true);
            setFailure(false);
            try {
              const { downloadInvoice } = await import("./invoice-pdf");
              await downloadInvoice(d);
            } catch {
              setFailure(true);
            } finally {
              setGenerating(false);
            }
          }}
        >
          {generating ? "Création du PDF…" : "Télécharger le PDF"}
        </button>
      </div>
      {failure && (
        <p className="hide" role="alert">
          Téléchargement impossible. Réessayez ou utilisez Imprimer.
        </p>
      )}
      <section className="invoice">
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
          <h2 className="invoice-title">
            {d.purchase ? "Achat" : "Facture"} <span>{d.number}</span>
          </h2>
        </div>
        <p>
          {d.issuer.address} {d.issuer.contact && " · " + d.issuer.contact}
          {d.issuer.sojif && " · www.sojifconsulting.com"}
        </p>
        <p>
          NINEA {d.issuer.ninea} {d.issuer.rccm && " · RCCM " + d.issuer.rccm}
        </p>
        <div className="grid2 invoice-client">
          <div>
            <strong>
              {d.purchase ? "Fournisseur" : "Client"} · {d.party.name}
            </strong>
            <p>{d.party.address}</p>
            {d.party.ninea && "NINEA " + d.party.ninea}
          </div>
          <div>
            <strong>Émission · {fr(d.date)}</strong>
            <p>Échéance · {fr(d.due)}</p>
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
            Total {vat || d.issuer.regime === "CGU" ? "TTC" : ""} {money(gross)}
          </h2>
          {!d.voidDate && (
            <p>
              {d.purchase ? "Décaissé" : "Encaissé"} net {money(adj.cash)}{" "}
              {adj.retained > 0 && " · Retenue " + money(adj.retained)}{" "}
              {d.prepaid && " · Avance " + d.advance + " " + money(d.prepaid)}{" "}
              {adj.credited > 0 && " · Avoirs " + money(adj.credited)} ·{" "}
              {left < 0 ? "À rembourser" : "Reste dû"} {money(Math.abs(left))}
              {!left &&
                (gross === adj.credited ? " · Avoir total" : " · Payée")}
            </p>
          )}
        </div>
        {d.serviceDate && <p>Livraison ou prestation le {fr(d.serviceDate)}</p>}
        {!d.purchase && d.issuer.invoicing === "external" && (
          <p>
            Document de gestion · Facturation électronique à traiter sur le
            dispositif externe.
          </p>
        )}
        {d.exemption && <p>TVA · {d.exemption}</p>}
        {d.issuer.regime === "CGU" && <p>Contribution globale unique</p>}
        {d.note && (
          <div className="invoice-notes">
            <strong>Mentions et conditions</strong>
            <p className="whitespace-pre-wrap">{d.note}</p>
          </div>
        )}
        {d.voidDate && (
          <h3>
            Annulée le {fr(d.voidDate)} · {d.voidReason}
          </h3>
        )}
      </section>
      <div className="hide">
        {!d.voidDate && (
          <>
            <h3>
              {left < 0 ? "À rembourser" : "Reste dû"} · {money(Math.abs(left))}
            </h3>
            {d.credits?.map((x) => (
              <button
                key={x.number}
                className="soft"
                onClick={() => choose(x.number)}
              >
                {x.number} · {money(x.ht + x.tax)} · Voir / PDF
              </button>
            ))}
            {d.refunds?.map((x) => (
              <p key={x.reference}>
                Remboursement {x.reference} · {fr(x.date)} · {money(x.value)}
              </p>
            ))}
            {ht > adj.creditedHT && (
              <details>
                <summary>Émettre ou enregistrer un avoir</summary>
                <form
                  className="grid2"
                  key={adj.credited}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    if (confirm("Valider définitivement cet avoir ?"))
                      void save({
                        type: "credit",
                        id: d.id,
                        date: String(f.get("date")),
                        ht: Number(f.get("ht")),
                        reason: String(f.get("reason")),
                        source: String(f.get("source") ?? ""),
                      });
                  }}
                >
                  <label>
                    Date
                    <input
                      name="date"
                      required
                      type="date"
                      defaultValue={today()}
                      max={today()}
                    />
                  </label>
                  <label>
                    Montant hors taxe
                    <input
                      name="ht"
                      required
                      type="number"
                      min="1"
                      max={ht - adj.creditedHT}
                      defaultValue={ht - adj.creditedHT}
                    />
                  </label>
                  <label>
                    Prestation ou article et motif
                    <input name="reason" required />
                  </label>
                  {d.purchase && (
                    <label>
                      Avoir fournisseur
                      <input required name="source" />
                    </label>
                  )}
                  <button>Valider l’avoir</button>
                </form>
              </details>
            )}
            {left < 0 && (
              <form
                key={left}
                className="grid2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void save({
                    type: "refund",
                    id: d.id,
                    refund: {
                      date: String(f.get("date")),
                      value: Number(f.get("value")),
                      account: f.get("account") as "521",
                      reference: String(f.get("reference")),
                    },
                  });
                }}
              >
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
                  Remboursement
                  <input
                    type="number"
                    name="value"
                    required
                    min="1"
                    max={-left}
                    defaultValue={-left}
                  />
                </label>
                <label>
                  Référence
                  <input name="reference" required />
                </label>
                <select name="account">
                  <option value="521">Banque</option>
                  <option value="5711">Caisse</option>
                  <option value="552">Mobile</option>
                </select>
                <button>Enregistrer le remboursement</button>
              </form>
            )}
          </>
        )}
        {d.payments.map((p, i) => (
          <p key={i}>
            {!d.purchase && !d.voidDate && !p.reversal && (
              <RelatedPdf doc={d} item={{ payment: i }} />
            )}
            {fr(p.date)} · Compte {p.account} · {money(p.value)}{" "}
            {p.retained
              ? " · Retenue " + money(p.retained) + " · " + p.certificate
              : ""}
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
                    "Annuler ce règlement par une écriture négative à la date du jour. Motif obligatoire",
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
        {left > 0 && !d.voidDate && (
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
                retained: Number(f.get("retained")),
                certificate: String(f.get("certificate")),
                id: d.id,
                value: Number(f.get("value")),
                date: String(f.get("date")),
                account: f.get("account") as "521" | "5711" | "552",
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
                Montant net versé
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
                  <option value="5711">Caisse en FCFA</option>
                  <option value="552">Monnaie électronique mobile</option>
                </select>
              </label>
              <label>
                Retenue justifiée, si applicable
                <input type="number" name="retained" min="0" max={left} />
              </label>
              <label>
                Référence de l’attestation
                <input name="certificate" />
              </label>
              <button>Enregistrer le règlement</button>
            </div>
          </form>
        )}
        {!d.voidDate && !paid && !adj.credited && (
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
