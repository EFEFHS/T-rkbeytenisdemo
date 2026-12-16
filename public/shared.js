window.TurkbeyShared = (() => {
  const DAYS_TR = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
  const MONTHS_TR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatPrice(amount) {
    return `${Number(amount || 0).toLocaleString("tr-TR")} ₺`;
  }

  function toIsoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function todayIso() {
    return toIsoDate(new Date());
  }

  function formatDateTr(iso) {
    if (!iso || !iso.includes("-")) return iso || "";
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return `${d} ${MONTHS_TR[dt.getMonth()]} ${DAYS_TR[dt.getDay()]}`;
  }

  function addDays(iso, days) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    return toIsoDate(dt);
  }

  function getWeekDates(anchorIso) {
    const [y, m, d] = anchorIso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const diff = dt.getDay() === 0 ? -6 : 1 - dt.getDay();
    dt.setDate(dt.getDate() + diff);
    const out = [];
    for (let i = 0; i < 7; i += 1) {
      const c = new Date(dt);
      c.setDate(dt.getDate() + i);
      out.push(toIsoDate(c));
    }
    return out;
  }

  function buildWhatsAppUrl(phone, message) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (!digits) return "";
    let intl = digits;
    if (digits.length === 10 && digits.startsWith("5")) intl = `90${digits}`;
    else if (digits.length === 11 && digits.startsWith("0")) intl = `9${digits}`;
    return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
  }

  function toEmbedUrl(rawUrl) {
    if (!rawUrl) return null;
    try {
      const u = new URL(rawUrl);
      if (u.hostname.includes("youtube.com")) {
        const v = u.searchParams.get("v");
        if (v) return `https://www.youtube.com/embed/${v}`;
        if (u.pathname.startsWith("/shorts/")) return `https://www.youtube.com/embed/${u.pathname.split("/")[2]}`;
      }
      if (u.hostname === "youtu.be") {
        const id = u.pathname.replace("/", "");
        if (id) return `https://www.youtube.com/embed/${id}`;
      }
    } catch {
      return null;
    }
    return null;
  }

  function renderVideoMedia(v) {
    if (v.sourceType === "upload" && v.url) {
      return `<div class="video-frame"><video controls preload="metadata" playsinline src="${esc(v.url)}"></video></div>`;
    }
    if (v.sourceType === "url" && v.url) {
      const embed = toEmbedUrl(v.url);
      if (embed) return `<div class="video-frame"><iframe src="${esc(embed)}" allowfullscreen loading="lazy"></iframe></div>`;
      return `<div class="video-frame"><video controls preload="metadata" playsinline src="${esc(v.url)}"></video></div>`;
    }
    if (Array.isArray(v.steps) && v.steps.length) {
      return `<ol class="guide-steps">${v.steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol>`;
    }
    return "";
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }

  return { esc, formatPrice, todayIso, formatDateTr, addDays, getWeekDates, buildWhatsAppUrl, renderVideoMedia };
})();
