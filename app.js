(function () {
  "use strict";

  const STORAGE_KEY = "ontario-places:v1";
  const ONTARIO_CENTER = [44.5, -79.5];
  const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // --- State ---
  let places = load();
  let editingId = null;
  let searchTerm = "";

  // --- Elements ---
  const els = {
    form: document.getElementById("placeForm"),
    name: document.getElementById("name"),
    address: document.getElementById("address"),
    category: document.getElementById("category"),
    price: document.getElementById("price"),
    openTime: document.getElementById("openTime"),
    closeTime: document.getElementById("closeTime"),
    daysPicker: document.getElementById("daysPicker"),
    submitBtn: document.getElementById("submitBtn"),
    resetBtn: document.getElementById("resetBtn"),
    formStatus: document.getElementById("formStatus"),
    placesList: document.getElementById("placesList"),
    suggestList: document.getElementById("suggestList"),
    search: document.getElementById("search"),
    clearAllBtn: document.getElementById("clearAllBtn"),
    headerStats: document.getElementById("headerStats"),
  };

  // --- Map ---
  let map, markerLayer;

  function initMap() {
    map = L.map("map", { scrollWheelZoom: true }).setView(ONTARIO_CENTER, 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    markerLayer = L.layerGroup().addTo(map);
  }

  // --- Persistence ---
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(places));
    } catch (e) {
      /* storage may be unavailable; ignore */
    }
  }

  // --- Helpers ---
  function uid() {
    return "p_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function getSelectedDays() {
    return Array.from(els.daysPicker.querySelectorAll("input:checked")).map((i) =>
      Number(i.value)
    );
  }

  function fmtTime(t) {
    if (!t) return "";
    const [h, m] = t.split(":").map(Number);
    const ampm = h >= 12 ? "PM" : "AM";
    const hr = h % 12 === 0 ? 12 : h % 12;
    return `${hr}:${String(m).padStart(2, "0")} ${ampm}`;
  }

  function daysSummary(days) {
    if (!days || days.length === 0) return "";
    if (days.length === 7) return "Every day";
    const weekdays = [1, 2, 3, 4, 5];
    if (days.length === 5 && weekdays.every((d) => days.includes(d))) return "Weekdays";
    if (days.length === 2 && days.includes(0) && days.includes(6)) return "Weekends";
    return days
      .slice()
      .sort((a, b) => a - b)
      .map((d) => DAY_LABELS[d])
      .join(", ");
  }

  // Returns { status: 'open'|'closed'|'unknown', label }
  function openState(p) {
    if (!p.openTime || !p.closeTime || !p.days || p.days.length === 0) {
      return { status: "unknown", label: "Hours n/a" };
    }
    const now = new Date();
    const today = now.getDay();
    const yesterday = (today + 6) % 7;
    const minutesNow = now.getHours() * 60 + now.getMinutes();
    const [oh, om] = p.openTime.split(":").map(Number);
    const [ch, cm] = p.closeTime.split(":").map(Number);
    const open = oh * 60 + om;
    let close = ch * 60 + cm;

    const overnight = close <= open; // e.g. 20:00 -> 02:00
    let isOpen = false;

    if (!overnight) {
      if (p.days.includes(today) && minutesNow >= open && minutesNow < close) isOpen = true;
    } else {
      // open today spilling into tomorrow
      if (p.days.includes(today) && minutesNow >= open) isOpen = true;
      // opened yesterday, still running past midnight
      if (p.days.includes(yesterday) && minutesNow < close) isOpen = true;
    }
    return isOpen
      ? { status: "open", label: "Open now" }
      : { status: "closed", label: "Closed now" };
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  // --- Geocoding (OpenStreetMap Nominatim) ---
  async function geocode(query) {
    const q = encodeURIComponent(query + ", Ontario, Canada");
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${q}`;
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) return null;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  // --- Days picker UI ---
  function buildDaysPicker() {
    els.daysPicker.innerHTML = DAY_LABELS.map(
      (label, i) => `
      <label class="day-toggle">
        <input type="checkbox" value="${i}" checked />
        <span>${label}</span>
      </label>`
    ).join("");
  }

  // --- Rendering ---
  function render() {
    renderList();
    renderSuggestions();
    renderStats();
    renderMarkers();
  }

  function renderStats() {
    const total = places.length;
    const openCount = places.filter((p) => openState(p).status === "open").length;
    const mapped = places.filter((p) => p.lat != null && p.lng != null).length;
    els.headerStats.innerHTML = `
      <span class="stat-pill"><b>${total}</b> saved</span>
      <span class="stat-pill"><b>${openCount}</b> open now</span>
      <span class="stat-pill"><b>${mapped}</b> on map</span>
    `;
  }

  function renderList() {
    const term = searchTerm.trim().toLowerCase();
    const filtered = term
      ? places.filter(
          (p) =>
            p.name.toLowerCase().includes(term) ||
            (p.address || "").toLowerCase().includes(term) ||
            (p.category || "").toLowerCase().includes(term)
        )
      : places;

    if (places.length === 0) {
      els.placesList.innerHTML =
        '<div class="empty">No places yet. Add one above, or tap a suggestion below to get started.</div>';
      return;
    }
    if (filtered.length === 0) {
      els.placesList.innerHTML = '<div class="empty">No places match your search.</div>';
      return;
    }

    els.placesList.innerHTML = filtered
      .map((p) => {
        const st = openState(p);
        const hours =
          p.openTime && p.closeTime
            ? `${fmtTime(p.openTime)} – ${fmtTime(p.closeTime)}`
            : "Hours not set";
        const dsum = daysSummary(p.days);
        return `
        <article class="place-card" data-id="${p.id}">
          <div class="pc-main">
            <h3>${escapeHtml(p.name)} <span class="cat-tag">${escapeHtml(p.category || "Other")}</span></h3>
            <div class="pc-meta">
              <span class="price">${escapeHtml(p.price || "Price n/a")}</span>
              <span>🕒 ${escapeHtml(hours)}${dsum ? " · " + escapeHtml(dsum) : ""}</span>
            </div>
            ${p.address ? `<div class="pc-addr">📍 ${escapeHtml(p.address)}${p.lat == null ? " · (not located on map)" : ""}</div>` : ""}
          </div>
          <span class="badge ${st.status}">${st.label}</span>
          <div class="pc-actions">
            ${p.lat != null ? `<button class="link-btn" data-act="focus">Show on map</button>` : ""}
            <button class="link-btn" data-act="edit">Edit</button>
            <button class="link-btn danger" data-act="delete">Delete</button>
          </div>
        </article>`;
      })
      .join("");
  }

  function renderSuggestions() {
    const savedNames = new Set(places.map((p) => p.name.toLowerCase()));
    els.suggestList.innerHTML = (window.ONTARIO_SUGGESTIONS || [])
      .map((s, i) => {
        const added = savedNames.has(s.name.toLowerCase());
        return `
        <div class="suggest-card ${added ? "added" : ""}" data-idx="${i}">
          <h3>${escapeHtml(s.name)}</h3>
          <div class="sc-meta">
            <span class="sc-price">${escapeHtml(s.price)}</span>
            <span>🕒 ${fmtTime(s.openTime)} – ${fmtTime(s.closeTime)}</span>
            <span>📍 ${escapeHtml(s.address)}</span>
          </div>
          <button class="btn ${added ? "btn-ghost" : "btn-primary"} btn-sm" data-act="add-suggestion" ${added ? "disabled" : ""}>
            ${added ? "✓ Added" : "+ Add place"}
          </button>
        </div>`;
      })
      .join("");
  }

  function renderMarkers() {
    if (!markerLayer) return;
    markerLayer.clearLayers();
    const bounds = [];
    places.forEach((p) => {
      if (p.lat == null || p.lng == null) return;
      const st = openState(p);
      const marker = L.marker([p.lat, p.lng]);
      const hours =
        p.openTime && p.closeTime
          ? `${fmtTime(p.openTime)} – ${fmtTime(p.closeTime)}`
          : "Hours not set";
      marker.bindPopup(`
        <div class="popup-title">${escapeHtml(p.name)}</div>
        <div class="popup-row"><b>${escapeHtml(p.price || "Price n/a")}</b> · ${st.label}</div>
        <div class="popup-row">🕒 ${escapeHtml(hours)}</div>
        ${p.address ? `<div class="popup-row">📍 ${escapeHtml(p.address)}</div>` : ""}
      `);
      marker._placeId = p.id;
      markerLayer.addLayer(marker);
      bounds.push([p.lat, p.lng]);
    });
    if (bounds.length === 1) {
      map.setView(bounds[0], 12);
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
    }
  }

  function focusPlace(id) {
    const p = places.find((x) => x.id === id);
    if (!p || p.lat == null) return;
    map.setView([p.lat, p.lng], 14, { animate: true });
    markerLayer.eachLayer((m) => {
      if (m._placeId === id) m.openPopup();
    });
    document.getElementById("map").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // --- Actions ---
  async function addOrUpdatePlace(data) {
    els.submitBtn.disabled = true;
    if (editingId) {
      const idx = places.findIndex((p) => p.id === editingId);
      if (idx > -1) {
        const prev = places[idx];
        // Re-geocode only if address changed
        let coords = { lat: prev.lat, lng: prev.lng };
        if (data.address && data.address !== prev.address) {
          setStatus("Looking up location…");
          const g = await geocode(data.address);
          if (g) coords = g;
        }
        places[idx] = { ...prev, ...data, ...coords };
      }
      editingId = null;
      els.submitBtn.textContent = "Add place";
    } else {
      let coords = { lat: null, lng: null };
      if (data.address) {
        setStatus("Finding location on the map…");
        const g = await geocode(data.address);
        if (g) coords = g;
        else setStatus("Couldn't locate that address — added without a map pin.");
      }
      places.unshift({ id: uid(), ...data, ...coords });
    }
    save();
    render();
    els.submitBtn.disabled = false;
    els.form.reset();
    buildDaysPicker();
    if (!els.formStatus.textContent.startsWith("Couldn't")) setStatus("Saved!");
    setTimeout(() => setStatus(""), 2500);
  }

  function setStatus(msg) {
    els.formStatus.textContent = msg;
  }

  function startEdit(id) {
    const p = places.find((x) => x.id === id);
    if (!p) return;
    editingId = id;
    els.name.value = p.name || "";
    els.address.value = p.address || "";
    els.category.value = p.category || "Other";
    els.price.value = p.price || "";
    els.openTime.value = p.openTime || "";
    els.closeTime.value = p.closeTime || "";
    els.daysPicker.querySelectorAll("input").forEach((cb) => {
      cb.checked = (p.days || []).includes(Number(cb.value));
    });
    els.submitBtn.textContent = "Save changes";
    setStatus("Editing “" + p.name + "”");
    els.form.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function deletePlace(id) {
    const p = places.find((x) => x.id === id);
    if (!p) return;
    if (!confirm(`Delete “${p.name}”?`)) return;
    places = places.filter((x) => x.id !== id);
    save();
    render();
  }

  function addSuggestion(idx) {
    const s = window.ONTARIO_SUGGESTIONS[idx];
    if (!s) return;
    if (places.some((p) => p.name.toLowerCase() === s.name.toLowerCase())) return;
    places.unshift({
      id: uid(),
      name: s.name,
      category: s.category,
      price: s.price,
      address: s.address,
      openTime: s.openTime,
      closeTime: s.closeTime,
      days: s.days.slice(),
      lat: s.lat,
      lng: s.lng,
    });
    save();
    render();
  }

  // --- Events ---
  function wireEvents() {
    els.form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = els.name.value.trim();
      if (!name) return;
      addOrUpdatePlace({
        name,
        address: els.address.value.trim(),
        category: els.category.value,
        price: els.price.value.trim(),
        openTime: els.openTime.value,
        closeTime: els.closeTime.value,
        days: getSelectedDays(),
      });
    });

    els.resetBtn.addEventListener("click", () => {
      editingId = null;
      els.form.reset();
      buildDaysPicker();
      els.submitBtn.textContent = "Add place";
      setStatus("");
    });

    els.search.addEventListener("input", (e) => {
      searchTerm = e.target.value;
      renderList();
    });

    els.clearAllBtn.addEventListener("click", () => {
      if (places.length === 0) return;
      if (!confirm("Remove ALL saved places? This can't be undone.")) return;
      places = [];
      save();
      render();
    });

    els.placesList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const card = e.target.closest(".place-card");
      const id = card && card.dataset.id;
      if (!id) return;
      const act = btn.dataset.act;
      if (act === "edit") startEdit(id);
      else if (act === "delete") deletePlace(id);
      else if (act === "focus") focusPlace(id);
    });

    els.suggestList.addEventListener("click", (e) => {
      const btn = e.target.closest('[data-act="add-suggestion"]');
      if (!btn) return;
      const card = e.target.closest(".suggest-card");
      if (!card) return;
      addSuggestion(Number(card.dataset.idx));
    });
  }

  // --- Boot ---
  function init() {
    buildDaysPicker();
    initMap();
    wireEvents();
    render();
    // Refresh open/closed badges every minute
    setInterval(() => {
      renderList();
      renderStats();
    }, 60000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
