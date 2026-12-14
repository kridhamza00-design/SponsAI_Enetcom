export type Capacity = { benefitId: string; name: string; total: number; exclusive: boolean; held: number; heldByOtherDeals: number };

/**
 * Checks that the requested counterparts fit the remaining capacity and that an exclusivity
 * is not already held by another deal (spec 2.2.2). Pure function; the caller runs it under row locks.
 */
export function checkCapacity(lines: { benefitId: string; quantity: number }[], capacity: Capacity[]): string[] {
  const problems: string[] = [];
  for (const line of lines) {
    const c = capacity.find((x) => x.benefitId === line.benefitId);
    if (!c) { problems.push(`Contrepartie inconnue`); continue; }
    if (line.quantity <= 0) continue;
    if (c.exclusive && c.heldByOtherDeals > 0) problems.push(`${c.name} : exclusivité déjà engagée avec un autre sponsor`);
    else if (c.heldByOtherDeals + line.quantity > c.total) problems.push(`${c.name} : ${c.total - c.heldByOtherDeals} disponible(s), ${line.quantity} demandée(s)`);
  }
  return problems;
}

export function dealValue(lines: { benefitId: string; quantity: number }[], benefits: { id: string; unitValue: number; unitCost: number }[]) {
  let value = 0, cost = 0;
  for (const l of lines) {
    const b = benefits.find((x) => x.id === l.benefitId);
    if (!b) continue;
    value += b.unitValue * l.quantity;
    cost += b.unitCost * l.quantity;
  }
  return { value, cost };
}
