// Le préfixe SHA-1 est imposé par le protocole Pwned Passwords, jamais stocké.
export async function exposed(password: string, lookup: typeof fetch = fetch) {
  const bytes = await crypto.subtle.digest(
    "SHA-1",
    new TextEncoder().encode(password),
  );
  const hash = Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  )
    .join("")
    .toUpperCase();
  const response = await lookup(
    "https://api.pwnedpasswords.com/range/" + hash.slice(0, 5),
    {
      headers: { "Add-Padding": "true" },
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) throw Error("Contrôle indisponible.");
  const rows = (await response.text()).trim().split(/\r?\n/);
  if (!rows.every((r) => /^[A-F0-9]{35}:\d+$/.test(r)))
    throw Error("Réponse invalide.");
  return rows.some(
    (row) => row.slice(0, 35) === hash.slice(5) && Number(row.slice(36)) > 0,
  );
}
