import { strToU8 } from "fflate";
import { base64UrlEncode } from "../testing/base64url";
import { describe, expect, it } from "vitest";
import { SourceError } from "../sources/source";
import { GARMIN_BASE_URL, GarminClient, jwtExpiryMs } from "./client";
import type { HttpRequest, HttpResponse } from "../sources/http";

const NOW = Date.parse("2026-12-15T08:00:00Z");
const HOUR = 3_600_000;

function jwt(expMs: number): string {
  const b64 = (value: object) => base64UrlEncode(strToU8(JSON.stringify(value)));
  return `${b64({ alg: "none" })}.${b64({ exp: Math.floor(expMs / 1000), sub: "me" })}.sig`;
}

const respond = (status: number, body: string | Uint8Array = ""): HttpResponse => ({
  status,
  text: () => (typeof body === "string" ? body : ""),
  bytes: () => (typeof body === "string" ? strToU8(body) : body),
});

/** Fake Garmin: answers by path and records every request. */
function fakeGarmin(routes: Record<string, () => HttpResponse>) {
  const requests: HttpRequest[] = [];
  const http = (request: HttpRequest) => {
    requests.push(request);
    const path = request.url.slice(GARMIN_BASE_URL.length);
    const route = Object.entries(routes).find(([prefix]) => path.startsWith(prefix));
    return Promise.resolve(route ? route[1]() : respond(404));
  };
  return { http, requests };
}

const TOKEN = "/personalapitoken-service/";
const LIST = "/activitylist-service/";
const DOWNLOAD = "/download-service/files/activity/";

describe("jwtExpiryMs", () => {
  it("reads exp from the payload and tolerates junk", () => {
    expect(jwtExpiryMs(jwt(NOW + HOUR))).toBe(Math.floor((NOW + HOUR) / 1000) * 1000);
    expect(jwtExpiryMs("not-a-jwt")).toBeUndefined();
  });
});

describe("GarminClient", () => {
  it("authenticates with the API key, then the bearer token, and reuses the token", async () => {
    const garmin = fakeGarmin({
      [TOKEN]: () => respond(200, `${jwt(NOW + 24 * HOUR)}\n`),
      [LIST]: () =>
        respond(
          200,
          JSON.stringify([
            { activityId: 111, activityType: { typeKey: "running" } },
            { activityId: "222", activityType: { typeKey: "cycling" } },
            { activityName: "no id" },
          ])
        ),
    });
    const client = new GarminClient(garmin.http, "my-key", () => NOW);
    const query = { startDate: "2026-12-01", endDate: "2026-12-15", start: 0, limit: 20 };

    expect(await client.listActivities(query)).toEqual([
      { id: "111", typeKey: "running" },
      { id: "222", typeKey: "cycling" },
    ]);
    await client.listActivities(query);

    const [tokenRequest, listRequest] = garmin.requests;
    expect(tokenRequest).toMatchObject({
      method: "POST",
      headers: { Authorization: "ApiKey my-key" },
    });
    expect(listRequest?.url).toBe(
      "https://personal.connectapi.garmin.com/activitylist-service/activities/search/activities?start=0&limit=20&startDate=2026-12-01&endDate=2026-12-15"
    );
    expect(listRequest?.headers.Authorization).toMatch(/^Bearer /);
    expect(garmin.requests.filter((r) => r.url.includes(TOKEN))).toHaveLength(1);
  });

  it("asks for a new token when less than an hour is left", async () => {
    let now = NOW;
    const garmin = fakeGarmin({
      [TOKEN]: () => respond(200, jwt(now + 2 * HOUR)),
      [LIST]: () => respond(200, "[]"),
    });
    const client = new GarminClient(garmin.http, "k", () => now);
    const query = { startDate: "2026-12-01", endDate: "2026-12-15", start: 0, limit: 20 };
    await client.listActivities(query);
    now += 1.5 * HOUR;
    await client.listActivities(query);
    expect(garmin.requests.filter((r) => r.url.includes(TOKEN))).toHaveLength(2);
  });

  it("downloads the original file", async () => {
    const zip = new Uint8Array([0x50, 0x4b, 3, 4]);
    const garmin = fakeGarmin({
      [TOKEN]: () => respond(200, jwt(NOW + 24 * HOUR)),
      [DOWNLOAD]: () => respond(200, zip),
    });
    const client = new GarminClient(garmin.http, "k", () => NOW);
    expect(await client.downloadActivity("111")).toEqual(zip);
    await expect(client.downloadActivity("../x")).rejects.toThrow(/Invalid activity id/);
  });

  it.each([
    [401, "unauthorized"],
    [403, "unauthorized"],
    [429, "rate-limited"],
    [503, "server"],
    [418, "unexpected"],
  ])("maps status %i to %s", async (status, kind) => {
    const client = new GarminClient(
      fakeGarmin({ [TOKEN]: () => respond(status) }).http,
      "k",
      () => NOW
    );
    await expect(client.downloadActivity("1")).rejects.toMatchObject({ kind, status });
  });

  it("reports network failures and unreadable tokens", async () => {
    const offline = new GarminClient(
      () => Promise.reject(new Error("offline")),
      "k",
      () => NOW
    );
    await expect(offline.downloadActivity("1")).rejects.toEqual(
      new SourceError("network", "offline")
    );

    const junk = new GarminClient(
      fakeGarmin({ [TOKEN]: () => respond(200, "nope") }).http,
      "k",
      () => NOW
    );
    await expect(junk.downloadActivity("1")).rejects.toMatchObject({ kind: "unexpected" });
  });
});
