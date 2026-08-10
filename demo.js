const API_BASE = "https://ddjjivaocrapi.onrender.com";
const PRICE_USDC = 0.02;

const form = document.getElementById("ask-form");
const pdfInput = document.getElementById("pdf-input");
const cuitInput = document.getElementById("cuit-input");
const sendBtn = document.getElementById("send-btn");
const agentLog = document.getElementById("agent-log");
const resultPanel = document.getElementById("result-panel");
const paymentsLog = document.getElementById("payments-log");
const buyerAmountEl = document.getElementById("buyer-amount");
const sellerAmountEl = document.getElementById("seller-amount");

const gearBtn = document.getElementById("gear-btn");
const modeMenu = document.getElementById("mode-menu");
const modeBadge = document.getElementById("mode-badge");

let mode = "demo";
let buyerBalance = 120.0;
let sellerBalance = 4.3;

gearBtn.addEventListener("click", () => {
  const isOpen = !modeMenu.hidden;
  modeMenu.hidden = isOpen;
  gearBtn.setAttribute("aria-expanded", String(!isOpen));
});

document.addEventListener("click", (event) => {
  if (!modeMenu.hidden && !modeMenu.contains(event.target) && event.target !== gearBtn) {
    modeMenu.hidden = true;
    gearBtn.setAttribute("aria-expanded", "false");
  }
});

modeMenu.querySelectorAll(".mode-option").forEach((btn) => {
  btn.addEventListener("click", () => {
    mode = btn.dataset.mode;
    modeMenu.querySelectorAll(".mode-option").forEach((b) => {
      b.setAttribute("aria-pressed", String(b === btn));
    });
    modeBadge.textContent = mode === "demo" ? "DEMO MODE" : "PRODUCTION MODE";
    modeMenu.hidden = true;
    gearBtn.setAttribute("aria-expanded", "false");
  });
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function appendAgentLine(text, cls) {
  const p = document.createElement("p");
  p.className = "agent-line" + (cls ? " " + cls : "");
  p.textContent = text;
  agentLog.appendChild(p);
  return p;
}

function appendPaymentItem(title) {
  const emptyMsg = paymentsLog.querySelector(".payments-empty");
  if (emptyMsg) emptyMsg.remove();

  const item = document.createElement("div");
  item.className = "payment-item";
  item.innerHTML =
    '<div class="payment-title"><span>' + title + '</span><span>' +
    PRICE_USDC.toFixed(2) + ' USDC</span></div>' +
    '<div class="payment-status pending">○ pending…</div>';
  paymentsLog.appendChild(item);
  return item;
}

function settlePaymentItem(item) {
  const statusEl = item.querySelector(".payment-status");
  const fakeTx = "0x" + Array.from({ length: 12 }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join("");
  statusEl.className = "payment-status settled";
  statusEl.textContent = "● settled · " + fakeTx;
}

function showLockedPanel() {
  const emptyMsg = paymentsLog.querySelector(".payments-empty");
  if (emptyMsg) emptyMsg.remove();
  const locked = document.createElement("div");
  locked.className = "payment-locked";
  locked.textContent = "🔒 Wallet not connected — Production mode coming soon.";
  paymentsLog.appendChild(locked);
}

function resetPanels() {
  agentLog.innerHTML = "";
  paymentsLog.innerHTML = '<p class="payments-empty">No payments yet.</p>';
  resultPanel.hidden = true;
  resultPanel.className = "result-panel";
  resultPanel.innerHTML = "";
}

function renderError(message) {
  resultPanel.hidden = false;
  resultPanel.className = "result-panel error";
  resultPanel.textContent = message;
}

function renderResult(data) {
  resultPanel.hidden = false;
  resultPanel.className = "result-panel";

  if (!data.periodos || data.periodos.length === 0) {
    resultPanel.innerHTML = '<p class="payments-empty">No periods found for that CUIT in this PDF.</p>';
    return;
  }

  resultPanel.innerHTML = data.periodos.map((p) => {
    const mes = String(p.mes).padStart(2, "0");
    const debito = p.debitoFiscal.toLocaleString("es-AR", { minimumFractionDigits: 2 });
    const credito = p.creditoFiscal.toLocaleString("es-AR", { minimumFractionDigits: 2 });
    return (
      '<div class="result-card">' +
      '<div class="label">Period</div><div>' + mes + "/" + p.anio + "</div>" +
      '<div class="label" style="margin-top:0.5rem">Débito fiscal</div><div>$' + debito + "</div>" +
      '<div class="label" style="margin-top:0.5rem">Crédito fiscal</div><div>$' + credito + "</div>" +
      "</div>"
    );
  }).join("");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const file = pdfInput.files[0];
  const cuit = cuitInput.value.trim();
  if (!file || !cuit) return;

  sendBtn.disabled = true;
  resetPanels();

  appendAgentLine("📥 Received a PDF and a CUIT.");
  await sleep(500);
  appendAgentLine("🧠 I need to extract Argentine tax data → I'll use IVA Tax Return OCR.", "step-active");
  await sleep(700);

  if (mode === "production") {
    showLockedPanel();
    appendAgentLine("⏹ Can't proceed without a connected wallet in Production mode.");
    sendBtn.disabled = false;
    return;
  }

  const item = appendPaymentItem("IVA Tax Return OCR");
  await sleep(900);
  settlePaymentItem(item);
  buyerBalance -= PRICE_USDC;
  sellerBalance += PRICE_USDC;
  buyerAmountEl.textContent = buyerBalance.toFixed(2) + " USDC";
  sellerAmountEl.textContent = sellerBalance.toFixed(2) + " USDC";
  appendAgentLine("✅ Payment settled (simulated). Calling the real service now…", "step-done");

  const waitingLine = appendAgentLine(
    "⏳ Processing on a free-tier server — this can take up to a few minutes.",
    "step-active"
  );

  try {
    const formData = new FormData();
    formData.append("pdf", file);

    const response = await fetch(
      API_BASE + "/api/ddjj-iva/extraer?cuit=" + encodeURIComponent(cuit),
      { method: "POST", body: formData }
    );

    waitingLine.remove();

    if (!response.ok) {
      const text = await response.text();
      renderError("The service responded with an error (HTTP " + response.status + "). " + text.slice(0, 200));
      appendAgentLine("❌ The real service call failed.");
      return;
    }

    const data = await response.json();
    appendAgentLine("📦 Got a real result back from the service.", "step-done");
    renderResult(data);
  } catch (err) {
    waitingLine.remove();
    renderError("Could not reach the service. It may be asleep (free tier) — try again in a minute.");
    appendAgentLine("❌ Network error calling the real service.");
  } finally {
    sendBtn.disabled = false;
  }
});
