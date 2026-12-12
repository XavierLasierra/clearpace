import type { Http } from "@clearpace/core";
import { requestUrl } from "obsidian";

const TIMEOUT_MS = 30_000;

/** The core Http port over requestUrl, with a timeout (requestUrl has none of its own). */
export const requestHttp: Http = async ({ url, method, headers }) => {
  let timer: number | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error("Request timed out.")), TIMEOUT_MS);
  });
  try {
    const response = await Promise.race([
      requestUrl({ url, method, headers, throw: false }),
      timeout,
    ]);
    return {
      status: response.status,
      text: () => response.text,
      bytes: () => new Uint8Array(response.arrayBuffer),
    };
  } finally {
    window.clearTimeout(timer);
  }
};
