/** Seeded random: books and flowers fall in the same place every time. */
export function createRandom(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
