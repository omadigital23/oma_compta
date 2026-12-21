import { useEffect, useState } from "react";
import { seal, unseal } from "@/lib/backup";

type Copy = { id: string; revision: number; date: string };
type Report = {
  hours: number;
  keep: number;
  checked: string | null;
  failure: string | null;
  copies: Copy[];
  missing: string[];
};
const frequencies: Record<number, string> = {
  0: "En pause",
  1: "Toutes les heures",
  24: "Chaque jour",
  168: "Chaque semaine",
};
const date = (value: string) =>
  new Date(value).toLocaleString("fr-FR", {
    timeZone: "Africa/Dakar",
    dateStyle: "short",
    timeStyle: "short",
  });
async function send(
  token: () => Promise<string | undefined>,
  backup: Record<string, unknown>,
) {
  const jwt = await token();
  if (!jwt) throw Error("Session expirée.");
  const r = await fetch("/api/books", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + jwt,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ backup }),
    cache: "no-store",
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.message || "Service indisponible.");
  return data;
}
export function ServerCopies({
  token,
  revision,
  setup,
}: {
  token: () => Promise<string | undefined>;
  revision: number;
  setup?: () => void;
}) {
  const [report, set] = useState<Report>(),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [note, say] = useState(""),
    [selected, select] = useState<Copy>();
  useEffect(() => {
    let live = true;
    send(token, { op: "list" })
      .then((data) => {
        if (live) set(data);
      })
      .catch(() => {
        if (live) warn("Impossible de vérifier les copies du serveur.");
      });
    return () => {
      live = false;
    };
  }, [token]);
  async function act(op: string, values: Record<string, unknown> = {}) {
    wait(true);
    warn("");
    say("");
    try {
      const data: Report = await send(token, { op, ...values });
      set(data);
      select(undefined);
      if (op === "delete") say("Copie supprimée. Dossiers inchangés.");
      if (op === "settings") say("Réglages enregistrés.");
      if (op === "run" && !data.failure) say("Copie créée sur le serveur.");
    } catch (e) {
      warn(e instanceof Error ? e.message : "Opération impossible.");
    } finally {
      wait(false);
    }
  }
  const latest = report?.copies[0];
  const status = report && (
    <span>
      Serveur · {frequencies[report.hours]} ·{" "}
      {latest
        ? "Dernière copie du " +
          date(latest.date) +
          " (Dakar) · révision " +
          latest.revision
        : "Aucune copie"}
      {latest && revision > latest.revision ? " · Changements en attente" : ""}
    </span>
  );
  const issue = report?.missing.length ? (
    <p role="alert">
      {report.missing.length} justificatif(s) à recopier. Lancez une copie
      maintenant pour les reprendre par lots de trois.
    </p>
  ) : report?.failure === "capacity" ? (
    <p role="alert">
      Capacité de sauvegarde atteinte. Exportez vos copies et vérifiez l’espace
      disponible.
    </p>
  ) : report?.failure === "empty" ? (
    <p>Aucun dossier à sauvegarder.</p>
  ) : null;
  return (
    <section className="hide">
      {!setup && <h2>Sauvegardes serveur</h2>}
      {error && <p role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}
      <div className="bar">
        {status}
        {setup ? (
          <button onClick={setup}>Gérer les sauvegardes</button>
        ) : (
          <button disabled={busy} onClick={() => act("list")}>
            Actualiser les copies
          </button>
        )}
      </div>
      {issue}
      {report && !setup && (
        <>
          <p>
            Tous les dossiers et leurs justificatifs, même navigateur fermé. Une
            copie est créée si les données ont changé.{" "}
            {report.checked &&
              "Dernier contrôle le " + date(report.checked) + " (Dakar)."}{" "}
            Les copies restent dans le même projet Supabase. Conservez aussi un
            export chiffré ailleurs.
          </p>
          <details>
            <summary>Fréquence et conservation</summary>
            <form
              key={report.hours + "-" + report.keep}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  keep = Number(f.get("keep")),
                  hours = Number(f.get("hours"));
                if (
                  keep < report.copies.length &&
                  !confirm(
                    "Supprimer définitivement les " +
                      (report.copies.length - keep) +
                      " copies les plus anciennes ? Les originaux restent intacts.",
                  )
                )
                  return;
                void act("settings", { keep, hours });
              }}
            >
              <label>
                Fréquence des copies
                <select name="hours" defaultValue={report.hours}>
                  {Object.entries(frequencies).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Copies à conserver (1 à 14)
                <input
                  type="number"
                  required
                  min="1"
                  max="14"
                  name="keep"
                  defaultValue={report.keep}
                />
              </label>
              <button disabled={busy}>Appliquer les réglages</button>
            </form>
          </details>
          <button
            disabled={busy}
            onClick={() => {
              if (
                report.copies.length >= report.keep &&
                !confirm("Cette copie remplacera la plus ancienne. Continuer ?")
              )
                return;
              void act("run");
            }}
          >
            Sauvegarder maintenant
          </button>
          {report.copies.map((c) => (
            <div className="bar" key={c.id}>
              <span>
                {date(c.date)} · Révision {c.revision}
              </span>
              <button
                className="soft"
                disabled={busy}
                onClick={() => select(c)}
              >
                Exporter la copie
              </button>
              <button
                className="soft"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Supprimer définitivement la copie du " +
                        date(c.date) +
                        " (révision " +
                        c.revision +
                        ") ? Les données comptables resteront intactes.",
                    )
                  )
                    void act("delete", { id: c.id });
                }}
              >
                Supprimer la copie
              </button>
            </div>
          ))}
          {selected && (
            <form
              key={selected.id}
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  f = new FormData(form),
                  phrase = String(f.get("phrase"));
                if (phrase !== f.get("again"))
                  return warn("Les phrases diffèrent.");
                wait(true);
                warn("");
                say("");
                try {
                  const id = selected.id;
                  const snapshot = await send(token, { op: "read", id });
                  const file = await seal(
                    snapshot,
                    async (hash) =>
                      (await send(token, { op: "file", id, hash })).content,
                    phrase,
                  );
                  const checked = await unseal(
                    new Uint8Array(await file.arrayBuffer()),
                    phrase,
                  );
                  if (checked.revision !== selected.revision) throw Error();
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(file);
                  link.download =
                    "SOJIF-serveur-r" + selected.revision + ".sojif";
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
                  form.reset();
                  select(undefined);
                  say("Export vérifié. Téléchargement lancé.");
                } catch {
                  warn(
                    "Export impossible. Vérifiez les justificatifs et la connexion.",
                  );
                } finally {
                  wait(false);
                }
              }}
            >
              <h3>Export chiffré du {date(selected.date)}</h3>
              <label>
                Phrase à conserver séparément (14 caractères minimum)
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  name="phrase"
                  minLength={14}
                />
              </label>
              <label>
                Confirmer la phrase d’export
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  name="again"
                />
              </label>
              <button disabled={busy}>Télécharger le fichier .sojif</button>{" "}
              <button
                type="button"
                disabled={busy}
                onClick={() => select(undefined)}
              >
                Annuler
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
