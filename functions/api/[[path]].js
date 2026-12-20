// Cloudflare Pages Function: proxies public /api/* calls to scorpion-server
// so the worker URL is never exposed to the browser.
const DEFAULT_SERVER = "https://scorpion-server.goldyagarwal81.workers.dev";
const ALLOWED_PATHS = new Set([
  "/api/status",
  "/api/buy/order",
  "/api/buy/verify",
  "/api/recover",
  "/api/razorpay/webhook",
]);

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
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
