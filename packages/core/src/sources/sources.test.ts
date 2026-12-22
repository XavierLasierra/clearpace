import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { GARMIN_BASE_URL } from "../garmin/client";
import type { HttpRequest, HttpResponse } from "../garmin/http";
import { base64UrlEncode } from "../testing/base64url";
import { MemoryStore } from "../testing/memory-store";
import { NoteIndex } from "../vault/note-index";
import { en } from "../i18n/en";
import { garminSource } from "./garmin";
import { SOURCES, sourceById } from "./registry";
import { expiryStatus, readSourceSettings } from "./settings";

const respond = (status: number, body = ""): HttpResponse => ({
  status,
  text: () => body,
  bytes: () => strToU8(body),
});

function token(expMs: number): string {
  const b64 = (value: object) => base64UrlEncode(strToU8(JSON.stringify(value)));
  return `${b64({ alg: "none" })}.${b64({ exp: Math.floor(expMs / 1000) })}.sig`;
}

/** Fake Garmin answering the token and activity list endpoints. */
function fakeGarmin(tokenStatus: number) {
  const requests: HttpRequest[] = [];
  const http = (request: HttpRequest) => {
    requests.push(request);
    const path = request.url.slice(GARMIN_BASE_URL.length);
    if (path.startsWith("/personalapitoken-service/")) {
      return Promise.resolve(respond(tokenStatus, token(Date.now() + 86_400_000)));
    }
    if (path.startsWith("/activitylist-service/")) return Promise.resolve(respond(200, "[]"));
    return Promise.resolve(respond(404));
  };
  return { http, requests };
}

describe("registry", () => {
  it("has unique ids, and every message and link a source names", () => {
    const ids = SOURCES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const source of SOURCES) {
      expect(sourceById(source.id)).toBe(source);
      for (const key of [source.name, source.blurb, ...source.steps.map((s) => s.text)]) {
        expect(en[key], key).toBeTypeOf("string");
      }
      for (const link of source.steps.flatMap((s) => s.links ?? [])) {
        expect(en[link.label], link.label).toBeTypeOf("string");
        expect(link.url).toMatch(/^https:\/\//);
      }
    }
    expect(sourceById("nope")).toBeUndefined();
  });
});

describe("readSourceSettings", () => {
  it("keeps valid entries of known sources and drops the rest", () => {
    expect(
      readSourceSettings({
        garmin: { secretId: " clearpace-garmin ", expires: "2027-03-01", syncOnStartup: true },
        strava: { secretId: "x" },
      })
    ).toEqual({
      garmin: { secretId: "clearpace-garmin", expires: "2027-03-01", syncOnStartup: true },
    });
    expect(
      readSourceSettings({
        garmin: {
          secretId: "k",
          expires: "soon",
          syncOnStartup: "yes",
          syncedThrough: "2027-01-02",
          syncFrom: "2026-11-16",
        },
      })
    ).toEqual({
      garmin: {
        secretId: "k",
        expires: "",
        syncOnStartup: false,
        syncedThrough: "2027-01-02",
        syncFrom: "2026-11-16",
      },
    });
    expect(readSourceSettings({ garmin: { secretId: "" } })).toEqual({});
    expect(readSourceSettings(null)).toEqual({});
    expect(readSourceSettings("garmin")).toEqual({});
  });
});

describe("expiryStatus", () => {
  it("warns a week ahead and after expiry, and ignores unknown dates", () => {
    expect(expiryStatus("2027-03-01", "2027-02-01")).toEqual({ kind: "ok" });
    expect(expiryStatus("2027-03-01", "2027-02-22")).toEqual({ kind: "expiring", days: 7 });
    expect(expiryStatus("2027-03-01", "2027-03-01")).toEqual({ kind: "expiring", days: 0 });
    expect(expiryStatus("2027-03-01", "2027-03-02")).toEqual({ kind: "expired" });
    expect(expiryStatus("", "2027-03-02")).toEqual({ kind: "ok" });
  });
});

describe("garminSource", () => {
  it("verifies a key by asking Garmin for a token", async () => {
    const garmin = fakeGarmin(200);
    await garminSource.verify(garmin.http, "good-key");
    expect(garmin.requests[0]?.headers?.Authorization).toBe("ApiKey good-key");
  });

  it.each([
    [401, "unauthorized"],
    [429, "rate-limited"],
    [500, "server"],
  ])("reports a %i on verify as %s", async (status, kind) => {
    await expect(garminSource.verify(fakeGarmin(status).http, "key")).rejects.toMatchObject({
      kind,
    });
  });

  it("syncs through the Garmin client and returns the date synced", async () => {
    const garmin = fakeGarmin(200);
    const store = new MemoryStore();
    const context = {
      store,
      layout: { root: "CP" },
      index: new NoteIndex(store, "CP"),
      t: createTranslator(),
      keepOriginal: false,
    };
    const result = await garminSource.sync(garmin.http, "key", context, {
      lastSync: "2027-01-10",
    });
    expect(result.outcomes).toEqual([]);
    expect(result.syncedThrough).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(garmin.requests.some((r) => r.url.includes("startDate=2027-01-03"))).toBe(true);
  });
});
