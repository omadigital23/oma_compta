type Item = Record<string, unknown>;
const names: Record<string, string> = {
  profile: "Société",
  docs: "Pièces",
  lines: "Lignes",
  payments: "Règlements",
  credits: "Avoirs",
  assets: "Immobilisations",
  entries: "Écritures",
  offers: "Devis et pro forma",
  party: "Tiers",
  issuer: "Émetteur",
  name: "Nom",
  address: "Adresse",
  regime: "Régime",
  invoicing: "Facturation",
  fiscalBasis: "Justification",
  rate: "TVA",
  price: "Prix",
  qty: "Quantité",
  label: "Libellé",
  discount: "Remise",
  number: "Numéro",
  due: "Échéance",
  value: "Montant",
  contacts: "Contacts",
  date: "Date",
  account: "Compte",
  receipts: "Récépissés",
  note: "Note",
  defaults: "Préférences",
};
export function diff(before: unknown[], after: unknown[]) {
  const rows: string[] = [];
  function show(v: unknown) {
    return v == null || v === ""
      ? "—"
      : typeof v === "boolean"
        ? v
          ? "oui"
          : "non"
        : String(v).slice(0, 200);
  }
  function walk(a: unknown, b: unknown, path: string) {
    if (a === b || rows.length > 150) return;
    if (Array.isArray(a) || Array.isArray(b)) {
      const x: Item[] = Array.isArray(a) ? a : [],
        y: Item[] = Array.isArray(b) ? b : [];
      function keyed(arr: Item[]) {
        const m = new Map<string, Item>();
        arr.forEach((v, i) => {
          const k = String(
            v?.id ??
              (v?.doc as Item)?.id ??
              (x.length !== y.length
                ? (v?.profile as Item)?.ninea
                : undefined) ??
              i,
          );
          m.set(m.has(k) ? k + "#" + i : k, v);
        });
        return m;
      }
      const old = keyed(x),
        current = keyed(y);
      for (const key of new Set([...old.keys(), ...current.keys()])) {
        const v = current.get(key) ?? old.get(key);
        walk(
          old.get(key),
          current.get(key),
          path +
            " · " +
            show(
              (v?.profile as Item)?.name ||
                v?.number ||
                v?.label ||
                v?.name ||
                v?.id ||
                +key + 1,
            ),
        );
      }
      return;
    }
    if ((a && typeof a === "object") || (b && typeof b === "object")) {
      const x = (a ?? {}) as Item,
        y = (b ?? {}) as Item;
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)]))
        walk(x[k], y[k], path + " / " + (names[k] ?? k));
      return;
    }
    rows.push(path + " · " + show(a) + " → " + show(b));
  }
  walk(before, after, "Dossier");
  return { rows: rows.slice(0, 150), truncated: rows.length > 150 };
}
