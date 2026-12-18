import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { validate, journal } from "./lib/books.ts";
import { unseal } from "./lib/backup.ts";

export async function recover(bytes, phrase, target) {
  const state = await unseal(bytes, phrase);
  if (!state.companies.length) throw Error("Archive vide.");
  for (const c of state.companies) {
    validate(c);
    journal(c);
  }
  if (
    new Set(state.companies.map((c) => c.profile.ninea.toUpperCase())).size !==
    state.companies.length
  )
    throw Error("NINEA en double.");
  if (
    Buffer.byteLength(
      JSON.stringify({ revision: 1, companies: state.companies }),
    ) > 4000000
  )
    throw Error("Capacité dépassée.");
  await target.requireEmpty();
  for (const [hash, base64] of Object.entries(state.files)) {
    const content = Buffer.from(base64, "base64");
    await target.put(hash, content);
    if (!content.equals(await target.get(hash)))
      throw Error("Relecture du justificatif impossible.");
  }
  await target.insert(state.companies);
  const restored = await target.read();
  const { deepStrictEqual } = await import("node:assert/strict");
  deepStrictEqual(restored, state.companies, "Restauration à contrôler.");
  return {
    dossiers: restored.length,
    fichiers: Object.keys(state.files).length,
  };
}
function destination() {
  const {
    SOJIF_TARGET_REF: ref,
    SOJIF_TARGET_KEY: key,
    SOJIF_TARGET_OWNER: owner,
  } = process.env;
  if (
    !ref ||
    !/^[a-z]{20}$/.test(ref) ||
    ref === "kqgtpwphbeinefosszui" ||
    !key ||
    !owner
  )
    throw Error("Utiliser un nouveau projet de secours configuré.");
  const db = createClient("https://" + ref + ".supabase.co", key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const bucket = "oma-evidence",
    files = db.storage.from(bucket);
  return {
    async requireEmpty() {
      const access = await db.from("oma_access").select("user_id").single();
      const books = await db.from("oma_books").select("revision").limit(1);
      if (
        access.error ||
        access.data.user_id !== owner ||
        books.error ||
        books.data.length
      )
        throw Error("Cible non vide ou propriétaire incorrect.");
    },
    async put(hash, data) {
      let info = await db.storage.getBucket(bucket);
      if (!info.data) {
        await db.storage.createBucket(bucket, {
          public: false,
          fileSizeLimit: 2000000,
        });
        info = await db.storage.getBucket(bucket);
      }
      if (!info.data || info.data.public !== false)
        throw Error("Stockage privé indisponible.");
      const path = owner + "/" + hash;
      if (!(await files.exists(path)).data) {
        const result = await files.upload(path, data, {
          upsert: false,
          contentType: "application/octet-stream",
        });
        if (result.error) throw Error("Écriture du fichier impossible.");
      }
    },
    async get(hash) {
      const { data, error } = await files.download(owner + "/" + hash);
      if (error) throw Error("Fichier absent.");
      return Buffer.from(await data.arrayBuffer());
    },
    async insert(companies) {
      const { error } = await db
        .from("oma_books")
        .insert({
          owner_id: owner,
          revision: 1,
          companies,
          operation: "restore",
        });
      if (error) throw Error("Insertion refusée.");
    },
    async read() {
      const { data, error } = await db
        .from("oma_books")
        .select("companies")
        .eq("owner_id", owner)
        .single();
      if (error) throw Error("Relecture impossible.");
      return data.companies;
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const bytes = await readFile(process.argv[2]);
    console.log(
      await recover(bytes, process.env.SOJIF_ARCHIVE_PASSWORD, destination()),
    );
  } catch {
    console.error(
      "Restauration interrompue. Vérifiez l’archive, les accès, les fichiers et l’état de la cible.",
    );
    process.exitCode = 1;
  }
}
