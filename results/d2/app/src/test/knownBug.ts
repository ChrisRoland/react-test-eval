import { it } from 'vitest'

/**
 * A test of correct behaviour that the app does not have yet.
 *
 * It passes while the bug exists and starts failing once the bug is fixed; change it to `it` then.
 * Run `SHOW_BUGS=1 npm test` to run these as ordinary tests and see what goes wrong.
 */
export const knownBug: (name: string, test: () => void | Promise<void>) => void = process.env
  .SHOW_BUGS
  ? it
  : it.fails
