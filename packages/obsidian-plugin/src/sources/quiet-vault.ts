import type { Vault } from "obsidian";

/**
 * Longer than a pull stays silent: it connects and downloads before it changes the first file.
 * GitSync on a Pixel 9a changed its first file 3.6 s after Obsidian opened and was done at 5.7 s; the
 * rest is margin for slow networks. Not longer: a phone pauses Obsidian once the user leaves it, and
 * starting too early is harmless, because both devices write the same files.
 */
export const QUIET_MS = 15_000;
/** Someone writing, or a long sync, must not hold the run back for good. */
export const MAX_WAIT_MS = 120_000;

/**
 * Calls `run` once no file in the vault has changed for a while, so runs that vault sync is still
 * bringing are there first. Returns a function that cancels the wait.
 */
export function whenVaultQuiet(vault: Vault, run: () => void): () => void {
  const finish = () => {
    stop();
    run();
  };
  let quiet = window.setTimeout(finish, QUIET_MS);
  const limit = window.setTimeout(finish, MAX_WAIT_MS);
  const restart = () => {
    window.clearTimeout(quiet);
    quiet = window.setTimeout(finish, QUIET_MS);
  };
  const events = [
    vault.on("create", restart),
    vault.on("modify", restart),
    vault.on("delete", restart),
    vault.on("rename", restart),
  ];
  const stop = () => {
    window.clearTimeout(quiet);
    window.clearTimeout(limit);
    for (const event of events) vault.offref(event);
  };
  return stop;
}
