import { strFromU8 } from "fflate";
import type { Http, HttpResponse } from "./http";

/** Garmin Connect Personal API, per Garmin's official Python client (connect-personal-api-python). */
export const GARMIN_BASE_URL = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const ACTIVITIES_PATH = "/activitylist-service/activities/search/activities";
const DOWNLOAD_PATH = "/download-service/files/activity/";
/** Renew the 24-hour token when less than an hour is left, as Garmin's client does. */
const TOKEN_REFRESH_WINDOW_MS = 60 * 60 * 1000;
const MS_PER_SECOND = 1000;

export type GarminErrorKind = "unauthorized" | "rate-limited" | "server" | "network" | "unexpected";

export class GarminError extends Error {
  constructor(
    readonly kind: GarminErrorKind,
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = "GarminError";
  }
}

export interface GarminActivity {
  readonly id: string;
  /** Garmin's activity type key, e.g. "running", "trail_running", "cycling". */
  readonly typeKey: string;
}

export interface ActivityQuery {
  readonly startDate: string;
  readonly endDate: string;
  readonly start: number;
  readonly limit: number;
}

const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function base64UrlDecode(input: string): Uint8Array {
  const clean = input.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    const value = BASE64URL.indexOf(char);
    if (value < 0) throw new Error("invalid base64");
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

/** Reads a JWT's `exp` claim without verifying it; Garmin verifies, we only need the expiry. */
export function jwtExpiryMs(token: string): number | undefined {
  try {
    const payload: unknown = JSON.parse(strFromU8(base64UrlDecode(token.split(".")[1] ?? "")));
    const exp = (payload as { exp?: unknown }).exp;
    return typeof exp === "number" ? exp * MS_PER_SECOND : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Pull-only client for one user's own key (D-010). The access token lives in memory only;
 * there is no refresh token, so a new one is requested when it nears expiry.
 */
export class GarminClient {
  private token: { value: string; expiresMs: number } | null = null;

  constructor(
    private readonly http: Http,
    private readonly apiKey: string,
    private readonly now: () => number = Date.now,
    private readonly baseUrl: string = GARMIN_BASE_URL
  ) {}

  async listActivities(query: ActivityQuery): Promise<GarminActivity[]> {
    const params = Object.entries({
      start: String(query.start),
      limit: String(query.limit),
      startDate: query.startDate,
      endDate: query.endDate,
    })
      .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
      .join("&");
    const response = await this.authorized(`${ACTIVITIES_PATH}?${params}`, "application/json");
    let body: unknown;
    try {
      body = JSON.parse(response.text());
    } catch {
      throw new GarminError("unexpected", "Garmin returned an activity list that is not JSON.");
    }
    if (!Array.isArray(body)) {
      throw new GarminError("unexpected", "Garmin returned an activity list in an unknown shape.");
    }
    return body.flatMap((item: unknown) => {
      if (typeof item !== "object" || item === null) return [];
      const { activityId, activityType } = item as { activityId?: unknown; activityType?: unknown };
      if (typeof activityId !== "number" && typeof activityId !== "string") return [];
      const typeKey = (activityType as { typeKey?: unknown } | undefined)?.typeKey;
      return [{ id: String(activityId), typeKey: typeof typeKey === "string" ? typeKey : "" }];
    });
  }

  /** The original activity file as Garmin serves it: a ZIP holding the FIT file. */
  async downloadActivity(id: string): Promise<Uint8Array> {
    if (!/^\d+$/.test(id)) throw new GarminError("unexpected", `Invalid activity id: ${id}`);
    const response = await this.authorized(
      `${DOWNLOAD_PATH}${id}`,
      "application/zip, application/x-zip-compressed, application/octet-stream"
    );
    return response.bytes();
  }

  private async authorized(path: string, accept: string): Promise<HttpResponse> {
    const token = await this.accessToken();
    const response = await this.send(`${this.baseUrl}${path}`, "GET", {
      Accept: accept,
      Authorization: `Bearer ${token}`,
    });
    if (response.status === 401) this.token = null; // revoked early; the next call asks again
    return check(response);
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresMs - this.now() > TOKEN_REFRESH_WINDOW_MS) {
      return this.token.value;
    }
    const response = check(
      await this.send(`${this.baseUrl}${TOKEN_PATH}`, "POST", {
        Accept: "*/*",
        Authorization: `ApiKey ${this.apiKey}`,
      })
    );
    const value = response.text().trim();
    const expiresMs = jwtExpiryMs(value);
    if (value === "" || expiresMs === undefined) {
      throw new GarminError("unexpected", "Garmin returned a token ClearPace cannot read.");
    }
    this.token = { value, expiresMs };
    return value;
  }

  private async send(
    url: string,
    method: "GET" | "POST",
    headers: Record<string, string>
  ): Promise<HttpResponse> {
    try {
      return await this.http({ url, method, headers });
    } catch (error) {
      throw new GarminError("network", error instanceof Error ? error.message : String(error));
    }
  }
}

function check(response: HttpResponse): HttpResponse {
  const { status } = response;
  if (status >= 200 && status < 300) return response;
  if (status === 401 || status === 403) {
    throw new GarminError("unauthorized", "Garmin rejected the API key.", status);
  }
  if (status === 429) throw new GarminError("rate-limited", "Garmin is limiting requests.", status);
  if (status >= 500) throw new GarminError("server", `Garmin server error ${status}.`, status);
  throw new GarminError("unexpected", `Garmin answered ${status}.`, status);
}
