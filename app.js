// In production on Cloudflare Pages, /api/* is proxied same-origin via functions/api/[[path]].js
// so the backend worker URL is never exposed to the browser.
const SERVER_URL = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? "http://localhost:8787"
  : "";

function detectPlatform() {
  const ua = navigator.userAgent.toLowerCase();
  const platform = (navigator.platform || "").toLowerCase();

  if (ua.includes("win") || platform.includes("win")) {
    return { os: "windows" };
  }
  if (ua.includes("mac") || platform.includes("mac")) {
    return { os: "macos" };
  }
  if (ua.includes("linux") || platform.includes("linux")) {
    return { os: "linux" };
  }
  return null;
}

// Only Windows is available for now, so tell everyone else before they download.
function markPlatform() {
  const os = detectPlatform()?.os;
  const osNote = document.getElementById("detected-os-note");
  if (osNote && os && os !== "windows") {
    osNote.textContent = `InterviewNote runs on Windows 10 and 11. ${os === "macos" ? "macOS" : "Linux"} is coming soon.`;
  }
}

// The installer address is only used once the terms are accepted; the server can replace it.
let installerUrl =
  "https://pub-5dd7e6caa50540378e078bf897be3e3b.r2.dev/InterviewNote-Setup.exe";

function wireDownloadLinks(links) {
  if (links["win-installer"]) installerUrl = links["win-installer"];
  document.querySelectorAll("[data-artifact]").forEach((button) => {
    if (links[button.dataset.artifact]) return;
    button.disabled = true;
    button.textContent += " (coming soon)";
  });
}

// Every download goes through this dialog: Smart App Control steps, then the terms checkbox.
const sacDialog = document.getElementById("sac-dialog");
const downloadForm = document.getElementById("download-form");
const termsCheck = document.getElementById("terms-check");
const sacConfirmBtn = document.getElementById("sac-confirm-download");

const syncConsent = () => {
  sacConfirmBtn.disabled = !termsCheck.checked;
};
termsCheck.addEventListener("change", syncConsent);

document
  .querySelectorAll('#primary-download-btn, [data-artifact="win-installer"]')
  .forEach((button) =>
    button.addEventListener("click", () => {
      termsCheck.checked = false; // consent is given afresh for each download
      syncConsent();
      sacDialog.showModal();
    }),
  );

downloadForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!termsCheck.checked) return;
  sacDialog.close();
  location.assign(installerUrl);
});

document
  .getElementById("sac-dialog-close")
  ?.addEventListener("click", () => sacDialog.close());
document
  .getElementById("sac-cancel-btn")
  ?.addEventListener("click", () => sacDialog.close());
sacDialog?.addEventListener("click", (event) => {
  if (event.target === sacDialog) sacDialog.close();
});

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

// One large, labelled play button until the video starts; the browser's own controls after that.
const demoVideo = document.getElementById("demo-video");
const demoPlay = document.getElementById("demo-play");
if (demoVideo && demoPlay) {
  demoPlay.hidden = false;
  demoVideo.controls = false;
  demoPlay.addEventListener("click", () => {
    demoVideo.play().catch(() => {});
    demoVideo.focus();
  });
  const showControls = () => {
    demoVideo.controls = true;
    demoPlay.hidden = true;
  };
  demoVideo.addEventListener("play", showControls, { once: true });
  demoVideo.addEventListener("error", showControls, { once: true });
}

// Lazy-load fallback for offscreen videos in browsers without native HTMLMediaElement loading support.
function hydrateLazyVideo(media) {
  if (media.dataset.poster) {
    media.poster = media.dataset.poster;
    delete media.dataset.poster;
  }
  if (media.dataset.preload) {
    media.preload = media.dataset.preload;
    delete media.dataset.preload;
  }
}

if (!Object.hasOwn(HTMLMediaElement.prototype, "loading")) {
  const lazyVideos = document.querySelectorAll('video[loading="lazy"]');
  if (lazyVideos.length) {
    const mediaObserver = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          hydrateLazyVideo(entry.target);
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "200px 0px" },
    );

    for (const video of lazyVideos) {
      if (video.hasAttribute("poster")) {
        video.dataset.poster = video.getAttribute("poster");
        video.removeAttribute("poster");
      }
      if (video.hasAttribute("preload") && video.getAttribute("preload") !== "none") {
        video.dataset.preload = video.getAttribute("preload");
      }
      video.preload = "none";
      mediaObserver.observe(video);
    }
  }
}

// Chapter links jump inside the video on the page. Without this script they open the file at that time.
document.querySelectorAll("[data-video]").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const video = document.getElementById(link.dataset.video);
    if (!video) return;
    hydrateLazyVideo(video);
    const time = Number(link.dataset.time);
    const seekAndPlay = () => {
      video.currentTime = time;
      video.play().catch(() => {});
    };
    if (video.readyState >= 1) {
      seekAndPlay();
    } else {
      video.addEventListener("loadedmetadata", seekAndPlay, { once: true });
      video.load();
    }
    video.scrollIntoView({ block: "nearest" });
  });
});

// Starting one video pauses the others, so two voices never overlap.
document.addEventListener(
  "play",
  (event) => {
    document.querySelectorAll("video").forEach((video) => {
      if (video !== event.target) video.pause();
    });
  },
  true,
);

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
  remember(
    OPEN_ORDERS,
    [
      ...openOrders().filter((o) => o.id !== id),
      { id, at: Date.now() },
    ].slice(-3),
  );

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
  if (expiresAt > Date.now()) {
    remember(LAST_PASS, { code, expiresAt, paymentId });
    lastPassNote.hidden = false;
  }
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

// The app refuses the code of an ended pass, so only a running one is offered.
async function offerLastPass() {
  let pass = recall(LAST_PASS);
  if (!pass) return;
  if (!(pass.expiresAt > Date.now())) {
    // The saved end date can be too early (see above), so the server decides.
    try {
      pass = await postApi("/api/recover", { payment_id: pass.paymentId });
    } catch (_) {
      return; // offline: ask again on the next visit
    }
    const live = pass.expiresAt > Date.now();
    remember(LAST_PASS, live ? pass : null);
    if (!live) return;
  }
  lastPassNote.hidden = false;
}

// The code of an order this browser started. Throws while it is not paid.
async function claimOrder(id) {
  const pass = await postApi("/api/buy/verify", { order_id: id });
  if (!pass.code) throw new Error(pass.message);
  forgetOrder(id);
  showPassCode(pass);
}

// Back from PayPal or Stripe (?paid=1&token=<order>): show the code, or say why there is none.
async function finishReturn() {
  const params = new URLSearchParams(location.search);
  if (!params.has("paid")) return;
  const id = params.get("token") || openOrders().at(-1)?.id;
  // Out of the address bar, so a reload or a shared link does not repeat it.
  history.replaceState(null, "", `${location.pathname}#pricing`);
  if (!id) return;
  rememberOrder(id); // a reload keeps trying while the payment is confirming
  const status = document.getElementById("payment-status");
  document.getElementById("pricing").scrollIntoView();
  status.textContent = "Checking your payment\u2026";
  try {
    await claimOrder(id);
    status.textContent = "";
  } catch (err) {
    status.textContent = err.message;
  }
  return id;
}

// Paid, but the tab was closed before the code appeared: show it on the next visit.
async function resumeOrders() {
  const done = await finishReturn();
  await offerLastPass();
  for (const { id } of openOrders()) {
    if (id === done) continue;
    try {
      await claimOrder(id);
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

const termsAgree = document.getElementById("terms-agree");

function syncPlanButtons() {
  const allowed = !termsAgree || termsAgree.checked;
  document
    .querySelectorAll("#pricing-grid [data-plan] button")
    .forEach((btn) => {
      btn.disabled = !allowed;
    });
}

termsAgree?.addEventListener("change", () => {
  syncPlanButtons();
  const status = document.getElementById("pricing-status");
  if (termsAgree.checked && status?.textContent.startsWith("Please agree")) {
    status.textContent = "";
  }
});

async function startCheckout(planId, button) {
  const status = document.getElementById("pricing-status");
  if (termsAgree && !termsAgree.checked) {
    status.textContent =
      "Please agree to the Terms and Privacy Policy before buying a pass.";
    termsAgree.focus();
    return;
  }
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "Opening checkout…";
  status.textContent = "";

  try {
    const order = await postApi("/api/buy/order", {
      plan: planId,
      currency: showDollars ? "USD" : "INR",
    });
    rememberOrder(order.orderId);

    // PayPal and Stripe have their own payment page, which returns here (finishReturn).
    if (order.mode === "redirect") {
      location.assign(order.url);
      return;
    }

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
      currency: order.currency || "INR",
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
    button.disabled = Boolean(termsAgree && !termsAgree.checked);
    button.textContent = originalText;
  }
}

function planCard(id, name, price, note) {
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.plan = id;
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
  btn.disabled = Boolean(termsAgree && !termsAgree.checked);
  btn.setAttribute("aria-label", `Buy ${name} pass`);
  btn.addEventListener("click", () => startCheckout(id, btn));
  card.append(title, amount, detail, btn);
  return card;
}

// Dollars for visitors outside India, while the server can take them (it then sends `usd`, in cents).
// The clock's time zone is only a first guess; the button under the passes switches it.
let showDollars = false;
const inIndia = () =>
  ["Asia/Kolkata", "Asia/Calcutta"].includes(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
const priceOf = ({ price, usd }) =>
  showDollars ? `$${(usd / 100).toFixed(2)}` : `\u20b9${price}`;

function showPlans(plans) {
  const grid = document.getElementById("pricing-grid");
  grid.querySelectorAll("[data-plan]").forEach((card) => card.remove());
  grid.append(
    ...plans.map((plan) =>
      planCard(
        plan.id,
        plan.name,
        priceOf(plan),
        plan.days === 1
          ? "24 hours of full access"
          : `${plan.days} days of full access`,
      ),
    ),
  );
  document.getElementById("currency-btn").textContent = showDollars
    ? "Paying from India? Show prices in rupees"
    : "Paying from outside India? Show prices in US dollars";
}

function setUpPlans(plans) {
  document.getElementById("currency-note").hidden = !plans.some((p) => p.usd);
  document.getElementById("currency-btn").addEventListener("click", () => {
    showDollars = !showDollars;
    showPlans(plans);
  });
  showPlans(plans);
}

// 15 December to 6 January, by the visitor's own calendar.
function isHolidaySeason(date) {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  return day >= 1215 || day <= 106;
}

// Christmas dress for the free offer. Runs without the server, so an outage cannot take it away.
function dressFreeOffer(today = new Date()) {
  const holidays = isHolidaySeason(today);
  document.documentElement.classList.toggle("is-holidays", holidays);
  document.querySelectorAll("[data-gift]").forEach((el) => {
    el.textContent = holidays
      ? "\u{1F384} Christmas & New Year gift"
      : "\u{1F381} Our gift to you";
  });
}

document.getElementById("offer-pause").addEventListener("click", (event) => {
  const paused = document.documentElement.classList.toggle("is-still");
  event.target.textContent = paused ? "Play snow" : "Pause snow";
});

// The page starts as free (class is-free in index.html). Only an answer with Free mode off brings back
// the prices, so a failed request never shows a paid page.
async function loadFromServer() {
  const status = document.getElementById("pricing-status");
  try {
    const res = await fetch(`${SERVER_URL}/api/status`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { plans, freeMode, downloads = {} } = await res.json();
    wireDownloadLinks(downloads);
    document.documentElement.classList.toggle("is-free", freeMode);
    status.textContent = "";
    showDollars = plans.some((p) => p.usd) && !inIndia();
    if (freeMode) return; // nothing is on sale
    setUpPlans(plans);
  } catch (_) {
    status.textContent =
      "The latest details could not be loaded. Refresh in a minute.";
  }
}

dressFreeOffer();
loadFromServer();
resumeOrders();
