/* Civic AI Index — dashboard logic. No build step, no framework. */
(function () {
  "use strict";

  const COMPANY_ORDER = ["Anthropic", "Google", "OpenAI", "xAI", "Meta", "Microsoft", "Perplexity"];
  const COMPANY_COLORS = {
    Anthropic: "#C08A1E",
    Google: "#2E7D5B",
    OpenAI: "#14304F",
    xAI: "#B4232D",
    Meta: "#3B5CB8",
    Microsoft: "#6B4FA0",
    Perplexity: "#0E7C86",
  };
  const STATUS_ORDER = ["Yes", "Partial", "No"];

  const state = {
    data: null,
    companies: [],
    pages: [],
    filters: {
      companies: new Set(COMPANY_ORDER),
      statuses: new Set(STATUS_ORDER),
      pageType: "all",
      search: "",
    },
    sort: { key: "_date_sort", dir: "desc" },
    tlZoom: 1,
  };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => (s == null ? "" : String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));

  fetch("data/data.json")
    .then((r) => r.json())
    .then((data) => {
      state.data = data;
      state.companies = COMPANY_ORDER.map((name) => data.companies.find((c) => c.Company === name)).filter(Boolean);
      state.pages = data.pages;
      init();
    })
    .catch((err) => {
      document.body.innerHTML =
        '<div style="padding:60px;font-family:sans-serif;max-width:600px;margin:0 auto;">' +
        "<h2>Could not load data/data.json</h2><p>" + esc(err.message) + "</p>" +
        "<p>If you opened this file directly (file://), start a local server instead, e.g. <code>python3 -m http.server</code>, then open http://localhost:PORT/.</p></div>";
      console.error(err);
    });

  function init() {
    $("#generated-date").textContent = state.data.generated;
    renderStatStrip();
    renderFilterChips();
    renderTypeSelect();
    bindFilterEvents();
    renderTimeline();
    renderComparisonCards();
    renderComparisonMatrix();
    renderRadar();
    bindComparisonTabs();
    renderTable();
    bindTableSort();
    applyFilters();
  }

  /* ---------------------------------------------------------------- stat strip */
  function renderStatStrip() {
    const total = state.companies.length;
    const yes = state.companies.filter((c) => c["Dedicated Election Policy?"] === "Yes").length;
    const partial = state.companies.filter((c) => c["Dedicated Election Policy?"] === "Partial").length;
    const no = state.companies.filter((c) => c["Dedicated Election Policy?"] === "No").length;
    const pages = state.pages.length;
    const stats = [
      [String(total), "Companies audited"],
      [String(pages), "Pages reviewed"],
      [String(yes), "With a dedicated election policy"],
      [String(partial), "Partial / folded into general policy"],
      [String(no), "With no policy found"],
    ];
    $("#stat-strip").innerHTML = stats
      .map(([num, label]) => `<div class="stat-card"><span class="stat-num">${num}</span><span class="stat-label">${esc(label)}</span></div>`)
      .join("");
  }

  /* ---------------------------------------------------------------- filters */
  function renderFilterChips() {
    const companyWrap = $("#chips-company");
    companyWrap.innerHTML = COMPANY_ORDER.map(
      (name) =>
        `<button type="button" class="chip is-active" data-company="${esc(name)}">
           <span class="swatch" style="background:${COMPANY_COLORS[name]}"></span>${esc(name)}
         </button>`
    ).join("");

    const statusWrap = $("#chips-status");
    statusWrap.innerHTML = STATUS_ORDER.map(
      (s) => `<button type="button" class="chip status-${s} is-active" data-status="${s}">${s}</button>`
    ).join("");
  }

  function renderTypeSelect() {
    const types = Array.from(new Set(state.pages.map((p) => p._page_type_bucket))).sort();
    const sel = $("#select-type");
    types.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t;
      opt.textContent = t;
      sel.appendChild(opt);
    });
  }

  function bindFilterEvents() {
    $("#chips-company").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      const name = btn.dataset.company;
      if (state.filters.companies.has(name)) state.filters.companies.delete(name);
      else state.filters.companies.add(name);
      btn.classList.toggle("is-active");
      applyFilters();
    });
    $("#chips-status").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      const s = btn.dataset.status;
      if (state.filters.statuses.has(s)) state.filters.statuses.delete(s);
      else state.filters.statuses.add(s);
      btn.classList.toggle("is-active");
      applyFilters();
    });
    $("#select-type").addEventListener("change", (e) => {
      state.filters.pageType = e.target.value;
      applyFilters();
    });
    let searchTimer;
    $("#search-input").addEventListener("input", (e) => {
      clearTimeout(searchTimer);
      const val = e.target.value;
      searchTimer = setTimeout(() => {
        state.filters.search = val.trim().toLowerCase();
        applyFilters();
      }, 120);
    });
    $("#reset-filters").addEventListener("click", () => {
      state.filters.companies = new Set(COMPANY_ORDER);
      state.filters.statuses = new Set(STATUS_ORDER);
      state.filters.pageType = "all";
      state.filters.search = "";
      $("#select-type").value = "all";
      $("#search-input").value = "";
      $$(".chip").forEach((c) => c.classList.add("is-active"));
      applyFilters();
    });
  }

  function pageMatchesFilters(p) {
    if (!state.filters.companies.has(p.Company)) return false;
    if (!state.filters.statuses.has(p["Dedicated Election Policy?"])) return false;
    if (state.filters.pageType !== "all" && p._page_type_bucket !== state.filters.pageType) return false;
    if (state.filters.search) {
      const hay = [p["Title/Heading"], p["Content Summary (this page)"], p.URL, p.Company]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(state.filters.search)) return false;
    }
    return true;
  }

  function applyFilters() {
    const filtered = state.pages.filter(pageMatchesFilters);
    $("#result-count").innerHTML = `Showing <strong>${filtered.length}</strong> of ${state.pages.length} pages`;
    renderTimelineMarkers(filtered);
    renderTable(filtered);
    dimComparisonCards();
  }

  function dimComparisonCards() {
    $$(".company-card").forEach((card) => {
      const name = card.dataset.company;
      const visible = state.filters.companies.has(name);
      card.style.opacity = visible ? "1" : "0.35";
    });
  }

  /* ---------------------------------------------------------------- timeline */
  const TL = { minYear: 2018, maxYear: 2026, laneH: 34, topPad: 30, leftPad: 150, rightPad: 40 };

  function renderTimeline() {
    $("#tl-range-label").textContent = `${TL.minYear}–${TL.maxYear}`;
    $("#tl-zoom-in").addEventListener("click", () => zoomTimeline(1.35));
    $("#tl-zoom-out").addEventListener("click", () => zoomTimeline(1 / 1.35));
    renderTimelineMarkers(state.pages);
  }

  function zoomTimeline(factor) {
    state.tlZoom = Math.max(1, Math.min(4, state.tlZoom * factor));
    renderTimelineMarkers(state.pages.filter(pageMatchesFilters));
  }

  function renderTimelineMarkers(filteredPages) {
    const svg = $("#timeline-svg");
    const dated = filteredPages.filter((p) => p._date_iso);
    const undated = filteredPages.filter((p) => !p._date_iso);

    const years = TL.maxYear - TL.minYear;
    const baseWidth = Math.max(900, $("#timeline-scroll").clientWidth - 2);
    const width = Math.round(baseWidth * state.tlZoom);
    const plotW = width - TL.leftPad - TL.rightPad;
    const height = TL.topPad + COMPANY_ORDER.length * TL.laneH + 34;

    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const dateToX = (iso) => {
      const d = new Date(iso);
      const frac = (d.getFullYear() + d.getMonth() / 12 - TL.minYear) / years;
      return TL.leftPad + Math.max(0, Math.min(1, frac)) * plotW;
    };

    let svgParts = [];

    // lane background rows
    COMPANY_ORDER.forEach((name, i) => {
      const y = TL.topPad + i * TL.laneH;
      if (i % 2 === 1) {
        svgParts.push(`<rect class="tl-lane-row alt" x="0" y="${y}" width="${width}" height="${TL.laneH}"></rect>`);
      }
    });

    // gridlines per year
    for (let y = TL.minYear; y <= TL.maxYear; y++) {
      const x = dateToX(`${y}-01-01`);
      svgParts.push(`<line class="tl-gridline" x1="${x}" y1="${TL.topPad}" x2="${x}" y2="${TL.topPad + COMPANY_ORDER.length * TL.laneH}"></line>`);
      svgParts.push(`<text class="tl-gridline-label" x="${x + 4}" y="${TL.topPad + COMPANY_ORDER.length * TL.laneH + 18}">${y}</text>`);
    }

    // lane labels + counts
    COMPANY_ORDER.forEach((name, i) => {
      const y = TL.topPad + i * TL.laneH + TL.laneH / 2 + 4;
      const count = dated.filter((p) => p.Company === name).length;
      svgParts.push(`<text class="tl-lane-label" x="14" y="${y}">${esc(name)}</text>`);
      svgParts.push(`<text class="tl-lane-count" x="14" y="${y + 13}">${count} page${count === 1 ? "" : "s"}</text>`);
    });

    // markers
    dated.forEach((p) => {
      const laneIdx = COMPANY_ORDER.indexOf(p.Company);
      if (laneIdx === -1) return;
      const x = dateToX(p._date_iso);
      const y = TL.topPad + laneIdx * TL.laneH + TL.laneH / 2;
      const dedicated = p["Dedicated Election Policy?"] === "Yes";
      const color = COMPANY_COLORS[p.Company] || "#333";
      const r = dedicated ? 6.5 : 4.5;
      const fill = dedicated ? color : "#fff";
      svgParts.push(
        `<circle class="tl-marker" cx="${x.toFixed(1)}" cy="${y}" r="${r}" fill="${fill}" stroke="${color}" tabindex="0" data-idx="${state.pages.indexOf(p)}"></circle>`
      );
    });

    svg.innerHTML = svgParts.join("");

    svg.querySelectorAll(".tl-marker").forEach((el) => {
      el.addEventListener("click", (e) => showPopover(state.pages[+el.dataset.idx], e.clientX, e.clientY));
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          const rect = el.getBoundingClientRect();
          showPopover(state.pages[+el.dataset.idx], rect.left, rect.top);
        }
      });
    });

    // undated chips
    const undatedWrap = $("#timeline-undated");
    if (undated.length === 0) {
      undatedWrap.innerHTML = "";
    } else {
      undatedWrap.innerHTML =
        `<span class="undated-label">${undated.length} undated page${undated.length === 1 ? "" : "s"} (not shown above)</span>` +
        undated
          .slice(0, 40)
          .map((p) => `<button type="button" class="tl-chip" data-idx="${state.pages.indexOf(p)}">${esc(p.Company)}: ${esc(truncate(p["Title/Heading"], 42))}</button>`)
          .join("");
      undatedWrap.querySelectorAll(".tl-chip").forEach((el) => {
        el.addEventListener("click", (e) => showPopover(state.pages[+el.dataset.idx], e.clientX, e.clientY));
      });
    }
  }

  function truncate(s, n) {
    if (!s) return "";
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  }

  window.addEventListener("resize", debounce(() => renderTimelineMarkers(state.pages.filter(pageMatchesFilters)), 200));
  function debounce(fn, ms) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  /* ---------------------------------------------------------------- popover */
  function showPopover(page, x, y) {
    const pop = $("#popover");
    const statusClass = "status-" + (page["Dedicated Election Policy?"] || "No").replace(/\s+/g, "");
    pop.innerHTML = `
      <button class="pop-close" aria-label="Close" type="button">&times;</button>
      <div class="pop-meta">${esc(page.Company)} &middot; ${esc(page._page_type_bucket)} &middot; ${esc(page._date_display)}</div>
      <h4>${esc(page["Title/Heading"])}</h4>
      <p>${esc(page["Content Summary (this page)"] || "")}</p>
      <p><span class="status-badge ${statusClass}">${esc(page["Dedicated Election Policy?"])}</span></p>
      <a href="${esc(page.URL)}" target="_blank" rel="noopener">View source →</a>
    `;
    pop.hidden = false;
    const popW = 340;
    let left = x + 16;
    if (left + popW > window.innerWidth - 20) left = x - popW - 16;
    let top = y - 10;
    top = Math.max(12, Math.min(top, window.innerHeight - 260));
    pop.style.left = Math.max(12, left) + "px";
    pop.style.top = top + "px";
    pop.querySelector(".pop-close").addEventListener("click", () => (pop.hidden = true));
  }
  document.addEventListener("click", (e) => {
    const pop = $("#popover");
    if (!pop.hidden && !pop.contains(e.target) && !e.target.closest(".tl-marker") && !e.target.closest(".tl-chip") && !e.target.closest(".src-link")) {
      pop.hidden = true;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $("#popover").hidden = true;
  });

  /* ---------------------------------------------------------------- comparison: cards */
  function renderComparisonCards() {
    const wrap = $("#view-cards");
    wrap.innerHTML = state.companies
      .map((c) => {
        const statusClass = "status-" + (c["Dedicated Election Policy?"] || "No").replace(/\s+/g, "");
        return `
        <article class="company-card" data-company="${esc(c.Company)}">
          <div class="card-head">
            <h3>${esc(c.Company)}</h3>
            <span class="status-badge ${statusClass}">${esc(c["Dedicated Election Policy?"])}</span>
          </div>
          <div class="card-products">${esc(c["Product(s)"] || "")}</div>
          <div class="card-count">${esc(c["Pages Found (Detail Tab)"] ?? "")} pages found in audit</div>
          <dl class="card-fields">
            <dt>Key commitments</dt><dd>${esc(c["Key Commitments"] || "—")}</dd>
          </dl>
          <button class="card-toggle" type="button">Show full audit notes ↓</button>
          <div class="card-details">
            <dl class="card-fields">
              <dt>Political ads policy</dt><dd>${esc(c["Political Ads Policy"] || "—")}</dd>
              <dt>AI content labeling / watermarking</dt><dd>${esc(c["AI Content Labeling / Watermarking"] || "—")}</dd>
              <dt>Authoritative info sourcing</dt><dd>${esc(c["Authoritative Info Sourcing"] || "—")}</dd>
              <dt>Enforcement / testing evidence</dt><dd>${esc(c["Enforcement / Testing Evidence"] || "—")}</dd>
              <dt>Notable gaps or flags</dt><dd>${esc(c["Notable Gaps or Flags"] || "—")}</dd>
            </dl>
          </div>
        </article>`;
      })
      .join("");

    wrap.querySelectorAll(".card-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".company-card");
        const expanded = card.classList.toggle("is-expanded");
        btn.textContent = expanded ? "Hide full audit notes ↑" : "Show full audit notes ↓";
      });
    });
  }

  /* ---------------------------------------------------------------- comparison: matrix */
  function renderComparisonMatrix() {
    const cols = [
      ["Dedicated Election Policy?", "Status"],
      ["Political Ads Policy", "Political Ads Policy"],
      ["AI Content Labeling / Watermarking", "AI Labeling"],
      ["Authoritative Info Sourcing", "Authoritative Sourcing"],
      ["Enforcement / Testing Evidence", "Enforcement Evidence"],
      ["Notable Gaps or Flags", "Notable Gaps / Flags"],
    ];
    let html = `<div class="matrix-wrap"><table class="matrix-table"><thead><tr><th>Company</th>${cols
      .map(([, label]) => `<th>${esc(label)}</th>`)
      .join("")}</tr></thead><tbody>`;
    state.companies.forEach((c) => {
      html += `<tr><th>${esc(c.Company)}</th>`;
      cols.forEach(([key]) => {
        if (key === "Dedicated Election Policy?") {
          const statusClass = "status-" + (c[key] || "No").replace(/\s+/g, "");
          html += `<td><span class="status-badge ${statusClass}">${esc(c[key])}</span></td>`;
        } else {
          html += `<td>${esc(c[key] || "—")}</td>`;
        }
      });
      html += "</tr>";
    });
    html += "</tbody></table></div>";
    $("#view-matrix").innerHTML = html;
  }

  function bindComparisonTabs() {
    const tabs = { cards: $("#tab-cards"), matrix: $("#tab-matrix"), radar: $("#tab-radar") };
    const views = { cards: $("#view-cards"), matrix: $("#view-matrix"), radar: $("#view-radar") };
    Object.keys(tabs).forEach((key) => {
      tabs[key].addEventListener("click", () => {
        Object.keys(tabs).forEach((k) => {
          tabs[k].classList.toggle("is-active", k === key);
          tabs[k].setAttribute("aria-selected", String(k === key));
          views[k].classList.toggle("is-hidden", k !== key);
        });
      });
    });
  }

  /* ---------------------------------------------------------------- comparison: radar */
  function renderRadar() {
    const canvas = $("#radar-canvas");
    const ctx = canvas.getContext("2d");
    const dims = state.data.score_dimensions;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const R = Math.min(cx, cy) - 120;
    const activeCompanies = new Set(COMPANY_ORDER);

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const n = dims.length;
      const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;

      // rings
      ctx.strokeStyle = "#DEDACB";
      ctx.fillStyle = "#6B7280";
      ctx.font = "12px Inter, sans-serif";
      for (let ring = 1; ring <= 4; ring++) {
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const a = angle(i % n);
          const r = (R * ring) / 4;
          const px = cx + r * Math.cos(a);
          const py = cy + r * Math.sin(a);
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // axes + labels
      ctx.strokeStyle = "#C7C1AC";
      ctx.fillStyle = "#14304F";
      ctx.font = "600 13px Inter, sans-serif";
      dims.forEach((d, i) => {
        const a = angle(i);
        const px = cx + R * Math.cos(a);
        const py = cy + R * Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(px, py);
        ctx.stroke();
        const lx = cx + (R + 34) * Math.cos(a);
        const ly = cy + (R + 34) * Math.sin(a);
        ctx.textAlign = Math.cos(a) > 0.3 ? "left" : Math.cos(a) < -0.3 ? "right" : "center";
        wrapText(ctx, d.label, lx, ly, 100, 14);
      });

      // company polygons
      COMPANY_ORDER.forEach((name) => {
        if (!activeCompanies.has(name)) return;
        const c = state.companies.find((x) => x.Company === name);
        if (!c || !c._scores) return;
        const color = COMPANY_COLORS[name];
        ctx.beginPath();
        dims.forEach((d, i) => {
          const val = c._scores[d.key] || 0;
          const r = (R * val) / 4;
          const a = angle(i);
          const px = cx + r * Math.cos(a);
          const py = cy + r * Math.sin(a);
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.fillStyle = color + "22";
        ctx.fill();
        ctx.stroke();
      });
    }

    function wrapText(ctx2, text, x, y, maxWidth, lineHeight) {
      const words = text.split(" ");
      let line = "";
      const lines = [];
      words.forEach((w) => {
        const test = line ? line + " " + w : w;
        if (ctx2.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = w;
        } else {
          line = test;
        }
      });
      lines.push(line);
      const startY = y - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((l, i) => ctx2.fillText(l, x, startY + i * lineHeight));
    }

    draw();

    const legend = $("#radar-legend");
    legend.innerHTML = COMPANY_ORDER.map(
      (name) =>
        `<label class="radar-legend-item"><input type="checkbox" checked style="accent-color:${COMPANY_COLORS[name]}"><span class="swatch-line" style="background:${COMPANY_COLORS[name]}"></span>${esc(
          name
        )}</label>`
    ).join("");
    legend.querySelectorAll("input").forEach((input, idx) => {
      input.addEventListener("change", () => {
        const name = COMPANY_ORDER[idx];
        if (input.checked) activeCompanies.add(name);
        else activeCompanies.delete(name);
        legend.children[idx].classList.toggle("is-off", !input.checked);
        draw();
      });
    });
  }

  /* ---------------------------------------------------------------- pages table */
  function renderTable(rows) {
    const data = (rows || state.pages.filter(pageMatchesFilters)).slice();
    const { key, dir } = state.sort;
    data.sort((a, b) => {
      let av = a[key],
        bv = b[key];
      if (av == null) av = "";
      if (bv == null) bv = "";
      if (av < bv) return dir === "asc" ? -1 : 1;
      if (av > bv) return dir === "asc" ? 1 : -1;
      return 0;
    });

    const tbody = $("#pages-tbody");
    tbody.innerHTML = data
      .map((p) => {
        const statusClass = "status-" + (p["Dedicated Election Policy?"] || "No").replace(/\s+/g, "");
        const dotClass = "dot-" + (p["Dedicated Election Policy?"] || "No").toLowerCase();
        return `<tr>
          <td class="col-company">${esc(p.Company)}</td>
          <td class="col-title">${esc(p["Title/Heading"])}</td>
          <td>${esc(p._page_type_bucket)}</td>
          <td>${esc(p._date_display)}</td>
          <td><span class="status-dot"><span class="dot ${dotClass}"></span>${esc(p["Dedicated Election Policy?"])}</span></td>
          <td class="col-summary">${esc(truncate(p["Content Summary (this page)"], 160))}</td>
          <td><a class="src-link" href="${esc(p.URL)}" target="_blank" rel="noopener">Source →</a></td>
        </tr>`;
      })
      .join("");
  }

  function bindTableSort() {
    $$("#pages-table thead th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.dataset.sort;
        if (state.sort.key === key) {
          state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
        } else {
          state.sort.key = key;
          state.sort.dir = "asc";
        }
        $$("#pages-table thead th").forEach((h) => h.classList.remove("is-sorted", "is-sorted-asc"));
        th.classList.add(state.sort.dir === "asc" ? "is-sorted-asc" : "is-sorted");
        renderTable();
      });
    });
  }
})();
