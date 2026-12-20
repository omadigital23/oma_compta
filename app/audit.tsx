import { useState } from "react";
const labels: Record<string, string> = {
  create: "Création du dossier",
  edit: "Fiche société",
  save: "Facture ou brouillon",
  pay: "Paiement",
  void: "Annulation",
  credit: "Avoir",
  refund: "Remboursement",
  defaults: "Préférences",
  contact: "Contact",
  deleteContact: "Suppression du contact",
  offer: "Devis ou pro forma",
  cancelOffer: "Annulation du devis ou de la pro forma",
  convert: "Conversion",
  receipt: "Récépissé",
  evidence: "Justificatif",
  asset: "Immobilisation",
  entry: "Écriture",
  opening: "Ouverture",
  statement: "Rapprochement",
  undoStatement: "Dépointage",
  closeMonth: "Clôture",
  discard: "Suppression du brouillon",
  removeEmpty: "Suppression du dossier",
  fiscal: "Fiscalité",
  reminder: "Relance",
  advance: "Acompte",
  inventory: "Inventaire",
  account: "Compte",
  reversePayment: "Contrepassation du paiement",
  reverseEntry: "Contrepassation",
  assetEvent: "Mouvement d’immobilisation",
  removeAsset: "Suppression d’immobilisation",
  post: "Comptabilisation",
  restore: "Restauration",
};
type Revision = { revision: number; operation: string; recorded_at: string };
export function Audit({ token }: { token: () => Promise<string | undefined> }) {
  const [items, set] = useState<Revision[]>([]),
    [more, next] = useState(true),
    [busy, loading] = useState(false),
    [error, warn] = useState(""),
    [detail, show] = useState<{
      id: number;
      rows: string[];
      truncated: boolean;
    }>();
  async function read(id?: number) {
    if (id && detail?.id === id) {
      show(undefined);
      return;
    }
    loading(true);
    warn("");
    try {
      const jwt = await token();
      if (!jwt) throw Error();
      const response = await fetch("/api/books", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + jwt,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audit: true,
          detail: id,
          before: items.at(-1)?.revision,
        }),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (id) show({ ...data, id });
      else {
        set([...items, ...data.items]);
        next(data.more);
      }
    } catch {
      warn("Journal indisponible. Réessayez.");
    } finally {
      loading(false);
    }
  }
  return (
    <details
      className="hide"
      onToggle={(e) => {
        if (e.currentTarget.open && !items.length && more && !busy) void read();
      }}
    >
      <summary>Journal des modifications · tous vos dossiers</summary>
      {items.map((x) => (
        <section key={x.revision}>
          <button
            disabled={busy}
            aria-expanded={detail?.id === x.revision}
            onClick={() => read(x.revision)}
          >
            Révision {x.revision} · {labels[x.operation] ?? x.operation} ·{" "}
            {new Date(x.recorded_at).toLocaleString("fr-FR", {
              timeZone: "Africa/Dakar",
            })}{" "}
            (Dakar)
          </button>
          {detail?.id === x.revision && (
            <div style={{ overflowWrap: "anywhere" }}>
              {detail.rows.map((r, i) => (
                <p key={i}>{r}</p>
              ))}
              {!detail.rows.length && "Aucun champ modifié."}
              {detail.truncated &&
                "Affichage limité aux 150 premières modifications."}
            </div>
          )}
        </section>
      ))}
      {error && <p role="alert">{error}</p>}
      {busy ? (
        "Chargement…"
      ) : more ? (
        <button onClick={() => read()}>
          {items.length ? "Plus anciennes" : "Charger le journal"}
        </button>
      ) : !items.length ? (
        "Aucune modification depuis le démarrage du journal."
      ) : null}
    </details>
  );
}
