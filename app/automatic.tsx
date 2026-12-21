import { useEffect, useState, useRef } from "react";
import { backupMaterial, seal, unseal, type Snapshot } from "@/lib/backup";
type Config = {
  dir: FileSystemDirectoryHandle;
  secret: CryptoKey;
  remembered: boolean;
};
type Folder = FileSystemDirectoryHandle & {
  queryPermission(o: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(o: { mode: "readwrite" }): Promise<PermissionState>;
};
function preference(owner: string, value?: Config | null) {
  return new Promise<Config | undefined>((resolve, reject) => {
    if (!owner) return reject();
    const req = indexedDB.open("sojif-copies", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("folders");
    req.onerror = req.onblocked = () => reject();
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction(
          "folders",
          value === undefined ? "readonly" : "readwrite",
        );
        tx.onabort = () => reject();
        const store = tx.objectStore("folders");
        const read = value === undefined ? store.get(owner) : undefined;
        if (value === null) store.delete(owner);
        else if (value) store.put(value, owner);
        tx.oncomplete = () => resolve(read?.result);
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}
export function AutoBackup({
  owner,
  state,
  fetchFile,
  visible,
  setup,
}: {
  owner: string;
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
  const [waiting, hold] = useState<Config>(),
    [loading, load] = useState(true),
    [notice, info] = useState("");
  const active = useRef<Config | undefined>(undefined);
  useEffect(() => {
    let live = true;
    preference(owner)
      .then(async (saved) => {
        if (!saved || !live) return;
        const allowed = await (saved.dir as Folder)
          .queryPermission({ mode: "readwrite" })
          .catch(() => "denied");
        if (!live) return;
        if (allowed === "granted") {
          active.current = saved;
          configure(saved);
        } else hold(saved);
      })
      .catch(() => {
        if (live)
          info(
            "Configuration locale inaccessible. Vérifiez les autorisations du navigateur.",
          );
      })
      .finally(() => {
        if (live) load(false);
      });
    return () => {
      live = false;
      active.current = undefined;
    };
  }, [owner]);
  async function stop() {
    load(true);
    active.current = undefined;
    last.current = "";
    notify("");
    try {
      if (waiting || config?.remembered) await preference(owner, null);
      hold(undefined);
      configure(undefined);
      info("");
    } catch {
      hold(config ?? waiting);
      configure(undefined);
      info("Impossible d’oublier ce dossier. Réessayez avant de quitter.");
    } finally {
      load(false);
    }
  }
  useEffect(() => {
    if (!config || !state.companies.length) return;
    const tag = state.revision + "-" + retry;
    if (last.current === tag) return;
    last.current = tag;
    queue.current = queue.current
      .then(async () => {
        if (active.current !== config) return;
        notify("Sauvegarde de la révision " + state.revision + " en cours…");
        const blob = await seal(state, fetchFile, config.secret);
        if (active.current !== config) return;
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
        if (active.current === config)
          notify(
            "Sauvegarde automatique vérifiée · révision " + state.revision,
          );
      })
      .catch(() =>
        active.current !== config
          ? undefined
          : notify(
              "Échec de la copie locale. Les données enregistrées sur le serveur sont conservées.",
            ),
      );
  }, [state, fetchFile, config, retry]);
  return (
    <div className="hide">
      {notice && <p role="alert">{notice}</p>}
      {waiting && (
        <div role="status">
          Copies en pause. Accès requis au dossier {waiting.dir.name}.{" "}
          <button
            disabled={loading}
            onClick={async () => {
              try {
                if (
                  (await (waiting.dir as Folder).requestPermission({
                    mode: "readwrite",
                  })) !== "granted"
                )
                  throw Error();
                active.current = waiting;
                configure(waiting);
                hold(undefined);
                info("");
                again((x) => x + 1);
              } catch {
                info(
                  "Accès refusé. Reconnectez le disque ou oubliez le dossier pour en choisir un autre.",
                );
              }
            }}
          >
            Réautoriser le dossier
          </button>{" "}
          <button disabled={loading} onClick={stop}>
            Oublier le dossier
          </button>
        </div>
      )}
      {!loading &&
        !waiting &&
        !config &&
        (visible || setup) &&
        state.companies.length > 0 && (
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
      {visible && !waiting && (
        <details>
          <summary>Copies automatiques sur cet appareil</summary>
          <p>
            Avec Chrome ou Edge, choisissez un dossier privé, de préférence sur
            un disque externe. Chaque révision enregistrée dans cette session
            est chiffrée et relue. Laissez la page ouverte jusqu’à confirmation.
            Surveillez l’espace libre. Sur un appareil privé, vous pouvez
            mémoriser le dossier et la clé dans ce navigateur. Choisissez «
            Toujours autoriser » si proposé. Conservez la phrase séparément pour
            la restauration.
          </p>
          {config ? (
            <>
              <p>
                {config.dir.name} ·{" "}
                {config.remembered
                  ? "Reprise automatique sur ce navigateur"
                  : "Cette session uniquement"}
              </p>
              <button disabled={loading} onClick={stop}>
                {config.remembered
                  ? "Arrêter et oublier le dossier"
                  : "Arrêter les copies"}
              </button>
            </>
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
                load(true);
                try {
                  const dir = await browser.showDirectoryPicker({
                    mode: "readwrite",
                  });
                  const saved = {
                    dir,
                    secret: await backupMaterial(secret),
                    remembered: f.has("remember"),
                  };
                  info("");
                  if (saved.remembered) {
                    try {
                      await preference(owner, saved);
                    } catch {
                      saved.remembered = false;
                      info(
                        "Mémorisation impossible. Copies actives pour cette session uniquement.",
                      );
                    }
                  }
                  form.reset();
                  notify("Copies activées.");
                  active.current = saved;
                  configure(saved);
                } catch {
                  notify("Accès au dossier non accordé.");
                } finally {
                  load(false);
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
              <label>
                <input type="checkbox" name="remember" /> Mémoriser sur cet
                appareil privé
              </label>
              <button disabled={loading}>Choisir le dossier et activer</button>
              <p role="status">{message}</p>
            </form>
          )}
        </details>
      )}
    </div>
  );
}
