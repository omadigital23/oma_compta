import { useEffect, useState, useRef } from "react";
import { backupMaterial, seal, unseal, type Snapshot } from "@/lib/backup";
type Config = {
  dir?: FileSystemDirectoryHandle;
  internal?: boolean;
  id?: string;
  latestRevision?: number;
  secret: CryptoKey;
  remembered: boolean;
};
type Folder = FileSystemDirectoryHandle & {
  queryPermission(o: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(o: { mode: "readwrite" }): Promise<PermissionState>;
};
function preference<T extends Config | Blob = Config>(
  owner: string,
  value?: T | null,
  guard?: { owner: string; id: string; revision?: number },
) {
  return new Promise<T | undefined>((resolve, reject) => {
    if (!owner) return reject();
    const req = indexedDB.open("sojif-copies", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("folders");
    let cancelled = false;
    req.onerror = req.onblocked = () => {
      cancelled = true;
      reject();
    };
    req.onsuccess = () => {
      const db = req.result;
      try {
        if (cancelled) return;
        const tx = db.transaction(
          "folders",
          value === undefined ? "readonly" : "readwrite",
        );
        tx.onabort = () => reject();
        const store = tx.objectStore("folders");
        const read = value === undefined ? store.get(owner) : undefined;
        if (guard) {
          // Serialize writes with changes from other tabs of the same account.
          const current = store.get(guard.owner);
          current.onsuccess = () => {
            const saved: Config | undefined = current.result;
            if (!saved || saved.id !== guard.id) {
              tx.abort();
              return;
            }
            if (value === null) {
              store.delete(owner);
              return;
            }
            if (
              !(value instanceof Blob) ||
              !saved.internal ||
              guard.revision === undefined ||
              guard.revision < (saved.latestRevision ?? 0)
            ) {
              tx.abort();
              return;
            }
            store.put(
              { ...saved, latestRevision: guard.revision },
              guard.owner,
            );
            store.put(value, owner);
          };
        } else if (value === null) store.delete(owner);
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
async function remember(owner: string, saved: Config & { id: string }) {
  await preference(owner, saved);
  // Read through a new connection, just as on the next sign-in.
  try {
    const copy = await preference(owner);
    if (
      !copy ||
      copy.id !== saved.id ||
      copy.secret?.algorithm?.name !== "PBKDF2" ||
      copy.secret.extractable ||
      (!copy.internal &&
        (!copy.dir || !saved.dir || !(await copy.dir.isSameEntry(saved.dir))))
    )
      throw Error();
    return copy;
  } catch (e) {
    await preference(owner, null, { owner, id: saved.id }).catch(
      () => undefined,
    );
    throw e;
  }
}
async function allowed(dir?: FileSystemDirectoryHandle) {
  try {
    return (
      !!dir &&
      (await (dir as Folder).queryPermission({ mode: "readwrite" })) ===
        "granted"
    );
  } catch {
    return false;
  }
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
  const [resumed, resume] = useState(false);
  const localKey = owner + ":latest";
  useEffect(() => {
    let live = true;
    preference(owner)
      .then(async (saved) => {
        if (!saved || !live) return;
        const ready = saved.internal || (await allowed(saved.dir));
        if (!live) return;
        if (ready) {
          resume(true);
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
      resume(false);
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
        let file: Blob;
        if (config.internal) {
          await unseal(new Uint8Array(await blob.arrayBuffer()), config.secret);
          if (active.current !== config) return;
          if (!config.id) throw Error();
          await preference(localKey, blob, {
            owner,
            id: config.id,
            revision: state.revision,
          });
          const stored = await preference<Blob>(localKey);
          if (!stored) throw Error();
          file = stored;
        } else {
          if (!config.dir) throw Error();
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
          file = await target.getFile();
        }
        const checked = await unseal(
          new Uint8Array(await file.arrayBuffer()),
          config.secret,
        );
        if (checked.revision !== state.revision) throw Error();
        if (active.current === config)
          notify(
            "Sauvegarde automatique vérifiée · révision " + state.revision,
          );
      })
      .catch(async () => {
        if (active.current !== config) return;
        if (
          config.dir &&
          !(await allowed(config.dir)) &&
          active.current === config
        ) {
          active.current = undefined;
          configure(undefined);
          hold(config);
          notify("");
          return;
        }
        if (active.current === config)
          notify(
            "Échec de la copie locale. Les données enregistrées sur le serveur sont conservées.",
          );
      });
  }, [state, fetchFile, config, retry, localKey, owner]);
  return (
    <div className="hide">
      {notice && <p role="alert">{notice}</p>}
      {waiting && (
        <div role="status">
          Copies en pause. Accès requis au dossier {waiting.dir?.name}.{" "}
          <button
            disabled={loading}
            onClick={async () => {
              load(true);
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
              } finally {
                load(false);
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
          {message} ·{" "}
          {config.internal
            ? "Navigateur uniquement"
            : "Dossier " + config.dir?.name}{" "}
          ·{" "}
          {config.remembered
            ? resumed
              ? "Configuration retrouvée à la connexion"
              : "Configuration mémorisée et relue"
            : "Cette session uniquement"}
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
                {config.internal
                  ? "Dernière copie chiffrée dans ce navigateur"
                  : config.dir?.name}{" "}
                ·{" "}
                {config.remembered
                  ? "Reprise automatique sur ce navigateur"
                  : "Cette session uniquement"}
              </p>
              {config.internal && (
                <button
                  onClick={async () => {
                    try {
                      const data = await preference<Blob>(localKey);
                      if (!data) throw Error();
                      const checked = await unseal(
                        new Uint8Array(await data.arrayBuffer()),
                        config.secret,
                      );
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(data);
                      a.download = "SOJIF-r" + checked.revision + ".sojif";
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
                    } catch {
                      info(
                        "Copie locale indisponible. Utilisez la sauvegarde manuelle.",
                      );
                    }
                  }}
                >
                  Télécharger la dernière copie chiffrée
                </button>
              )}
              <button disabled={loading} onClick={stop}>
                {config.internal
                  ? "Arrêter et oublier la clé"
                  : config.remembered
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
                const internal =
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "value",
                  ) === "internal";
                if (internal && !f.has("remember"))
                  return notify(
                    "Cochez la mémorisation sur cet appareil privé pour utiliser le stockage du navigateur.",
                  );
                if (secret !== f.get("repeat"))
                  return notify("Les phrases diffèrent.");
                const browser = window as Window & {
                  showDirectoryPicker?: (o: {
                    mode: "readwrite";
                  }) => Promise<FileSystemDirectoryHandle>;
                };
                if (!internal && !browser.showDirectoryPicker)
                  return notify(
                    "Ce navigateur ne propose pas de dossier. Essayez Chrome ou Edge, ou choisissez la copie dans le navigateur.",
                  );
                load(true);
                try {
                  const dir = internal
                    ? undefined
                    : await browser.showDirectoryPicker!({
                        mode: "readwrite",
                      });
                  let saved: Config = {
                    dir,
                    internal,
                    secret: await backupMaterial(secret),
                    remembered: f.has("remember"),
                  };
                  info("");
                  if (saved.remembered) {
                    try {
                      saved = await remember(owner, {
                        ...saved,
                        id: crypto.randomUUID(),
                      });
                    } catch {
                      notify(
                        "Mémorisation impossible. Aucune reprise confirmée. Essayez la copie dans le navigateur ou utilisez Chrome ou Edge hors navigation privée.",
                      );
                      return;
                    }
                    if (navigator.storage?.persist)
                      void navigator.storage.persist().catch(() => false);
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
              <details>
                <summary>Si le dossier ne peut pas être mémorisé</summary>
                <p>
                  Seule la dernière copie chiffrée est conservée dans ce
                  navigateur. Effacer les données du site ou perdre cet appareil
                  la rend indisponible. Téléchargez régulièrement une copie sur
                  un autre support.
                </p>
                <button disabled={loading} value="internal">
                  Activer la copie dans ce navigateur
                </button>
              </details>
              <p role="status">{message}</p>
            </form>
          )}
        </details>
      )}
    </div>
  );
}
