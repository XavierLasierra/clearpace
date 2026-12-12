/** Network port: the plugin implements it with Obsidian's requestUrl (works on mobile, no CORS). */
export interface HttpRequest {
  readonly url: string;
  readonly method: "GET" | "POST";
  readonly headers: Readonly<Record<string, string>>;
}

export interface HttpResponse {
  readonly status: number;
  readonly text: () => string;
  readonly bytes: () => Uint8Array;
}

export type Http = (request: HttpRequest) => Promise<HttpResponse>;
