import { useState } from "react";
import { seal, unseal, type Snapshot } from "@/lib/backup";
import { validate, journal } from "@/lib/books";
export function Backup({
  state,
  fetchFile,
}: {
  state: Omit<Snapshot, "files">;
  fetchFile: (hash: string) => Promise<string>;
}) {
  const [message, notify] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <details className="hide">
      <summary>Sauvegarde chiffrée et vérification</summary>
      <p>
        Tous les dossiers actuels et leurs justificatifs. Les versions
        précédentes et les comptes de connexion sont exclus. Gardez une copie
        hors ligne et la phrase secrète séparément. Sans cette phrase, la
        sauvegarde ne peut pas être ouverte.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form),
            password = String(f.get("password")),
            file = f.get("backup") as File;
          setBusy(true);
          try {
            if (file.name) {
              notify("Vérification en cours…");
              const data = await unseal(
                new Uint8Array(await file.arrayBuffer()),
                password,
              );
              let count = 0;
              for (const c of data.companies) {
                validate(c);
                count += journal(c).length;
              }
              notify(
                "Archive vérifiée sans modification · " +
                  data.companies.length +
                  " dossier(s), " +
                  count +
                  " mouvement(s), " +
                  Object.keys(data.files).length +
                  " fichier(s) · révision " +
                  data.revision,
              );
            } else {
              if (password !== f.get("confirm")) {
                notify("Les phrases ne correspondent pas.");
                return;
              }
              notify("Collecte et vérification des justificatifs…");
              const blob = await seal(state, fetchFile, password);
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download =
                "SOJIF-" +
                new Date().toISOString().slice(0, 10) +
                "-r" +
                state.revision +
                ".sojif";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 30000);
              notify(
                "Téléchargement lancé. Vérifiez le fichier téléchargé avec ce formulaire.",
              );
            }
            form.reset();
          } catch {
            notify(
              file.name
                ? "Phrase incorrecte ou archive endommagée."
                : "Sauvegarde interrompue. Vérifiez la connexion et les justificatifs.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Phrase secrète dédiée de 14 caractères minimum
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={14}
          />
        </label>
        <label>
          Confirmation pour une nouvelle sauvegarde
          <input type="password" name="confirm" autoComplete="new-password" />
        </label>
        <label>
          Pour vérifier une sauvegarde existante, sélectionnez son fichier
          <input type="file" accept=".sojif" name="backup" />
        </label>
        <button disabled={busy}>
          Sauvegarder ou vérifier le fichier sélectionné
        </button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
