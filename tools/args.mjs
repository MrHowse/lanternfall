// Shared command-line reading for the tools (sim.mjs, balance-guard.mjs, bench.mjs).
//
// The flags that take a value. A bare number right after one of these is that
// flag's value; a bare number anywhere else is the run count. (A number after a
// flag that takes no value, such as `--no-bench 20`, is still the run count.)
export const VALUE_FLAGS = new Set([
  '--jobs', '--seed-prefix', '--seed', '--tune', '--bench-turns', '--calling', '--ancestry',
  '--campaign', '--campaigns', '--chronicle', '--max-turns', '--slice', '--depths', '--seeds',
]);

// The run count in an argument list, or `def` when there is none.
export function runCountArg(args, def) {
  const i = args.findIndex((a, k) => /^\d+$/.test(a) && !VALUE_FLAGS.has(args[k - 1]));
  return i >= 0 ? Number(args[i]) : def;
}
