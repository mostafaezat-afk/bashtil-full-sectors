(() => {
  const DATA = window.BASHTIL_MAP_DATA;
  const STORAGE_KEY = "bashtil_1km_data_v1";
  const PIN_KEY = "bashtil_corridors_pin_v1";
  const DEFAULT_PIN = "111222";
  const SVG_NS = "http://www.w3.org/2000/svg";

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
    showStreetNames: true,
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
    viewBox: { x: -880, y: -860, w: 1720, h: 1670 },
    isPanning: false,
    panStart: null,
    movedDuringDrag: false,
  };

  const $ = (id) => document.getElementById(id);
  const svg = $("mapSvg");
  const tooltip = $("mapTooltip");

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
        body: JSON.stringify({ message: "تحديث بيانات وإعدادات قطاعات بشتيل (2 كم)", content: b64, sha }),
      });
      if (pRes.ok) showToast("تم النشر على GitHub بنجاح! سيظهر التحديث للجميع خلال دقيقة ✅");
      else {
        const err = await pRes.json().catch(() => ({}));
        if (pRes.status === 401 || pRes.status === 403) localStorage.removeItem("bashtil_cor_gh_token");
        alert(`تعذر النشر (${pRes.status}): ${err.message || "تحقق من اسم المستودع والتوكن"}`);
      }
    } catch (e) { alert("خطأ في الاتصال بـ GitHub: " + e.message); }
  }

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

  let lastTapKey = null, lastTapTime = 0, singleTapTimer = null;
  function handleSmartTap(key, onSingle, onDouble) {
    const now = Date.now();
    if (lastTapKey === key && now - lastTapTime < 340) {
      clearTimeout(singleTapTimer); lastTapKey = null; lastTapTime = 0; onDouble();
    } else {
      lastTapKey = key; lastTapTime = now; clearTimeout(singleTapTimer);
      singleTapTimer = setTimeout(() => { lastTapKey = null; onSingle(); }, 280);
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

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
  }
  function ptsAttr(pts) { return pts.map((p) => `${p[0]},${p[1]}`).join(" "); }

  function pointAndAngle(pts, frac) {
    if (!pts || !pts.length) return { x: 0, y: 0, ang: 0, pxLen: 0 };
    if (pts.length === 1) return { x: pts[0][0], y: pts[0][1], ang: 0, pxLen: 0 };
    const dists = [0];
    for (let i = 1; i < pts.length; i++) dists.push(dists[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = dists[dists.length - 1];
    if (total === 0) return { x: pts[0][0], y: pts[0][1], ang: 0, pxLen: 0 };
    const target = total * frac;
    for (let i = 1; i < dists.length; i++) {
      if (dists[i] >= target) {
        const seg = dists[i] - dists[i - 1];
        const t = seg > 0 ? (target - dists[i - 1]) / seg : 0;
        const x = pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]);
        const y = pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1]);
        let ang = (Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) * 180) / Math.PI;
        if (ang > 90) ang -= 180; else if (ang <= -90) ang += 180;
        if (ang > 72) ang -= 180;
        return { x, y, ang, pxLen: total };
      }
    }
    return { x: pts[0][0], y: pts[0][1], ang: 0, pxLen: total };
  }

  function shortLabel(name) {
    let s = name.split("(")[0].trim();
    if (s.startsWith("شارع ")) s = "ش. " + s.slice(5);
    else if (s.startsWith("حارة ")) s = "ح. " + s.slice(5);
    return s.length > 22 ? s.slice(0, 21) + "…" : s;
  }

  function applyViewBox() {
    const vb = state.viewBox;
    svg.setAttribute("viewBox", `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`);
    updateDynamicLabelScale();
  }

  function fitBBox(bbox, padRatio = 0.12, animate = true) {
    const rect = svg.getBoundingClientRect();
    const aspect = rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 1.3;
    let [minX, minY, maxX, maxY] = bbox;
    const dx = Math.max(maxX - minX, 90), dy = Math.max(maxY - minY, 90);
    minX -= dx * padRatio; maxX += dx * padRatio;
    minY -= dy * padRatio; maxY += dy * padRatio;
    let w = maxX - minX, h = maxY - minY;
    if (w / h > aspect) { const th = w / aspect; minY -= (th - h) / 2; h = th; }
    else { const tw = h * aspect; minX -= (tw - w) / 2; w = tw; }
    const target = { x: minX, y: minY, w, h };
    if (!animate) { state.viewBox = target; applyViewBox(); return; }
    const start = { ...state.viewBox }, t0 = performance.now();
    function step(now) {
      const p = Math.min(1, (now - t0) / 340), ease = 1 - Math.pow(1 - p, 3);
      state.viewBox = { x: start.x + (target.x - start.x) * ease, y: start.y + (target.y - start.y) * ease, w: start.w + (target.w - start.w) * ease, h: start.h + (target.h - start.h) * ease };
      applyViewBox();
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function updateDynamicLabelScale() {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const worldPerPx = state.viewBox.w / rect.width;
    document.querySelectorAll("[data-fixed-scale]").forEach((g) => {
      g.setAttribute("transform", `translate(${g.getAttribute("data-cx")},${g.getAttribute("data-cy")}) rotate(${g.getAttribute("data-rot") || "0"}) scale(${worldPerPx.toFixed(4)})`);
    });
  }

  function renderBaseLayers() {
    DATA.waterways.forEach((pts) => el("polyline", { points: ptsAttr(pts), fill: "none", stroke: "#60A5FA", "stroke-width": 8, opacity: 0.6 }, $("layerWater")));
    DATA.bg_roads.forEach((r) => el("polyline", { points: ptsAttr(r.pts), fill: "none", stroke: "#94A3B8", "stroke-width": 8, "stroke-linecap": "round", opacity: 0.65 }, $("layerBgRoads")));
    DATA.railways.forEach((pts) => {
      el("polyline", { points: ptsAttr(pts), fill: "none", stroke: "#0F172A", "stroke-width": 7.5 }, $("layerRail"));
      el("polyline", { points: ptsAttr(pts), fill: "none", stroke: "#FFFFFF", "stroke-width": 3.5, "stroke-dasharray": "10 9" }, $("layerRail"));
    });
    if (DATA.abbas_line && DATA.abbas_line.length >= 2) {
      el("polyline", { points: ptsAttr(DATA.abbas_line), fill: "none", stroke: "#FFFFFF", "stroke-width": 11, "stroke-linecap": "round" }, $("layerAbbas"));
      el("polyline", { points: ptsAttr(DATA.abbas_line), fill: "none", stroke: "#DC2626", "stroke-width": 6.5, "stroke-linecap": "round" }, $("layerAbbas"));
    }
    DATA.labels.forEach((lb) => {
      const g = el("g", { "data-fixed-scale": "1", "data-cx": lb.xy[0], "data-cy": lb.xy[1], "data-rot": "0", "pointer-events": "none", class: "landmark-label" }, $("layerLabels"));
      const w = Math.max(128, lb.text.length * 6.8 + 24);
      el("rect", { x: -w/2, y: -12, width: w, height: 24, rx: 12, fill: lb.bg, stroke: "#FFFFFF", "stroke-width": 1.8, filter: "url(#pillShadow)" }, g);
      const t = el("text", { x: 0, y: 4, "text-anchor": "middle", "font-family": "Segoe UI, Tahoma", "font-size": 11, "font-weight": 800, fill: "#FFFFFF" }, g);
      t.textContent = lb.text;
    });
  }

  function renderInteractiveMapLayers() {
    const layerPolys = $("layerSectorPolys"), layerStreets = $("layerSectorStreets"), layerBorders = $("layerSectorBorders"), layerPills = $("layerStreetPills");
    layerPolys.innerHTML = ""; layerStreets.innerHTML = ""; layerBorders.innerHTML = ""; layerPills.innerHTML = "";

    const selSec = DATA.sectors.find((s) => s.id === state.selectedSectorId);
    document.querySelectorAll(".landmark-label").forEach((n) => { n.style.opacity = selSec ? "0.2" : "0.95"; });

    DATA.sectors.forEach((sec) => {
      const isSelected = selSec && selSec.id === sec.id;
      const inFilt = state.railFilter === "all" || sec.rail_side === state.railFilter;
      const dimmed = selSec ? !isSelected : !inFilt;

      const fillPoly = el("polygon", { points: ptsAttr(sec.poly), fill: sec.accent, "fill-opacity": isSelected ? 0.10 : (dimmed ? 0.02 : 0.16), stroke: "none", class: "sector-hull" }, layerPolys);
      el("polygon", {
        points: ptsAttr(sec.poly), fill: "none",
        stroke: isSelected ? sec.accent : "#1E293B",
        "stroke-width": isSelected ? 4.5 : (dimmed ? 0.8 : 2.2),
        "stroke-dasharray": isSelected ? "12 6" : "none",
        "stroke-linejoin": "miter", opacity: dimmed ? 0.35 : 0.92, "pointer-events": "none",
      }, layerBorders);

      fillPoly.addEventListener("click", (e) => {
        e.stopPropagation(); if (state.movedDuringDrag) return;
        handleSmartTap(
          "sec_" + sec.id,
          () => selectSector(sec.id),
          () => requireAdminThen(() => openEditModal("sector", sec.id, sec.title, `${(sec.total_length_m/1000).toFixed(2)} كم • ${sec.streets.length} شارع`), `أدخل الرقم السري لتعديل بيانات ${sec.title}:`)
        );
      });
      fillPoly.addEventListener("mousemove", (e) => {
        if (!isSelected) {
          const u = getSectorTotalUnits(sec), kv = buildPublicTooltipLines("sector", sec.id);
          showTooltip(e, `<strong>${escapeHtml(sec.title)}</strong><br/>📏 ${(sec.total_length_m/1000).toFixed(2)} كم • 🛣️ ${sec.streets.length} شارع وحارة<br/>🏢 ${u.hasActual ? "" : "~"}${u.count.toLocaleString("en")} وحدة${kv ? `<div class="tt-kv">${kv}</div>` : ""}`);
        }
      });
      fillPoly.addEventListener("mouseleave", hideTooltip);
    });

    DATA.sectors.forEach((sec) => {
      const isSelected = selSec && selSec.id === sec.id;
      const inFilt = state.railFilter === "all" || sec.rail_side === state.railFilter;
      const dimmed = selSec ? !isSelected : !inFilt;

      sec.streets.forEach((st) => {
        const isStSel = state.selectedStreetId === st.id;
        const col = isSelected ? st.color : sec.accent;
        const sw = isSelected ? (isStSel ? 8.2 : 4.6) : (dimmed ? 1.1 : 2.1);
        const op = dimmed ? 0.22 : 0.94;

        st.lines.forEach((line) => {
          if (isSelected) el("polyline", { points: ptsAttr(line), fill: "none", stroke: "#FFFFFF", "stroke-width": isStSel ? 12 : 7.8, "stroke-linecap": "round" }, layerStreets);
          const pl = el("polyline", { points: ptsAttr(line), fill: "none", stroke: col, "stroke-width": sw, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: op, class: isStSel ? "street-hit street-pulse" : "street-hit" }, layerStreets);

          pl.addEventListener("click", (e) => {
            e.stopPropagation(); if (state.movedDuringDrag) return;
            if (!isSelected) { selectSector(sec.id, st.id); return; }
            const u = getStreetUnits(st);
            handleSmartTap(
              "st_" + st.id,
              () => { selectStreet(st.id); openInfoCard("street", st.id, st.name, `${sec.title} • ${sec.rail_side_label}`, { length_m: st.length_m, units: u, split: st.split_range }); },
              () => { selectStreet(st.id); requireAdminThen(() => openEditModal("street", st.id, st.name, `${sec.title} • الطول ${st.length_m} م • ~${u.count} وحدة`), `أدخل الرقم السري لإدخال بيانات «${st.name}»:`); }
            );
          });
          pl.addEventListener("mousemove", (e) => {
            const u = getStreetUnits(st), kv = buildPublicTooltipLines("street", st.id);
            showTooltip(e, `<strong>${st.idx}. ${escapeHtml(st.name)}</strong><br/>${escapeHtml(sec.short_title)} • 📏 ${st.length_m} م • 🏢 ${u.isActual ? "" : "~"}${u.count} وحدة${kv ? `<div class="tt-kv">${kv}</div>` : `<div class="tt-kv" style="color:#94A3B8">ضغطة للتفاصيل • ضغطتين لإدخال البيانات</div>`}`);
          });
          pl.addEventListener("mouseleave", hideTooltip);
        });
      });
    });

    if (!selSec) {
      DATA.sectors.forEach((sec) => {
        if (state.railFilter !== "all" && sec.rail_side !== state.railFilter) return;
        const g = el("g", { "data-fixed-scale": "1", "data-cx": sec.center[0], "data-cy": sec.center[1], "data-rot": "0", class: "sector-badge-g" }, layerPills);
        const w = sec.num >= 100 ? 36 : 32;
        el("rect", { x: -w/2, y: -9.5, width: w, height: 19, rx: 9.5, fill: sec.accent, stroke: "#FFFFFF", "stroke-width": 1.6, filter: "url(#pillShadow)" }, g);
        const t = el("text", { x: 0, y: 3.3, "text-anchor": "middle", "font-family": "Segoe UI, Tahoma", "font-size": 9.8, "font-weight": 900, fill: "#FFFFFF" }, g);
        t.textContent = "ق" + sec.num;
        g.addEventListener("click", (e) => { e.stopPropagation(); selectSector(sec.id); });
        g.addEventListener("mousemove", (e) => {
          const u = getSectorTotalUnits(sec), kv = buildPublicTooltipLines("sector", sec.id);
          showTooltip(e, `<strong>${escapeHtml(sec.title)}</strong><br/>📏 ${(sec.total_length_m/1000).toFixed(2)} كم • 🛣️ ${sec.streets.length} شارع • 🏢 ~${u.count.toLocaleString("en")} وحدة${kv ? `<div class="tt-kv">${kv}</div>` : ""}`);
        });
        g.addEventListener("mouseleave", hideTooltip);
      });
    } else {
      const stagger = [0.50, 0.34, 0.66, 0.42, 0.58, 0.28, 0.72, 0.46, 0.54], placed = [];
      selSec.streets.forEach((st, i) => {
        const mainLine = st.lines.reduce((a, b) => (b.length > a.length ? b : a), st.lines[0]);
        const fracs = [stagger[i % stagger.length], 0.5, 0.32, 0.68, 0.24, 0.76];
        let best = pointAndAngle(mainLine, fracs[0]), bestD = -1;
        for (const f of fracs) {
          const cand = pointAndAngle(mainLine, f);
          if (!placed.length) { best = cand; break; }
          const md = Math.min(...placed.map((p) => Math.hypot(cand.x - p.x, cand.y - p.y)));
          if (md > bestD) { bestD = md; best = cand; }
          if (md > 38) { best = cand; break; }
        }
        placed.push(best);
        const isStSel = state.selectedStreetId === st.id, rot = best.pxLen < 42 ? 0 : best.ang;
        const g = el("g", { "data-fixed-scale": "1", "data-cx": best.x.toFixed(1), "data-cy": best.y.toFixed(1), "data-rot": state.showStreetNames ? rot.toFixed(1) : "0", class: "sector-badge-g" }, layerPills);
        const hasData = Object.values(getRecord("street", st.id)).some((v) => v && String(v).trim());
        const u = getStreetUnits(st);

        if (state.showStreetNames) {
          const lbl = shortLabel(st.name);
          const pw = Math.max(74, Math.min(176, Math.round(lbl.length * 6.6 + 36))), ph = 22, hw = pw / 2, hh = ph / 2, ncx = hw - 11, txtCx = (-hw + 5 + (ncx - 10)) / 2;
          el("rect", { x: -hw, y: -hh, width: pw, height: ph, rx: 11, fill: isStSel ? st.color : "#FFFFFF", "fill-opacity": 0.96, stroke: isStSel ? "#0F172A" : st.color, "stroke-width": isStSel ? 2.5 : 1.9, filter: "url(#pillShadow)" }, g);
          el("circle", { cx: ncx, cy: 0, r: 8.8, fill: isStSel ? "#FFFFFF" : st.color }, g);
          const tn = el("text", { x: ncx, y: 3.4, "text-anchor": "middle", "font-family": "Segoe UI, Tahoma", "font-size": 10.2, "font-weight": 900, fill: isStSel ? st.color : "#FFFFFF" }, g);
          tn.textContent = st.idx;
          const ts = el("text", { x: txtCx.toFixed(1), y: 3.4, "text-anchor": "middle", "font-family": "Segoe UI, Tahoma", "font-size": 9.8, "font-weight": 800, fill: isStSel ? "#FFFFFF" : "#0F172A" }, g);
          ts.textContent = hasData ? "● " + lbl : lbl;
        } else {
          el("circle", { cx: 0, cy: 0, r: isStSel ? 14 : 11.5, fill: st.color, stroke: "#FFFFFF", "stroke-width": 2, filter: "url(#pillShadow)" }, g);
          const tn = el("text", { x: 0, y: 3.8, "text-anchor": "middle", "font-family": "Segoe UI, Tahoma", "font-size": 11, "font-weight": 900, fill: "#FFFFFF" }, g);
          tn.textContent = st.idx;
        }

        g.addEventListener("click", (e) => {
          e.stopPropagation();
          handleSmartTap(
            "st_" + st.id,
            () => { selectStreet(st.id); openInfoCard("street", st.id, st.name, `${selSec.title} • ${selSec.rail_side_label}`, { length_m: st.length_m, units: u, split: st.split_range }); },
            () => { selectStreet(st.id); requireAdminThen(() => openEditModal("street", st.id, st.name, `${selSec.title} • الطول ${st.length_m} م • ~${u.count} وحدة`), `أدخل الرقم السري لإدخال بيانات «${st.name}»:`); }
          );
        });
        g.addEventListener("mousemove", (e) => {
          const kv = buildPublicTooltipLines("street", st.id);
          showTooltip(e, `<strong>${st.idx}. ${escapeHtml(st.name)}</strong><br/>📏 ${st.length_m} م • 🏢 ${u.isActual ? "" : "~"}${u.count} وحدة${kv ? `<div class="tt-kv">${kv}</div>` : ""}`);
        });
        g.addEventListener("mouseleave", hideTooltip);
      });
    }
    updateDynamicLabelScale();
  }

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
    $("detailSubtitle").textContent = sec.subtitle;
    $("detailRailSide").textContent = `${sec.rail_side_label} • حدود متلاصقة بدون تداخل`;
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
      const chips = [`<span class="st-chip units">🏢 ${u.isActual ? "فعلي: " : "تقديري: "}${u.count} وحدة</span>`];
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
          <div class="st-name">${escapeHtml(st.name)}</div>
          <div class="st-sub">📏 الطول داخل القطاع: ${st.length_m} م</div>
          <div class="st-chips">${chips.slice(0, 4).join("")}</div>
        </div>`;
      item.addEventListener("click", () => {
        handleSmartTap(
          "row_" + st.id,
          () => { selectStreet(st.id); openInfoCard("street", st.id, st.name, `${sec.title} • ${sec.rail_side_label}`, { length_m: st.length_m, units: u, split: st.split_range }); },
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

  let activeInfoContext = null;
  function openInfoCard(kind, id, title, sub, metrics = null) {
    activeInfoContext = { kind, id, title, sub };
    $("icBadge").textContent = kind === "street" ? "🛣️ بطاقة معلومات الشارع" : "📌 بطاقة معلومات القطاع";
    $("icTitle").textContent = title;
    $("icSub").textContent = sub;

    const mBox = $("icMetrics");
    if (metrics) {
      mBox.innerHTML = `
        <div class="ic-metric"><b>${metrics.length_m} متر</b><span>الطول داخل القطاع</span></div>
        <div class="ic-metric"><b>${metrics.units.isActual ? "" : "~"}${metrics.units.count} وحدة</b><span>${metrics.units.isActual ? "عدد الوحدات الفعلي" : "عدد الوحدات (تقديري)"}</span></div>
        ${metrics.split ? `<div class="ic-metric"><b>${escapeHtml(metrics.split)}</b><span>نطاق التقسيم على الحدود</span></div>` : ""}`;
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

  function exportCurrentSectorPng() {
    const sec = DATA.sectors.find((s) => s.id === state.selectedSectorId);
    if (!sec) return;
    const u = getSectorTotalUnits(sec);
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const rect = svg.getBoundingClientRect();
    const w = Math.max(1200, Math.round(rect.width * 1.6)), h = Math.max(820, Math.round(rect.height * 1.6));
    clone.setAttribute("width", w); clone.setAttribute("height", h);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h + 68;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#0F172A"; ctx.fillRect(0, 0, canvas.width, 68);
      ctx.fillStyle = "#FFFFFF"; ctx.font = "bold 23px Segoe UI, Tahoma"; ctx.textAlign = "right";
      ctx.fillText(`${sec.title} | ${(sec.total_length_m/1000).toFixed(2)} كم | ${sec.streets.length} شارع وحارة | ~${u.count.toLocaleString("en")} وحدة`, canvas.width - 24, 42);
      ctx.fillStyle = "#F6F4EE"; ctx.fillRect(0, 68, w, h);
      ctx.drawImage(img, 0, 68, w, h); URL.revokeObjectURL(url);
      canvas.toBlob((pngBlob) => { downloadBlob(pngBlob, `${sec.short_title.replace(/\s+/g, "_")}.png`); showToast("تم حفظ صورة القطاع PNG ✅"); }, "image/png");
    };
    img.src = url;
  }

  function selectSector(sectorId, focusStreetId = null) {
    state.selectedSectorId = sectorId; state.selectedStreetId = focusStreetId;
    const sec = DATA.sectors.find((s) => s.id === sectorId); if (!sec) return;
    $("overviewPanel").classList.add("hidden"); $("detailPanel").classList.remove("hidden");
    $("mapBanner").textContent = `${sec.title} (${(sec.total_length_m/1000).toFixed(2)} كم • ${sec.streets.length} شارع) — ضغطة للتفاصيل وضغطتين لإدخال البيانات`;
    renderSectorDetail(); renderInteractiveMapLayers(); fitBBox(sec.bbox, 0.14, true); hideTooltip();
    if (focusStreetId) { const row = document.querySelector(`.street-item[data-street-id="${focusStreetId}"]`); if (row) row.scrollIntoView({ behavior: "smooth", block: "center" }); }
  }

  function selectStreet(streetId) {
    state.selectedStreetId = streetId; renderSectorDetail(); renderInteractiveMapLayers();
    const row = document.querySelector(`.street-item[data-street-id="${streetId}"]`); if (row) row.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function showOverview() {
    state.selectedSectorId = null; state.selectedStreetId = null;
    $("detailPanel").classList.add("hidden"); $("overviewPanel").classList.remove("hidden"); $("mobileSectorBar").classList.add("hidden");
    $("mapBanner").textContent = "119 قطاعاً متلاصقاً بطول ~1 كم لكل قطاع بدون تداخل أو تكرار — اضغط على أي قطاع للتكبير وعرض جميع شوارعه ووحداته";
    renderSectorsList(); renderInteractiveMapLayers(); fitBBox(DATA.urban_bbox, 0.05, true);
  }

  function showTooltip(e, htmlStr) {
    const r = svg.getBoundingClientRect(); tooltip.innerHTML = htmlStr; tooltip.classList.remove("hidden");
    tooltip.style.left = Math.min(e.clientX - r.left + 14, r.width - 295) + "px";
    tooltip.style.top = Math.min(e.clientY - r.top + 14, r.height - 110) + "px";
  }
  function hideTooltip() { tooltip.classList.add("hidden"); }

  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height, f = e.deltaY > 0 ? 1.18 : 1 / 1.18;
    const nw = Math.max(80, Math.min(4800, state.viewBox.w * f)), nh = (nw / state.viewBox.w) * state.viewBox.h;
    state.viewBox.x += (state.viewBox.w - nw) * mx; state.viewBox.y += (state.viewBox.h - nh) * my; state.viewBox.w = nw; state.viewBox.h = nh;
    applyViewBox();
  }, { passive: false });

  svg.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    state.isPanning = true; state.movedDuringDrag = false;
    state.panStart = { cx: e.clientX, cy: e.clientY, vx: state.viewBox.x, vy: state.viewBox.y };
  });
  window.addEventListener("pointermove", (e) => {
    if (!state.isPanning || !state.panStart) return;
    if (Math.hypot(e.clientX - state.panStart.cx, e.clientY - state.panStart.cy) > 5) state.movedDuringDrag = true;
    const r = svg.getBoundingClientRect();
    state.viewBox.x = state.panStart.vx - (e.clientX - state.panStart.cx) * (state.viewBox.w / r.width);
    state.viewBox.y = state.panStart.vy - (e.clientY - state.panStart.cy) * (state.viewBox.h / r.height);
    applyViewBox();
  });
  window.addEventListener("pointerup", () => { state.isPanning = false; });

  function zoomBy(factor) {
    const cx = state.viewBox.x + state.viewBox.w / 2, cy = state.viewBox.y + state.viewBox.h / 2;
    state.viewBox.w = Math.max(80, Math.min(4800, state.viewBox.w * factor));
    state.viewBox.h = Math.max(80, Math.min(4800, state.viewBox.h * factor));
    state.viewBox.x = cx - state.viewBox.w / 2; state.viewBox.y = cy - state.viewBox.h / 2;
    applyViewBox();
  }

  function setupSearch() {
    const input = $("globalSearch"), drop = $("searchResults");
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      if (!q) { drop.classList.add("hidden"); return; }
      const matches = [];
      DATA.sectors.forEach((sec) => {
        const sVals = Object.values(getRecord("sector", sec.id)).join(" ").toLowerCase();
        if (sec.title.toLowerCase().includes(q) || sec.subtitle.toLowerCase().includes(q) || sVals.includes(q)) {
          matches.push({ sec, label: sec.title, sub: `${(sec.total_length_m/1000).toFixed(2)} كم • ${sec.streets.length} شارع` });
        }
        sec.streets.forEach((st) => {
          const stVals = Object.values(getRecord("street", st.id)).join(" ").toLowerCase();
          if (st.name.toLowerCase().includes(q) || stVals.includes(q)) {
            const u = getStreetUnits(st);
            matches.push({ sec, st, label: st.name, sub: `${sec.short_title} • ${st.length_m} م • ~${u.count} وحدة` });
          }
        });
      });
      if (!matches.length) drop.innerHTML = `<div class="search-item"><span class="search-item-sub">لا توجد نتائج مطابقة لـ «${escapeHtml(q)}»</span></div>`;
      else {
        drop.innerHTML = "";
        matches.slice(0, 20).forEach((m) => {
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
  }

  function downloadBlob(blob, fn) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = fn; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv() {
    const allFields = (state.store.schema || []).flatMap((t) => t.fields.map((f) => ({ tab: t.title, ...f })));
    const header = ["القطاع", "الجهة من السكة", "الشارع", "مقسم؟", "نطاق العقارات", "الطول (م)", "عدد الوحدات", "نوع التقدير", ...allFields.map((f) => f.label)];
    const rows = [header];
    DATA.sectors.forEach((sec) => {
      sec.streets.forEach((st) => {
        const u = getStreetUnits(st), stRec = getRecord("street", st.id);
        rows.push([sec.title, sec.rail_side_label, st.name, st.is_split ? "نعم" : "لا", st.split_range || "", st.length_m, u.count, u.isActual ? "فعلي" : "تقديري", ...allFields.map((f) => stRec[f.id] || "")]);
      });
    });
    const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "قطاعات_بشتيل_1كم_والوحدات.csv");
    showToast("تم تصدير تقرير Excel CSV بالكامل ✅");
  }

  window.__bashtilApp = {
    refit: () => {
      if (state.selectedSectorId) { const sec = DATA.sectors.find((s) => s.id === state.selectedSectorId); if (sec) fitBBox(sec.bbox, 0.14, false); }
      else fitBBox(DATA.urban_bbox, 0.05, false);
    },
  };

  async function init() {
    await loadStore();
    renderBaseLayers();
    renderSectorsList();
    renderInteractiveMapLayers();
    fitBBox(DATA.urban_bbox, 0.05, false);
    setupSearch();

    $("btnBackOverview").addEventListener("click", showOverview);
    $("btnZoomIn").addEventListener("click", () => zoomBy(1 / 1.35));
    $("btnZoomOut").addEventListener("click", () => zoomBy(1.35));
    $("btnResetUrban").addEventListener("click", () => window.__bashtilApp.refit());
    $("btnToggleNames").addEventListener("click", (e) => { state.showStreetNames = !state.showStreetNames; e.currentTarget.classList.toggle("active", state.showStreetNames); renderInteractiveMapLayers(); });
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

    window.addEventListener("resize", updateDynamicLabelScale);
  }

  init();
})();
