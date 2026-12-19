/** Returns a copy of `list` with `value` removed when present, added otherwise. */
export function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}
