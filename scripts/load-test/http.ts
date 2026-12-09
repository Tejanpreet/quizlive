import type { Http } from "./core";

// The real network layer: calls the app over HTTP, attaching the actor's cookies.
// It never throws. A failure to connect comes back as status 0, which the
// scenario counts as a server problem.
export function createHttp(baseUrl: string, fetchImpl: typeof fetch = fetch): Http {
  return async (actor, method, path, body) => {
    const startedAt = Date.now();
    const timer = performance.now();

    try {
      const response = await fetchImpl(new URL(path, baseUrl), {
        method,
        headers: {
          cookie: actor.cookie,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
      });

      const text = await response.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { error: text.slice(0, 200) || `HTTP ${response.status}` }; // e.g. an HTML error page
      }
      return { status: response.status, body: parsed, ms: performance.now() - timer, startedAt };
    } catch (error) {
      return { status: 0, body: { error: String(error) }, ms: performance.now() - timer, startedAt };
    }
  };
}