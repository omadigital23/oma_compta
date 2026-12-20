import type { Company, Doc } from "./books";

export function validDiscount(value: number) {
  return value >= 0 && value <= 100 && Math.round(value * 100) / 100 === value;
}

export function setupChecks(c: Company) {
  const p = c.profile;
  const mode = p.invoicing === "external" || p.invoicing === "local";
  const basis = !!p.fiscalBasis?.trim();
  const address = p.address.trim();
  return [
    {
      title: "Identité de la société",
      done: !!p.name.trim() && !!p.ninea.trim(),
      field: "name",
      help: "Comparez la raison sociale et le NINEA avec vos justificatifs. Vérifiez le RCCM si applicable. Le NINEA est verrouillé après validation d’une pièce.",
    },
    {
      title: "Adresse complète du siège",
      done: !!address && !/^dakar[\s,–-]*s[ée]n[ée]gal$/i.test(address),
      field: "address",
      help: "Recopiez l’adresse officielle avec la rue ou le quartier et la ville. La seule mention « Dakar, Sénégal » bloque la validation.",
    },
    {
      title: "Régime et mode de facturation",
      done: !!p.regime && mode,
      field: "regime",
      help:
        "Régime enregistré « " +
        p.regime +
        " ». Vérifiez-le sur vos pièces avant de choisir le circuit autorisé. " +
        (p.invoicing === "external"
          ? "Utilisez aussi le circuit externe et conservez le récépissé."
          : "L’application ne transmet pas de facture à la DGID."),
    },
    {
      title: "Justificatif de vérification fiscale",
      done: basis,
      field: "fiscalBasis",
      help: "Indiquez la référence et la date du document ou de la réponse qui confirme le régime et le mode de facturation. En cas de doute, restez en brouillon.",
    },
  ];
}

export function series(c: Company) {
  const issued = c.docs.filter((d) => !d.purchase && d.number);
  const next = (c.opening?.firstInvoice ?? 1) + issued.length;
  return {
    issued: issued.length > 0,
    next: "FA-" + String(next).padStart(6, "0"),
    canOpen:
      !c.opening &&
      !c.docs.length &&
      !c.assets.length &&
      !c.entries.length &&
      !c.advances?.length &&
      !c.closures?.length,
  };
}

export function invoiceChecks(c: Company, d: Doc, today: string) {
  const needsBasis = !d.rate && c.profile.regime !== "CGU";
  return [
    {
      title: "Nom et adresse du client",
      done: !!d.party.name.trim() && !!d.party.address.trim(),
    },
    {
      title: "Date et échéance",
      done:
        !!d.date &&
        d.date <= today &&
        d.due >= d.date &&
        (!c.opening || d.date >= c.opening.date) &&
        d.date > (c.closures?.at(-1)?.through ?? "") &&
        (!d.serviceDate || d.serviceDate <= today),
    },
    {
      title: "Désignation, quantité et prix",
      done:
        d.lines.length > 0 &&
        d.lines.every(
          (l) =>
            !!l.label.trim() &&
            l.qty > 0 &&
            l.qty <= 1e6 &&
            Math.round(l.qty * 1000) / 1000 === l.qty &&
            Number.isInteger(l.price) &&
            l.price > 0 &&
            l.price <= 1e12 &&
            validDiscount(l.discount),
        ) &&
        d.lines.some(
          (l) =>
            Math.round(l.qty * 1000) *
              l.price *
              (10000 - Math.round(l.discount * 100)) >=
            5000000,
        ),
    },
    ...(needsBasis
      ? [
          {
            title: "Référence légale de non-application de la TVA",
            done: !!d.exemption?.trim(),
          },
        ]
      : []),
  ];
}
