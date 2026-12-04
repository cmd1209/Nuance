/** Shared validation and resolution for Form schemes built from one sizing scale. */
export function readSizingAliases<K extends string>(raw: unknown, roles: readonly { id: K }[], label: string, fixed: readonly { name: string; value: number }[] = []): Record<K, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(`Invalid ${label.toLowerCase()} mappings.`);
  const values = raw as Record<string, unknown>;
  if (roles.some(({ id }) => typeof values[id] !== "string" || (!/^size-([0-9]|1[0-2])$/.test(values[id] as string) && !fixed.some(token => token.name === values[id])))) {
    throw new Error(`${label} must reference valid sizing tokens.`);
  }
  return Object.fromEntries(roles.map(({ id }) => [id, values[id]])) as Record<K, string>;
}
export function resolveSizingAliases<K extends string>(configuration: Record<K, string>, roles: readonly { id: K }[], tokens: readonly { name: string; value: number }[], fixed: readonly { name: string; value: number }[] = []) {
  const available = [...tokens, ...fixed];
  const missing = [...new Set(roles.map(({ id }) => configuration[id]).filter(name => !available.some(token => token.name === name)))];
  const values = missing.length ? null : Object.fromEntries(roles.map(({ id }) => [id, available.find(token => token.name === configuration[id])!.value])) as Record<K, number>;
  return { missing, values };
}
