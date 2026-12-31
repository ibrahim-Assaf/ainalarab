(function () {
  const cfg = window.PORTAL_CONFIG || {};
  const isConfigured =
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("YOUR-PROJECT-REF") &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR-SUPABASE-ANON");

  let sb = null;
  if (isConfigured && window.supabase && typeof window.supabase.createClient === "function") {
    try {
      sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      window.portalSupabase = sb;
    } catch (e) {
      console.warn("Supabase init error:", e);
    }
  }

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const cleanPhone = (p) => String(p || "").replace(/[^\d+]/g, "");
  const waDigits = (p) => String(p || "").replace(/\D/g, "");

  const TYPE_LABELS = { circular: "تعميم", news: "خبر", article: "مقال" };
  const STATUS_META = {
    new: { label: "تم الاستلام", cls: "st-soon", step: 1 },
    in_review: { label: "قيد المراجعة", cls: "st-soon", step: 1 },
    in_progress: { label: "قيد المعالجة", cls: "st-open", step: 2 },
    resolved: { label: "تم الحل والإغلاق", cls: "st-open", step: 3 },
    rejected: { label: "معتذر عنه / مغلق", cls: "st-closed", step: 3 },
  };

  function getRootPrefix() {
    const scripts = document.querySelectorAll('script[src*="portal-supabase.js"]');
    if (scripts.length) {
      const src = scripts[scripts.length - 1].getAttribute("src") || "";
      return src.replace("portal-supabase.js", "");
    }
    return "";
  }
  const ROOT = getRootPrefix();

  const FALLBACK_MARKERS = [
    { name: "مديرية أمن عين العرب — العمليات", category: "أمن وطوارئ", lat: 36.8915, lng: 38.3530, color: "#054239", phone: "+963 987 983 447", description: "نقطة مؤقتة — يمكن تحديث موقعها من لوحة الإدارة" },
    { name: "مبنى إدارة منطقة عين العرب", category: "دائرة حكومية", lat: 36.8909, lng: 38.3545, color: "#054239", phone: "+963 987 983 447", description: "نقطة مؤقتة — يمكن تحديث موقعها من لوحة الإدارة" },
    { name: "مديرية الشؤون المدنية (النفوس)", category: "دائرة حكومية", lat: 36.8928, lng: 38.3512, color: "#054239", phone: "", description: "نقطة مؤقتة — يمكن تحديث موقعها من لوحة الإدارة" },
    { name: "بلدية عين العرب", category: "دائرة حكومية", lat: 36.8894, lng: 38.3562, color: "#054239", phone: "", description: "نقطة مؤقتة — يمكن تحديث موقعها من لوحة الإدارة" },
    { name: "مكتب بريد عين العرب", category: "خدمة عامة", lat: 36.8886, lng: 38.3520, color: "#b59b6b", phone: "", description: "نقطة مؤقتة — يمكن تحديث موقعها من لوحة الإدارة" },
    { name: "مشفى عين العرب الوطني", category: "مشفى أو مركز صحي", lat: 36.8942, lng: 38.3485, color: "#b42318", phone: "", description: "نقطة مؤقتة — يمكن تحديث موقعها من لوحة الإدارة" },
    { name: "المركز الصحي المركزي", category: "مشفى أو مركز صحي", lat: 36.8875, lng: 38.3580, color: "#b42318", phone: "", description: "نقطة مؤقتة — يمكن تحديث موقعها من لوحة الإدارة" },
    { name: "صيدلية مركزية (نقطة تجريبية)", category: "صيدلية", lat: 36.8902, lng: 38.3498, color: "#15803d", phone: "", description: "نقطة مؤقتة — يمكن تحديث موقعها من لوحة الإدارة" }
  ];

  // ----------------------------------------------------------
  // 1. Dynamic Site Settings (socials, director, plan links)
  // ----------------------------------------------------------
  async function loadSettings() {
    if (!sb) return;
    const { data, error } = await sb.from("site_settings").select("key,value");
    if (error || !data) return;
    const map = {};
    data.forEach((r) => (map[r.key] = r.value));

    const socialsBox = document.querySelector(".footer .socials");
    if (socialsBox) {
      let html = "";
      if (map.facebook_url) {
        html += `<a href="${esc(map.facebook_url)}" target="_blank" rel="noopener" aria-label="فيسبوك"><svg class="ico" aria-hidden="true"><use href="#i-facebook"/></svg></a>`;
      }
      if (map.telegram_url) {
        html += `<a href="${esc(map.telegram_url)}" target="_blank" rel="noopener" aria-label="تلغرام"><svg class="ico" aria-hidden="true"><use href="#i-telegram"/></svg></a>`;
      }
      if (map.whatsapp_url) {
        html += `<a href="${esc(map.whatsapp_url)}" target="_blank" rel="noopener" aria-label="واتساب"><svg class="ico" aria-hidden="true"><use href="#i-whatsapp"/></svg></a>`;
      }
      if (html) socialsBox.innerHTML = html;
    }

    if (map.director_name) {
      const el = document.querySelector("[data-director-name]");
      if (el) el.textContent = map.director_name;
    }
    if (map.director_role) {
      const el = document.querySelector("[data-director-role]");
      if (el) el.textContent = map.director_role;
    }
    if (map.director_photo) {
      const img = document.querySelector("[data-director-photo]");
      if (img) img.src = map.director_photo.startsWith("http") ? map.director_photo : ROOT + map.director_photo;
    }
    if (map.ops_phone) {
      document.querySelectorAll("[data-ops-wa]").forEach((a) => {
        const msg = a.dataset.waMsg || "مرحباً، أريد التواصل مع إدارة منطقة عين العرب.";
        a.href = `https://wa.me/${waDigits(map.ops_phone)}?text=${encodeURIComponent(msg)}`;
      });
    }
    if (map.plan_pdf_url) {
      document.querySelectorAll("[data-plan-pdf]").forEach((a) => {
        a.href = map.plan_pdf_url;
        a.hidden = false;
      });
    }
    if (map.plan_img_url) {
      const img = document.querySelector("[data-plan-img]");
      if (img) {
        img.src = map.plan_img_url;
        img.closest("section")?.removeAttribute("hidden");
      }
    }
  }

  // ----------------------------------------------------------
  // 2. Dynamic Emergency Contacts
  // ----------------------------------------------------------
  function renderSosCard(item) {
    const tel = cleanPhone(item.phone);
    const wa = waDigits(item.phone);
    return `<div class="sos">
      <span class="ic"><svg class="ico" aria-hidden="true"><use href="#i-phone"/></svg></span>
      <div class="txt">
        <strong>${esc(item.title)}</strong>
        <span class="num">${esc(item.phone)}</span>
      </div>
      <div class="sos-actions">
        <a class="btn btn-call" href="tel:${esc(tel)}"><svg class="ico ico-sm" aria-hidden="true"><use href="#i-phone"/></svg> اتصال</a>
        ${item.has_whatsapp !== false ? `<a class="btn btn-whatsapp" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener"><svg class="ico ico-sm" aria-hidden="true"><use href="#i-whatsapp"/></svg> واتساب</a>` : ""}
      </div>
    </div>`;
  }

  async function loadEmergency() {
    const grids = document.querySelectorAll("[data-sb-emergency]");
    if (!grids.length || !sb) return;
    const { data, error } = await sb
      .from("emergency_contacts")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });
    if (error || !data || !data.length) return;
    const html = data.map(renderSosCard).join("");
    grids.forEach((g) => (g.innerHTML = html));
  }

  // ----------------------------------------------------------
  // 3. Dynamic News & Circulars (home, news.html, notice, notif, post.html)
  // ----------------------------------------------------------
  function renderNewsCard(p, headingTag) {
    const tag = headingTag || "h3";
    const imgUrl = p.image_url ? (p.image_url.startsWith("http") ? p.image_url : ROOT + p.image_url) : "";
    const thumbHtml = imgUrl
      ? `<div class="thumb"><img class="pic-whole" src="${esc(imgUrl)}" alt="${esc(p.title)}" loading="lazy" decoding="async" style="object-fit:cover;width:100%;height:100%"></div>`
      : `<div class="thumb is-empty"><img class="thumb-emblem" src="${ROOT}brand/ainalarab-logo.png" alt="منطقة عين العرب" style="width:96px;border-radius:14px"></div>`;
    return `<a class="card" href="${ROOT}post.html?id=${encodeURIComponent(p.id)}">
      ${thumbHtml}
      <div class="body">
        <div class="date">
          <span class="tag">${esc(TYPE_LABELS[p.type] || "خبر")}</span>
          ${p.is_pinned ? '<span class="tag">مثبّت</span>' : ""}
          <time datetime="${esc(p.published_at || "")}"><bdi>${esc(p.published_at || "")}</bdi></time>
        </div>
        <${tag}>${esc(p.title)}</${tag}>
        <p>${esc(p.summary || (p.body || "").slice(0, 150))}</p>
        <span class="go">اقرأ المزيد <svg class="ico" aria-hidden="true"><use href="#i-arrow"/></svg></span>
      </div>
    </a>`;
  }

  async function loadNews() {
    if (!sb) return;
    const homeBox = document.querySelector("[data-sb-news-home]");
    const listBox = document.querySelector("[data-sb-news-list]");
    const notifList = document.querySelector("[data-sb-notif-list]");
    const noticeBar = document.querySelector("[data-sb-notice]");
    const postView = document.querySelector("[data-sb-post-view]");

    if (postView) {
      const id = new URLSearchParams(location.search).get("id");
      if (!id) {
        postView.innerHTML = `<p class="empty">لم يُحدَّد خبر لعرضه. <a href="news.html" style="text-decoration:underline">العودة للمركز الإعلامي</a></p>`;
        return;
      }
      const { data, error } = await sb.from("news_posts").select("*").eq("id", id).maybeSingle();
      if (error || !data) {
        postView.innerHTML = `<p class="empty">الخبر غير موجود أو تم حذفه. <a href="news.html" style="text-decoration:underline">العودة للمركز الإعلامي</a></p>`;
        return;
      }
      document.title = `${data.title} | منطقة عين العرب`;
      const h1 = document.querySelector("[data-post-title]");
      if (h1) h1.textContent = data.title;
      const meta = document.querySelector("[data-post-meta]");
      if (meta) meta.textContent = `${TYPE_LABELS[data.type] || "خبر"} · ${data.published_at || ""}`;
      const bodyParas = (data.body || data.summary || "")
        .split(/\n+/)
        .filter(Boolean)
        .map((line) => `<p>${esc(line)}</p>`)
        .join("");
      const cover = data.image_url
        ? `<div class="cover"><img class="pic-whole" src="${esc(data.image_url)}" alt="${esc(data.title)}" style="max-height:540px;object-fit:contain;margin:0 auto"></div>`
        : "";
      postView.innerHTML = `${cover}<div class="prose">${bodyParas}</div><p class="mt-7"><a class="btn btn-outline" href="news.html">العودة إلى المركز الإعلامي</a></p>`;
      return;
    }

    if (!homeBox && !listBox && !notifList && !noticeBar) return;
    const { data, error } = await sb
      .from("news_posts")
      .select("*")
      .order("is_pinned", { ascending: false })
      .order("published_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(30);
    if (error || !data) return;

    if (homeBox) {
      homeBox.innerHTML = data.length
        ? data.slice(0, 3).map((p) => renderNewsCard(p, "h3")).join("")
        : `<p class="empty">لا توجد تعميمات أو أخبار منشورة حالياً.</p>`;
    }

    if (listBox) {
      const renderFiltered = (typeFilter) => {
        const items = typeFilter ? data.filter((p) => p.type === typeFilter) : data;
        listBox.innerHTML = items.length
          ? items.map((p) => renderNewsCard(p, "h2")).join("")
          : `<p class="empty">لا توجد منشورات في هذا التصنيف حالياً.</p>`;
      };
      const params = new URLSearchParams(location.search);
      const initialType = params.get("type") || "";
      renderFiltered(initialType);
      document.querySelectorAll("[data-news-filter]").forEach((btn) => {
        if ((btn.dataset.newsFilter || "") === initialType) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          const t = btn.dataset.newsFilter || "";
          document.querySelectorAll("[data-news-filter]").forEach((b) => b.removeAttribute("aria-current"));
          btn.setAttribute("aria-current", "page");
          renderFiltered(t);
        });
      });
    }

    const pinned = data.find((p) => p.is_pinned && p.type === "circular") || data.find((p) => p.is_pinned);
    if (noticeBar && pinned) {
      const pEl = noticeBar.querySelector("p");
      const aEl = noticeBar.querySelector("a.notice-btn");
      if (pEl) pEl.textContent = `${pinned.title}: ${pinned.summary || ""}`;
      if (aEl) aEl.href = `${ROOT}post.html?id=${encodeURIComponent(pinned.id)}`;
      const dismissKey = `notice:sb-${pinned.id}`;
      try {
        if (!localStorage.getItem(dismissKey)) noticeBar.hidden = false;
      } catch {
        noticeBar.hidden = false;
      }
      noticeBar.querySelector("button")?.addEventListener("click", () => {
        noticeBar.remove();
        try { localStorage.setItem(dismissKey, "1"); } catch {}
      });
    }

    if (notifList && data.length) {
      notifList.innerHTML = data.slice(0, 4).map(
        (p) => `<a class="notif-item" href="${ROOT}post.html?id=${encodeURIComponent(p.id)}">
          <span class="notif-ic" aria-hidden="true"><svg class="ico ico-sm"><use href="#i-bell"/></svg></span>
          <span><b>${esc(p.title)}</b><small>${esc(TYPE_LABELS[p.type] || "خبر")} · ${esc(p.published_at || "")}</small></span>
        </a>`
      ).join("");
    }
  }

  // ----------------------------------------------------------
  // 4. Dynamic Pharmacies (home tile + pharmacies.html)
  // ----------------------------------------------------------
  async function loadPharmacies() {
    const homeTile = document.querySelector("[data-sb-pharmacy-home]");
    const todayList = document.querySelector("[data-sb-pharmacies-today]");
    const schedBody = document.querySelector("[data-sb-pharmacies-schedule]");
    if ((!homeTile && !todayList && !schedBody) || !sb) return;

    const { data, error } = await sb
      .from("pharmacies")
      .select("*")
      .order("is_on_duty_today", { ascending: false })
      .order("shift_date", { ascending: true })
      .order("id", { ascending: true });
    if (error || !data || !data.length) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    let todayItems = data.filter((p) => p.is_on_duty_today || p.shift_date === todayStr);
    if (!todayItems.length) todayItems = [data[0]];

    if (homeTile) {
      const first = todayItems[0];
      const others = todayItems.length > 1 ? `<br>و${todayItems.length - 1} غيرها مناوبة أيضاً` : "";
      const wa = waDigits(first.phone);
      const tel = cleanPhone(first.phone);
      homeTile.innerHTML = `
        <div class="row">
          <h2><svg class="ico" aria-hidden="true"><use href="#i-plus"/></svg> الصيدلية المناوبة اليوم</h2>
          <span class="status st-open">${esc(first.shift_hours || "مناوبة اليوم")}</span>
        </div>
        <span class="meta">
          <strong>${esc(first.name)}</strong>${first.address ? ` · ${esc(first.address)}` : ""}${others}
        </span>
        <div class="row-actions">
          <a class="btn btn-ghost btn-sm" href="${ROOT}pharmacies.html">كل المناوبات</a>
          ${tel ? `<a class="btn btn-call" href="tel:${esc(tel)}"><svg class="ico ico-sm"><use href="#i-phone"/></svg> اتصال</a>` : ""}
          ${wa ? `<a class="btn btn-outline btn-sm" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener"><svg class="ico ico-sm ico-wa"><use href="#i-whatsapp"/></svg> واتساب</a>` : ""}
        </div>`;
    }

    if (todayList) {
      todayList.innerHTML = todayItems.map((p) => {
        const tel = cleanPhone(p.phone);
        const wa = waDigits(p.phone);
        return `<div class="ph is-now">
          <div class="row">
            <strong>${esc(p.name)}</strong>
            <span class="status st-open">${esc(p.shift_hours || "مناوبة اليوم")}</span>
          </div>
          ${p.address ? `<span class="meta">${esc(p.address)}</span>` : ""}
          ${p.notes ? `<span class="meta">${esc(p.notes)}</span>` : ""}
          <div class="row-actions">
            ${tel ? `<a class="btn btn-call" href="tel:${esc(tel)}"><svg class="ico ico-sm"><use href="#i-phone"/></svg> اتصال</a>` : ""}
            ${wa ? `<a class="btn btn-outline btn-sm" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener"><svg class="ico ico-sm ico-wa"><use href="#i-whatsapp"/></svg> واتساب</a>` : ""}
          </div>
        </div>`;
      }).join("");
    }

    if (schedBody) {
      const grouped = {};
      data.forEach((p) => {
        const d = p.shift_date || todayStr;
        if (!grouped[d]) grouped[d] = [];
        grouped[d].push(p);
      });
      schedBody.innerHTML = Object.keys(grouped).sort().map((d) => {
        const itemsHtml = grouped[d].map((p, idx) => `
          <div class="${idx > 0 ? "mt-2" : ""}">
            <strong>${esc(p.name)}</strong>
            <span class="when">${esc(p.shift_hours || "")}${p.address ? ` — ${esc(p.address)}` : ""}</span>
          </div>`).join("");
        return `<tr class="${d === todayStr ? "is-today" : ""}">
          <th scope="row">${d === todayStr ? "اليوم" : "مناوبة"}<span class="when"><bdi>${esc(d)}</bdi></span></th>
          <td>${itemsHtml}</td>
        </tr>`;
      }).join("");
    }
  }

  // ----------------------------------------------------------
  // 5. Interactive Leaflet Map on Home Page
  // ----------------------------------------------------------
  async function initPortalMap() {
    const box = document.getElementById("ainalarab-map");
    if (!box || typeof window.L === "undefined") return;

    let markers = FALLBACK_MARKERS;
    if (sb) {
      const { data, error } = await sb
        .from("map_markers")
        .select("*")
        .eq("is_active", true)
        .order("id", { ascending: true });
      if (!error && data && data.length) markers = data;
    }

    box.innerHTML = "";
    const center = cfg.MAP_CENTER || [36.8909, 38.3535];
    const zoom = cfg.MAP_ZOOM || 14;
    const map = L.map(box, { scrollWheelZoom: false }).setView(center, zoom);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const legendMap = new Map();
    const bounds = [];

    markers.forEach((m) => {
      const lat = Number(m.lat);
      const lng = Number(m.lng);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return;
      const color = m.color || "#054239";
      if (m.category && !legendMap.has(m.category)) legendMap.set(m.category, color);

      const icon = L.divIcon({
        className: "aa-pin-wrap",
        html: `<div style="width:18px;height:18px;border-radius:50%;background:${esc(color)};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const tel = cleanPhone(m.phone);
      const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
      const popupHtml = `<div style="min-width:190px;text-align:right;direction:rtl">
        <div class="map-cat">${esc(m.category || "موقع")}</div>
        <strong style="font-size:15px;color:#002623;display:block;margin:2px 0 4px">${esc(m.name)}</strong>
        ${m.description ? `<p style="font-size:13px;color:#444;margin:4px 0">${esc(m.description)}</p>` : ""}
        <div class="map-actions">
          <a class="btn btn-primary btn-sm" href="${dirUrl}" target="_blank" rel="noopener">الاتجاهات</a>
          ${tel ? `<a class="btn btn-call btn-sm" href="tel:${esc(tel)}">اتصال</a>` : ""}
        </div>
      </div>`;

      L.marker([lat, lng], { icon }).addTo(map).bindPopup(popupHtml, { className: "map-popup" });
      bounds.push([lat, lng]);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }

    const legendEl = document.getElementById("ainalarab-map-legend");
    if (legendEl && legendMap.size) {
      legendEl.innerHTML = [...legendMap.entries()]
        .map(([cat, col]) => `<li><span style="background:${esc(col)}"></span>${esc(cat)}</li>`)
        .join("");
    }
  }

  // ----------------------------------------------------------
  // 6. Forms: Complaints & Proposals (Supabase Submit + Ref Code)
  // ----------------------------------------------------------
  function generateRef(prefix) {
    const year = new Date().getFullYear();
    const num = String(Math.floor(100000 + Math.random() * 900000));
    return `${prefix}-${year}-${num}`;
  }

  function showFormSuccess(form, refCode, typeLabel) {
    const box = document.createElement("div");
    box.className = "panel-box done-card";
    box.style.margin = "0 auto";
    box.innerHTML = `
      <div class="done-icon"><svg class="ico"><use href="#i-track"/></svg></div>
      <h2 style="text-align:center;font-size:22px;margin-bottom:8px">تم استلام ${esc(typeLabel)} بنجاح</h2>
      <p style="text-align:center" class="meta">احتفظ بالرقم المرجعي أدناه لمتابعة حالة طلبك في أي وقت من صفحة «تتبّع طلبك»:</p>
      <div style="text-align:center;margin:16px 0">
        <div class="reference">
          <strong dir="ltr">${esc(refCode)}</strong>
          <button type="button" class="btn btn-outline btn-sm" id="copy-ref-btn">نسخ</button>
        </div>
      </div>
      <div class="row-actions" style="justify-content:center">
        <a class="btn btn-primary" href="${ROOT}track.html?ref=${encodeURIComponent(refCode)}">تتبّع الطلب الآن</a>
        <a class="btn btn-ghost" href="${ROOT}index.html">العودة للرئيسية</a>
      </div>`;
    form.replaceWith(box);
    box.querySelector("#copy-ref-btn")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(refCode);
      box.querySelector("#copy-ref-btn").textContent = "تم النسخ ✓";
    });
  }

  function showFormError(form, msg) {
    form.querySelectorAll(".sb-form-err").forEach((e) => e.remove());
    const p = document.createElement("p");
    p.className = "form-alert sb-form-err";
    p.setAttribute("role", "alert");
    p.textContent = msg;
    form.prepend(p);
    p.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function setupComplaintForm() {
    const form = document.querySelector("form[data-sb-form='complaint']");
    if (!form) return;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      form.querySelectorAll(".sb-form-err").forEach((x) => x.remove());

      const desc = form.querySelector("[name='description']")?.value.trim() || "";
      const phone = form.querySelector("[name='phone']")?.value.trim() || "";
      const consent = form.querySelector("[name='consent']")?.checked;
      if (desc.length < 10) return showFormError(form, "يرجى كتابة وصف واضح للمشكلة (10 أحرف على الأقل).");
      if (!phone || phone.replace(/\D/g, "").length < 7) return showFormError(form, "يرجى إدخال رقم هاتف صحيح للتواصل ومتابعة الشكوى.");
      if (!consent) return showFormError(form, "يرجى الموافقة على شرط التواصل للمتابعة.");

      const deptSel = form.querySelector("[name='department_id']");
      const department = deptSel && deptSel.value ? deptSel.options[deptSel.selectedIndex].text : "غير محدد";
      const urgency = form.querySelector("[name='urgency']:checked")?.value || "normal";
      const address = form.querySelector("[name='address']")?.value.trim() || "";
      const latRaw = form.querySelector("[name='latitude']")?.value;
      const lngRaw = form.querySelector("[name='longitude']")?.value;
      const citizen_name = form.querySelector("[name='name']")?.value.trim() || "";
      const file = form.querySelector("input[type='file']")?.files?.[0];

      const refCode = generateRef("AA");
      const btn = form.querySelector("button[type='submit']");
      const origTxt = btn?.textContent || "أرسل الشكوى";

      if (!sb) {
        return showFormError(
          form,
          "لم يتم ربط الموقع بقاعدة بيانات Supabase بعد. يرجى إضافة SUPABASE_URL و SUPABASE_ANON_KEY داخل ملف supabase-config.js ثم إعادة المحاولة."
        );
      }

      if (btn) { btn.disabled = true; btn.textContent = "جارٍ إرسال الشكوى…"; }
      try {
        let imageUrl = "";
        if (file) {
          if (file.size > 8 * 1024 * 1024) throw new Error("حجم الصورة يتجاوز 8 ميغابايت.");
          const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
          const path = `complaints/${refCode}-${Date.now()}.${ext || "jpg"}`;
          const { error: upErr } = await sb.storage.from("portal-media").upload(path, file, { upsert: false });
          if (upErr) throw new Error("تعذّر رفع الصورة: " + upErr.message);
          const { data: pub } = sb.storage.from("portal-media").getPublicUrl(path);
          imageUrl = pub?.publicUrl || "";
        }

        const payload = {
          ref_code: refCode,
          description: desc,
          department,
          urgency,
          address,
          latitude: latRaw ? Number(latRaw) : null,
          longitude: lngRaw ? Number(lngRaw) : null,
          image_url: imageUrl,
          citizen_name,
          phone,
        };
        const { error: insErr } = await sb.from("complaints").insert(payload);
        if (insErr) throw new Error(insErr.message);

        try { localStorage.removeItem("draft:complaint"); } catch {}
        showFormSuccess(form, refCode, "شكواك");
      } catch (err) {
        showFormError(form, "تعذّر حفظ الشكوى: " + (err?.message || "تحقق من اتصال الإنترنت وإعدادات Supabase."));
        if (btn) { btn.disabled = false; btn.textContent = origTxt; }
      }
    });
  }

  function setupProposalForm() {
    const form = document.querySelector("form[data-sb-form='proposal']");
    if (!form) return;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      form.querySelectorAll(".sb-form-err").forEach((x) => x.remove());

      const pType = form.dataset.proposalType || "project";
      const title = form.querySelector("[name='title']")?.value.trim() || "";
      const desc = form.querySelector("[name='description']")?.value.trim() || "";
      const citizen_name = form.querySelector("[name='name']")?.value.trim() || "";
      const phone = form.querySelector("[name='phone']")?.value.trim() || "";
      const consent = form.querySelector("[name='consent']")?.checked;

      if (title.length < 4) return showFormError(form, "يرجى كتابة عنوان واضح للمقترح.");
      if (desc.length < 15) return showFormError(form, "يرجى كتابة تفاصيل كافية (15 حرفاً على الأقل).");
      if (!citizen_name) return showFormError(form, "يرجى إدخال الاسم الثلاثي.");
      if (!phone || phone.replace(/\D/g, "").length < 7) return showFormError(form, "يرجى إدخال رقم هاتف صحيح.");
      if (!consent) return showFormError(form, "يرجى الموافقة للمتابعة.");

      if (!sb) {
        return showFormError(
          form,
          "لم يتم ربط الموقع بقاعدة بيانات Supabase بعد. يرجى إضافة المفاتيح داخل ملف supabase-config.js."
        );
      }

      const refCode = generateRef(pType === "event" ? "EV" : "PR");
      const btn = form.querySelector("button[type='submit']");
      const origTxt = btn?.textContent || "أرسل المقترح";
      if (btn) { btn.disabled = true; btn.textContent = "جارٍ الإرسال…"; }

      try {
        const payload = {
          ref_code: refCode,
          proposal_type: pType,
          title,
          description: desc,
          proposed_date: form.querySelector("[name='proposed_date']")?.value || "",
          location: form.querySelector("[name='location']")?.value.trim() || "",
          district: form.querySelector("[name='district']")?.value.trim() || "",
          citizen_name,
          phone,
        };
        const { error: insErr } = await sb.from("proposals").insert(payload);
        if (insErr) throw new Error(insErr.message);

        try { localStorage.removeItem("draft:proposal-" + pType); } catch {}
        showFormSuccess(form, refCode, "مقترحك");
      } catch (err) {
        showFormError(form, "تعذّر إرسال المقترح: " + (err?.message || "تحقق من الإعدادات."));
        if (btn) { btn.disabled = false; btn.textContent = origTxt; }
      }
    });
  }

  // ----------------------------------------------------------
  // 7. Track Request Form (track.html)
  // ----------------------------------------------------------
  function setupTrackForm() {
    const form = document.querySelector("form[data-sb-form='track']");
    if (!form) return;

    const refInput = form.querySelector("[name='reference']");
    const tailInput = form.querySelector("[name='phone_tail']");
    const urlRef = new URLSearchParams(location.search).get("ref");
    if (urlRef && refInput) refInput.value = urlRef;

    let resultBox = document.getElementById("track-result-box");
    if (!resultBox) {
      resultBox = document.createElement("div");
      resultBox.id = "track-result-box";
      resultBox.style.marginTop = "18px";
      form.after(resultBox);
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const ref = (refInput?.value || "").trim().toUpperCase();
      const tail = (tailInput?.value || "").replace(/\D/g, "");
      if (!ref || tail.length < 2) {
        resultBox.innerHTML = `<p class="form-alert">أدخل الرقم المرجعي وآخر رقمين من رقم الهاتف.</p>`;
        return;
      }
      if (!sb) {
        resultBox.innerHTML = `<p class="form-alert">خدمة التتبّع تتطلب إكمال ربط Supabase في ملف supabase-config.js أولاً.</p>`;
        return;
      }

      const btn = form.querySelector("button[type='submit']");
      if (btn) { btn.disabled = true; btn.textContent = "جارٍ البحث…"; }
      resultBox.innerHTML = "";

      try {
        const { data, error } = await sb.rpc("track_request", { p_ref_code: ref, p_phone_tail: tail.slice(-2) });
        if (error) throw error;
        if (!data) {
          resultBox.innerHTML = `<div class="panel-box"><p class="form-alert">لم يُعثر على طلب مطابق لهذا الرقم المرجعي وآخر رقمين من الهاتف. تأكد من صحة البيانات.</p></div>`;
        } else {
          const st = STATUS_META[data.status] || STATUS_META.new;
          const kindAr = data.kind === "complaint" ? "شكوى" : "مقترح";
          const created = data.created_at ? new Date(data.created_at).toLocaleString("ar-SY") : "";
          resultBox.innerHTML = `<div class="panel-box track-result">
            <div class="row">
              <h2 dir="ltr">${esc(data.ref_code)}</h2>
              <span class="status ${st.cls}">${esc(st.label)}</span>
            </div>
            <ul class="progress-steps ${data.status === "rejected" ? "is-rejected" : ""}" style="--step:${st.step}">
              <li class="${st.step >= 1 ? (st.step === 1 ? "is-current" : "is-done") : ""}"><span class="dot"></span>تم الاستلام</li>
              <li class="${st.step >= 2 ? (st.step === 2 ? "is-current" : "is-done") : ""}"><span class="dot"></span>قيد المعالجة</li>
              <li class="${st.step >= 3 ? "is-current" : ""}"><span class="dot"></span>النتيجة / الرد</li>
            </ul>
            <dl class="facts">
              <div><dt>نوع الطلب</dt><dd>${kindAr}</dd></div>
              <div><dt>الجهة / العنوان</dt><dd>${esc(data.title || "—")}</dd></div>
              <div><dt>تاريخ التقديم</dt><dd>${esc(created)}</dd></div>
            </dl>
            <h3>تفاصيل الطلب</h3>
            <p class="meta">${esc(data.description || "")}</p>
            ${data.admin_reply ? `<h3>رد الإدارة الرسمية</h3><div class="office-notice" style="margin-top:8px"><p>${esc(data.admin_reply)}</p></div>` : `<p class="meta mt-4">لم يصدر رد نهائي بعد؛ يرجى المتابعة لاحقاً.</p>`}
          </div>`;
        }
      } catch (err) {
        resultBox.innerHTML = `<p class="form-alert">حدث خطأ أثناء الاستعلام: ${esc(err?.message || "")}</p>`;
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "اعرض الحالة"; }
      }
    });
  }

  // ----------------------------------------------------------
  // 8. Client-side Search (search.html)
  // ----------------------------------------------------------
  async function setupSearchPage() {
    const out = document.getElementById("sb-search-results");
    if (!out) return;
    const q = (new URLSearchParams(location.search).get("q") || "").trim();
    const input = document.querySelector("main input[name='q']");
    if (input && q) input.value = q;
    if (q.length < 2) return;

    const pages = [
      { title: "تقديم شكوى", desc: "أبلغ عن مشكلة في حيّك برقم مرجعي", url: "complaints/new.html" },
      { title: "تتبّع طلبك", desc: "تحقق من حالة شكواك أو مقترحك بالرقم المرجعي", url: "track.html" },
      { title: "أرقام الطوارئ", desc: "عمليات مديرية أمن عين العرب وأرقام الطوارئ المباشرة", url: "emergency.html" },
      { title: "الصيدليات المناوبة", desc: "الصيدليات المناوبة اليوم وجدول المناوبات", url: "pharmacies.html" },
      { title: "المركز الإعلامي", desc: "آخر الأخبار والتعميمات الرسمية لإدارة منطقة عين العرب", url: "news.html" },
      { title: "الدوائر الخدمية", desc: "السجل المدني وبلدية عين العرب ومكتب البريد", url: "offices.html" },
      { title: "المخطط التنظيمي", desc: "حاسبة البناء وضابطة البناء لمدينة عين العرب", url: "plan.html" },
      { title: "التقويم وأوقات الصلاة", desc: "أوقات الصلاة في عين العرب والتاريخ الهجري والميلادي", url: "calendar.html" },
      { title: "احجز موعداً مع مدير المنطقة", desc: "التواصل المباشر وحجز اللقاءات", url: "meetings.html" },
      { title: "اقترح مشروعاً", desc: "قدّم فكرة مشروع تخدم منطقة عين العرب", url: "proposals/project/new.html" },
      { title: "اقترح فعالية ثقافية", desc: "اقترح أمسية أو ندوة أو معرضاً", url: "proposals/event/new.html" },
    ];

    const norm = (s) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
    const nq = norm(q);
    let results = pages.filter((p) => norm(p.title + " " + p.desc).includes(nq));

    if (sb) {
      const { data: posts } = await sb.from("news_posts").select("id,title,summary").limit(40);
      if (posts) {
        posts
          .filter((p) => norm((p.title || "") + " " + (p.summary || "")).includes(nq))
          .forEach((p) => results.push({ title: p.title, desc: p.summary || "خبر / تعميم", url: `post.html?id=${p.id}` }));
      }
    }

    if (!results.length) {
      out.innerHTML = `<p class="empty">لا توجد نتائج مطابقة لـ «${esc(q)}». جرّب كلمات مثل: شكوى، صيدلية، طوارئ، بلدية.</p>`;
    } else {
      out.innerHTML = `<div class="services">${results
        .map(
          (r) => `<a class="svc" href="${esc(r.url)}">
            <h2>${esc(r.title)}</h2>
            <p>${esc(r.desc)}</p>
            <span class="go">افتح الصفحة <svg class="ico"><use href="#i-arrow"/></svg></span>
          </a>`
        )
        .join("")}</div>`;
    }
  }

  // ----------------------------------------------------------
  // 9. Building Area Calculator (plan.html standalone fix)
  // ----------------------------------------------------------
  function setupPlanCalc() {
    const form = document.querySelector("form[data-plan-calc]");
    const out = document.querySelector("[data-plan-calc-out]");
    if (!form || !out) return;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const sel = form.querySelector("select[name='type']");
      const areaIn = form.querySelector("input[name='area']");
      const opt = sel?.options[sel.selectedIndex];
      const area = parseFloat((areaIn?.value || "").replace(",", "."));
      if (!opt || !opt.value) {
        out.innerHTML = `<p class="form-alert">اختر صفة العقار أولاً.</p>`;
        return;
      }
      if (!area || area <= 0 || area > 100000) {
        out.innerHTML = `<p class="form-alert">اكتب مساحة العقار بالمتر المربع بشكل صحيح (مثل: 250).</p>`;
        return;
      }
      const floors = Number(opt.dataset.floors || 2);
      const cov = Number(opt.dataset.coverage || 50);
      const height = Number(opt.dataset.height || 8);
      const minLot = Number(opt.dataset.min || 0);
      const notes = opt.dataset.notes || "";
      const floorArea = (area * cov) / 100;
      const totalArea = floorArea * floors;
      out.innerHTML = `
        <dl class="calc-result">
          <div class="is-main"><dt>مجموع البناء المسموح</dt><dd>${totalArea.toFixed(1)} م²</dd></div>
          <div><dt>أقصى مساحة للطابق</dt><dd>${floorArea.toFixed(1)} م² (${cov}%)</dd></div>
          <div><dt>عدد الطوابق</dt><dd>${floors} طوابق</dd></div>
          <div><dt>الارتفاع الأقصى</dt><dd>${height} م</dd></div>
          <div><dt>مساحة العقار</dt><dd>${area} م²</dd></div>
        </dl>
        ${minLot && area < minLot ? `<p class="calc-warn mt-3">تنبيه: مساحة العقار أقل من الحد الأدنى المرجعي (${minLot} م²).</p>` : ""}
        ${notes ? `<p class="meta mt-3">${esc(notes)}</p>` : ""}`;
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    loadSettings();
    loadEmergency();
    loadNews();
    loadPharmacies();
    initPortalMap();
    setupComplaintForm();
    setupProposalForm();
    setupTrackForm();
    setupSearchPage();
    setupPlanCalc();
  });
})();
