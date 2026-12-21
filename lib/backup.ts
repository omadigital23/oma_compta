import type { Company } from "./books";
const encoder = new TextEncoder();
const magic = encoder.encode("SOJIF02");
export async function backupMaterial(password: string) {
  if (password.length < 14) throw Error("Phrase de sauvegarde trop courte.");
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
}
async function key(
  password: string | CryptoKey,
  salt: Uint8Array<ArrayBuffer>,
) {
  const material =
    typeof password === "string" ? await backupMaterial(password) : password;
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export type Snapshot = {
  revision: number;
  companies: Company[];
  files: Record<string, string>;
};
export async function verifyFiles(snapshot: Snapshot) {
  const hashes = new Set<string>();
  for (const c of snapshot.companies)
    for (const x of c.evidence ?? []) {
      const data = Uint8Array.from(atob(snapshot.files[x.hash]), (ch) =>
        ch.charCodeAt(0),
      );
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      if (hash !== x.hash || data.length !== x.size)
        throw Error("Justificatif incomplet ou altéré.");
      hashes.add(hash);
    }
  if (hashes.size !== Object.keys(snapshot.files).length)
    throw Error("Justificatif sans référence.");
}
export async function seal(
  state: Omit<Snapshot, "files">,
  fetchFile: (hash: string) => Promise<string>,
  password: string | CryptoKey,
) {
  const files: Record<string, string> = {};
  for (const c of state.companies)
    for (const x of c.evidence ?? []) files[x.hash] ??= await fetchFile(x.hash);
  const snapshot = {
    revision: state.revision,
    companies: state.companies,
    files,
  };
  await verifyFiles(snapshot);
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: magic },
    await key(password, salt),
    encoder.encode(JSON.stringify(snapshot)),
  );
  return new Blob([magic, salt, iv, ciphertext], {
    type: "application/octet-stream",
  });
}
export async function unseal(
  bytes: Uint8Array<ArrayBuffer>,
  password: string | CryptoKey,
) {
  if (!magic.every((n, i) => bytes[i] === n)) throw Error("Format inconnu.");
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(23, 35), additionalData: magic },
    await key(password, bytes.slice(7, 23)),
    bytes.slice(35),
  );
  const data: Snapshot = JSON.parse(new TextDecoder().decode(raw));
  if (
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    !Array.isArray(data.companies)
  )
    throw Error("Sauvegarde incorrecte.");
  await verifyFiles(data);
  return data;
}
