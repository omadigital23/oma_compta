import { statements, type Company } from "./books";
const labels = [
  [
    "Actif",
    "AD Actifs incorporels|AE Développement et prospection|AF Brevets et logiciels|AG Fonds commercial et droit au bail|AH Autres incorporels|AI Actifs corporels|AJ Terrains|AK Bâtiments|AL Agencements et installations|AM Matériel et mobilier|AN Transport|AP Avances sur immobilisations|AQ Actifs financiers|AR Participations|AS Autres actifs financiers|AZ Total immobilisé|BA Actif circulant HAO|BB Stocks et en-cours|BG Créances|BH Avances aux fournisseurs|BI Clients|BJ Autres créances|BK Actif circulant|BQ Placements|BR Valeurs à encaisser|BS Disponibilités|BT Trésorerie active|BU Écart de conversion actif|BZ Total actif",
  ],
  [
    "Passif",
    "CA Capital|CB Capital non appelé|CD Primes|CE Écarts de réévaluation|CF Réserves indisponibles|CG Réserves libres|CH Reports et résultats antérieurs à affecter|CJ Résultat net|CL Subventions|CM Provisions réglementées|CP Capitaux propres et assimilés|DA Emprunts|DB Location-acquisition|DC Provisions pour risques et charges|DD Endettement financier|DF Ressources stables|DH Dettes HAO|DI Avances des clients|DJ Fournisseurs|DK Dettes sociales et fiscales|DM Autres dettes|DN Risques à court terme|DP Passif circulant|DQ Escompte|DR Crédits de trésorerie|DT Trésorerie passive|DV Écart de conversion passif|DZ Total passif",
  ],
  [
    "Résultat",
    "TA Marchandises vendues|RA Achats de marchandises|RB Variation marchandises|XA Marge commerciale|TB Produits fabriqués|TC Travaux et services|TD Produits accessoires|XB Chiffre d’affaires|TE Production stockée|TF Production immobilisée|TG Subventions|TH Autres produits|TI Transferts d’exploitation|RC Matières premières|RD Variation matières|RE Autres achats|RF Variation approvisionnements|RG Transports|RH Services extérieurs|RI Taxes|RJ Autres charges|XC Valeur ajoutée|RK Personnel|XD Excédent brut d’exploitation|TJ Reprises|RL Dotations|XE Résultat d’exploitation|TK Revenus financiers|TL Reprises financières|TM Transferts financiers|RM Charges financières|RN Dotations financières|XF Résultat financier|XG Résultat ordinaire|TN Produits de cession|TO Autres produits HAO|RO Valeurs de sortie|RP Autres charges HAO|XH Résultat HAO|RQ Participation|RS Impôt sur le résultat|XI Résultat net",
  ],
  [
    "Flux",
    "ZA Trésorerie initiale|FA Capacité d’autofinancement estimée|FB Variation actif HAO|FC Variation stocks|FD Variation créances|FE Variation dettes courantes|ZB Trésorerie opérationnelle directe|FF Investissements incorporels|FG Investissements corporels|FH Investissements financiers|FI Cessions corporelles ou incorporelles|FJ Cessions financières|ZC Flux d’investissement|FK Capital apporté|FL Subventions reçues|FM Capital prélevé|FN Dividendes|ZD Financement propre|FO Emprunts|FP Autres dettes financières|FQ Remboursements|ZE Financement externe|ZF Total financement|ZG Variation de trésorerie|ZH Trésorerie finale",
  ],
];
export function forms(c: Company, year: number) {
  const n = statements(c, year),
    p = statements(c, year - 1);
  return {
    checks: [
      ["Écart actif / passif", n.delta],
      ["Résultat net / balance", n.resultGap],
      ["Actif brut moins corrections / net", n.assetGap],
      ["Trésorerie du bilan / journal", n.cashLedgerGap],
      ...(!c.opening?.date.startsWith(String(year))
        ? [["Report de trésorerie N−1", n.openingCash - p.closingCash]]
        : []),
      ["Écart actif / passif N−1", p.delta],
      ["Résultat net / balance N−1", p.resultGap],
      ["Écart de trésorerie N−1", p.cashGap],
      ["Écart de flux opérationnels à justifier", n.flowGap],
      ["Écart de trésorerie à rapprocher", n.cashGap],
    ] as [string, number][],
    sheets: labels.map(([name, data], i) => ({
      name,
      headers: [
        "Réf.",
        "Rubrique",
        ...(!i ? ["Brut", "Amort. et dépréc."] : []),
        String(year),
        String(year - 1),
      ],
      rows: data.split("|").map((s) => {
        const k = s.slice(0, 2);
        return [
          k,
          s.slice(3),
          ...(!i ? [n.gross[k] ?? 0, n.loss[k] ?? 0] : []),
          n.values[k] ?? 0,
          p.values[k] ?? 0,
        ];
      }),
    })),
  };
}
