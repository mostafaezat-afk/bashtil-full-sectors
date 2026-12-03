(() => {
  const DATA = window.BASHTIL_MAP_DATA;
  const STORAGE_KEY = "bashtil_1km_data_v1";
  const PIN_KEY = "bashtil_corridors_pin_v1";
  const DEFAULT_PIN = "111222";

  const PRESETS = {
    waste: {
      activityName: "النظافة وجمع القمامة",
      schema: [
        {
          id: "tab_ops", title: "بيانات المسؤول والتشغيل", public: true,
          fields: [
            { id: "supervisor", label: "المسؤول عن ملف القمامة", type: "text", scope: "both", public: true, placeholder: "مثال: أ. محمد أحمد" },
            { id: "phone", label: "رقم الهاتف / الواتساب", type: "tel", scope: "both", public: true, placeholder: "01012345678" },
            { id: "actual_units", label: "عدد الوحدات الفعلي (بعد الحصر)", type: "number", scope: "street", public: true, placeholder: "اتركه فارغاً لاستخدام التقدير" },
            { id: "company", label: "الشركة / المقاول / السيارة", type: "text", scope: "both", public: true, placeholder: "شركة النظافة - سيارة 3" },
            { id: "schedule", label: "أيام ومواعيد المرور", type: "text", scope: "both", public: true, placeholder: "يومياً 7 ص - 11 ص" },
            { id: "status", label: "حالة التغطية", type: "select", scope: "both", public: true, options: ["غير معيّن", "نشط ومغطى بالكامل", "يحتاج متابعة", "متوقف مؤقتاً"] },
          ],
        },
        {
          id: "tab_field", title: "تفاصيل الميدان والملاحظات", public: true,
          fields: [
            { id: "bins", label: "عدد الصناديق / نقاط التجمع", type: "number", scope: "both", public: true, placeholder: "0" },
            { id: "public_notes", label: "ملاحظات عامة", type: "textarea", scope: "both", public: true },
            { id: "last_visit", label: "تاريخ آخر متابعة", type: "date", scope: "both", public: true },
          ],
        },
        {
          id: "tab_internal", title: "بيانات إدارية داخلية (خاصة بالأدمن)", public: false,
          fields: [
            { id: "cost", label: "قيمة التعاقد / الاشتراك", type: "text", scope: "both", public: false },
            { id: "private_notes", label: "ملاحظات إدارية سرية", type: "textarea", scope: "both", public: false },
          ],
        },
      ],
    },
    utilities: {
      activityName: "الصيانة والمرافق والإنارة",
      schema: [
        {
          id: "tab_util", title: "بيانات المرافق والإنارة", public: true,
          fields: [
            { id: "engineer", label: "المسؤول / الفني المختص", type: "text", scope: "both", public: true },
            { id: "phone", label: "رقم الطوارئ / الواتساب", type: "tel", scope: "both", public: true },
            { id: "actual_units", label: "عدد الوحدات الفعلي", type: "number", scope: "street", public: true },
            { id: "lighting", label: "حالة أعمدة الإنارة", type: "select", scope: "both", public: true, options: ["سليمة", "تحتاج صيانة", "أعطال متكررة"] },
            { id: "notes", label: "ملاحظات الميدان", type: "textarea", scope: "both", public: true },
          ],
        },
      ],
    },
    sales: {
      activityName: "التوزيع والمبيعات والمندوبين",
      schema: [
        {
          id: "tab_sales", title: "خط السير والمندوب", public: true,
          fields: [
            { id: "rep", label: "اسم المندوب المسؤول", type: "text", scope: "both", public: true },
            { id: "phone", label: "رقم المندوب", type: "tel", scope: "both", public: true },
            { id: "actual_units", label: "عدد الوحدات / المحلات الفعلي", type: "number", scope: "street", public: true },
            { id: "visit_day", label: "يوم الزيارة الأسبوعي", type: "text", scope: "both", public: true },
            { id: "notes", label: "ملاحظات التوزيع", type: "textarea", scope: "both", public: true },
          ],
        },
      ],
    },
    social: {
      activityName: "الحصر السكاني والخدمات الاجتماعية",
      schema: [
        {
          id: "tab_soc", title: "بيانات اللجنة والخدمات", public: true,
          fields: [
            { id: "coord", label: "منسق الشارع / القطاع", type: "text", scope: "both", public: true },
            { id: "phone", label: "رقم التواصل", type: "tel", scope: "both", public: true },
            { id: "actual_units", label: "عدد الوحدات / الأسر الفعلي", type: "number", scope: "street", public: true },
            { id: "notes", label: "احتياجات وملاحظات", type: "textarea", scope: "both", public: true },
          ],
        },
      ],
    },
  };

  const state = {
    selectedSectorId: null,
    selectedStreetId: null,
    railFilter: "all",
    showStreetNames: false, // Default OFF so native OpenStreetMap street names stay 100% unobstructed
    currentBasemap: "osm",
    isAdmin: false,
    pendingAuthAction: null,
    store: {
      activityName: PRESETS.waste.activityName,
      unitsPerMeter: 1.2,
      schema: JSON.parse(JSON.stringify(PRESETS.waste.schema)),
      sectors: {},
      streets: {},
    },
    draftSchema: null,
    editTarget: null,
  };

  const $ = (id) => document.getElementById(id);
  const mapStage = $("mapStage");
  const tooltip = $("mapTooltip");

  // --- Leaflet Map & Tile Layers ---
  const map = L.map("leafletMap", {
    center: DATA.center_ll,
    zoom: 15,
    minZoom: 13,
    maxZoom: 20,
    zoomControl: false,
    doubleClickZoom: false, // Reserved for fast double-click Admin Login -> Data Entry
    attributionControl: true,
  });

  const BASEMAPS = {
    osm: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxNativeZoom: 19,
      maxZoom: 20,
      attribution: "&copy; OpenStreetMap contributors",
    }),
    sat: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{x}/{y}", {
      maxNativeZoom: 19,
      maxZoom: 20,
      attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics",
    }),
    hot: L.tileLayer("https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png", {
      maxNativeZoom: 19,
      maxZoom: 20,
      attribution: "&copy; OpenStreetMap contributors, HOT style",
    }),
  };
  BASEMAPS.osm.addTo(map);

  const overviewLayer = L.layerGroup().addTo(map);
  const activeSectorLayer = L.layerGroup().addTo(map);

  function setBasemap(key) {
    if (!BASEMAPS[key] || state.currentBasemap === key) return;
    map.removeLayer(BASEMAPS[state.currentBasemap]);
    BASEMAPS[key].addTo(map);
    state.currentBasemap = key;
    document.querySelectorAll(".bm-btn").forEach((b) => b.classList.toggle("active", b.dataset.bm === key));
  }

  // --- Units Computation ---
  function getStreetUnits(st) {
    const rec = state.store.streets[st.id] || {};
    const actual = Number(rec.actual_units);
    if (!Number.isNaN(actual) && actual > 0) return { count: Math.round(actual), isActual: true };
    const factor = Number(state.store.unitsPerMeter) || 1.2;
    const hwScale = ["service", "footway", "pedestrian", "track"].includes(st.hw) ? 0.72 : 1.0;
    return { count: Math.max(4, Math.round(st.length_m * factor * hwScale)), isActual: false };
  }

  function getSectorTotalUnits(sec) {
    let total = 0, anyActual = false;
    for (const st of sec.streets) {
      const u = getStreetUnits(st);
      total += u.count;
      if (u.isActual) anyActual = true;
    }
    return { count: total, hasActual: anyActual };
  }

  // --- Store & Persistence ---
  async function loadStore() {
    try {
      const r = await fetch("./admin_data.json?v=" + Date.now(), { cache: "no-store" });
      if (r.ok) mergeStore(await r.json());
    } catch (_) {}
    try {
      const loc = localStorage.getItem(STORAGE_KEY);
      if (loc) mergeStore(JSON.parse(loc));
    } catch (_) {}
    if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
      try {
        const r = await fetch("/api/data", { cache: "no-store" });
        if (r.ok) { mergeStore(await r.json()); localStorage.setItem(STORAGE_KEY, JSON.stringify(state.store)); }
      } catch (_) {}
    }
  }

  function mergeStore(obj) {
    if (!obj) return;
    if (obj.activityName) state.store.activityName = obj.activityName;
    if (obj.unitsPerMeter) state.store.unitsPerMeter = Number(obj.unitsPerMeter) || 1.2;
    if (Array.isArray(obj.schema) && obj.schema.length) state.store.schema = obj.schema;
    if (obj.sectors) state.store.sectors = { ...state.store.sectors, ...obj.sectors };
    if (obj.streets) state.store.streets = { ...state.store.streets, ...obj.streets };
  }

  async function saveStore() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.store));
    if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
      try { await fetch("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(state.store) }); } catch (_) {}
    }
  }

  async function publishToGitHub() {
    let defaultRepo = localStorage.getItem("bashtil_cor_gh_repo") || "mostafaezat-afk/bashtil-full-sectors";
    if (location.hostname.endsWith(".github.io")) {
      const owner = location.hostname.replace(".github.io", "");
      const repo = location.pathname.split("/").filter(Boolean)[0] || "";
      if (owner && repo) defaultRepo = `${owner}/${repo}`;
    }
    const repoSlug = prompt("أدخل اسم المستودع على GitHub بصيغة (username/repo):", defaultRepo);
    if (!repoSlug || !repoSlug.includes("/")) return;
    localStorage.setItem("bashtil_cor_gh_repo", repoSlug.trim());

    let token = localStorage.getItem("bashtil_cor_gh_token") || "";
    if (!token) {
      token = prompt("أدخل GitHub Personal Access Token (صلاحية Contents: Read & Write) — يُحفظ على جهازك فقط:");
      if (!token) return;
      localStorage.setItem("bashtil_cor_gh_token", token.trim());
    }

    const apiUrl = `https://api.github.com/repos/${repoSlug.trim()}/contents/admin_data.json`;
    showToast("جاري نشر البيانات والإعدادات على GitHub...");
    try {
      let sha;
      const gRes = await fetch(apiUrl, { headers: { Authorization: `Bearer ${token.trim()}`, Accept: "application/vnd.github+json" } });
      if (gRes.ok) sha = (await gRes.json()).sha;
      const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(state.store, null, 2))));
      const pRes = await fetch(apiUrl, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token.trim()}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
        body: JSON.stringify({ message: "تحديث بيانات وإعدادات قطاعات بشتيل (1 كم - OpenStreetMap)", content: b64, sha }),
      });
      if (pRes.ok) showToast("تم النشر على GitHub بنجاح! سيظهر التحديث للجميع خلال دقيقة ✅");
      else {
        const err = await pRes.json().catch(() => ({}));
        if (pRes.status === 401 || pRes.status === 403) localStorage.removeItem("bashtil_cor_gh_token");
        alert(`تعذر النشر (${pRes.status}): ${err.message || "تحقق من اسم المستودع والتوكن"}`);
      }
    } catch (e) { alert("خطأ في الاتصال بـ GitHub: " + e.message); }
  }

  // --- Dynamic Fields Visibility ---
  function getVisibleTabs(scope, includePrivate = false) {
    return (state.store.schema || []).filter((tab) => {
      if (!includePrivate && !tab.public) return false;
      return getVisibleFields(tab, scope, includePrivate).length > 0;
    });
  }

  function getVisibleFields(tab, scope, includePrivate = false) {
    return (tab.fields || []).filter((f) => {
      if (!includePrivate && (!tab.public || !f.public)) return false;
      if (scope && f.scope && f.scope !== "both" && f.scope !== scope) return false;
      return true;
    });
  }

  function getRecord(kind, id) {
    return (kind === "street" ? state.store.streets[id] : state.store.sectors[id]) || {};
  }

  function buildPublicTooltipLines(kind, id) {
    const rec = getRecord(kind, id);
    const lines = [];
    for (const tab of getVisibleTabs(kind, state.isAdmin)) {
      for (const f of getVisibleFields(tab, kind, state.isAdmin)) {
        const v = rec[f.id];
        if (v !== undefined && v !== null && String(v).trim() !== "") {
          lines.push(`<div><strong>${escapeHtml(f.label)}:</strong> ${escapeHtml(String(v).slice(0, 60))}</div>`);
        }
      }
    }
    return lines.slice(0, 5).join("");
  }

  function formatFieldValueHtml(field, val) {
    if (val === undefined || val === null || String(val).trim() === "") return "—";
    const s = String(val).trim();
    if (field.type === "tel") {
      const digits = s.replace(/[^\d+]/g, "");
      const wa = digits ? `https://wa.me/${digits.startsWith("0") ? "2" + digits : digits}` : "";
      return digits ? `<a href="${wa}" target="_blank" rel="noopener">📱 ${escapeHtml(s)}</a>` : escapeHtml(s);
    }
    return escapeHtml(s);
  }

  function badgeChipHtml(st) {
    if (!st.note_badge) return "";
    if (st.name_source === "ArcGIS") return `<span class="st-chip badge-arcgis">🗺️ ${escapeHtml(st.note_badge)}</span>`;
    if (st.name_source === "topological") return `<span class="st-chip badge-topo">🔗 ${escapeHtml(st.note_badge)}</span>`;
    return `<span class="st-chip badge-note">⭐ ${escapeHtml(st.note_badge)}</span>`;
  }

  // --- Smart Single / Double Tap Handler ---
  let lastTapKey = null, lastTapTime = 0, singleTapTimer = null;
  function handleSmartTap(key, onSingle, onDouble) {
    const now = Date.now();
    if (lastTapKey === key && now - lastTapTime < 340) {
      clearTimeout(singleTapTimer); lastTapKey = null; lastTapTime = 0; onDouble();
    } else {
      lastTapKey = key; lastTapTime = now; clearTimeout(singleTapTimer);
      singleTapTimer = setTimeout(() => { lastTapKey = null; onSingle(); }, 270);
    }
  }

  function requireAdminThen(fn, msg = "أدخل الرقم السري لإدخال وتعديل البيانات:") {
    if (state.isAdmin) { fn(); return; }
    state.pendingAuthAction = fn;
    $("loginContextMsg").textContent = msg;
    $("loginError").classList.add("hidden");
    $("pinInput").value = "";
    $("loginModal").classList.remove("hidden");
    setTimeout(() => $("pinInput").focus(), 40);
  }

  function escapeHtml(str) { return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
  function showToast(msg) { const t = $("toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(t._timer); t._timer = setTimeout(() => t.classList.add("hidden"), 2900); }

  function showTooltip(origEvt, htmlStr) {
    if (!origEvt) return;
    const r = mapStage.getBoundingClientRect();
    const cx = origEvt.clientX ?? (origEvt.touches && origEvt.touches[0]?.clientX);
    const cy = origEvt.clientY ?? (origEvt.touches && origEvt.touches[0]?.clientY);
    if (cx === undefined || cy === undefined) return;
    tooltip.innerHTML = htmlStr;
    tooltip.classList.remove("hidden");
    const left = Math.max(8, Math.min(cx - r.left + 14, r.width - 305));
    const top = Math.max(8, Math.min(cy - r.top + 14, r.height - 125));
    tooltip.style.left = left + "px";
    tooltip.style.top = top + "px";
  }
  function hideTooltip() { tooltip.classList.add("hidden"); }

  function getMidpointLL(lines) {
    if (!lines || !lines.length) return DATA.center_ll;
    const main = lines.reduce((a, b) => (b.length > a.length ? b : a), lines[0]);
    if (!main.length) return DATA.center_ll;
    if (main.length === 1) return main[0];
    const dists = [0];
    for (let i = 1; i < main.length; i++) {
      dists.push(dists[i - 1] + Math.hypot(main[i][0] - main[i - 1][0], main[i][1] - main[i - 1][1]));
    }
    const half = dists[dists.length - 1] / 2;
    for (let i = 1; i < dists.length; i++) {
      if (dists[i] >= half) {
        const seg = dists[i] - dists[i - 1];
        const t = seg > 0 ? (half - dists[i - 1]) / seg : 0;
        return [
          main[i - 1][0] + t * (main[i][0] - main[i - 1][0]),
          main[i - 1][1] + t * (main[i][1] - main[i - 1][1]),
        ];
      }
    }
    return main[Math.floor(main.length / 2)];
  }

  // --- Interactive Map Rendering (Overview vs Active-Sector Spotlight) ---
  function renderInteractiveMapLayers() {
    overviewLayer.clearLayers();
    activeSectorLayer.clearLayers();
    hideTooltip();

    const selSec = DATA.sectors.find((s) => s.id === state.selectedSectorId);
    $("btnBackOverviewMap").classList.toggle("hidden", !selSec);

    if (!selSec) {
      // OVERVIEW MODE: non-overlapping organic Voronoi polygons + compact badges over live OpenStreetMap
      DATA.sectors.forEach((sec) => {
        const inFilt = state.railFilter === "all" || sec.rail_side === state.railFilter;
        const poly = L.polygon(sec.poly, {
          color: inFilt ? "#0F172A" : "#94A3B8",
          weight: inFilt ? 1.8 : 0.7,
          opacity: inFilt ? 0.84 : 0.2,
          fillColor: sec.accent,
          fillOpacity: inFilt ? 0.14 : 0.02,
          interactive: inFilt,
        }).addTo(overviewLayer);

        if (!inFilt) return;

        poly.on("mouseover", () => { poly.setStyle({ fillOpacity: 0.30, weight: 2.8, color: sec.accent }); });
        poly.on("mouseout", () => { poly.setStyle({ fillOpacity: 0.14, weight: 1.8, color: "#0F172A" }); hideTooltip(); });
        poly.on("mousemove", (e) => {
          const u = getSectorTotalUnits(sec), kv = buildPublicTooltipLines("sector", sec.id);
          showTooltip(e.originalEvent, `<strong>${escapeHtml(sec.title)}</strong><br/>📏 ${(sec.total_length_m/1000).toFixed(2)} كم • 🛣️ ${sec.streets.length} شارع وحارة<br/>🏢 ${u.hasActual ? "" : "~"}${u.count.toLocaleString("en")} وحدة<br/>🚛 ${escapeHtml(sec.equip_plan)}${kv ? `<div class="tt-kv">${kv}</div>` : `<div class="tt-kv" style="color:#93C5FD">اضغط لتنشيط القطاع فقط • ضغطتين لتعديل بياناته</div>`}`);
        });
        poly.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          handleSmartTap(
            "sec_" + sec.id,
            () => selectSector(sec.id),
            () => requireAdminThen(() => openEditModal("sector", sec.id, sec.title, `${(sec.total_length_m/1000).toFixed(2)} كم • ${sec.streets.length} شارع`), `أدخل الرقم السري لتعديل بيانات ${sec.title}:`)
          );
        });

        const badgeIcon = L.divIcon({
          className: "",
          html: `<div class="lf-sector-badge" style="background:${sec.accent}">ق${sec.num}</div>`,
          iconSize: [34, 20],
          iconAnchor: [17, 10],
        });
        const mk = L.marker(sec.center, { icon: badgeIcon }).addTo(overviewLayer);
        mk.on("mousemove", (e) => {
          const u = getSectorTotalUnits(sec), kv = buildPublicTooltipLines("sector", sec.id);
          showTooltip(e.originalEvent, `<strong>${escapeHtml(sec.title)}</strong><br/>📏 ${(sec.total_length_m/1000).toFixed(2)} كم • 🛣️ ${sec.streets.length} شارع • 🏢 ~${u.count.toLocaleString("en")} وحدة<br/>🚛 ${escapeHtml(sec.equip_plan)}${kv ? `<div class="tt-kv">${kv}</div>` : ""}`);
        });
        mk.on("mouseout", hideTooltip);
        mk.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          handleSmartTap(
            "sec_" + sec.id,
            () => selectSector(sec.id),
            () => requireAdminThen(() => openEditModal("sector", sec.id, sec.title, `${(sec.total_length_m/1000).toFixed(2)} كم • ${sec.streets.length} شارع`), `أدخل الرقم السري لتعديل بيانات ${sec.title}:`)
          );
        });
      });
      return;
    }

    // ACTIVE SECTOR MODE: Spotlight Mask dims all other sectors; ONLY the chosen sector is active!
    const worldRing = [[-90, -180], [-90, 180], [90, 180], [90, -180]];
    L.polygon([worldRing, selSec.poly], {
      stroke: false,
      fillColor: "#0F172A",
      fillOpacity: 0.56,
      interactive: false,
    }).addTo(activeSectorLayer);

    // Active sector crisp glowing boundary
    L.polygon(selSec.poly, {
      color: selSec.accent,
      weight: 3.6,
      dashArray: "10 6",
      fillColor: selSec.accent,
      fillOpacity: 0.04,
      interactive: false,
    }).addTo(activeSectorLayer);

    // Draw ONLY the active sector's streets
    selSec.streets.forEach((st) => {
      const isStSel = state.selectedStreetId === st.id;
      const u = getStreetUnits(st);
      const hasData = Object.values(getRecord("street", st.id)).some((v) => v && String(v).trim());
      const visibleLines = [];

      st.lines.forEach((line) => {
        if (isStSel) {
          L.polyline(line, {
            color: "#FFFFFF",
            weight: 11,
            opacity: 0.72,
            lineCap: "round",
            lineJoin: "round",
            interactive: false,
          }).addTo(activeSectorLayer);
        }
        const vis = L.polyline(line, {
          color: st.color,
          weight: isStSel ? 6.2 : 4.0,
          opacity: isStSel ? 0.96 : 0.76,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }).addTo(activeSectorLayer);
        visibleLines.push(vis);

        // Wide invisible hit-target so mobile tapping narrow alleys is effortless
        const hit = L.polyline(line, {
          color: st.color,
          weight: 16,
          opacity: 0.001,
          interactive: true,
        }).addTo(activeSectorLayer);

        hit.on("mouseover", () => {
          visibleLines.forEach((l) => l.setStyle({ weight: isStSel ? 7.5 : 6.0, opacity: 1.0 }));
        });
        hit.on("mouseout", () => {
          visibleLines.forEach((l) => l.setStyle({ weight: isStSel ? 6.2 : 4.0, opacity: isStSel ? 0.96 : 0.76 }));
          hideTooltip();
        });
        hit.on("mousemove", (e) => {
          const kv = buildPublicTooltipLines("street", st.id);
          const badgeTxt = st.note_badge ? ` <span style="color:#FDE047">[${escapeHtml(st.note_badge)}]</span>` : "";
          showTooltip(e.originalEvent, `<strong>${st.idx}. ${escapeHtml(st.name)}</strong>${badgeTxt}<br/>📏 ${st.length_m} م • 🏢 ${u.isActual ? "" : "~"}${u.count} وحدة • ${escapeHtml(st.equip)}${kv ? `<div class="tt-kv">${kv}</div>` : `<div class="tt-kv" style="color:#93C5FD">ضغطة للتفاصيل • ضغطتين لإدخال البيانات</div>`}`);
        });
        hit.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          handleSmartTap(
            "st_" + st.id,
            () => { selectStreet(st.id); openInfoCard("street", st.id, st.name, `${selSec.title} • ${selSec.rail_side_label}`, { length_m: st.length_m, units: u, split: st.split_range, equip: st.equip, badge: st.note_badge, source: st.name_source }); },
            () => { selectStreet(st.id); requireAdminThen(() => openEditModal("street", st.id, st.name, `${selSec.title} • الطول ${st.length_m} م • ~${u.count} وحدة`), `أدخل الرقم السري لإدخال بيانات «${st.name}»:`); }
          );
        });
      });

      // Midpoint street marker: compact number pin by default (keeps native OSM names unobstructed!) OR exact OSM name pill if 🏷️ toggled ON
      const mid = getMidpointLL(st.lines);
      const iconHtml = state.showStreetNames
        ? `<div class="lf-st-pill ${isStSel ? "selected" : ""}" style="border-color:${st.color}"><span class="lf-st-pill-num" style="background:${st.color}">${st.idx}</span><span>${hasData ? "● " : ""}${escapeHtml(st.name)}</span></div>`
        : `<div class="lf-st-pin ${isStSel ? "selected" : ""} ${hasData ? "has-data" : ""}" style="background:${st.color}">${st.idx}</div>`;

      const stIcon = L.divIcon({
        className: "",
        html: iconHtml,
        iconSize: state.showStreetNames ? null : [24, 24],
        iconAnchor: state.showStreetNames ? [14, 12] : [12, 12],
      });
      const smk = L.marker(mid, { icon: stIcon, zIndexOffset: isStSel ? 500 : 100 }).addTo(activeSectorLayer);
      smk.on("mousemove", (e) => {
        const kv = buildPublicTooltipLines("street", st.id);
        const badgeTxt = st.note_badge ? ` <span style="color:#FDE047">[${escapeHtml(st.note_badge)}]</span>` : "";
        showTooltip(e.originalEvent, `<strong>${st.idx}. ${escapeHtml(st.name)}</strong>${badgeTxt}<br/>📏 ${st.length_m} م • 🏢 ${u.isActual ? "" : "~"}${u.count} وحدة • ${escapeHtml(st.equip)}${kv ? `<div class="tt-kv">${kv}</div>` : ""}`);
      });
      smk.on("mouseout", hideTooltip);
      smk.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        handleSmartTap(
          "st_" + st.id,
          () => { selectStreet(st.id); openInfoCard("street", st.id, st.name, `${selSec.title} • ${selSec.rail_side_label}`, { length_m: st.length_m, units: u, split: st.split_range, equip: st.equip, badge: st.note_badge, source: st.name_source }); },
          () => { selectStreet(st.id); requireAdminThen(() => openEditModal("street", st.id, st.name, `${selSec.title} • الطول ${st.length_m} م • ~${u.count} وحدة`), `أدخل الرقم السري لإدخال بيانات «${st.name}»:`); }
        );
      });
    });

    // Suggested Collection Transfer Hub Pin
    if (selSec.hub_ll && selSec.hub_ll.length === 2) {
      const hubIcon = L.divIcon({
        className: "",
        html: `<div class="lf-hub-pin">📍 نقطة تجميع</div>`,
        iconSize: [96, 24],
        iconAnchor: [48, 12],
      });
      const hmk = L.marker(selSec.hub_ll, { icon: hubIcon, zIndexOffset: 650 }).addTo(activeSectorLayer);
      hmk.on("mousemove", (e) => {
        showTooltip(e.originalEvent, `<strong>📍 نقطة التجميع المقترحة (${escapeHtml(selSec.short_title)})</strong><br/>على شارع: ${escapeHtml(selSec.hub_street)}<br/>خطة المعدات: ${escapeHtml(selSec.equip_plan)}`);
      });
      hmk.on("mouseout", hideTooltip);
    }
  }

  // --- Sidebar Lists ---
  function renderSectorsList() {
    $("kpiActivityText").textContent = state.store.activityName;
    const list = $("sectorsList"); list.innerHTML = "";
    const filtered = DATA.sectors.filter((s) => state.railFilter === "all" || s.rail_side === state.railFilter);
    const sumLen = filtered.reduce((a, s) => a + s.total_length_m, 0);
    const sumSt = filtered.reduce((a, s) => a + s.streets.length, 0);
    const sumU = filtered.reduce((a, s) => a + getSectorTotalUnits(s).count, 0);

    $("overviewSummaryBar").innerHTML = `<span>📏 ${(sumLen/1000).toFixed(2)} كم إجمالي</span><span>🛣️ ${sumSt.toLocaleString("en")} شارع وحارة</span><span>🏢 ~${sumU.toLocaleString("en")} وحدة</span>`;

    filtered.forEach((sec) => {
      const u = getSectorTotalUnits(sec), rec = getRecord("sector", sec.id);
      const firstPub = getVisibleTabs("sector", state.isAdmin)[0]?.fields?.find((f) => (state.isAdmin || f.public) && rec[f.id]);
      const card = document.createElement("div");
      card.className = "sector-card";
      card.innerHTML = `
        <div class="sc-num" style="background:${sec.accent}">${sec.num}</div>
        <div class="sc-body">
          <div class="sc-top">
            <span class="sc-title">${escapeHtml(sec.title)}</span>
            <span class="cor-tag ${sec.rail_side}">${sec.rail_side === "right_rail" ? "يمين السكة" : "شمال السكة"}</span>
          </div>
          <div class="sc-sub">📏 ${(sec.total_length_m/1000).toFixed(2)} كم (${sec.total_length_m} م) • 🛣️ ${sec.streets.length} شارع • 🏢 ${u.hasActual ? "" : "~"}${u.count.toLocaleString("en")} وحدة</div>
          <div class="sc-equip">🚛 ${escapeHtml(sec.equip_plan)}</div>
          ${firstPub ? `<div class="sc-pub-preview">📌 ${escapeHtml(firstPub.label)}: ${escapeHtml(rec[firstPub.id])}</div>` : ""}
        </div>`;
      card.addEventListener("click", () => {
        handleSmartTap(
          "scard_" + sec.id,
          () => selectSector(sec.id),
          () => requireAdminThen(() => openEditModal("sector", sec.id, sec.title, `${(sec.total_length_m/1000).toFixed(2)} كم • ${sec.streets.length} شارع`), `أدخل الرقم السري لتعديل بيانات ${sec.title}:`)
        );
      });
      list.appendChild(card);
    });
  }

  function renderSectorDetail() {
    const sec = DATA.sectors.find((s) => s.id === state.selectedSectorId);
    if (!sec) return;
    const secU = getSectorTotalUnits(sec);

    $("detailHeader").style.background = `linear-gradient(135deg, ${sec.accent}, #0F172A)`;
    $("detailBadge").textContent = sec.short_title;
    $("detailEquipPill").textContent = "🚛 " + sec.equip_plan;
    $("detailSubtitle").textContent = sec.subtitle;
    $("detailRailSide").textContent = `${sec.rail_side_label} • حدود طبيعية غير متداخلة`;
    $("detailHubLine").textContent = `📍 نقطة التجميع المقترحة: ${sec.hub_street}`;
    $("detailLength").textContent = `${(sec.total_length_m / 1000).toFixed(2)} كم`;
    $("detailStreetCount").textContent = sec.streets.length;
    $("detailUnitsCount").textContent = `${secU.hasActual ? "" : "~"}${secU.count.toLocaleString("en")}`;
    $("detailActivityLbl").textContent = state.store.activityName;

    $("msbTitle").textContent = `${sec.short_title} (${(sec.total_length_m/1000).toFixed(2)} كم)`;
    $("msbSub").textContent = `${sec.streets.length} شارع وحارة • ~${secU.count.toLocaleString("en")} وحدة`;
    $("mobileSectorBar").classList.remove("hidden");

    renderDynamicReadContainer($("sectorDynamicRead"), "sector", sec.id);

    const stList = $("detailStreetsList"); stList.innerHTML = "";
    sec.streets.forEach((st) => {
      const u = getStreetUnits(st), rec = getRecord("street", st.id);
      const chips = [
        `<span class="st-chip units">🏢 ${u.isActual ? "فعلي: " : "تقديري: "}${u.count} وحدة</span>`,
        `<span class="st-chip equip">${escapeHtml(st.equip)}</span>`,
      ];
      if (st.note_badge) chips.push(badgeChipHtml(st));
      if (st.is_split && st.split_range) chips.push(`<span class="st-chip split">✂️ ${escapeHtml(st.split_range)}</span>`);
      for (const tab of getVisibleTabs("street", state.isAdmin)) {
        for (const f of getVisibleFields(tab, "street", state.isAdmin)) {
          if (f.id === "actual_units") continue;
          if (rec[f.id] && String(rec[f.id]).trim()) chips.push(`<span class="st-chip">${escapeHtml(f.label)}: ${escapeHtml(String(rec[f.id]).slice(0, 24))}</span>`);
        }
      }
      const item = document.createElement("div");
      item.className = `street-item ${state.selectedStreetId === st.id ? "active" : ""}`;
      item.dataset.streetId = st.id;
      item.innerHTML = `
        <div class="st-badge" style="background:${st.color}">${st.idx}</div>
        <div class="st-content">
          <div class="st-name"><span>${escapeHtml(st.name)}</span></div>
          <div class="st-sub">📏 الطول داخل القطاع: ${st.length_m} م</div>
          <div class="st-chips">${chips.slice(0, 5).join("")}</div>
        </div>`;
      item.addEventListener("click", () => {
        handleSmartTap(
          "row_" + st.id,
          () => {
            selectStreet(st.id);
            const mid = getMidpointLL(st.lines);
            map.panTo(mid, { animate: true });
            openInfoCard("street", st.id, st.name, `${sec.title} • ${sec.rail_side_label}`, { length_m: st.length_m, units: u, split: st.split_range, equip: st.equip, badge: st.note_badge, source: st.name_source });
          },
          () => { selectStreet(st.id); requireAdminThen(() => openEditModal("street", st.id, st.name, `${sec.title} • الطول ${st.length_m} م • ~${u.count} وحدة`), `أدخل الرقم السري لإدخال بيانات «${st.name}»:`); }
        );
      });
      stList.appendChild(item);
    });
  }

  function renderDynamicReadContainer(container, kind, id) {
    const rec = getRecord(kind, id), tabs = getVisibleTabs(kind, state.isAdmin);
    container.innerHTML = "";
    let anyFilled = false;
    tabs.forEach((tab) => {
      const fields = getVisibleFields(tab, kind, state.isAdmin);
      const filled = fields.filter((f) => rec[f.id] !== undefined && String(rec[f.id]).trim() !== "");
      if (!filled.length) return;
      anyFilled = true;
      const blk = document.createElement("div"); blk.className = "dyn-tab-block";
      blk.innerHTML = `<div class="dyn-tab-title"><span>${escapeHtml(tab.title)}</span>${!tab.public ? '<span class="priv-tag">خاص بالأدمن</span>' : ""}</div><div class="dyn-grid">${filled.map((f) => `<div class="info-cell ${f.type === "textarea" ? "full" : ""}"><div class="info-lbl">${escapeHtml(f.label)} ${!f.public ? '<span class="priv-tag">خاص</span>' : ""}</div><div class="info-val">${formatFieldValueHtml(f, rec[f.id])}</div></div>`).join("")}</div>`;
      container.appendChild(blk);
    });
    if (!anyFilled) container.innerHTML = `<div class="empty-box">لا توجد بيانات مسجلة مسموح بعرضها حتى الآن.<br/>اضغط مرتين بسرعة أو اضغط «تعديل البيانات» للإضافة.</div>`;
  }

  // --- Info Card Modal ---
  let activeInfoContext = null;
  function openInfoCard(kind, id, title, sub, metrics = null) {
    activeInfoContext = { kind, id, title, sub };
    $("icBadge").textContent = kind === "street" ? "🛣️ بطاقة معلومات الشارع" : "📌 بطاقة معلومات القطاع";
    $("icTitle").textContent = title;
    $("icSub").textContent = sub;

    const mBox = $("icMetrics");
    if (metrics) {
      const srcLabel = metrics.source === "ArcGIS" ? "ArcGIS/HERE" : (metrics.source === "topological" ? "مسمى بالشارع الأم" : "OpenStreetMap");
      mBox.innerHTML = `
        <div class="ic-metric"><b>${metrics.length_m} متر</b><span>الطول داخل القطاع</span></div>
        <div class="ic-metric"><b>${metrics.units.isActual ? "" : "~"}${metrics.units.count} وحدة</b><span>${metrics.units.isActual ? "عدد الوحدات الفعلي" : "عدد الوحدات (تقديري)"}</span></div>
        ${metrics.equip ? `<div class="ic-metric"><b>${escapeHtml(metrics.equip)}</b><span>المعدة المقترحة</span></div>` : ""}
        ${metrics.badge ? `<div class="ic-metric"><b>${escapeHtml(metrics.badge)}</b><span>تمييز / مصدر الاسم (${srcLabel})</span></div>` : `<div class="ic-metric"><b>${srcLabel}</b><span>مصدر الاسم</span></div>`}
        ${metrics.split ? `<div class="ic-metric"><b>${escapeHtml(metrics.split)}</b><span>نطاق الشارع الطويل</span></div>` : ""}`;
      mBox.classList.remove("hidden");
    } else mBox.classList.add("hidden");

    const tabs = getVisibleTabs(kind, state.isAdmin), tabsBar = $("icTabsBar"), body = $("icBody");
    tabsBar.innerHTML = ""; body.innerHTML = "";
    if (!tabs.length) body.innerHTML = `<div class="empty-box">لا توجد تبويبات مسموح بعرضها للعامة حالياً.</div>`;
    else {
      function renderTab(idx) {
        tabsBar.querySelectorAll(".mtab-btn").forEach((b, bi) => b.classList.toggle("active", bi === idx));
        const tab = tabs[idx], fields = getVisibleFields(tab, kind, state.isAdmin), rec = getRecord(kind, id);
        body.innerHTML = `<div class="dyn-grid">${fields.map((f) => `<div class="info-cell ${f.type === "textarea" ? "full" : ""}"><div class="info-lbl">${escapeHtml(f.label)} ${!f.public ? '<span class="priv-tag">خاص بالأدمن</span>' : ""}</div><div class="info-val">${formatFieldValueHtml(f, rec[f.id])}</div></div>`).join("")}</div>`;
      }
      tabs.forEach((tab, idx) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "mtab-btn";
        b.textContent = tab.title + (!tab.public ? " 🔒" : "");
        b.addEventListener("click", () => renderTab(idx)); tabsBar.appendChild(b);
      });
      renderTab(0);
    }
    $("infoCardModal").classList.remove("hidden");
  }

  // --- Dynamic Edit Modal ---
  function openEditModal(kind, id, title, sub) {
    state.editTarget = { kind, id, title, sub };
    $("edBadge").textContent = kind === "street" ? "✏️ إدخال بيانات الشارع" : "✏️ إدخال بيانات القطاع";
    $("edTitle").textContent = title; $("edSub").textContent = sub;

    const tabs = getVisibleTabs(kind, true), rec = { ...getRecord(kind, id) }, tabsBar = $("edTabsBar"), fieldsBody = $("edFieldsBody");
    tabsBar.innerHTML = ""; fieldsBody.innerHTML = "";
    tabs.forEach((tab, idx) => {
      const btn = document.createElement("button"); btn.type = "button"; btn.className = `mtab-btn ${idx === 0 ? "active" : ""}`;
      btn.textContent = tab.title + (tab.public ? " 👁️" : " 🔒");
      btn.addEventListener("click", () => {
        tabsBar.querySelectorAll(".mtab-btn").forEach((b, bi) => b.classList.toggle("active", bi === idx));
        fieldsBody.querySelectorAll(".ed-tab-pane").forEach((p, pi) => p.classList.toggle("hidden", pi !== idx));
      });
      tabsBar.appendChild(btn);

      const pane = document.createElement("div");
      pane.className = `ed-tab-pane ed-fields-body ${idx === 0 ? "" : "hidden"}`;
      pane.style.gridColumn = "1 / -1";
      getVisibleFields(tab, kind, true).forEach((f) => {
        const wrap = document.createElement("label"); wrap.className = `ed-field ${f.type === "textarea" ? "full" : ""}`;
        const visBadge = (tab.public && f.public) ? '<span style="font-size:10px;color:#059669">👁️ مسموح</span>' : '<span class="priv-tag">🔒 خاص</span>';
        const val = rec[f.id] ?? "";
        let inputHtml = "";
        if (f.type === "textarea") inputHtml = `<textarea rows="2" data-fid="${f.id}" placeholder="${escapeHtml(f.placeholder || "")}">${escapeHtml(val)}</textarea>`;
        else if (f.type === "select") inputHtml = `<select data-fid="${f.id}"><option value="">— اختر —</option>${(f.options || []).map((o) => `<option value="${escapeHtml(o)}" ${o === val ? "selected" : ""}>${escapeHtml(o)}</option>`).join("")}</select>`;
        else inputHtml = `<input type="${f.type || "text"}" data-fid="${f.id}" value="${escapeHtml(val)}" placeholder="${escapeHtml(f.placeholder || "")}" ${f.type === "tel" ? 'dir="ltr"' : ""} />`;
        wrap.innerHTML = `<div class="ed-field-head"><span>${escapeHtml(f.label)}</span>${visBadge}</div>${inputHtml}`;
        pane.appendChild(wrap);
      });
      fieldsBody.appendChild(pane);
    });
    $("editDataModal").classList.remove("hidden");
  }

  // --- Settings Studio ---
  function openSettingsStudio() {
    state.draftSchema = JSON.parse(JSON.stringify(state.store.schema));
    $("setActivityName").value = state.store.activityName || "";
    $("setUnitsFactor").value = state.store.unitsPerMeter || 1.2;
    renderSettingsTabs();
    $("settingsModal").classList.remove("hidden");
  }

  function renderSettingsTabs() {
    const list = $("settingsTabsList"); list.innerHTML = "";
    state.draftSchema.forEach((tab, ti) => {
      const card = document.createElement("div"); card.className = "set-tab-card";
      card.innerHTML = `
        <div class="set-tab-head">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <strong>تبويب ${ti + 1}:</strong>
            <input type="text" value="${escapeHtml(tab.title)}" data-tab-title="${ti}" />
            <label class="vis-check"><input type="checkbox" ${tab.public ? "checked" : ""} data-tab-pub="${ti}" /> مسموح للعامة</label>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-xs btn-primary" data-add-field="${ti}">+ إضافة حقل</button>
            <button type="button" class="btn btn-xs btn-danger" data-del-tab="${ti}">حذف التبويب</button>
          </div>
        </div>
        <div class="set-fields-table"></div>`;
      const tbl = card.querySelector(".set-fields-table");
      tab.fields.forEach((f, fi) => {
        const row = document.createElement("div"); row.className = "set-field-row";
        row.innerHTML = `
          <input type="text" value="${escapeHtml(f.label)}" placeholder="اسم الحقل" data-flabel="${ti}:${fi}" />
          <select data-ftype="${ti}:${fi}">
            <option value="text" ${f.type === "text" ? "selected" : ""}>نص قصير</option>
            <option value="tel" ${f.type === "tel" ? "selected" : ""}>هاتف / واتساب</option>
            <option value="number" ${f.type === "number" ? "selected" : ""}>رقم</option>
            <option value="select" ${f.type === "select" ? "selected" : ""}>قائمة اختيار</option>
            <option value="date" ${f.type === "date" ? "selected" : ""}>تاريخ</option>
            <option value="textarea" ${f.type === "textarea" ? "selected" : ""}>ملاحظات طويلة</option>
          </select>
          <select data-fscope="${ti}:${fi}">
            <option value="both" ${(f.scope || "both") === "both" ? "selected" : ""}>للشارع والقطاع</option>
            <option value="street" ${f.scope === "street" ? "selected" : ""}>للشارع فقط</option>
            <option value="sector" ${f.scope === "sector" ? "selected" : ""}>للقطاع فقط</option>
          </select>
          <label class="vis-check"><input type="checkbox" ${f.public ? "checked" : ""} data-fpub="${ti}:${fi}" /> مسموح</label>
          <button type="button" class="btn btn-xs btn-danger" data-del-field="${ti}:${fi}">✕</button>
          ${f.type === "select" ? `<div class="set-opt-row"><span>الخيارات:</span><input type="text" value="${escapeHtml((f.options || []).join("، "))}" data-fopts="${ti}:${fi}" /></div>` : ""}`;
        tbl.appendChild(row);
      });
      list.appendChild(card);
    });
    list.querySelectorAll("[data-tab-title]").forEach((i) => i.addEventListener("input", () => { state.draftSchema[+i.dataset.tabTitle].title = i.value; }));
    list.querySelectorAll("[data-tab-pub]").forEach((c) => c.addEventListener("change", () => { state.draftSchema[+c.dataset.tabPub].public = c.checked; }));
    list.querySelectorAll("[data-add-field]").forEach((b) => b.addEventListener("click", () => { state.draftSchema[+b.dataset.addField].fields.push({ id: "f_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), label: "حقل جديد", type: "text", scope: "both", public: true }); renderSettingsTabs(); }));
    list.querySelectorAll("[data-del-tab]").forEach((b) => b.addEventListener("click", () => { if (state.draftSchema.length <= 1) { showToast("يجب الإبقاء على تبويب واحد على الأقل"); return; } state.draftSchema.splice(+b.dataset.delTab, 1); renderSettingsTabs(); }));
    list.querySelectorAll("[data-flabel]").forEach((i) => i.addEventListener("input", () => { const [t, f] = i.dataset.flabel.split(":").map(Number); state.draftSchema[t].fields[f].label = i.value; }));
    list.querySelectorAll("[data-ftype]").forEach((s) => s.addEventListener("change", () => { const [t, f] = s.dataset.ftype.split(":").map(Number); state.draftSchema[t].fields[f].type = s.value; if (s.value === "select" && !state.draftSchema[t].fields[f].options) state.draftSchema[t].fields[f].options = ["خيار 1", "خيار 2"]; renderSettingsTabs(); }));
    list.querySelectorAll("[data-fscope]").forEach((s) => s.addEventListener("change", () => { const [t, f] = s.dataset.fscope.split(":").map(Number); state.draftSchema[t].fields[f].scope = s.value; }));
    list.querySelectorAll("[data-fpub]").forEach((c) => c.addEventListener("change", () => { const [t, f] = c.dataset.fpub.split(":").map(Number); state.draftSchema[t].fields[f].public = c.checked; }));
    list.querySelectorAll("[data-fopts]").forEach((i) => i.addEventListener("input", () => { const [t, f] = i.dataset.fopts.split(":").map(Number); state.draftSchema[t].fields[f].options = i.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean); }));
    list.querySelectorAll("[data-del-field]").forEach((b) => b.addEventListener("click", () => { const [t, f] = b.dataset.delField.split(":").map(Number); state.draftSchema[t].fields.splice(f, 1); renderSettingsTabs(); }));
  }

  // --- Clean Vector + Street Directory PNG Export (CORS-safe) ---
  function exportCurrentSectorPng() {
    const sec = DATA.sectors.find((s) => s.id === state.selectedSectorId);
    if (!sec) return;
    const u = getSectorTotalUnits(sec);
    const W = 1480, H = 960, headH = 88, sideW = 430;
    const mapX = 24, mapY = headH + 20, mapW = W - sideW - 48, mapH = H - headH - 44;

    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#F8FAFC"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#0F172A"; ctx.fillRect(0, 0, W, headH);
    ctx.fillStyle = "#FFFFFF"; ctx.textAlign = "right";
    ctx.font = "bold 25px Segoe UI, Tahoma";
    ctx.fillText(`${sec.title}  |  ${(sec.total_length_m/1000).toFixed(2)} كم  |  ${sec.streets.length} شارع وحارة  |  ~${u.count.toLocaleString("en")} وحدة`, W - 26, 38);
    ctx.font = "600 15px Segoe UI, Tahoma"; ctx.fillStyle = "#CBD5E1";
    ctx.fillText(`${sec.rail_side_label}   •   المعدة: ${sec.equip_plan}   •   نقطة التجميع: ${sec.hub_street}`, W - 26, 68);

    // Map box
    ctx.fillStyle = "#FFFFFF"; ctx.strokeStyle = "#CBD5E1"; ctx.lineWidth = 2;
    ctx.fillRect(mapX, mapY, mapW, mapH); ctx.strokeRect(mapX, mapY, mapW, mapH);

    const [[minLat, minLon], [maxLat, maxLon]] = sec.bounds;
    const cosLat = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
    const spanX = Math.max(0.0005, (maxLon - minLon) * cosLat);
    const spanY = Math.max(0.0005, maxLat - minLat);
    const pad = 42;
    const scale = Math.min((mapW - pad * 2) / spanX, (mapH - pad * 2) / spanY);
    const offX = mapX + (mapW - spanX * scale) / 2;
    const offY = mapY + (mapH - spanY * scale) / 2;
    const proj = ([lat, lon]) => [offX + (lon - minLon) * cosLat * scale, offY + (maxLat - lat) * scale];

    // Sector polygon
    ctx.beginPath();
    sec.poly.forEach((pt, idx) => { const [x, y] = proj(pt); if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.closePath();
    ctx.fillStyle = sec.accent + "18"; ctx.fill();
    ctx.strokeStyle = sec.accent; ctx.lineWidth = 3.5; ctx.setLineDash([10, 6]); ctx.stroke();
    ctx.setLineDash([]);

    // Streets
    sec.streets.forEach((st) => {
      st.lines.forEach((line) => {
        ctx.beginPath();
        line.forEach((pt, i) => { const [x, y] = proj(pt); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.strokeStyle = st.color; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
      });
      const [mx, my] = proj(getMidpointLL(st.lines));
      ctx.beginPath(); ctx.arc(mx, my, 12, 0, Math.PI * 2);
      ctx.fillStyle = st.color; ctx.fill(); ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "#FFFFFF"; ctx.textAlign = "center"; ctx.font = "bold 12px Segoe UI, Tahoma";
      ctx.fillText(String(st.idx), mx, my + 4.5);
    });

    // Hub
    if (sec.hub_ll) {
      const [hx, hy] = proj(sec.hub_ll);
      ctx.beginPath(); ctx.arc(hx, hy, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#059669"; ctx.fill(); ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 2.5; ctx.stroke();
    }

    // Right-side street directory
    const sx = W - sideW - 12, sy = headH + 20;
    ctx.fillStyle = "#FFFFFF"; ctx.strokeStyle = "#CBD5E1"; ctx.lineWidth = 1.5;
    ctx.fillRect(sx, sy, sideW - 12, mapH); ctx.strokeRect(sx, sy, sideW - 12, mapH);
    ctx.fillStyle = "#0F172A"; ctx.textAlign = "right"; ctx.font = "bold 16px Segoe UI, Tahoma";
    ctx.fillText("دليل شوارع القطاع (أسماء OSM + الوحدات)", sx + sideW - 28, sy + 28);

    const rowH = Math.min(34, Math.max(22, (mapH - 48) / Math.max(1, sec.streets.length)));
    sec.streets.forEach((st, i) => {
      const ry = sy + 46 + i * rowH;
      if (ry > sy + mapH - 12) return;
      const su = getStreetUnits(st);
      ctx.beginPath(); ctx.arc(sx + sideW - 36, ry + 8, 10, 0, Math.PI * 2);
      ctx.fillStyle = st.color; ctx.fill();
      ctx.fillStyle = "#FFFFFF"; ctx.textAlign = "center"; ctx.font = "bold 11px Segoe UI, Tahoma";
      ctx.fillText(String(st.idx), sx + sideW - 36, ry + 12);
      ctx.fillStyle = "#0F172A"; ctx.textAlign = "right"; ctx.font = "bold 12.5px Segoe UI, Tahoma";
      const lbl = st.note_badge ? `${st.name} (${st.note_badge})` : st.name;
      ctx.fillText(lbl.slice(0, 34), sx + sideW - 54, ry + 12);
      ctx.fillStyle = "#475569"; ctx.textAlign = "left"; ctx.font = "600 11px Segoe UI, Tahoma";
      ctx.fillText(`${st.length_m}م | ~${su.count}و`, sx + 12, ry + 12);
    });

    canvas.toBlob((pngBlob) => {
      downloadBlob(pngBlob, `${sec.short_title.replace(/\s+/g, "_")}.png`);
      showToast("تم حفظ بطاقة وخريطة القطاع PNG ✅");
    }, "image/png");
  }

  // --- Navigation & Selection ---
  function selectSector(sectorId, focusStreetId = null) {
    state.selectedSectorId = sectorId;
    state.selectedStreetId = focusStreetId;
    const sec = DATA.sectors.find((s) => s.id === sectorId);
    if (!sec) return;
    $("overviewPanel").classList.add("hidden");
    $("detailPanel").classList.remove("hidden");
    $("mapBanner").textContent = `${sec.title} (${(sec.total_length_m/1000).toFixed(2)} كم • ${sec.streets.length} شارع) — القطاع نشط فقط على OpenStreetMap`;
    renderSectorDetail();
    renderInteractiveMapLayers();
    map.fitBounds(sec.bounds, { padding: [36, 36], maxZoom: 18, animate: true });
    hideTooltip();
    if (focusStreetId) {
      const row = document.querySelector(`.street-item[data-street-id="${focusStreetId}"]`);
      if (row) row.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function selectStreet(streetId) {
    state.selectedStreetId = streetId;
    renderSectorDetail();
    renderInteractiveMapLayers();
    const row = document.querySelector(`.street-item[data-street-id="${streetId}"]`);
    if (row) row.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function showOverview() {
    state.selectedSectorId = null;
    state.selectedStreetId = null;
    $("detailPanel").classList.add("hidden");
    $("overviewPanel").classList.remove("hidden");
    $("mobileSectorBar").classList.add("hidden");
    $("mapBanner").textContent = "خريطة OpenStreetMap المباشرة — اضغط على أي قطاع لتنشيطه فقط وإظهار جميع شوارعه بدون تداخل";
    renderSectorsList();
    renderInteractiveMapLayers();
    map.fitBounds(DATA.bounds_ll, { padding: [20, 20], animate: true });
  }

  // --- Global Search ---
  function setupSearch() {
    const input = $("globalSearch"), drop = $("searchResults");
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      if (!q) { drop.classList.add("hidden"); return; }
      const matches = [];
      DATA.sectors.forEach((sec) => {
        const sVals = Object.values(getRecord("sector", sec.id)).join(" ").toLowerCase();
        if (sec.title.toLowerCase().includes(q) || sec.subtitle.toLowerCase().includes(q) || (sec.hub_street || "").toLowerCase().includes(q) || sVals.includes(q)) {
          matches.push({ sec, label: sec.title, sub: `${(sec.total_length_m/1000).toFixed(2)} كم • ${sec.streets.length} شارع • ${sec.equip_plan}` });
        }
        sec.streets.forEach((st) => {
          const stVals = Object.values(getRecord("street", st.id)).join(" ").toLowerCase();
          const combined = `${st.name} ${st.note_badge || ""}`.toLowerCase();
          if (combined.includes(q) || stVals.includes(q)) {
            const u = getStreetUnits(st);
            const badgePart = st.note_badge ? ` [${st.note_badge}]` : "";
            matches.push({ sec, st, label: `${st.name}${badgePart}`, sub: `${sec.short_title} • ${st.length_m} م • ~${u.count} وحدة` });
          }
        });
      });
      if (!matches.length) drop.innerHTML = `<div class="search-item"><span class="search-item-sub">لا توجد نتائج مطابقة لـ «${escapeHtml(q)}»</span></div>`;
      else {
        drop.innerHTML = "";
        matches.slice(0, 22).forEach((m) => {
          const div = document.createElement("div"); div.className = "search-item";
          div.innerHTML = `<div><div class="search-item-main">${escapeHtml(m.label)}</div><div class="search-item-sub">${escapeHtml(m.sub)}</div></div><span class="search-pill" style="background:${m.sec.accent}">${m.sec.short_title}</span>`;
          div.addEventListener("click", () => { drop.classList.add("hidden"); input.value = ""; selectSector(m.sec.id, m.st ? m.st.id : null); });
          drop.appendChild(div);
        });
      }
      drop.classList.remove("hidden");
    });
    document.addEventListener("click", (e) => { if (!e.target.closest(".search-wrap")) drop.classList.add("hidden"); });
  }

  function setAdminMode(active) {
    state.isAdmin = active;
    $("adminBar").classList.toggle("hidden", !active);
    $("btnAdminToggle").textContent = active ? "✅ الأدمن" : "🔐 دخول الأدمن";
    if (state.selectedSectorId) renderSectorDetail();
    else renderSectorsList();
    renderInteractiveMapLayers();
    setTimeout(() => map.invalidateSize(), 60);
  }

  function downloadBlob(blob, fn) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = fn; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv() {
    const allFields = (state.store.schema || []).flatMap((t) => t.fields.map((f) => ({ tab: t.title, ...f })));
    const header = ["القطاع", "الجهة من السكة", "خطة المعدات للقطاع", "نقطة التجميع المقترحة", "الشارع (الاسم الأصلي)", "تمييز / ملاحظة", "مصدر الاسم", "المعدة للشارع", "الطول (م)", "عدد الوحدات", "نوع التقدير", ...allFields.map((f) => f.label)];
    const rows = [header];
    DATA.sectors.forEach((sec) => {
      sec.streets.forEach((st) => {
        const u = getStreetUnits(st), stRec = getRecord("street", st.id);
        rows.push([
          sec.title, sec.rail_side_label, sec.equip_plan, sec.hub_street,
          st.name, st.note_badge || "", st.name_source || "OSM", st.equip || "",
          st.length_m, u.count, u.isActual ? "فعلي" : "تقديري",
          ...allFields.map((f) => stRec[f.id] || ""),
        ]);
      });
    });
    const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "قطاعات_بشتيل_المنطقية_1كم.csv");
    showToast("تم تصدير تقرير Excel CSV بالكامل ✅");
  }

  window.__bashtilApp = {
    invalidateAndRefit: () => {
      map.invalidateSize();
      if (state.selectedSectorId) {
        const sec = DATA.sectors.find((s) => s.id === state.selectedSectorId);
        if (sec) map.fitBounds(sec.bounds, { padding: [36, 36], maxZoom: 18, animate: false });
      } else {
        map.fitBounds(DATA.bounds_ll, { padding: [20, 20], animate: false });
      }
    },
    refit: () => window.__bashtilApp.invalidateAndRefit(),
  };

  async function init() {
    await loadStore();
    renderSectorsList();
    renderInteractiveMapLayers();
    map.fitBounds(DATA.bounds_ll, { padding: [20, 20], animate: false });
    setupSearch();

    $("btnBackOverview").addEventListener("click", showOverview);
    $("btnBackOverviewMap").addEventListener("click", showOverview);
    $("btnZoomIn").addEventListener("click", () => map.zoomIn());
    $("btnZoomOut").addEventListener("click", () => map.zoomOut());
    $("btnResetUrban").addEventListener("click", () => window.__bashtilApp.invalidateAndRefit());
    $("btnToggleNames").addEventListener("click", (e) => {
      state.showStreetNames = !state.showStreetNames;
      e.currentTarget.classList.toggle("active", state.showStreetNames);
      renderInteractiveMapLayers();
      showToast(state.showStreetNames ? "تم إظهار بطاقات أسماء الشوارع فوق الخريطة" : "تم الاكتفاء بالأرقام لترك أسماء OpenStreetMap ظاهرة");
    });

    document.querySelectorAll(".bm-btn").forEach((b) => {
      b.addEventListener("click", () => setBasemap(b.dataset.bm));
    });

    $("btnExportSectorPng").addEventListener("click", exportCurrentSectorPng);
    $("btnPrintSector").addEventListener("click", () => window.print());

    document.querySelectorAll(".rail-chip").forEach((ch) => ch.addEventListener("click", () => {
      document.querySelectorAll(".rail-chip").forEach((x) => x.classList.remove("active"));
      ch.classList.add("active"); state.railFilter = ch.dataset.rail;
      renderSectorsList(); renderInteractiveMapLayers();
    }));

    $("btnAdminToggle").addEventListener("click", () => { if (state.isAdmin) showToast("أنت بالفعل داخل وضع الأدمن"); else requireAdminThen(() => showToast("تم تسجيل دخول الأدمن بنجاح ✅")); });
    $("btnAdminLogout").addEventListener("click", () => { setAdminMode(false); showToast("تم تسجيل الخروج من وضع الأدمن"); });
    $("btnOpenSettings").addEventListener("click", () => requireAdminThen(openSettingsStudio, "أدخل الرقم السري لفتح صفحة الإعدادات:"));
    $("btnAdminSettings").addEventListener("click", openSettingsStudio);

    $("btnEditSectorBtn").addEventListener("click", () => {
      const sec = DATA.sectors.find((s) => s.id === state.selectedSectorId);
      if (sec) requireAdminThen(() => openEditModal("sector", sec.id, sec.title, `${(sec.total_length_m/1000).toFixed(2)} كم • ${sec.streets.length} شارع`), `أدخل الرقم السري لتعديل بيانات ${sec.title}:`);
    });

    $("btnCloseInfoCard").addEventListener("click", () => $("infoCardModal").classList.add("hidden"));
    $("infoCardModal").querySelector(".modal-backdrop").addEventListener("click", () => $("infoCardModal").classList.add("hidden"));
    $("btnIcEdit").addEventListener("click", () => {
      if (!activeInfoContext) return;
      const ctx = activeInfoContext; $("infoCardModal").classList.add("hidden");
      requireAdminThen(() => openEditModal(ctx.kind, ctx.id, ctx.title, ctx.sub), `أدخل الرقم السري لإدخال بيانات «${ctx.title}»:`);
    });

    $("btnCloseLogin").addEventListener("click", () => { $("loginModal").classList.add("hidden"); state.pendingAuthAction = null; });
    $("loginModal").querySelector(".modal-backdrop").addEventListener("click", () => { $("loginModal").classList.add("hidden"); state.pendingAuthAction = null; });
    $("loginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if ($("pinInput").value.trim() === (localStorage.getItem(PIN_KEY) || DEFAULT_PIN)) {
        $("loginModal").classList.add("hidden"); setAdminMode(true);
        const fn = state.pendingAuthAction; state.pendingAuthAction = null;
        if (fn) fn();
      } else $("loginError").classList.remove("hidden");
    });

    $("btnCloseEditData").addEventListener("click", () => $("editDataModal").classList.add("hidden"));
    $("btnCancelEditData").addEventListener("click", () => $("editDataModal").classList.add("hidden"));
    $("editDataModal").querySelector(".modal-backdrop").addEventListener("click", () => $("editDataModal").classList.add("hidden"));
    $("dynamicEditForm").addEventListener("submit", async (e) => {
      e.preventDefault(); if (!state.editTarget) return;
      const { kind, id } = state.editTarget, rec = {};
      $("edFieldsBody").querySelectorAll("[data-fid]").forEach((inp) => { const v = inp.value.trim(); if (v !== "") rec[inp.dataset.fid] = v; });
      if (kind === "street") state.store.streets[id] = rec; else state.store.sectors[id] = rec;
      await saveStore(); $("editDataModal").classList.add("hidden");
      if (state.selectedSectorId) renderSectorDetail();
      renderSectorsList(); renderInteractiveMapLayers();
      showToast("تم حفظ البيانات بنجاح ✅");
    });

    $("btnCloseSettings").addEventListener("click", () => $("settingsModal").classList.add("hidden"));
    $("settingsModal").querySelector(".modal-backdrop").addEventListener("click", () => $("settingsModal").classList.add("hidden"));
    $("btnAddTab").addEventListener("click", () => {
      state.draftSchema.push({ id: "tab_" + Date.now().toString(36), title: "تبويب جديد", public: true, fields: [{ id: "f_" + Date.now().toString(36), label: "حقل جديد", type: "text", scope: "both", public: true }] });
      renderSettingsTabs();
    });
    document.querySelectorAll(".preset-btn").forEach((b) => b.addEventListener("click", () => {
      const p = PRESETS[b.dataset.preset]; if (!p) return;
      $("setActivityName").value = p.activityName; state.draftSchema = JSON.parse(JSON.stringify(p.schema));
      renderSettingsTabs(); showToast(`تم تحميل قالب «${p.activityName}»`);
    }));
    $("btnSetChangePin").addEventListener("click", () => {
      const np = prompt("أدخل كلمة السر الجديدة:"); if (np && np.trim().length >= 3) { localStorage.setItem(PIN_KEY, np.trim()); showToast("تم تغيير كلمة السر ✅"); }
    });
    $("btnSaveSettings").addEventListener("click", async () => {
      state.store.activityName = $("setActivityName").value.trim() || "نشاط مخصص";
      const uf = parseFloat($("setUnitsFactor").value); if (!Number.isNaN(uf) && uf >= 0.2 && uf <= 5) state.store.unitsPerMeter = uf;
      state.store.schema = JSON.parse(JSON.stringify(state.draftSchema));
      await saveStore(); $("settingsModal").classList.add("hidden");
      $("kpiActivityText").textContent = state.store.activityName;
      if (state.selectedSectorId) renderSectorDetail();
      renderSectorsList(); renderInteractiveMapLayers();
      showToast("تم حفظ التبويبات والحقول ومعامل الوحدات ✅");
    });

    $("btnGithubPublish").addEventListener("click", publishToGitHub);
    $("btnExportCsv").addEventListener("click", exportCsv);
    $("btnExportJson").addEventListener("click", () => { downloadBlob(new Blob([JSON.stringify(state.store, null, 2)], { type: "application/json" }), "admin_data.json"); showToast("تم تنزيل admin_data.json"); });
    $("importJsonInput").addEventListener("change", (e) => {
      const file = e.target.files[0]; if (!file) return;
      const rd = new FileReader();
      rd.onload = async () => {
        try { mergeStore(JSON.parse(rd.result)); await saveStore(); if (state.selectedSectorId) renderSectorDetail(); renderSectorsList(); renderInteractiveMapLayers(); showToast("تم استيراد البيانات ✅"); }
        catch { showToast("ملف JSON غير صالح"); }
      };
      rd.readAsText(file, "utf-8"); e.target.value = "";
    });

    window.addEventListener("resize", () => map.invalidateSize());
  }

  init();
})();
