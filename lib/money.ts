const francs = new Intl.NumberFormat("fr-FR");

export const money = (value: number) =>
  francs.format(value === 0 ? 0 : value) + " F CFA";
