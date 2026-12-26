// Cloudflare Pages Function: proxies public /api/* calls to scorpion-server
// so the worker URL is never exposed to the browser.
const DEFAULT_SERVER = "https://scorpion-server.goldyagarwal81.workers.dev";
const ALLOWED_PATHS = new Set([
  "/api/status",
  "/api/buy/order",
  "/api/buy/verify",
  "/api/recover",
  "/api/chat",
  "/api/razorpay/webhook",
  "/api/pay/webhook",
]);

const PRICES_SECONDS = 60;

// Prices, download links and free mode are the same for every visitor, so one answer is shared for a
// minute. Saves a server request per visit.
export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.pathname !== "/api/status")
    return proxy(context, url);

  url.search = "";
  const key = new Request(url);
  const saved = await caches.default.match(key);
  if (saved) return saved;
  const answer = await proxy(context, url);
  if (!answer.ok) return answer;
  // Built from plain text, so one visitor's compression is not saved for the next.
  const shared = new Response(await answer.text(), {
    headers: {
      "content-type": "application/json",
      "cache-control": `public, max-age=${PRICES_SECONDS}`,
      "x-content-type-options": "nosniff",
    },
  });
  context.waitUntil(caches.default.put(key, shared.clone()));
  return shared;
}

async function proxy({ request, env }, url) {
  if (!ALLOWED_PATHS.has(url.pathname)) {
    return new Response(JSON.stringify({ error: "not_found" }), {
      status: 404,
      headers: { "content-type": "application/json" },
    });
  }

  const origin = (env.SCORPION_SERVER_URL || DEFAULT_SERVER).replace(
    /\/+$/,
    "",
  );
  const target = `${origin}${url.pathname}${url.search}`;
  const headers = new Headers(request.headers);
  headers.delete("host");
  // The server sees one shared address for all visitors, so tell it whose request this is.
  headers.set("x-visitor-ip", request.headers.get("cf-connecting-ip") || "");

  const init = {
    method: request.method,
    headers,
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  return fetch(target, init);
}
