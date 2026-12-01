/**
 * Order customers by a saved sequence of ids. Customers that are not in the sequence (new ones)
 * follow at the end, keeping the order they came in (account-number order).
 */
export function applySequence(customers, ids) {
  if (!ids?.length) return customers;
  const position = new Map(ids.map((id, i) => [id, i]));
  const placed = customers.filter((c) => position.has(c.id)).sort((a, b) => position.get(a.id) - position.get(b.id));
  return placed.concat(customers.filter((c) => !position.has(c.id)));
}
