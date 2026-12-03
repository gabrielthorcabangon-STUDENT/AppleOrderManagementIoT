/**
 * Apple Store Analytics — Interactive Dashboard & Visualization Controller
 * Branch: `js` (Maintained by JavaScript Developer)
 */

// --- 1. STATE & CHART INSTANCES ---
let rawDataset = [];
let activeSeries = "All";
let activeModelFilter = null;
let activeHardwareFilter = null;
let activeShowcaseKey = "all";
let chartMetricMode = "pricing"; // "pricing" | "savings"
let compactScrollMode = true; // Data-heavy upfront, lighter lower down on scroll
let shellControlsBound = false;
let dashboardControlsBound = false;
let seriesSelectBound = false;

let pricingChartInstance = null;
let discountScatterInstance = null;
let engagementChartInstance = null;
let hardwareChartInstance = null;
let colorChartInstance = null;
let savingsChartInstance = null;
let ratingVolumeChartInstance = null;

// --- 1B. IPHONE SHOWCASE VIDEO CATALOG ---
const IPHONE_SHOWCASES = [
  {
    key: "all",
    buttonLabel: "All iPhones",
    title: "Signature iPhone Lineup Spot",
    src: "assets/Ads_Iphone.mp4",
    description:
      "A quick look across every iPhone lineup in the catalog—highlighting pricing, value deals, and popular models at a glance.",
  },
  {
    key: "iphone 8 series",
    buttonLabel: "iPhone 8 Series",
    title: "iPhone 8 Series Showcase",
    src: "assets/Ads_Iphone_8.mp4",
    description:
      "Classic aluminum-and-glass design with Touch ID, True Tone display, and accessible entry pricing.",
  },
  {
    key: "iphone xs series",
    buttonLabel: "iPhone XS Series",
    title: "iPhone XS Series Showcase",
    src: "assets/Ads_Iphone_XS.mp4",
    description:
      "OLED Super Retina display, dual-camera portrait refinements, and stainless-steel polish across XS & XS Max SKUs.",
  },
  {
    key: "iphone xr",
    buttonLabel: "iPhone XR",
    title: "iPhone XR Showcase",
    src: "assets/Ads_Iphone_XR.mp4",
    description:
      "Liquid Retina LCD, colorful finishes, and A12 Bionic speed built for strong everyday value.",
  },
  {
    key: "iphone 11 series",
    buttonLabel: "iPhone 11 Series",
    title: "iPhone 11 Series Showcase",
    src: "assets/Ads_Iphone_11.mp4",
    description:
      "Ultra-wide camera upgrades, Night mode, and strong all-day battery life across the iPhone 11 lineup.",
  },
  {
    key: "iphone se",
    buttonLabel: "iPhone SE",
    title: "iPhone SE Showcase",
    src: "assets/Ads_Iphone_SE.mp4",
    description:
      "Compact, budget-friendly performance pairing a familiar form factor with snappy processing and high value.",
  },
  {
    key: "iphone 12 series",
    buttonLabel: "iPhone 12 Series",
    title: "iPhone 12 Series Showcase",
    src: "assets/Ads_Iphone_12.mp4",
    description:
      "Flat-edge design, Super Retina XDR OLED, 5G readiness, and MagSafe compatibility across iPhone 12 SKUs.",
  },
];

// --- 2. FORMATTING & SAFE NUMERIC HELPERS ---
const formatINR = (num) => "₹" + Number(num || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const formatInt = (num) => Number(num || 0).toLocaleString("en-IN");
const numOrZero = (val) => (Number.isFinite(Number(val)) ? Number(val) : 0);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[char]));

// --- 3. RECORD NORMALIZATION & FALLBACKS ---
function normalizeRecord(item) {
  const salePrice = numOrZero(item["Sale Price"]);
  const mrp = numOrZero(item.Mrp);
  const ratings = numOrZero(item["Number Of Ratings"]);
  const reviews = numOrZero(item["Number Of Reviews"]);
  const computedRatio = ratings > 0 ? Number(((reviews / ratings) * 100).toFixed(2)) : 0;

  return {
    ...item,
    Series: String(item.Series || "Other").trim(),
    Model: String(item.Model || item["Product Name"] || "Unspecified").trim(),
    "Product Name": String(item["Product Name"] || item.Model || "Unspecified").trim(),
    Color: String(item.Color || "Standard").trim() || "Standard",
    Storage: String(item.Storage || "Unknown").trim() || "Unknown",
    Ram: String(item.Ram || "Standard").trim() || "Standard",
    Upc: String(item.Upc || "—").trim(),
    "Sale Price": salePrice,
    Mrp: mrp,
    Savings: numOrZero(item.Savings ?? Math.max(mrp - salePrice, 0)),
    "Discount Percentage": numOrZero(item["Discount Percentage"]),
    "Number Of Ratings": ratings,
    "Number Of Reviews": reviews,
    "Star Rating": numOrZero(item["Star Rating"]),
    "Review-to-Rating Ratio (%)": numOrZero(item["Review-to-Rating Ratio (%)"] ?? computedRatio),
  };
}

// --- 4. INITIALIZATION & DATA LOADING ---
async function initDashboard(dataUrl = "data/processed_apple_data.json") {
  bindShellControls();

  try {
    const response = await fetch(dataUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const list = Array.isArray(payload) ? payload : (payload.records || payload.data || []);
    rawDataset = list.map(normalizeRecord);
  } catch (err) {
    console.error("Failed to load processed_apple_data.json. Run via local server (e.g., python -m http.server).", err);
    const body = document.getElementById("catalogBody");
    if (body) {
      body.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#b91c1c;">Unable to fetch <code>data/processed_apple_data.json</code>. Start a local web server (<code>python -m http.server 8000</code>).</td></tr>`;
    }
    return;
  }

  ensureInteractiveSections();
  ensureBrandAndLayoutPolish();
  buildSeriesPills();
  bindDashboardControls();
  renderAll();
}

// --- 5. OPTIONAL UI ENHANCEMENTS (EXTRA CHARTS, FILTER BANNER & DENSITY TOGGLE) ---
function ensureInteractiveSections() {
  const overviewSection = document.getElementById("overview");
  if (overviewSection && !document.getElementById("activeFilterBanner")) {
    const banner = document.createElement("div");
    banner.id = "activeFilterBanner";
    banner.style.cssText = "display:none;margin-top:12px;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;";
    banner.innerHTML = `
      <span id="activeFilterText" class="spec-pill"></span>
      <button id="clearDrilldownBtn" type="button" class="pill-btn">Clear Chart Filter</button>
    `;
    overviewSection.insertBefore(banner, overviewSection.querySelector(".kpi-grid"));
  }

  const salesSection = document.getElementById("sales-ratios");
  if (salesSection && !document.getElementById("extraChartsGrid")) {
    const toolbar = document.createElement("div");
    toolbar.style.cssText = "display:flex;justify-content:flex-end;gap:8px;margin-bottom:12px;flex-wrap:wrap;";
    toolbar.innerHTML = `
      <button id="metricModeBtn" type="button" class="pill-btn active">Mode: Price vs. MRP</button>
    `;

    const extraGrid = document.createElement("div");
    extraGrid.id = "extraChartsGrid";
    extraGrid.className = "charts-grid";
    extraGrid.style.marginTop = "16px";
    extraGrid.innerHTML = `
      <div class="liquid-glass chart-panel">
        <h3>Average Savings (₹) by Model (Click Bar to Filter)</h3>
        <div class="chart-wrapper"><canvas id="savingsChart"></canvas></div>
      </div>
      <div class="liquid-glass chart-panel">
        <h3>Star Rating vs. Ratings Volume</h3>
        <div class="chart-wrapper"><canvas id="ratingVolumeChart"></canvas></div>
      </div>
    `;

    salesSection.insertBefore(toolbar, salesSection.querySelector(".charts-grid"));
    salesSection.appendChild(extraGrid);
  }

  const catalogHeader = document.querySelector("#sku-catalog .section-header");
  if (catalogHeader && !document.getElementById("toggleDensityBtn")) {
    const btn = document.createElement("button");
    btn.id = "toggleDensityBtn";
    btn.type = "button";
    btn.className = "pill-btn";
    btn.textContent = "Show Full Catalog";
    catalogHeader.appendChild(btn);
  }

  ensureVideoShowcase();
  syncDynamicNavigation();
}

function syncDynamicNavigation() {
  document.querySelectorAll("[data-nav-section]").forEach((group) => {
    group.hidden = !document.getElementById(group.dataset.navSection);
  });
}

// --- 5B. BRAND LOGO & HARDWARE GRID BALANCE ---
function ensureBrandAndLayoutPolish() {
  const brandLink = document.querySelector("header a, nav a, .brand, .nav-brand");
  if (brandLink && !brandLink.querySelector("[data-custom-logo]")) {
    const svgLogo = `
      <span data-custom-logo="true" style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:7px;background:rgba(0,113,227,0.12);color:#0071e3;margin-right:8px;flex-shrink:0;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/>
        </svg>
      </span>
    `;

    brandLink.querySelectorAll("svg, img, i, span").forEach((el) => {
      if (!el.textContent.trim()) el.remove();
    });

    const firstText = [...brandLink.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (firstText) {
      firstText.textContent = firstText.textContent.replace(/^[^A-Za-z0-9]+/, "");
    }

    brandLink.insertAdjacentHTML("afterbegin", svgLogo);
    brandLink.style.display = "inline-flex";
    brandLink.style.alignItems = "center";
  }

  const hwCanvas = document.getElementById("hardwareChart");
  const hwCard = hwCanvas?.closest(".chart-panel, .liquid-glass, .card");
  if (hwCard && hwCard.parentElement && !document.getElementById("colorMixCard")) {
    const parent = hwCard.parentElement;
    const siblingPanels = [...parent.children].filter((el) => el !== hwCard);

    if (siblingPanels.length === 0) {
      parent.style.display = "grid";
      parent.style.gridTemplateColumns = "repeat(auto-fit, minmax(320px, 1fr))";
      parent.style.gap = "16px";
      parent.style.alignItems = "stretch";

      const companionCard = document.createElement("div");
      companionCard.id = "colorMixCard";
      companionCard.className = hwCard.className;
      companionCard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <h3 style="margin:0;">Finish / Color Distribution</h3>
          <span class="spec-pill">Active View</span>
        </div>
        <div class="chart-wrapper"><canvas id="colorDistributionChart"></canvas></div>
      `;
      parent.appendChild(companionCard);
    }
  }
}

// --- 6. SERIES FILTER PILLS & EVENT BINDINGS ---
function buildSeriesPills() {
  const select = document.getElementById("seriesPills");
  if (!select || select.tagName !== "SELECT") return;
  const seriesList = ["All", ...new Set(rawDataset.map((d) => d.Series))];

  select.replaceChildren(...seriesList.map((series) => {
    const option = document.createElement("option");
    option.value = series;
    option.textContent = series === "All" ? `All Lineups (${rawDataset.length})` : series;
    return option;
  }));

  select.value = activeSeries;
  if (seriesSelectBound) return;

  select.addEventListener("change", () => {
    activeSeries = select.value;
    activeModelFilter = null;
    activeHardwareFilter = null;
    renderAll();
  });
  seriesSelectBound = true;
}

function bindShellControls() {
  if (shellControlsBound) return;
  shellControlsBound = true;

  const navToggle = document.getElementById("navToggle");
  const navigation = document.getElementById("mainNavigation");

  if (navToggle && navigation) {
    const setNavigationExpanded = (expanded, returnFocus = false) => {
      navToggle.setAttribute("aria-expanded", String(expanded));
      navToggle.setAttribute("aria-label", expanded ? "Close navigation menu" : "Open navigation menu");
      navToggle.textContent = expanded ? "Close" : "Menu";
      navigation.classList.toggle("is-open", expanded);
      if (returnFocus) navToggle.focus();
    };

    navToggle.addEventListener("click", () => {
      setNavigationExpanded(navToggle.getAttribute("aria-expanded") !== "true");
    });

    navigation.addEventListener("click", (event) => {
      if (event.target.closest("a[href]")) setNavigationExpanded(false);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && navToggle.getAttribute("aria-expanded") === "true") {
        event.preventDefault();
        setNavigationExpanded(false, true);
      }
    });
  }

  const modal = document.getElementById("pythonModal");
  if (modal) {
    document.getElementById("openPipelineModal")?.addEventListener("click", () => modal.classList.add("open"));
    document.getElementById("closePipelineModal")?.addEventListener("click", () => modal.classList.remove("open"));
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.remove("open");
    });
  }
}

function bindDashboardControls() {
  if (dashboardControlsBound) return;
  dashboardControlsBound = true;

  document.getElementById("searchInput")?.addEventListener("input", renderTable);
  document.getElementById("sortSelect")?.addEventListener("change", renderTable);
  document.getElementById("hardwareDimension")?.addEventListener("change", () => {
    activeHardwareFilter = null;
    renderAll();
  });

  document.getElementById("metricModeBtn")?.addEventListener("click", (e) => {
    chartMetricMode = chartMetricMode === "pricing" ? "savings" : "pricing";
    e.currentTarget.textContent = chartMetricMode === "pricing" ? "Mode: Price vs. MRP" : "Mode: Savings & Discount %";
    renderCharts(getFilteredData());
  });

  document.getElementById("clearDrilldownBtn")?.addEventListener("click", () => {
    activeModelFilter = null;
    activeHardwareFilter = null;
    renderAll();
  });

  document.getElementById("toggleDensityBtn")?.addEventListener("click", (e) => {
    compactScrollMode = !compactScrollMode;
    e.currentTarget.textContent = compactScrollMode ? "Show Full Catalog" : "Compact Lower Scroll";
    renderProductShelf(getFilteredData());
    renderTable();
  });
}

// --- 7. FILTER PIPELINE & ACTIVE FILTER BANNER ---
function getFilteredData() {
  const dim = document.getElementById("hardwareDimension")?.value || "Storage";
  return rawDataset.filter((item) => {
    const matchSeries = activeSeries === "All" || item.Series === activeSeries;
    const matchModel = !activeModelFilter || item.Model === activeModelFilter;
    const matchHardware = !activeHardwareFilter || String(item[dim] || "Unknown") === activeHardwareFilter;
    return matchSeries && matchModel && matchHardware;
  });
}

function updateFilterBanner(filteredCount) {
  const banner = document.getElementById("activeFilterBanner");
  const text = document.getElementById("activeFilterText");
  if (!banner || !text) return;

  const parts = [];
  if (activeSeries !== "All") parts.push(`Series: ${activeSeries}`);
  if (activeModelFilter) parts.push(`Model: ${activeModelFilter}`);
  if (activeHardwareFilter) parts.push(`Spec: ${activeHardwareFilter}`);

  if (parts.length || activeModelFilter || activeHardwareFilter) {
    banner.style.display = "flex";
    text.textContent = `Active Filter → ${parts.join(" • ")} (${filteredCount} SKUs)`;
  } else {
    banner.style.display = "none";
  }
}

function toggleModelFilter(modelName) {
  if (!modelName) return;
  activeModelFilter = activeModelFilter === modelName ? null : modelName;
  renderAll();
}

// --- 8. MASTER RENDER ORCHESTRATOR ---
function renderAll() {
  const data = getFilteredData();
  updateFilterBanner(data.length);
  renderKPIs(data);
  renderOverviewInsights(data);
  renderProductShelf(data);
  renderCharts(data);
  renderTable();
  updateVideoShowcase();
}

function renderOverviewInsights(data) {
  const targets = {
    skuCount: document.getElementById("overviewSkuCount"),
    modelCount: document.getElementById("overviewModelCount"),
    medianPrice: document.getElementById("overviewMedianPrice"),
    priceRange: document.getElementById("overviewPriceRange"),
    discountedCount: document.getElementById("overviewDiscountedCount"),
    discountedShare: document.getElementById("overviewDiscountedShare"),
    discountProgress: document.getElementById("overviewDiscountProgress"),
  };
  if (Object.values(targets).some((target) => !target)) return;

  const skuCount = data.length;
  const modelCount = new Set(data.map((item) => item.Model)).size;
  const prices = data.map((item) => item["Sale Price"]).sort((a, b) => a - b);
  const discountedCount = data.filter((item) => item.Savings > 0).length;

  targets.skuCount.textContent = formatInt(skuCount);
  targets.modelCount.textContent = `${formatInt(modelCount)} models`;

  if (skuCount === 0) {
    targets.medianPrice.textContent = "—";
    targets.priceRange.textContent = "Range: —";
    targets.discountedCount.textContent = "—";
    targets.discountedShare.textContent = "—";
    targets.discountProgress.value = 0;
    return;
  }

  const middle = Math.floor(skuCount / 2);
  const medianPrice = skuCount % 2 === 0
    ? (prices[middle - 1] + prices[middle]) / 2
    : prices[middle];
  const discountShare = (discountedCount / skuCount) * 100;

  targets.medianPrice.textContent = formatINR(medianPrice);
  targets.priceRange.textContent = `Range: ${formatINR(prices[0])} to ${formatINR(prices[skuCount - 1])}`;
  targets.discountedCount.textContent = `${formatInt(discountedCount)} of ${formatInt(skuCount)} SKUs`;
  targets.discountedShare.textContent = `${discountShare.toFixed(1)}% of selected SKUs`;
  targets.discountProgress.value = discountShare;
}

// --- 9. KPI TELEMETRY CARDS ---
function renderKPIs(data) {
  const count = data.length;
  if (!count) {
    ["kpiPrice", "kpiDiscount", "kpiRatio", "kpiStar"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = "—";
    });
    return;
  }

  const meanSale = data.reduce((acc, d) => acc + d["Sale Price"], 0) / count;
  const meanMrp = data.reduce((acc, d) => acc + d.Mrp, 0) / count;
  const meanDiscount = data.reduce((acc, d) => acc + d["Discount Percentage"], 0) / count;
  const meanSavings = data.reduce((acc, d) => acc + d.Savings, 0) / count;
  const totalRatings = data.reduce((acc, d) => acc + d["Number Of Ratings"], 0);
  const totalReviews = data.reduce((acc, d) => acc + d["Number Of Reviews"], 0);
  const convRatio = totalRatings > 0 ? (totalReviews / totalRatings) * 100 : 0;
  const meanStar = data.reduce((acc, d) => acc + d["Star Rating"], 0) / count;

  document.getElementById("kpiPrice").textContent = formatINR(meanSale);
  document.getElementById("kpiPriceMeta").textContent = `Mean MRP: ${formatINR(meanMrp)} across ${count} SKUs`;

  document.getElementById("kpiDiscount").textContent = `${meanDiscount.toFixed(2)}%`;
  document.getElementById("kpiDiscountMeta").textContent = `Avg. Savings: ${formatINR(meanSavings)} per device`;

  document.getElementById("kpiRatio").textContent = `${convRatio.toFixed(2)}%`;
  document.getElementById("kpiRatioMeta").textContent = `${formatInt(totalReviews)} reviews / ${formatInt(totalRatings)} ratings`;

  document.getElementById("kpiStar").textContent = `${meanStar.toFixed(2)} ★`;
  document.getElementById("kpiStarMeta").textContent = `Active Filter: ${activeModelFilter || activeSeries}`;
}

// --- 10. FEATURED PRODUCT SHELF (TAPERED FOR SCROLL DENSITY) ---
function renderSkuDetailField(label, value) {
  if (value === undefined || value === null || value === "") return "";
  return `
    <div class="sku-detail-field">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(value)}</dd>
    </div>`;
}

function renderModelSkuDetails(model, skus) {
  if (!skus.length) return "";

  const skuEntries = skus
    .map((sku) => `
      <li class="sku-variant">
        <div class="sku-variant-heading">
          <strong>${escapeHtml(sku.Storage)} / ${escapeHtml(sku.Ram)}</strong>
          <span>UPC: ${escapeHtml(sku.Upc)}</span>
        </div>
        <dl class="sku-detail-grid">
          ${renderSkuDetailField("Color", sku.Color)}
          ${renderSkuDetailField("Sale price", formatINR(sku["Sale Price"]))}
          ${renderSkuDetailField("MRP", formatINR(sku.Mrp))}
          ${renderSkuDetailField("Discount", `${formatInt(sku["Discount Percentage"])}%`)}
          ${renderSkuDetailField("Savings", formatINR(sku.Savings))}
          ${renderSkuDetailField("Rating", `${sku["Star Rating"]} ★`)}
          ${renderSkuDetailField("Ratings", formatInt(sku["Number Of Ratings"]))}
          ${renderSkuDetailField("Reviews", formatInt(sku["Number Of Reviews"]))}
          ${renderSkuDetailField("Review ratio", `${sku["Review-to-Rating Ratio (%)"]}%`)}
        </dl>
      </li>`)
    .join("");

  return `
    <details class="sku-disclosure">
      <summary aria-expanded="false">
        <span class="sku-disclosure-closed">View ${skus.length} ${skus.length === 1 ? "SKU" : "SKUs"}</span>
        <span class="sku-disclosure-open">Hide SKU details</span>
        <span class="sku-disclosure-indicator" aria-hidden="true"></span>
      </summary>
      <div class="sku-detail-panel">
        <h4>SKUs for ${escapeHtml(model)}</h4>
        <ul class="sku-variant-list">${skuEntries}</ul>
      </div>
    </details>`;
}

function renderProductShelf(data) {
  const grid = document.getElementById("productShelf");
  if (!grid) return;

  const limit = compactScrollMode ? 6 : 12;
  const rankedSkus = [...data]
    .sort((a, b) => b["Star Rating"] - a["Star Rating"] || b["Sale Price"] - a["Sale Price"]);
  const skusByModel = new Map();
  data.forEach((sku) => {
    if (!skusByModel.has(sku.Model)) skusByModel.set(sku.Model, []);
    skusByModel.get(sku.Model).push(sku);
  });

  const featured = [];
  const seenModels = new Set();
  for (const sku of rankedSkus) {
    if (seenModels.has(sku.Model)) continue;
    seenModels.add(sku.Model);
    featured.push({ item: sku, skus: skusByModel.get(sku.Model) });
    if (featured.length === limit) break;
  }

  if (!featured.length) {
    grid.innerHTML = `<p style="color:var(--text-secondary);">No lineup items match the current selection.</p>`;
    return;
  }

  grid.innerHTML = featured
    .map(({ item, skus }) => `
      <article class="liquid-glass product-card">
        <div>
          <div class="badge-row">
            <span class="series-tag">${item.Series}</span>
            ${item["Discount Percentage"] > 0 ? `<span class="discount-tag">${item["Discount Percentage"]}% OFF</span>` : `<span class="spec-pill">MRP</span>`}
          </div>
          <h3 class="product-title" style="margin-top:10px;">${item.Model}</h3>
          <p style="font-size:13px;color:var(--text-secondary);margin-top:2px;">${item.Color}</p>
        </div>

        <div class="spec-pills">
          <span class="spec-pill">${item.Storage}</span>
          <span class="spec-pill">${item.Ram} RAM</span>
          <span class="spec-pill">${item["Star Rating"]} ★ (${formatInt(item["Number Of Ratings"])})</span>
        </div>

        <div class="price-row">
          <span class="sale-price">${formatINR(item["Sale Price"])}</span>
          ${item.Savings > 0 ? `<span class="mrp-price">${formatINR(item.Mrp)}</span>` : ""}
        </div>
        ${renderModelSkuDetails(item.Model, skus)}
      </article>`
    )
    .join("");

  grid.querySelectorAll(".product-card").forEach((card) => {
    const disclosure = card.querySelector(".sku-disclosure");
    if (!disclosure) return;
    const summary = disclosure.querySelector("summary");

    card.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse" || disclosure.open) return;
      disclosure.dataset.hoverOpened = "true";
      disclosure.open = true;
      summary.setAttribute("aria-expanded", "true");
    });

    card.addEventListener("pointerleave", (event) => {
      if (event.pointerType !== "mouse") return;
      delete disclosure.dataset.hoverOpened;
      if (disclosure.dataset.pinned !== "true") {
        disclosure.open = false;
        summary.setAttribute("aria-expanded", "false");
      }
    });

    summary.addEventListener("click", (event) => {
      event.stopPropagation();
      if (disclosure.dataset.hoverOpened === "true" && disclosure.dataset.pinned !== "true") {
        event.preventDefault();
        disclosure.dataset.pinned = "true";
      } else {
        disclosure.dataset.userToggled = "true";
      }
    });

    disclosure.addEventListener("toggle", () => {
      summary.setAttribute("aria-expanded", String(disclosure.open));
      if (disclosure.dataset.userToggled === "true") {
        disclosure.dataset.pinned = String(disclosure.open);
        delete disclosure.dataset.userToggled;
      }
    });
  });
}

// --- 11. CHART.JS VISUALIZATIONS ---
function renderCharts(data) {
  const byModel = {};
  data.forEach((d) => {
    if (!byModel[d.Model]) {
      byModel[d.Model] = { sale: [], mrp: [], savings: [], discounts: [], ratings: 0, reviews: 0 };
    }
    byModel[d.Model].sale.push(d["Sale Price"]);
    byModel[d.Model].mrp.push(d.Mrp);
    byModel[d.Model].savings.push(d.Savings);
    byModel[d.Model].discounts.push(d["Discount Percentage"]);
    byModel[d.Model].ratings += d["Number Of Ratings"];
    byModel[d.Model].reviews += d["Number Of Reviews"];
  });

  const models = Object.keys(byModel);
  const avgSale = models.map((m) => byModel[m].sale.reduce((a, b) => a + b, 0) / byModel[m].sale.length);
  const avgMrp = models.map((m) => byModel[m].mrp.reduce((a, b) => a + b, 0) / byModel[m].mrp.length);
  const avgSavings = models.map((m) => byModel[m].savings.reduce((a, b) => a + b, 0) / byModel[m].savings.length);
  const avgDiscount = models.map((m) => byModel[m].discounts.reduce((a, b) => a + b, 0) / byModel[m].discounts.length);

  if (pricingChartInstance) pricingChartInstance.destroy();
  const isSavingsMode = chartMetricMode === "savings";
  pricingChartInstance = new Chart(document.getElementById("pricingChart"), {
    type: "bar",
    data: {
      labels: models,
      datasets: isSavingsMode
        ? [
            { label: "Avg Savings (₹)", data: avgSavings, backgroundColor: "rgba(16, 185, 129, 0.78)", borderRadius: 8 },
            { label: "Avg Discount (%)", data: avgDiscount, backgroundColor: "rgba(99, 102, 241, 0.45)", borderRadius: 8 },
          ]
        : [
            { label: "Avg Sale Price (₹)", data: avgSale, backgroundColor: "rgba(0, 113, 227, 0.78)", borderRadius: 8 },
            { label: "Avg MRP (₹)", data: avgMrp, backgroundColor: "rgba(134, 134, 139, 0.35)", borderRadius: 8 },
          ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top" } },
      onClick: (_, elements) => {
        if (elements.length) toggleModelFilter(models[elements[0].index]);
      },
    },
  });

  if (discountScatterInstance) discountScatterInstance.destroy();
  discountScatterInstance = new Chart(document.getElementById("discountScatterChart"), {
    type: "scatter",
    data: {
      datasets: [
        {
          label: "SKU Discount % vs Sale Price",
          data: data.map((d) => ({ x: d["Sale Price"], y: d["Discount Percentage"], model: d["Product Name"] })),
          backgroundColor: "rgba(16, 185, 129, 0.75)",
          pointRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.raw.model}: ${formatINR(ctx.raw.x)} (${ctx.raw.y}% off)`,
          },
        },
      },
      scales: {
        x: { title: { display: true, text: "Sale Price (₹)" } },
        y: { title: { display: true, text: "Discount (%)" } },
      },
    },
  });

  const ratios = models.map((m) =>
    byModel[m].ratings > 0 ? Number(((byModel[m].reviews / byModel[m].ratings) * 100).toFixed(2)) : 0
  );
  const ratingsVol = models.map((m) => byModel[m].ratings);

  if (engagementChartInstance) engagementChartInstance.destroy();
  engagementChartInstance = new Chart(document.getElementById("engagementChart"), {
    data: {
      labels: models,
      datasets: [
        {
          type: "line",
          label: "Review-to-Rating Ratio (%)",
          data: ratios,
          borderColor: "#6366f1",
          backgroundColor: "#6366f1",
          yAxisID: "y1",
          tension: 0.35,
        },
        {
          type: "bar",
          label: "Total Ratings Volume",
          data: ratingsVol,
          backgroundColor: "rgba(99, 102, 241, 0.25)",
          borderRadius: 8,
          yAxisID: "y",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { type: "linear", position: "left", title: { display: true, text: "Ratings Count" } },
        y1: { type: "linear", position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "Ratio (%)" } },
      },
    },
  });

  const savingsCanvas = document.getElementById("savingsChart");
  if (savingsCanvas) {
    if (savingsChartInstance) savingsChartInstance.destroy();
    savingsChartInstance = new Chart(savingsCanvas, {
      type: "bar",
      data: {
        labels: models,
        datasets: [
          {
            label: "Avg Savings (₹)",
            data: avgSavings,
            backgroundColor: "rgba(245, 158, 11, 0.75)",
            borderRadius: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: "y",
        plugins: { legend: { display: false } },
        onClick: (_, elements) => {
          if (elements.length) toggleModelFilter(models[elements[0].index]);
        },
      },
    });
  }

  const ratingVolCanvas = document.getElementById("ratingVolumeChart");
  if (ratingVolCanvas) {
    if (ratingVolumeChartInstance) ratingVolumeChartInstance.destroy();
    ratingVolumeChartInstance = new Chart(ratingVolCanvas, {
      type: "scatter",
      data: {
        datasets: [
          {
            label: "SKUs (Star Rating vs. Ratings)",
            data: data.map((d) => ({
              x: d["Star Rating"],
              y: d["Number Of Ratings"],
              model: d["Product Name"],
            })),
            backgroundColor: "rgba(236, 72, 153, 0.7)",
            pointRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.raw.model}: ${ctx.raw.x} ★ (${formatInt(ctx.raw.y)} ratings)`,
            },
          },
        },
        scales: {
          x: { title: { display: true, text: "Star Rating" }, min: 0, max: 5.2 },
          y: { title: { display: true, text: "Number of Ratings" } },
        },
      },
    });
  }

  renderHardwareChart();
}

function renderHardwareChart() {
  const data = getFilteredData();
  const dim = document.getElementById("hardwareDimension")?.value || "Storage";
  const counts = {};
  data.forEach((d) => {
    const key = d[dim] || "Unknown";
    counts[key] = (counts[key] || 0) + 1;
  });

  const labels = Object.keys(counts);

  if (hardwareChartInstance) hardwareChartInstance.destroy();
  hardwareChartInstance = new Chart(document.getElementById("hardwareChart"), {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          data: Object.values(counts),
          backgroundColor: ["#0071e3", "#10b981", "#6366f1", "#f59e0b", "#ec4899", "#8b5cf6"],
          borderWidth: 2,
          borderColor: "rgba(255,255,255,0.8)",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      onClick: (_, elements) => {
        if (!elements.length) return;
        const clickedSpec = labels[elements[0].index];
        activeHardwareFilter = activeHardwareFilter === clickedSpec ? null : clickedSpec;
        renderAll();
      },
    },
  });

  renderColorDistributionChart(data);
}

function renderColorDistributionChart(data) {
  const canvas = document.getElementById("colorDistributionChart");
  if (!canvas) return;

  const colorCounts = {};
  data.forEach((d) => {
    const c = d.Color || "Standard";
    colorCounts[c] = (colorCounts[c] || 0) + 1;
  });

  if (colorChartInstance) colorChartInstance.destroy();
  colorChartInstance = new Chart(canvas, {
    type: "bar",
    data: {
      labels: Object.keys(colorCounts),
      datasets: [
        {
          label: "SKU Count",
          data: Object.values(colorCounts),
          backgroundColor: "rgba(0, 113, 227, 0.72)",
          borderRadius: 8,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
    },
  });
}

// --- 12. SEARCHABLE & SORTABLE SKU MATRIX TABLE ---
function renderTable() {
  const query = (document.getElementById("searchInput")?.value || "").toLowerCase().trim();
  const sortBy = document.getElementById("sortSelect")?.value || "ratings_desc";

  let rows = getFilteredData().filter(
    (d) =>
      d["Product Name"].toLowerCase().includes(query) ||
      d.Model.toLowerCase().includes(query) ||
      d.Color.toLowerCase().includes(query) ||
      d.Storage.toLowerCase().includes(query) ||
      d.Upc.toLowerCase().includes(query)
  );

  rows.sort((a, b) => {
    if (sortBy === "price_asc") return a["Sale Price"] - b["Sale Price"];
    if (sortBy === "price_desc") return b["Sale Price"] - a["Sale Price"];
    if (sortBy === "discount_desc") return b["Discount Percentage"] - a["Discount Percentage"];
    if (sortBy === "ratio_desc") return b["Review-to-Rating Ratio (%)"] - a["Review-to-Rating Ratio (%)"];
    return b["Number Of Ratings"] - a["Number Of Ratings"];
  });

  const visibleRows = compactScrollMode && !query ? rows.slice(0, 15) : rows;
  const filteredDatasetCount = getFilteredData().length;
  const rowSummary = compactScrollMode && !query && rows.length > visibleRows.length
    ? `Showing top ${visibleRows.length} of ${rows.length} matching SKUs`
    : `Showing ${visibleRows.length} of ${rows.length} matching SKUs`;

  document.getElementById("catalogCount").textContent =
    `${rowSummary} (${filteredDatasetCount} in active filter; ${rawDataset.length} total)`;

  document.getElementById("catalogBody").innerHTML = visibleRows
    .map(
      (d) => `
      <tr>
        <td><strong>${d.Model}</strong><br><span style="color:var(--text-tertiary);font-size:11px;">${d.Upc}</span></td>
        <td>${d.Color}</td>
        <td>${d.Storage} / ${d.Ram}</td>
        <td><strong>${formatINR(d["Sale Price"])}</strong></td>
        <td>${formatINR(d.Mrp)}</td>
        <td>${d["Discount Percentage"]}% (${formatINR(d.Savings)})</td>
        <td>${d["Star Rating"]} ★ (${formatInt(d["Number Of Ratings"])})</td>
        <td><strong>${d["Review-to-Rating Ratio (%)"]}%</strong></td>
      </tr>`
    )
    .join("");
}

// --- 12B. MULTI-IPHONE VIDEO SHOWCASE (LOCAL FILES) ---
function resolveShowcaseFromFilter() {
  const targetText = `${activeModelFilter || ""} ${activeSeries || ""}`.toLowerCase().trim();
  if (!targetText || targetText === "all") return activeShowcaseKey;

  const matched = IPHONE_SHOWCASES.find(
    (item) => item.key !== "all" && targetText.includes(item.key)
  );
  return matched ? matched.key : activeShowcaseKey;
}

function setActiveShowcase(key) {
  const match = IPHONE_SHOWCASES.find((item) => item.key === key) || IPHONE_SHOWCASES[0];
  activeShowcaseKey = match.key;

  const titleEl = document.getElementById("showcaseModelTitle");
  const descEl = document.getElementById("videoShowcaseCaption");
  const videoEl = document.getElementById("showcaseVideo");

  if (titleEl) titleEl.textContent = match.title;
  if (descEl) descEl.textContent = match.description;

  document.querySelectorAll("[data-showcase-btn]").forEach((btn) => {
    const isSelected = btn.dataset.showcaseBtn === match.key;
    btn.classList.toggle("active", isSelected);
  });

  if (videoEl) {
    const currentSrc = videoEl.getAttribute("data-current-src");
    if (currentSrc !== match.src) {
      videoEl.setAttribute("data-current-src", match.src);
      videoEl.src = match.src;
      videoEl.load();
    }
  }
}

function ensureVideoShowcase() {
  const mainEl = document.querySelector("main.container");
  if (!mainEl || document.getElementById("videoShowcaseSection")) return;

  const buttonsHtml = IPHONE_SHOWCASES.map(
    (item) => `
      <button
        type="button"
        class="pill-btn ${item.key === activeShowcaseKey ? "active" : ""}"
        data-showcase-btn="${item.key}"
      >${item.buttonLabel}</button>
    `
  ).join("");

  const section = document.createElement("section");
  section.id = "videoShowcaseSection";
  section.style.marginTop = "24px";
  section.innerHTML = `
    <details class="liquid-glass" open style="padding:16px;border-radius:16px;">
      <summary style="cursor:pointer;font-weight:600;font-size:15px;">
        See Each iPhone in Action — Switch Models &amp; Watch the Showcase
      </summary>
      <div id="videoShowcaseBody" style="margin-top:14px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">${buttonsHtml}</div>
          <span id="showcaseModelTitle" class="spec-pill" style="font-weight:600;"></span>
        </div>
        <p id="videoShowcaseCaption" style="font-size:13.5px;color:var(--text-secondary);margin-bottom:12px;line-height:1.45;"></p>
        <video id="showcaseVideo" controls preload="metadata" style="width:100%;max-height:380px;border-radius:12px;background:#000;">
          Your browser does not support HTML5 video.
        </video>
      </div>
    </details>
  `;
  const catalogSection = document.getElementById("sku-catalog");
  if (catalogSection?.parentNode === mainEl) {
    mainEl.insertBefore(section, catalogSection);
  } else {
    mainEl.appendChild(section);
  }

  section.querySelectorAll("[data-showcase-btn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveShowcase(btn.dataset.showcaseBtn);
    });
  });

  setActiveShowcase(activeShowcaseKey);
}

function updateVideoShowcase() {
  const recommendedKey = resolveShowcaseFromFilter();
  setActiveShowcase(recommendedKey);
}

// --- 13. ENTRY POINT ---
document.addEventListener("DOMContentLoaded", () => initDashboard());
