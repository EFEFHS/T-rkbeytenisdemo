(() => {
  const { esc, formatPrice, todayIso, formatDateTr, addDays, renderVideoMedia } = window.TurkbeyShared;

  let state = {
    settings: {},
    lessonOptions: [],
    videos: [],
    hours: [],
    slots: [],
    catFilter: "all",
    selectedOptionId: "",
    selectedCoachId: "",
    selectedCourt: "",
    selectedDate: todayIso(),
    selectedTime: "",
    lookupPhone: "",
    rsSelectedTime: ""
  };

  async function loadOverview() {
    const res = await fetch("/api/public/overview");
    const data = await res.json();
    state = { ...state, ...data };
    if (!state.selectedOptionId && state.lessonOptions.length) {
      state.selectedOptionId = state.lessonOptions[0].id;
    }
    const coaches = state.settings.coaches || [];
    const courts = state.settings.courts || ["Kort 1"];
    if (!state.selectedCoachId && coaches[0]) state.selectedCoachId = coaches[0].id;
    if (!state.selectedCourt && courts[0]) state.selectedCourt = courts[0];

    renderHeaderAndMeta();
    renderOptionsGrid();
    renderVideos();
    renderCoachAndCourtSelects();
  }

  function renderHeaderAndMeta() {
    const s = state.settings || {};
    document.getElementById("navAcademyName").textContent = s.academyName || "Türkbey Tenis Academy";
    document.getElementById("navSubtitle").textContent = s.subtitle || "";
    document.getElementById("heroTitle").textContent = s.academyName || "Türkbey Tenis Academy";
    document.getElementById("heroTagline").textContent = s.tagline || "";
    const coachNames = (s.coaches || []).map(c => c.name).join(" · ") || s.coachName || "-";
    const courtNames = (s.courts || []).join(", ");
    document.getElementById("metaCoach").textContent = coachNames;
    document.getElementById("metaLocation").textContent = `${s.location || ""}${courtNames ? ` (${courtNames})` : ""}`;
    document.getElementById("metaPhone").textContent = s.phone || "-";
    document.getElementById("metaInstagram").textContent = s.instagram || "-";
    document.getElementById("footerInfo").textContent = `${s.academyName || "Türkbey Tenis Academy"} · ${s.location || ""}`;
  }

  function renderCoachAndCourtSelects() {
    const coaches = state.settings.coaches || [];
    const courts = state.settings.courts || ["Kort 1"];
    const cSel = document.getElementById("bkCoach");
    const ctSel = document.getElementById("bkCourt");
    cSel.innerHTML = coaches.map(c =>
      `<option value="${esc(c.id)}">${esc(c.name)}${c.specialty ? ` (${esc(c.specialty)})` : ""}</option>`
    ).join("");
    ctSel.innerHTML = courts.map(ct => `<option value="${esc(ct)}">${esc(ct)}</option>`).join("");
    if (state.selectedCoachId) cSel.value = state.selectedCoachId;
    if (state.selectedCourt) ctSel.value = state.selectedCourt;
  }

  function renderOptionsGrid() {
    const grid = document.getElementById("optionsGrid");
    const list = state.lessonOptions.filter(o => state.catFilter === "all" || o.category === state.catFilter);

    grid.innerHTML = list.map(o => `
      <article class="card ${o.highlighted ? "highlighted" : ""}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <span class="pill ${o.category === "grup" ? "pill-clay" : "pill-green"}">
            ${o.category === "grup" ? `Grup (Maks. ${o.maxCapacity || 4})` : "Özel Ders"}
          </span>
          ${o.badge ? `<span class="pill pill-amber">${esc(o.badge)}</span>` : ""}
        </div>
        <h3 style="margin:0;">${esc(o.name)}</h3>
        <div>
          <div class="price-tag">${formatPrice(o.price)}</div>
          <div class="muted">${esc(o.unit)}</div>
        </div>
        <p class="muted" style="margin:0;">${esc(o.description)}</p>
        <ul class="feature-list">
          ${(o.features || []).map(f => `<li>${esc(f)}</li>`).join("")}
        </ul>
        <button type="button" class="btn btn-primary btn-sm pick-and-book-btn" data-opt-id="${esc(o.id)}" style="margin-top:auto;">
          Randevu Al →
        </button>
      </article>
    `).join("");

    grid.querySelectorAll(".pick-and-book-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        state.selectedOptionId = btn.dataset.optId;
        openBookingModal(1);
      });
    });
  }

  function renderVideos() {
    const grid = document.getElementById("videosGrid");
    if (!state.videos.length) {
      grid.innerHTML = `<div class="card"><p class="muted">Henüz ısınma videosu eklenmedi.</p></div>`;
      return;
    }
    grid.innerHTML = state.videos.map(v => `
      <article class="card">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span class="pill pill-green">${esc(v.category)}</span>
          <span class="muted">${esc(v.duration)}</span>
        </div>
        <h3 style="margin:0;">${esc(v.title)}</h3>
        <p class="muted" style="margin:0;">${esc(v.description)}</p>
        ${renderVideoMedia(v)}
      </article>
    `).join("");
  }

  async function fetchSlotsForBooking() {
    const params = new URLSearchParams({
      date: state.selectedDate,
      optionId: state.selectedOptionId,
      coachId: state.selectedCoachId,
      court: state.selectedCourt
    });
    const res = await fetch(`/api/public/slots?${params}`);
    const data = await res.json();
    state.slots = data.slots || [];
    renderSlotGrid();
  }

  async function openBookingModal(step = 1) {
    await loadOverview();
    document.getElementById("bookingModal").classList.add("open");
    await showWizardStep(step);
  }

  async function showWizardStep(step) {
    ["bookStep1", "bookStep2", "bookStep3", "bookSuccess"].forEach(id => {
      document.getElementById(id).classList.add("hidden");
    });

    for (let i = 1; i <= 3; i += 1) {
      const ind = document.getElementById(`stepInd${i}`);
      ind.classList.remove("active", "done");
      if (i < step) ind.classList.add("done");
      if (i === step) ind.classList.add("active");
    }

    if (step === 1) {
      document.getElementById("bookStep1").classList.remove("hidden");
      renderWizardOptions();
    } else if (step === 2) {
      document.getElementById("bookStep2").classList.remove("hidden");
      const opt = state.lessonOptions.find(o => o.id === state.selectedOptionId);
      document.getElementById("chosenSummary2").textContent =
        opt ? `Seçilen Ders: ${opt.name} · ${formatPrice(opt.price)} (${opt.unit})` : "";
    } else if (step === 3) {
      document.getElementById("bookStep3").classList.remove("hidden");
      renderDateStrip();
      await fetchSlotsForBooking();
    } else if (step === 4) {
      document.getElementById("bookSuccess").classList.remove("hidden");
    }
  }

  function renderWizardOptions() {
    const wrap = document.getElementById("wizardOptionsGrid");
    wrap.innerHTML = state.lessonOptions.map(o => `
      <button type="button" class="option-pick ${o.id === state.selectedOptionId ? "selected" : ""}" data-id="${esc(o.id)}">
        <span class="pill ${o.category === "grup" ? "pill-clay" : "pill-green"}" style="width:fit-content;">
          ${o.category === "grup" ? `Grup (${o.maxCapacity || 4} kişi)` : "Özel"}
        </span>
        <strong>${esc(o.name)}</strong>
        <span style="font-weight:800; color:var(--emerald);">${formatPrice(o.price)}</span>
        <span class="muted" style="font-size:0.78rem;">${esc(o.unit)}</span>
      </button>
    `).join("");

    wrap.querySelectorAll(".option-pick").forEach(btn => {
      btn.addEventListener("click", () => {
        state.selectedOptionId = btn.dataset.id;
        renderWizardOptions();
      });
    });
  }

  function renderDateStrip() {
    const today = todayIso();
    if (state.selectedDate < today) state.selectedDate = today;
    const strip = document.getElementById("dateStrip");
    const days = [];
    for (let i = 0; i < 7; i += 1) days.push(addDays(today, i));

    strip.innerHTML = days.map(d => `
      <button type="button" class="date-chip ${d === state.selectedDate ? "selected" : ""}" data-date="${d}">
        ${esc(formatDateTr(d))}
      </button>
    `).join("");

    document.getElementById("bkDate").min = today;
    document.getElementById("bkDate").value = state.selectedDate;

    strip.querySelectorAll(".date-chip").forEach(btn => {
      btn.addEventListener("click", async () => {
        state.selectedDate = btn.dataset.date;
        state.selectedTime = "";
        renderDateStrip();
        await fetchSlotsForBooking();
      });
    });
  }

  function renderSlotGrid() {
    document.getElementById("slotDateLabel").textContent = `(${formatDateTr(state.selectedDate)})`;
    const grid = document.getElementById("slotGrid");
    const slots = state.slots || [];

    const stillFree = slots.find(s => s.time === state.selectedTime && s.available);
    if (!stillFree) state.selectedTime = "";

    grid.innerHTML = slots.map(s => {
      const selected = state.selectedTime === s.time && s.available;
      let label = s.available ? "Boş" : "Dolu";
      if (s.capacity > 1) {
        label = s.available
          ? (s.enrolled > 0 ? `${s.enrolled}/${s.capacity} · ${s.capacity - s.enrolled} Yer` : `0/${s.capacity} Boş`)
          : `${s.capacity}/${s.capacity} Dolu`;
      }
      return `
        <button type="button" class="slot-btn ${s.available ? "" : "busy"} ${selected ? "selected" : ""}"
          data-time="${s.time}" ${s.available ? "" : "disabled"}>
          ${s.time} · ${label}
        </button>`;
    }).join("");

    grid.querySelectorAll(".slot-btn:not([disabled])").forEach(btn => {
      btn.addEventListener("click", () => {
        state.selectedTime = btn.dataset.time;
        renderSlotGrid();
      });
    });
  }

  async function lookupMemberStatus(phone) {
    state.lookupPhone = phone;
    const out = document.getElementById("memberStatusResult");
    out.innerHTML = `<span class="muted">Kontrol ediliyor...</span>`;
    try {
      const res = await fetch("/api/public/member-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bilgi alınamadı.");

      const m = data.member;
      const pct = m.totalCredits > 0 ? Math.min(100, Math.round((m.usedCredits / m.totalCredits) * 100)) : 0;
      const lowAlert = m.remainingCredits <= 1
        ? `<div class="alert" style="background:var(--amber-soft); color:var(--amber); border:1px solid #fcd34d; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
             <span>⚠️ ${m.remainingCredits === 0 ? "Paket ders hakkınız bitti!" : "Son 1 dersiniz kaldı!"} Kesintisiz devam için yeni paket seçebilirsiniz.</span>
             <button type="button" class="btn btn-primary btn-sm open-booking-inline">Yeni Paket Al</button>
           </div>`
        : "";

      const homeworkBox = m.homework ? `
        <div style="background:var(--emerald-soft); border:1px solid #b7dec7; border-radius:12px; padding:14px;">
          <strong style="color:var(--emerald); display:block; margin-bottom:6px;">🎾 Hocanın Senin İçin Paylaştığı Ev Ödevi &amp; Isınma (${esc(m.homework.title)})</strong>
          ${m.homework.warmupName ? `<div style="font-weight:700; font-size:0.88rem; margin-bottom:4px;">${esc(m.homework.warmupName)}</div>` : ""}
          <ol class="guide-steps" style="color:var(--text);">
            ${(m.homework.warmupBlocks || []).map(b => `<li>${esc(b)}</li>`).join("")}
          </ol>
          ${m.homework.coachTip ? `<div style="margin-top:6px; font-size:0.84rem;"><strong>Antrenör Notu:</strong> ${esc(m.homework.coachTip)}</div>` : ""}
        </div>` : "";

      out.innerHTML = `
        <div style="border-top:1px solid var(--border); padding-top:16px; display:grid; gap:14px;">
          ${lowAlert}
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div>
              <strong style="font-size:1.1rem;">${esc(m.name)}</strong>
              <div class="muted">${esc(m.packageName)} · Seviye: ${esc(m.level)}</div>
            </div>
            <span class="pill pill-green" style="font-size:0.95rem; padding:7px 14px;">
              Kalan Ders: <strong>${m.remainingCredits}</strong> / ${m.totalCredits}
            </span>
          </div>

          <div>
            <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:5px;">
              <span>Tamamlanan: <strong>${m.usedCredits}</strong> ders</span>
              <span>Kalan: <strong>${m.remainingCredits}</strong> ders</span>
            </div>
            <div style="height:10px; background:var(--surface-alt); border-radius:999px; overflow:hidden; border:1px solid var(--border);">
              <div style="height:100%; width:${pct}%; background:var(--emerald);"></div>
            </div>
          </div>

          ${homeworkBox}

          <div>
            <strong style="display:block; margin-bottom:8px; font-size:0.92rem;">Ders &amp; Yoklama Geçmişiniz</strong>
            ${data.lessons.length ? `
              <div style="display:grid; gap:8px;">
                ${data.lessons.map(l => {
                  const attBadge = l.attendance === "katildi"
                    ? `<span class="pill pill-green">✅ Katıldı · Ders Yapıldı</span>`
                    : l.attendance === "katilmadi"
                    ? `<span class="pill pill-red">❌ Katılmadı</span>`
                    : l.status === "beklemede"
                    ? `<span class="pill pill-amber">⏳ Onay Bekliyor</span>`
                    : l.status === "iptal"
                    ? `<span class="pill pill-gray">İptal</span>`
                    : `<span class="pill pill-green">📅 Planlı Ders</span>`;
                  const actions = l.canModify ? `
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                      <button type="button" class="btn btn-outline btn-sm rs-open-btn"
                        data-id="${esc(l.id)}" data-date="${esc(l.date)}" data-coach="${esc(l.coachId || "")}" data-court="${esc(l.court)}" data-opt="${esc(l.optionId || "")}">
                        Saat Değiştir
                      </button>
                      <button type="button" class="btn btn-danger btn-sm cancel-my-lesson-btn" data-id="${esc(l.id)}">
                        İptal Et
                      </button>
                    </div>` : (["onayli", "beklemede"].includes(l.status)
                      ? `<span class="muted" style="font-size:0.75rem;">🔒 Son 24 saat (Değişiklik için hoca ile görüşün)</span>`
                      : "");

                  return `
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:10px 12px; border:1px solid var(--border); border-radius:10px; background:var(--bg);">
                      <div>
                        <strong>${esc(formatDateTr(l.date))} · ${esc(l.startTime)}</strong>
                        <span class="muted"> · ${esc(l.coachName || "")} · ${esc(l.court)} · ${esc(l.packageName || "")}</span>
                      </div>
                      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        ${attBadge}
                        ${actions}
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
            ` : `<p class="muted">Henüz planlanmış dersiniz yok.</p>`}
          </div>
        </div>
      `;

      const inlineBook = out.querySelector(".open-booking-inline");
      if (inlineBook) inlineBook.addEventListener("click", () => openBookingModal(1));

      out.querySelectorAll(".cancel-my-lesson-btn").forEach(btn => {
        btn.addEventListener("click", async () => {
          if (!confirm("Bu dersi iptal etmek istiyor musunuz?")) return;
          const r = await fetch("/api/public/cancel", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lessonId: btn.dataset.id, phone: state.lookupPhone })
          });
          const resData = await r.json();
          if (!r.ok) { alert(resData.error); return; }
          await lookupMemberStatus(state.lookupPhone);
        });
      });

      out.querySelectorAll(".rs-open-btn").forEach(btn => {
        btn.addEventListener("click", () => openRescheduleModal(btn.dataset));
      });
    } catch (err) {
      out.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
    }
  }

  let rsMeta = {};
  async function openRescheduleModal(ds) {
    rsMeta = ds;
    document.getElementById("rsErr").innerHTML = "";
    document.getElementById("rsLessonId").value = ds.id;
    const minDay = addDays(todayIso(), 1);
    document.getElementById("rsDate").min = minDay;
    document.getElementById("rsDate").value = ds.date >= minDay ? ds.date : minDay;
    state.rsSelectedTime = "";
    document.getElementById("rescheduleModal").classList.add("open");
    await loadRescheduleSlots();
  }

  async function loadRescheduleSlots() {
    const dt = document.getElementById("rsDate").value;
    const params = new URLSearchParams({
      date: dt,
      optionId: rsMeta.opt || "",
      coachId: rsMeta.coach || "",
      court: rsMeta.court || ""
    });
    const data = await (await fetch(`/api/public/slots?${params}`)).json();
    const wrap = document.getElementById("rsSlots");
    wrap.innerHTML = (data.slots || []).map(s => `
      <button type="button" class="slot-btn ${s.available ? "" : "busy"} ${state.rsSelectedTime === s.time ? "selected" : ""}"
        data-time="${s.time}" ${s.available ? "" : "disabled"}>
        ${s.time} · ${s.available ? "Boş" : "Dolu"}
      </button>
    `).join("");
    wrap.querySelectorAll(".slot-btn:not([disabled])").forEach(btn => {
      btn.addEventListener("click", () => {
        state.rsSelectedTime = btn.dataset.time;
        document.getElementById("rsTime").value = state.rsSelectedTime;
        wrap.querySelectorAll(".slot-btn").forEach(b => b.classList.remove("selected"));
        btn.classList.add("selected");
      });
    });
  }

  // Event wiring
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.catFilter = btn.dataset.cat;
      renderOptionsGrid();
    });
  });

  document.querySelectorAll(".open-booking-btn").forEach(btn => {
    btn.addEventListener("click", () => openBookingModal(1));
  });

  document.getElementById("closeBookingBtn").addEventListener("click", () => {
    document.getElementById("bookingModal").classList.remove("open");
  });

  document.getElementById("toStep2Btn").addEventListener("click", () => showWizardStep(2));
  document.getElementById("backTo1Btn").addEventListener("click", () => showWizardStep(1));
  document.getElementById("backTo2Btn").addEventListener("click", () => showWizardStep(2));

  document.getElementById("toStep3Btn").addEventListener("click", async () => {
    const name = document.getElementById("bkName").value.trim();
    const phone = document.getElementById("bkPhone").value.trim();
    const err = document.getElementById("step2Err");
    err.innerHTML = "";
    if (!name || !phone) {
      err.innerHTML = `<div class="alert alert-error">Lütfen isim soyisim ve telefon numarası girin.</div>`;
      return;
    }
    await showWizardStep(3);
  });

  document.getElementById("bkCoach").addEventListener("change", async e => {
    state.selectedCoachId = e.target.value;
    await fetchSlotsForBooking();
  });
  document.getElementById("bkCourt").addEventListener("change", async e => {
    state.selectedCourt = e.target.value;
    await fetchSlotsForBooking();
  });
  document.getElementById("bkDate").addEventListener("change", async e => {
    state.selectedDate = e.target.value || todayIso();
    state.selectedTime = "";
    renderDateStrip();
    await fetchSlotsForBooking();
  });

  document.getElementById("confirmBookingBtn").addEventListener("click", async () => {
    const err = document.getElementById("step3Err");
    err.innerHTML = "";
    if (!state.selectedTime) {
      err.innerHTML = `<div class="alert alert-error">Lütfen takvimden boş bir saat seçin.</div>`;
      return;
    }

    try {
      const bookedPhone = document.getElementById("bkPhone").value.trim();
      const res = await fetch("/api/public/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          optionId: state.selectedOptionId,
          coachId: state.selectedCoachId,
          court: state.selectedCourt,
          fullName: document.getElementById("bkName").value.trim(),
          phone: bookedPhone,
          level: document.getElementById("bkLevel").value,
          notes: document.getElementById("bkNotes").value.trim(),
          date: state.selectedDate,
          startTime: state.selectedTime
        })
      });
      const data = await res.json();
      if (!res.ok) {
        await fetchSlotsForBooking();
        throw new Error(data.error || "Randevu oluşturulamadı.");
      }

      document.getElementById("bookSuccessMsg").textContent = data.message;
      document.getElementById("bkName").value = "";
      document.getElementById("bkPhone").value = "";
      document.getElementById("bkNotes").value = "";
      state.selectedTime = "";
      await showWizardStep(4);
      await loadOverview();
      if (bookedPhone) {
        document.getElementById("lookupPhone").value = bookedPhone;
        await lookupMemberStatus(bookedPhone);
      }
    } catch (ex) {
      err.innerHTML = `<div class="alert alert-error">${esc(ex.message)}</div>`;
    }
  });

  document.getElementById("memberLookupForm").addEventListener("submit", async e => {
    e.preventDefault();
    const phone = document.getElementById("lookupPhone").value.trim();
    if (phone) await lookupMemberStatus(phone);
  });

  document.getElementById("closeRescheduleBtn").addEventListener("click", () => {
    document.getElementById("rescheduleModal").classList.remove("open");
  });
  document.getElementById("rsDate").addEventListener("change", loadRescheduleSlots);
  document.getElementById("rescheduleForm").addEventListener("submit", async e => {
    e.preventDefault();
    const err = document.getElementById("rsErr");
    err.innerHTML = "";
    if (!state.rsSelectedTime) {
      err.innerHTML = `<div class="alert alert-error">Lütfen boş bir saat seçin.</div>`;
      return;
    }
    const r = await fetch("/api/public/reschedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lessonId: document.getElementById("rsLessonId").value,
        phone: state.lookupPhone,
        date: document.getElementById("rsDate").value,
        startTime: state.rsSelectedTime
      })
    });
    const d = await r.json();
    if (!r.ok) {
      err.innerHTML = `<div class="alert alert-error">${esc(d.error)}</div>`;
      return;
    }
    document.getElementById("rescheduleModal").classList.remove("open");
    await lookupMemberStatus(state.lookupPhone);
  });

  document.getElementById("doneBookingBtn").addEventListener("click", () => {
    document.getElementById("bookingModal").classList.remove("open");
  });

  loadOverview();
})();
