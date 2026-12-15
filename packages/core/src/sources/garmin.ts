import { GarminClient } from "../garmin/client";
import type { Http } from "../garmin/http";
import { syncGarmin } from "../garmin/sync";
import type { ActivitySource } from "./source";

/** Garmin's own help article on creating a Personal API key. */
export const GARMIN_KEY_HELP_URL = "https://support.garmin.com/en-US/?faq=HfTwLfw1Gn2A7WS1GdAMH8";
export const GARMIN_CONNECT_URL = "https://connect.garmin.com";

let cached: { http: Http; secret: string; client: GarminClient } | null = null;

/** One client per key, so its access token is reused between syncs. */
function clientFor(http: Http, secret: string): GarminClient {
  if (cached?.http !== http || cached.secret !== secret) {
    cached = { http, secret, client: new GarminClient(http, secret) };
  }
  return cached.client;
}

/** Garmin Connect through the user's own Personal API key (D-010). */
export const garminSource: ActivitySource = {
  id: "garmin",
  name: "source.garmin.name",
  blurb: "source.garmin.blurb",
  steps: [
    {
      text: "source.garmin.step.sign-in",
      links: [{ label: "source.garmin.link.connect", url: GARMIN_CONNECT_URL }],
    },
    { text: "source.garmin.step.find" },
    {
      text: "source.garmin.step.create",
      links: [{ label: "source.garmin.link.help", url: GARMIN_KEY_HELP_URL }],
    },
  ],
  expiryChoicesDays: [30, 90, 180, 365],
  verify: (http, secret) => clientFor(http, secret).verify(),
  sync: (http, secret, context, lastSync) => syncGarmin(clientFor(http, secret), context, lastSync),
};
