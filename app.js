// In production on Cloudflare Pages, /api/* is proxied same-origin via functions/api/[[path]].js
// so the backend worker URL is never exposed to the browser.
const SERVER_URL = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? "http://localhost:8787"
  : "";

const ARTIFACTS = {
  "win-installer": "Download for Windows (.exe)",
  "win-portable": "Download Portable (.exe)",
  "mac-arm64": "Download for macOS (Apple Silicon)",
  "mac-x64": "Download for macOS (Intel)",
  "linux-appimage": "Download for Linux (.AppImage)",
};

function detectPlatform() {
  const ua = navigator.userAgent.toLowerCase();
  const platform = (navigator.platform || "").toLowerCase();

  if (ua.includes("win") || platform.includes("win")) {
    return { os: "windows", primaryArtifact: "win-installer" };
  }
  if (ua.includes("mac") || platform.includes("mac")) {
    return { os: "macos", primaryArtifact: "mac-arm64" };
  }
  if (ua.includes("linux") || platform.includes("linux")) {
    return { os: "linux", primaryArtifact: "linux-appimage" };
  }
  return null;
}

// Highlights Windows (.exe) as the active release; macOS and Linux are disabled for now.
function markPlatform() {
  const detected = detectPlatform();
  const primaryLabel = document.getElementById("primary-download-label");
  const osNote = document.getElementById("detected-os-note");

  if (primaryLabel) primaryLabel.textContent = ARTIFACTS["win-installer"];
  document
    .querySelector('.download-card[data-os="windows"]')
    ?.classList.add("is-recommended");

  if (!detected || !osNote) return;
  if (detected.os === "windows") {
    osNote.textContent =
      "Detected Windows — click above or below to download InterviewNote-Setup.exe.";
  } else {
    osNote.textContent = `Detected ${detected.os.toUpperCase()} — ${detected.os === "macos" ? "macOS (.dmg)" : "Linux (.AppImage)"} will be available soon. Windows (.exe) builds are ready below.`;
  }
}

function wireDownloadLinks(links) {
  document.querySelectorAll("[data-artifact]").forEach((anchor) => {
    const url = links[anchor.dataset.artifact];
    if (url) {
      anchor.href = url;
      return;
    }
    anchor.removeAttribute("href");
    anchor.setAttribute("aria-disabled", "true");
    anchor.textContent += " (coming soon)";
  });

  const primary = links["win-installer"];
  if (primary) document.getElementById("primary-download-btn").href = primary;
}

const navToggle = document.getElementById("nav-toggle");
const primaryNav = document.getElementById("primary-nav");
if (navToggle && primaryNav) {
  navToggle.addEventListener("click", () => {
    const open = primaryNav.classList.toggle("is-open");
    navToggle.setAttribute("aria-expanded", String(open));
  });
  primaryNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      primaryNav.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
    });
  });
}

markPlatform();

const dialog = document.getElementById("pass-dialog");
const dialogTitle = document.getElementById("pass-dialog-title");
const codeView = document.getElementById("pass-code-view");
const recoverView = document.getElementById("pass-recover-view");
const testView = document.getElementById("pass-test-view");
const codeValue = document.getElementById("pass-code-value");
const codeMeta = document.getElementById("pass-code-meta");
const copyBtn = document.getElementById("copy-code-btn");
const recoverError = document.getElementById("recover-error");

// This browser remembers the last pass and any checkout it started, so a closed tab or a code that was
// never copied costs nothing. Storage can be blocked; buying must work without it.
const LAST_PASS = "interviewnote.lastPass";
const OPEN_ORDERS = "interviewnote.openOrders";
const OPEN_ORDER_MS = 24 * 60 * 60 * 1000;
const lastPassNote = document.getElementById("last-pass-note");

function recall(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (_) {
    return null;
  }
}

function remember(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {
    /* private mode */
  }
}

const openOrders = () =>
  (recall(OPEN_ORDERS) || []).filter((o) => Date.now() - o.at < OPEN_ORDER_MS);

const rememberOrder = (id) =>
  remember(OPEN_ORDERS, [...openOrders(), { id, at: Date.now() }].slice(-3));

const forgetOrder = (id) =>
  remember(
    OPEN_ORDERS,
    openOrders().filter((o) => o.id !== id),
  );

function openDialogView(view, title) {
  dialogTitle.textContent = title;
  codeView.hidden = view !== "code";
  recoverView.hidden = view !== "recover";
  testView.hidden = view !== "test";
  recoverError.hidden = true;
  if (!dialog.open) dialog.showModal();
}

function showPassCode({ code, expiresAt, paymentId }) {
  remember(LAST_PASS, { code, expiresAt, paymentId });
  lastPassNote.hidden = false;
  codeValue.textContent = code;
  const expiry = expiresAt ? new Date(expiresAt).toLocaleString() : "";
  codeMeta.textContent = [
    expiry
      ? `${expiresAt > Date.now() ? "Valid until" : "Ended on"} ${expiry}`
      : "",
    paymentId
      ? `Payment ID: ${paymentId} (save this to recover your code)`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  copyBtn.textContent = "Copy";
  openDialogView("code", "Your InterviewNote Pass");
}

document
  .getElementById("pass-dialog-close")
  ?.addEventListener("click", () => dialog.close());
document.getElementById("open-recover-btn")?.addEventListener("click", () => {
  document.getElementById("recover-payment-id").value = "";
  openDialogView("recover", "Recover your pass code");
});

copyBtn?.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(codeValue.textContent);
    copyBtn.textContent = "Copied!";
  } catch (_) {
    copyBtn.textContent = "Select & Ctrl+C";
  }
});

async function postApi(path, payload) {
  const res = await fetch(`${SERVER_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

document
  .getElementById("last-pass-btn")
  ?.addEventListener("click", async () => {
    const pass = recall(LAST_PASS);
    if (!pass) return;
    // Ask again: the end date moves when the code is added after a running pass.
    showPassCode(
      await postApi("/api/recover", { payment_id: pass.paymentId }).catch(
        () => pass,
      ),
    );
  });

// Paid, but the tab was closed before the code appeared: show it on the next visit.
async function resumeOrders() {
  lastPassNote.hidden = !recall(LAST_PASS);
  for (const { id } of openOrders()) {
    try {
      const pass = await postApi("/api/recover", { order_id: id });
      forgetOrder(id);
      showPassCode(pass);
    } catch (_) {
      /* not paid, or not confirmed yet */
    }
  }
}

recoverView?.addEventListener("submit", async (e) => {
  e.preventDefault();
  recoverError.hidden = true;
  const btn = document.getElementById("recover-submit-btn");
  const paymentId = document.getElementById("recover-payment-id").value.trim();
  btn.disabled = true;
  try {
    const data = await postApi("/api/recover", { payment_id: paymentId });
    showPassCode(data);
  } catch (err) {
    recoverError.textContent = err.message;
    recoverError.hidden = false;
  } finally {
    btn.disabled = false;
  }
});

async function startCheckout(planId, button) {
  const status = document.getElementById("pricing-status");
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "Opening checkout…";
  status.textContent = "";

  try {
    const order = await postApi("/api/buy/order", { plan: planId });
    rememberOrder(order.orderId);

    if (order.mode === "test") {
      document.getElementById("test-pay-desc").textContent =
        `Local test mode: ${order.plan.name} pass (₹${order.plan.price}).`;
      const confirmBtn = document.getElementById("test-pay-confirm");
      confirmBtn.onclick = async () => {
        confirmBtn.disabled = true;
        try {
          const verified = await postApi("/api/buy/verify", {
            test: true,
            order: order.orderId,
          });
          forgetOrder(order.orderId);
          showPassCode(verified);
        } catch (err) {
          status.textContent = err.message;
          dialog.close();
        } finally {
          confirmBtn.disabled = false;
        }
      };
      openDialogView("test", "Test payment");
      return;
    }

    if (typeof window.Razorpay !== "function") {
      throw new Error(
        "Razorpay checkout failed to load. Please refresh and try again.",
      );
    }

    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: "INR",
      name: "InterviewNote",
      description: `${order.plan.name} pass`,
      order_id: order.orderId,
      theme: { color: "#16a34a" },
      handler: async (response) => {
        status.textContent = "Verifying payment…";
        try {
          const verified = await postApi("/api/buy/verify", response);
          status.textContent = "";
          forgetOrder(order.orderId);
          showPassCode(verified);
        } catch (err) {
          status.textContent = err.message;
        }
      },
    });
    rzp.on("payment.failed", (resp) => {
      status.textContent =
        resp?.error?.description || "Payment failed. Please try again.";
    });
    rzp.open();
  } catch (err) {
    status.textContent = err.message;
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function planCard(id, name, price, note) {
  const card = document.createElement("article");
  card.className = "card";
  const title = document.createElement("h3");
  title.textContent = name;
  const amount = document.createElement("p");
  amount.className = "price";
  amount.textContent = price;
  const detail = document.createElement("p");
  detail.textContent = note;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-secondary btn-block";
  btn.textContent = "Buy";
  btn.setAttribute("aria-label", `Buy ${name} pass`);
  btn.addEventListener("click", () => startCheckout(id, btn));
  card.append(title, amount, detail, btn);
  return card;
}

async function loadFromServer() {
  const grid = document.getElementById("pricing-grid");
  const status = document.getElementById("pricing-status");
  try {
    const res = await fetch(`${SERVER_URL}/api/status`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { plans, freeMode, downloads = {} } = await res.json();
    wireDownloadLinks(downloads);
    grid.append(
      ...plans.map(({ id, name, price, days }) =>
        planCard(
          id,
          name,
          `\u20b9${price}`,
          days === 1
            ? "24 hours of full access"
            : `${days} days of full access`,
        ),
      ),
    );
    status.textContent = freeMode
      ? "InterviewNote is free for everyone right now. No pass needed."
      : "";
  } catch (_) {
    status.textContent =
      "Prices and downloads could not be loaded. Refresh in a minute.";
  }
}

loadFromServer();
resumeOrders();
