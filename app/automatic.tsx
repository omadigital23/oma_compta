import { useEffect, useState, useRef } from "react";
import { seal, unseal, type Snapshot } from "@/lib/backup";
type Config = { dir: FileSystemDirectoryHandle; secret: string };
export function AutoBackup({
  state,
  fetchFile,
  visible,
  setup,
}: {
  state: Omit<Snapshot, "files">;
  fetchFile: (hash: string) => Promise<string>;
  visible: boolean;
  setup?: () => void;
}) {
  const [config, configure] = useState<Config>(),
    [message, notify] = useState(""),
    [retry, again] = useState(0);
  const queue = useRef(Promise.resolve()),
    last = useRef("");
  useEffect(() => {
    if (!config || !state.companies.length) return;
    const tag = state.revision + "-" + retry;
    if (last.current === tag) return;
    last.current = tag;
    queue.current = queue.current
      .then(async () => {
        notify("Sauvegarde de la révision " + state.revision + " en cours…");
        const blob = await seal(state, fetchFile, config.secret);
        const target = await config.dir.getFileHandle(
          "SOJIF-" +
            new Date().toISOString().slice(0, 10) +
            "-r" +
            state.revision +
            "-" +
            crypto.randomUUID().slice(0, 8) +
            ".sojif",
          { create: true },
        );
        const writer = await target.createWritable();
        await writer.write(blob);
        await writer.close();
        const checked = await unseal(
          new Uint8Array(await (await target.getFile()).arrayBuffer()),
          config.secret,
        );
        if (checked.revision !== state.revision) throw Error();
        notify("Sauvegarde automatique vérifiée · révision " + state.revision);
      })
      .catch(() =>
        notify(
          "Échec de la copie locale. Les données enregistrées sur le serveur sont conservées.",
        ),
      );
  }, [state, fetchFile, config, retry]);
  return (
    <div className="hide">
      {!config && (visible || setup) && state.companies.length > 0 && (
        <p role="status">
          Copie automatique locale inactive pour cette session.{" "}
          {setup && <button onClick={setup}>Configurer les copies</button>}
        </p>
      )}
      {config && (
        <p role="status">
          {message}
          {message.startsWith("Échec") && (
            <button onClick={() => again((x) => x + 1)}>Réessayer</button>
          )}
        </p>
      )}
      {visible && (
        <details>
          <summary>Copies automatiques sur cet appareil</summary>
          <p>
            Avec Chrome ou Edge, choisissez un dossier privé, de préférence sur
            un disque externe. Chaque révision enregistrée dans cette session
            est chiffrée et relue. Laissez la page ouverte jusqu’à confirmation.
            À réactiver après chaque connexion. Surveillez l’espace libre.
          </p>
          {config ? (
            <button
              onClick={() => {
                configure(undefined);
                last.current = "";
                notify("");
              }}
            >
              Arrêter les copies
            </button>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  f = new FormData(form),
                  secret = String(f.get("secret"));
                if (secret !== f.get("repeat"))
                  return notify("Les phrases diffèrent.");
                const browser = window as Window & {
                  showDirectoryPicker?: (o: {
                    mode: "readwrite";
                  }) => Promise<FileSystemDirectoryHandle>;
                };
                if (!browser.showDirectoryPicker)
                  return notify(
                    "Navigateur incompatible. Utilisez la sauvegarde manuelle ci-dessous.",
                  );
                try {
                  const dir = await browser.showDirectoryPicker({
                    mode: "readwrite",
                  });
                  form.reset();
                  notify("Copie activée pour cette session.");
                  configure({ dir, secret });
                } catch {
                  notify("Accès au dossier non accordé.");
                }
              }}
            >
              <label>
                Phrase secrète de sauvegarde à conserver séparément
                <input
                  type="password"
                  required
                  minLength={14}
                  name="secret"
                  autoComplete="new-password"
                />
              </label>
              <label>
                Confirmation
                <input
                  name="repeat"
                  type="password"
                  required
                  autoComplete="new-password"
                />
              </label>
              <button>Choisir le dossier et activer</button>
              <p role="status">{message}</p>
            </form>
          )}
        </details>
      )}
    </div>
  );
}
