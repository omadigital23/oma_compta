import { url, key } from "@/lib/supabase-public";
export async function POST(req: Request) {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer "))
    return Response.json({ message: "Connexion requise." }, { status: 401 });
  try {
    const r = await fetch(url + "/functions/v1/oma-books", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        authorization,
        apikey: key,
        "content-type": "application/json",
      },
      body: await req.text(),
      signal: AbortSignal.timeout(25000),
    });
    if (r.status >= 500) throw Error();
    return new Response(r.body, {
      status: r.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return Response.json(
      {
        message:
          "Serveur indisponible. Vérifiez la dernière opération avant de réessayer.",
      },
      { status: 503 },
    );
  }
}
