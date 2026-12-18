import { createClient } from "npm:@supabase/supabase-js@2.120.1";
import { apply, action } from "../../../lib/books.ts";
import { z } from "npm:zod@4.6.7";
const payload = z.object({
  revision: z.int().nonnegative(),
  index: z.int(),
  action,
});
const error = (message: string, status: number) =>
  Response.json({ message }, { status });
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return error("Méthode interdite.", 405);
  const url = Deno.env.get("SUPABASE_URL");
  const key =
    JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default ||
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return error("Configuration serveur incomplète.", 503);
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return error("Connexion requise.", 401);
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const {
    data: { user },
  } = await db.auth.getUser(token);
  if (!user?.email_confirmed_at) return error("Connexion requise.", 401);
  if (user.factors?.some((f) => f.status === "verified")) {
    const claims = await db.auth.getClaims(token);
    if (
      claims.error ||
      claims.data?.claims.aal !== "aal2" ||
      claims.data.claims.sub !== user.id
    )
      return error("Double authentification requise. Reconnectez-vous.", 403);
  }
  const access = await db
    .from("oma_access")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (access.error) return error("Contrôle d’accès indisponible.", 503);
  if (!access.data) return error("Accès refusé.", 403);
  const body = await req.json().catch(() => null);
  const current = await db
    .from("oma_books")
    .select("revision,companies")
    .eq("owner_id", user.id)
    .order("revision", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (current.error)
    return error("Base indisponible. Vérifiez le schéma et les accès.", 503);
  const state = current.data ?? { revision: 0, companies: [] };
  const view = (data: unknown) =>
    Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
  if (body?.read === true) return view(state);
  const bucket = "oma-evidence";
  const files = db.storage.from(bucket);
  if (typeof body?.download === "string") {
    const hash = body.download;
    if (
      !/^[a-f0-9]{64}$/.test(hash) ||
      !state.companies.some((c: { evidence?: { hash: string }[] }) =>
        c.evidence?.some((x) => x.hash === hash),
      )
    )
      return error("Pièce absente.", 404);
    const { data } = await files.download(user.id + "/" + hash);
    if (!data) return error("Fichier indisponible.", 404);
    const bytes = new Uint8Array(await data.arrayBuffer());
    let raw = "";
    for (let i = 0; i < bytes.length; i += 8192)
      raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return view({ content: btoa(raw) });
  }
  const parsed = payload.safeParse(body);
  if (!parsed.success)
    return error("Vérifiez les champs obligatoires et les montants.", 400);
  const conflict = () =>
    error(
      "Un autre appareil a modifié les dossiers. Rechargez avant de reprendre la saisie.",
      409,
    );
  if (parsed.data.revision !== state.revision) return conflict();
  let companies;
  try {
    companies = apply(
      state.companies,
      parsed.data.index,
      parsed.data.action,
      new Date().toISOString().slice(0, 10),
    );
  } catch (e) {
    return error(
      e instanceof z.ZodError
        ? "Données invalides."
        : e instanceof Error
          ? e.message
          : "Opération impossible.",
      400,
    );
  }
  const next = { companies, revision: state.revision + 1 };
  if (new TextEncoder().encode(JSON.stringify(next)).length > 4000000)
    return error("Capacité atteinte. Contactez l’administrateur.", 413);
  const op = parsed.data.action;
  if (op.type === "evidence") {
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      bytes = Uint8Array.from(atob(op.content), (x) => x.charCodeAt(0));
    } catch {
      return error("Fichier invalide.", 400);
    }
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    if (op.item.size !== bytes.length || op.item.hash !== hash)
      return error("Empreinte invalide.", 400);
    let info = await db.storage.getBucket(bucket);
    if (!info.data) {
      await db.storage.createBucket(bucket, {
        public: false,
        fileSizeLimit: 2000000,
      });
      info = await db.storage.getBucket(bucket);
    }
    if (!info.data || info.data.public)
      return error("Archivage privé indisponible.", 503);
    const { error: failed } = await files.upload(user.id + "/" + hash, bytes, {
      contentType: "application/octet-stream",
      upsert: false,
    });
    if (failed && !(await files.exists(user.id + "/" + hash)).data)
      return error("Échec du stockage.", 503);
  }
  const saved = await db
    .from("oma_books")
    .insert({ ...next, owner_id: user.id, operation: parsed.data.action.type });
  if (saved.error)
    return saved.error.code === "23505"
      ? conflict()
      : error("Enregistrement impossible.", 503);
  return view(next);
});
