(() => {
  const { esc, formatPrice, todayIso, formatDateTr, addDays, getWeekDates, buildWhatsAppUrl, renderVideoMedia } = window.TurkbeyShared;

  const STATUS_LABELS = {
    beklemede: "Onay Bekliyor",
    onayli: "Onaylı",
    tamamlandi: "Katıldı · Yapıldı",
    gelmedi: "Katılmadı",
    bloke: "Kapalı Saat",
    iptal: "İptal"
  };

  let state = {
    settings: {},
    lessonOptions: [],
    members: [],
    lessons: [],
    payments: [],
    notifications: [],
    videos: [],
    aiPlans: [],
    weekAnchor: todayIso(),
    calCoach: "all",
    calCourt: "all",
    resFilter: "all",
    memFilter: "all"
  };
  let eventSource = null;

  async function api(url, opts = {}) {
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      showLogin();
      throw new Error("Oturum gerekli");
    }
    if (!res.ok) throw new Error(data.error || "İşlem başarısız");
    return data;
  }

  function showLogin() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    document.getElementById("loginSection").classList.remove("hidden");
    document.getElementById("dashboardShell").classList.add("hidden");
    document.getElementById("logoutBtn").classList.add("hidden");
    document.getElementById("bellBtn").classList.add("hidden");
  }

  function showDashboard() {
    document.getElementById("loginSection").classList.add("hidden");
    document.getElementById("dashboardShell").classList.remove("hidden");
    document.getElementById("logoutBtn").classList.remove("hidden");
    document.getElementById("bellBtn").classList.remove("hidden");
  }

  function connectLiveEvents() {
    if (eventSource) return;
    eventSource = new EventSource("/api/admin/events");
    eventSource.addEventListener("new_booking", async e => {
      const payload = JSON.parse(e.data);
      showToast(payload.notification.title, payload.notification.message);
      await loadDashboard();
    });
  }

  function showToast(title, msg) {
    const stack = document.getElementById("toastStack");
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<strong>🔔 ${esc(title)}</strong><div style="font-size:0.86rem;">${esc(msg)}</div>`;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 7000);
  }

  function switchView(viewName) {
    document.querySelectorAll(".side-btn").forEach(b => b.classList.toggle("active", b.dataset.view === viewName));
    document.querySelectorAll(".admin-view").forEach(v => v.classList.toggle("hidden", v.id !== `view-${viewName}`));
  }

  async function markAttendance(lessonId, attendance, deductCredit = false) {
    await api(`/api/admin/lessons/${lessonId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attendance, deductCredit })
    });
    await loadDashboard();
  }

  function getRemainingText(lesson) {
    const m = state.members.find(x => x.id === lesson.memberId);
    if (!m) return "";
    const rem = Math.max(0, Number(m.totalCredits || 0) - Number(m.usedCredits || 0));
    return `Kalan: ${rem}/${m.totalCredits}`;
  }

  function lessonWhatsAppHref(lesson) {
    const phone = lesson.phone || state.members.find(m => m.id === lesson.memberId)?.phone || "";
    const text = `Merhaba ${lesson.memberName}, ${state.settings.academyName || "Türkbey Tenis Academy"} ${formatDateTr(lesson.date)} saat ${lesson.startTime} (${lesson.coachName || ""} · ${lesson.court}) tenis dersiniz için hatırlatma / onay mesajıdır.`;
    return buildWhatsAppUrl(phone, text);
  }

  async function loadDashboard() {
    try {
      const data = await api("/api/admin/dashboard");
      state = { ...state, ...data };
      showDashboard();
      connectLiveEvents();
      renderAll();
    } catch {
      showLogin();
    }
  }

  function renderAll() {
    renderNotificationBadges();
    renderStats();
    renderTodayAttendance();
    renderNotifications();
    renderCalendarFilters();
    renderCalendar();
    renderAppointments();
    renderMembers();
    renderFinance();
    renderAiSelectors();
    renderAiHistory();
    renderOptionsEditor();
    renderVideos();
    renderSettingsForm();
  }

  function renderNotificationBadges() {
    const unread = state.notifications.filter(n => !n.read).length;
    document.getElementById("bellBadge").textContent = unread;
    document.getElementById("sideNotifCount").textContent = unread ? `(${unread})` : "";
  }

  function renderStats() {
    const today = todayIso();
    const todayCount = state.lessons.filter(l => l.date === today && !["iptal", "bloke"].includes(l.status)).length;
    const pendingCount = state.lessons.filter(l => l.status === "beklemede").length;
    const lowCreditCount = state.members.filter(m => Math.max(0, Number(m.totalCredits || 0) - Number(m.usedCredits || 0)) <= 1).length;

    document.getElementById("statsRow").innerHTML = `
      <div class="stat-box"><div class="num">${todayCount}</div><div class="lbl">Bugünkü Dersler</div></div>
      <div class="stat-box"><div class="num">${pendingCount}</div><div class="lbl">Onay Bekleyen Randevu</div></div>
      <div class="stat-box"><div class="num">${lowCreditCount}</div><div class="lbl">Son Dersi Kalan Üye</div></div>
      <div class="stat-box"><div class="num">${state.members.length}</div><div class="lbl">Toplam Üye</div></div>
    `;
  }

  function renderTodayAttendance() {
    const wrap = document.getElementById("todayAttendanceList");
    const today = todayIso();
    const list = state.lessons
      .filter(l => l.date === today && !["iptal", "bloke"].includes(l.status))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    if (!list.length) {
      wrap.innerHTML = `<p class="muted" style="margin:0;">Bugün için planlı ders bulunmuyor.</p>`;
      return;
    }

    wrap.innerHTML = list.map(l => {
      const att = l.attendance || (l.status === "tamamlandi" ? "katildi" : l.status === "gelmedi" ? "katilmadi" : "bekliyor");
      const remText = getRemainingText(l);
      const pillClass = att === "katildi" ? "pill-green" : att === "katilmadi" ? "pill-red" : "pill-amber";
      const attLabel = att === "katildi" ? "✅ Katıldı · Yapıldı" : att === "katilmadi" ? "❌ Katılmadı" : "⏳ Yoklama Bekliyor";
      const waHref = lessonWhatsAppHref(l);

      return `
        <div class="card" style="padding:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
            <div>
              <strong>${esc(l.startTime)} · ${esc(l.memberName)}</strong>
              <span class="pill ${pillClass}" style="margin-left:6px;">${attLabel}</span>
              <div class="muted" style="margin-top:3px;">
                ${esc(l.coachName || "")} · ${esc(l.court)} · ${esc(l.packageName || "")}${remText ? ` · <strong>${esc(remText)}</strong>` : ""}
              </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn ${att === "katildi" ? "btn-primary" : "btn-volt"} btn-sm att-yes-btn" data-id="${esc(l.id)}">✅ Katıldı · Yapıldı</button>
              <button type="button" class="btn ${att === "katilmadi" ? "btn-danger" : "btn-outline"} btn-sm att-no-btn" data-id="${esc(l.id)}">❌ Katılmadı</button>
              ${waHref ? `<a href="${esc(waHref)}" target="_blank" class="btn btn-outline btn-sm">💬 WhatsApp</a>` : ""}
            </div>
          </div>
        </div>
      `;
    }).join("");

    wrap.querySelectorAll(".att-yes-btn").forEach(btn => {
      btn.addEventListener("click", () => markAttendance(btn.dataset.id, "katildi", true));
    });
    wrap.querySelectorAll(".att-no-btn").forEach(btn => {
      btn.addEventListener("click", () => markAttendance(btn.dataset.id, "katilmadi", false));
    });
  }

  function renderNotifications() {
    const list = document.getElementById("notificationsList");
    if (!state.notifications.length) {
      list.innerHTML = `<p class="muted">Henüz bildirim yok.</p>`;
      return;
    }

    list.innerHTML = state.notifications.slice(0, 20).map(n => `
      <div class="card" style="padding:14px; ${n.read ? "opacity:0.75;" : "border-left:4px solid var(--emerald); background:#f5fbf7;"}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <div>
            <strong>${n.read ? "" : "🟢 "}${esc(n.title)}</strong>
            <div class="muted">${esc(n.message)}</div>
            <div class="muted" style="font-size:0.76rem; margin-top:2px;">${new Date(n.createdAt).toLocaleString("tr-TR")}</div>
          </div>
          <div>
            ${n.lessonId ? `<button type="button" class="btn btn-outline btn-sm open-notif-lesson" data-lesson-id="${esc(n.lessonId)}" data-notif-id="${esc(n.id)}">Takvimde Gör</button>` : ""}
          </div>
        </div>
      </div>
    `).join("");

    list.querySelectorAll(".open-notif-lesson").forEach(btn => {
      btn.addEventListener("click", async () => {
        await api(`/api/admin/notifications/${btn.dataset.notifId}`, { method: "PATCH" });
        const lesson = state.lessons.find(l => l.id === btn.dataset.lessonId);
        if (lesson) {
          state.weekAnchor = lesson.date;
          switchView("takvim");
          await loadDashboard();
          openLessonDetail(lesson.id);
        } else {
          await loadDashboard();
        }
      });
    });
  }

  function renderCalendarFilters() {
    const coaches = state.settings.coaches || [];
    const courts = state.settings.courts || ["Kort 1"];
    const cf = document.getElementById("calCoachFilter");
    const ctf = document.getElementById("calCourtFilter");
    cf.innerHTML = `<option value="all">Tüm Antrenörler</option>` + coaches.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
    ctf.innerHTML = `<option value="all">Tüm Kortlar</option>` + courts.map(ct => `<option value="${esc(ct)}">${esc(ct)}</option>`).join("");
    cf.value = state.calCoach;
    ctf.value = state.calCourt;
  }

  function renderCalendar() {
    const dates = getWeekDates(state.weekAnchor);
    const today = todayIso();
    document.getElementById("weekRangeLabel").textContent = `${formatDateTr(dates[0])} – ${formatDateTr(dates[6])}`;

    const filtered = state.lessons.filter(l => {
      if (state.calCoach !== "all" && l.coachId !== state.calCoach) return false;
      if (state.calCourt !== "all" && l.court !== state.calCourt) return false;
      return true;
    });

    const grid = document.getElementById("weekGrid");
    grid.innerHTML = dates.map(d => {
      const dayLessons = filtered
        .filter(l => l.date === d)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));

      return `
        <div class="day-col ${d === today ? "today" : ""}">
          <div class="day-head">
            <span>${esc(formatDateTr(d))}</span>
            <button type="button" class="btn btn-outline btn-sm add-day-btn" data-date="${d}" style="padding:2px 8px; font-size:0.75rem;">+</button>
          </div>
          ${dayLessons.length ? dayLessons.map(l => `
            <button type="button" class="lesson-chip ${esc(l.type)} ${esc(l.status)}" data-lesson-id="${esc(l.id)}">
              <div class="lesson-time">${esc(l.startTime)} · ${l.durationMin} dk</div>
              <div class="lesson-name">${esc(l.memberName)}</div>
              <div class="lesson-sub">${esc(l.coachName || "")} · ${esc(l.court)}</div>
              <div class="lesson-sub">${esc(STATUS_LABELS[l.status] || l.status)}</div>
            </button>
          `).join("") : `<div class="muted" style="font-size:0.78rem;">Boş gün</div>`}
        </div>
      `;
    }).join("");

    grid.querySelectorAll(".lesson-chip").forEach(btn => {
      btn.addEventListener("click", () => openLessonDetail(btn.dataset.lessonId));
    });
    grid.querySelectorAll(".add-day-btn").forEach(btn => {
      btn.addEventListener("click", () => openNewLessonModal(btn.dataset.date, false));
    });
  }

  function renderAppointments() {
    const body = document.getElementById("appointmentsBody");
    const list = state.lessons
      .filter(l => state.resFilter === "all" || l.status === state.resFilter)
      .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));

    if (!list.length) {
      body.innerHTML = `<tr><td colspan="5">Kayıt bulunamadı.</td></tr>`;
      return;
    }

    body.innerHTML = list.map(l => {
      const remText = getRemainingText(l);
      const waHref = lessonWhatsAppHref(l);
      const pillClass = l.status === "beklemede" ? "pill-amber" : (l.status === "onayli" || l.status === "tamamlandi") ? "pill-green" : (l.status === "iptal" || l.status === "gelmedi") ? "pill-red" : "pill-gray";
      return `
        <tr>
          <td><strong>${esc(formatDateTr(l.date))}</strong> · ${esc(l.startTime)}</td>
          <td><strong>${esc(l.memberName)}</strong><br/><span class="muted" style="font-size:0.78rem;">${esc(l.phone || "-")}</span></td>
          <td>${esc(l.coachName || "")} · ${esc(l.court)}<br/><span class="muted" style="font-size:0.78rem;">${esc(l.packageName || "")} ${remText ? `(${esc(remText)})` : ""}</span></td>
          <td><span class="pill ${pillClass}">${esc(STATUS_LABELS[l.status] || l.status)}</span></td>
          <td>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${l.status === "beklemede" ? `<button type="button" class="btn btn-volt btn-sm app-approve-btn" data-id="${esc(l.id)}">Onayla</button>` : ""}
              ${!["bloke", "iptal"].includes(l.status) ? `
                <button type="button" class="btn btn-primary btn-sm app-yes-btn" data-id="${esc(l.id)}">✅ Katıldı</button>
                <button type="button" class="btn btn-outline btn-sm app-no-btn" data-id="${esc(l.id)}">❌ Katılmadı</button>
              ` : ""}
              ${waHref ? `<a href="${esc(waHref)}" target="_blank" class="btn btn-outline btn-sm">💬</a>` : ""}
              <button type="button" class="btn btn-outline btn-sm app-edit-btn" data-id="${esc(l.id)}">Detay</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    body.querySelectorAll(".app-approve-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        await api(`/api/admin/lessons/${btn.dataset.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "onayli", promoteMember: true })
        });
        await loadDashboard();
      });
    });
    body.querySelectorAll(".app-yes-btn").forEach(btn => btn.addEventListener("click", () => markAttendance(btn.dataset.id, "katildi", true)));
    body.querySelectorAll(".app-no-btn").forEach(btn => btn.addEventListener("click", () => markAttendance(btn.dataset.id, "katilmadi", false)));
    body.querySelectorAll(".app-edit-btn").forEach(btn => btn.addEventListener("click", () => openLessonDetail(btn.dataset.id)));
  }

  function renderMembers() {
    const body = document.getElementById("membersBody");
    const list = state.members.filter(m => state.memFilter === "all" || m.membershipStatus === state.memFilter);
    if (!list.length) {
      body.innerHTML = `<tr><td colspan="6">Üye bulunamadı.</td></tr>`;
      return;
    }

    body.innerHTML = list.map(m => {
      const rem = Math.max(0, Number(m.totalCredits || 0) - Number(m.usedCredits || 0));
      const waHref = buildWhatsAppUrl(m.phone, `Merhaba ${m.name}, ${state.settings.academyName || "Türkbey Tenis Academy"} hakkında bilgi vermek istedik.`);
      const payBadge = m.paymentStatus === "odendi" ? "pill-green" : m.paymentStatus === "kismi" ? "pill-amber" : "pill-red";
      const payLabel = m.paymentStatus === "odendi" ? "Ödendi" : m.paymentStatus === "kismi" ? "Kısmi" : "Bekliyor";
      return `
        <tr>
          <td><strong>${esc(m.name)}</strong><br/><span class="muted" style="font-size:0.78rem;">${esc(m.phone || "-")}</span></td>
          <td><span class="pill ${m.membershipStatus === "yeni" ? "pill-amber" : "pill-green"}">${m.membershipStatus === "yeni" ? "Yeni Kayıt" : "Eski Üye"}</span></td>
          <td>${m.lessonType === "grup" ? "Grup" : "Özel"} · ${esc(m.level)}</td>
          <td>
            ${esc(m.packageName)}<br/>
            <span class="muted" style="font-size:0.78rem;">${m.usedCredits}/${m.totalCredits} (Kalan: <strong>${rem}</strong>)</span>
            ${rem <= 1 ? `<span class="pill pill-amber" style="margin-left:4px;">Son ${rem}!</span>` : ""}
          </td>
          <td><span class="pill ${payBadge}">${payLabel}</span><br/><span class="muted" style="font-size:0.76rem;">${formatPrice(m.paidAmount)} / ${formatPrice(m.packagePrice)}</span></td>
          <td>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm mem-sched-btn" data-id="${esc(m.id)}">+ Ders</button>
              ${waHref ? `<a href="${esc(waHref)}" target="_blank" class="btn btn-outline btn-sm">💬</a>` : ""}
              <button type="button" class="btn btn-danger btn-sm mem-del-btn" data-id="${esc(m.id)}">Sil</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    body.querySelectorAll(".mem-sched-btn").forEach(btn => {
      btn.addEventListener("click", () => openNewLessonModal(todayIso(), false, btn.dataset.id));
    });
    body.querySelectorAll(".mem-del-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!confirm("Üye silinsin mi?")) return;
        await api(`/api/admin/members/${btn.dataset.id}`, { method: "DELETE" });
        await loadDashboard();
      });
    });
  }

  function renderFinance() {
    const totalCollected = (state.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalReceivable = state.members.reduce((s, m) => s + Math.max(0, Number(m.packagePrice || 0) - Number(m.paidAmount || 0)), 0);
    const completedLessons = state.lessons.filter(l => l.status === "tamamlandi").length;
    const unpaidCount = state.members.filter(m => m.paymentStatus !== "odendi").length;

    document.getElementById("financeStatsRow").innerHTML = `
      <div class="stat-box"><div class="num">${formatPrice(totalCollected)}</div><div class="lbl">Toplam Tahsilat</div></div>
      <div class="stat-box"><div class="num">${formatPrice(totalReceivable)}</div><div class="lbl">Bekleyen Bakiye</div></div>
      <div class="stat-box"><div class="num">${completedLessons}</div><div class="lbl">Tamamlanan Ders</div></div>
      <div class="stat-box"><div class="num">${unpaidCount}</div><div class="lbl">Ödeme Bekleyen Üye</div></div>
    `;

    document.getElementById("financeMembersBody").innerHTML = state.members.map(m => {
      const remPay = Math.max(0, Number(m.packagePrice || 0) - Number(m.paidAmount || 0));
      const payBadge = m.paymentStatus === "odendi" ? "pill-green" : m.paymentStatus === "kismi" ? "pill-amber" : "pill-red";
      const payLabel = m.paymentStatus === "odendi" ? "Ödendi" : m.paymentStatus === "kismi" ? "Kısmi Ödendi" : "Ödeme Bekliyor";
      return `
        <tr>
          <td><strong>${esc(m.name)}</strong></td>
          <td>${esc(m.packageName)}</td>
          <td>${formatPrice(m.packagePrice)}</td>
          <td>${formatPrice(m.paidAmount)} <span class="muted">(Kalan: ${formatPrice(remPay)})</span></td>
          <td><span class="pill ${payBadge}">${payLabel}</span></td>
          <td><button type="button" class="btn btn-outline btn-sm open-pay-for-btn" data-id="${esc(m.id)}" data-rem="${remPay}">+ Tahsilat</button></td>
        </tr>
      `;
    }).join("");

    document.querySelectorAll(".open-pay-for-btn").forEach(btn => {
      btn.addEventListener("click", () => openPaymentModal(btn.dataset.id, btn.dataset.rem));
    });

    document.getElementById("paymentsLogBody").innerHTML = (state.payments || []).length
      ? state.payments.slice(0, 25).map(p => `
        <tr>
          <td>${esc(p.date)}</td>
          <td><strong>${esc(p.memberName)}</strong></td>
          <td>${formatPrice(p.amount)}</td>
          <td>${esc(p.method)}</td>
          <td class="muted">${esc(p.note)}</td>
        </tr>
      `).join("")
      : `<tr><td colspan="5" class="muted">Henüz tahsilat kaydı yok.</td></tr>`;
  }

  function openPaymentModal(memberId = "", defaultAmount = "") {
    const sel = document.getElementById("payMember");
    sel.innerHTML = state.members.map(m => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.packageName)})</option>`).join("");
    if (memberId) sel.value = memberId;
    document.getElementById("payAmount").value = Number(defaultAmount) > 0 ? defaultAmount : "";
    document.getElementById("paymentModal").classList.add("open");
  }

  function renderAiSelectors() {
    const sel = document.getElementById("aiLessonId");
    const activeLessons = state.lessons.filter(l => !["iptal", "bloke"].includes(l.status));
    sel.innerHTML = `<option value="">-- Genel / Bağımsız Antrenman Planı --</option>` +
      activeLessons.map(l => `<option value="${esc(l.id)}">${esc(formatDateTr(l.date))} ${esc(l.startTime)} · ${esc(l.memberName)}</option>`).join("");
  }

  function renderAiPlanCard(plan) {
    if (!plan) return "";
    const matchingMember = state.members.find(m => m.name.toLowerCase() === String(plan.studentName || "").toLowerCase());
    return `
      <div class="ai-box">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <div>
            <span class="pill pill-green" style="background:rgba(203,245,36,0.18); color:var(--volt);">${esc(plan.engine || "AI Plan")}</span>
            <h3 style="margin:6px 0 2px;">${esc(plan.title)}</h3>
            <div style="font-size:0.84rem; color:rgba(255,255,255,0.75);">
              Sporcu: ${esc(plan.studentName)} · Seviye: ${esc(plan.level)} · Süre: ${plan.durationMin} dk
            </div>
            ${plan.progressionNote ? `<div style="font-size:0.82rem; color:var(--volt); margin-top:4px;">📈 ${esc(plan.progressionNote)}</div>` : ""}
          </div>
          ${matchingMember ? `<button type="button" class="btn btn-volt btn-sm share-ai-hw-btn" data-plan-id="${esc(plan.id)}" data-member-id="${esc(matchingMember.id)}">📤 Öğrenciye Ev Ödevi / Isınma Gönder</button>` : ""}
        </div>

        <div class="ai-block">
          <h4>1. Dinamik Isınma (${esc(plan.warmup?.duration || "10 dk")}) — ${esc(plan.warmup?.name || "")}</h4>
          <ul style="margin:0; padding-left:18px; display:grid; gap:5px; font-size:0.9rem;">
            ${(plan.warmup?.blocks || []).map(b => `<li>${esc(b)}</li>`).join("")}
          </ul>
        </div>

        <div class="ai-block">
          <h4>2. Ana Antrenman Drilleri</h4>
          <div style="display:grid; gap:10px;">
            ${(plan.drills || []).map((d, idx) => `
              <div style="padding-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.1);">
                <strong>${idx + 1}) ${esc(d.title)} (${esc(d.duration)})</strong>
                <div style="font-size:0.86rem; color:rgba(255,255,255,0.85); margin-top:3px;">Kurulum: ${esc(d.setup)}</div>
                <div style="font-size:0.84rem; color:var(--volt); margin-top:2px;">Hedef: ${esc(d.goal)}</div>
                <div style="font-size:0.82rem; color:rgba(255,255,255,0.72);">Antrenör İpucu: ${esc(d.cue)}</div>
              </div>
            `).join("")}
          </div>
        </div>

        ${plan.game ? `<div class="ai-block"><h4>3. ${esc(plan.game.title)} (${esc(plan.game.duration)})</h4><div style="font-size:0.9rem;">${esc(plan.game.rule)}</div></div>` : ""}

        <div class="ai-block">
          <h4>4. Soğuma &amp; Not</h4>
          <div style="font-size:0.88rem;">${esc(plan.cooldown)}</div>
          ${plan.coachTip ? `<div style="font-size:0.84rem; color:var(--volt); margin-top:6px;">💡 ${esc(plan.coachTip)}</div>` : ""}
        </div>
      </div>
    `;
  }

  function attachShareHwListeners(container) {
    container.querySelectorAll(".share-ai-hw-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        const res = await api("/api/admin/ai/share", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ planId: btn.dataset.planId, memberId: btn.dataset.memberId })
        });
        showToast("Ev Ödevi Paylaşıldı", `${res.memberName} artık bu ısınmayı 'Kalan Derslerim' ekranında görebilir.`);
      });
    });
  }

  function renderAiHistory() {
    const latestBox = document.getElementById("aiLatestOutput");
    const listBox = document.getElementById("aiHistoryList");
    const plans = state.aiPlans || [];

    if (!plans.length) {
      latestBox.innerHTML = "";
      listBox.innerHTML = `<div class="card"><p class="muted">Henüz AI antrenman planı üretilmedi.</p></div>`;
      return;
    }

    latestBox.innerHTML = renderAiPlanCard(plans[0]);
    attachShareHwListeners(latestBox);

    listBox.innerHTML = plans.map(p => `
      <article class="card">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span class="pill pill-green">${esc(p.focus)}</span>
          <span class="muted" style="font-size:0.78rem;">${new Date(p.createdAt).toLocaleDateString("tr-TR")}</span>
        </div>
        <h4 style="margin:0;">${esc(p.title)}</h4>
        <div class="muted">Sporcu: ${esc(p.studentName)}</div>
        <div class="muted" style="font-size:0.82rem;">Isınma: ${esc(p.warmup?.name || "-")}</div>
        <div style="display:flex; gap:8px; margin-top:auto;">
          <button type="button" class="btn btn-outline btn-sm view-ai-btn" data-id="${esc(p.id)}">Görüntüle</button>
          <button type="button" class="btn btn-danger btn-sm del-ai-btn" data-id="${esc(p.id)}">Sil</button>
        </div>
      </article>
    `).join("");

    listBox.querySelectorAll(".view-ai-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const found = state.aiPlans.find(x => x.id === btn.dataset.id);
        if (found) {
          latestBox.innerHTML = renderAiPlanCard(found);
          attachShareHwListeners(latestBox);
          latestBox.scrollIntoView({ behavior: "smooth" });
        }
      });
    });
    listBox.querySelectorAll(".del-ai-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        await api(`/api/admin/ai/${btn.dataset.id}`, { method: "DELETE" });
        await loadDashboard();
      });
    });
  }

  function renderOptionsEditor() {
    const wrap = document.getElementById("optionsEditorList");
    wrap.innerHTML = state.lessonOptions.map((o, idx) => `
      <div class="card" style="padding:14px;" data-opt-idx="${idx}">
        <div class="form-grid">
          <div class="field"><label>Ders Adı</label><input class="opt-name" value="${esc(o.name)}" /></div>
          <div class="field">
            <label>Kategori</label>
            <select class="opt-cat">
              <option value="ozel" ${o.category === "ozel" ? "selected" : ""}>Özel Ders</option>
              <option value="grup" ${o.category === "grup" ? "selected" : ""}>Grup Dersi</option>
            </select>
          </div>
          <div class="field"><label>Fiyat (₺)</label><input class="opt-price" type="number" value="${Number(o.price || 0)}" /></div>
          <div class="field"><label>Maks. Kontenjan</label><input class="opt-cap" type="number" min="1" max="20" value="${Number(o.maxCapacity || (o.category === "grup" ? 4 : 1))}" /></div>
          <div class="field"><label>Birim / Süre Etiketi</label><input class="opt-unit" value="${esc(o.unit)}" /></div>
          <div class="field"><label>Açıklama</label><input class="opt-desc" value="${esc(o.description)}" /></div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" class="opt-active" ${o.active !== false ? "checked" : ""} style="width:auto;" />
            Vitrinde Aktif
          </label>
          <button type="button" class="btn btn-danger btn-sm rm-opt-btn" data-idx="${idx}">Kaldır</button>
        </div>
      </div>
    `).join("");

    wrap.querySelectorAll(".rm-opt-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        state.lessonOptions.splice(Number(btn.dataset.idx), 1);
        renderOptionsEditor();
      });
    });
  }

  function renderVideos() {
    const grid = document.getElementById("videosGrid");
    if (!state.videos.length) {
      grid.innerHTML = `<div class="card"><p class="muted">Henüz video yok.</p></div>`;
      return;
    }
    grid.innerHTML = state.videos.map(v => `
      <article class="card">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span class="pill pill-green">${esc(v.category)}</span>
          <span class="pill ${v.visibleOnPublic ? "pill-green" : "pill-gray"}">${v.visibleOnPublic ? "Vitrinde Açık" : "Gizli"}</span>
        </div>
        <h4 style="margin:0;">${esc(v.title)}</h4>
        <p class="muted" style="margin:0;">${esc(v.description)}</p>
        ${renderVideoMedia(v)}
        <div style="display:flex; gap:8px; margin-top:auto;">
          <button type="button" class="btn btn-outline btn-sm tog-vid-btn" data-id="${esc(v.id)}" data-vis="${!v.visibleOnPublic}">${v.visibleOnPublic ? "Gizle" : "Vitrinde Göster"}</button>
          <button type="button" class="btn btn-danger btn-sm del-vid-btn" data-id="${esc(v.id)}">Sil</button>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll(".tog-vid-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        await api(`/api/admin/videos/${btn.dataset.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visibleOnPublic: btn.dataset.vis === "true" })
        });
        await loadDashboard();
      });
    });
    grid.querySelectorAll(".del-vid-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!confirm("Video silinsin mi?")) return;
        await api(`/api/admin/videos/${btn.dataset.id}`, { method: "DELETE" });
        await loadDashboard();
      });
    });
  }

  function renderSettingsForm() {
    const s = state.settings || {};
    document.getElementById("storageModeBadge").textContent =
      s.storageMode === "supabase" ? "☁️ Bulut DB: Supabase Aktif" : "💾 Yerel Depolama (Supabase env ile buluta geçer)";
    document.getElementById("setAcademyName").value = s.academyName || "";
    document.getElementById("setSubtitle").value = s.subtitle || "";
    document.getElementById("setPhone").value = s.phone || "";
    document.getElementById("setInstagram").value = s.instagram || "";
    document.getElementById("setLocation").value = s.location || "";
    document.getElementById("setCourts").value = (s.courts || ["Kort 1"]).join(", ");
    document.getElementById("setCoaches").value = (s.coaches || []).map(c => `${c.name}${c.specialty ? ` | ${c.specialty}` : ""}`).join("\n");
    document.getElementById("setWorkStart").value = s.workStartHour ?? 9;
    document.getElementById("setWorkEnd").value = s.workEndHour ?? 22;
    document.getElementById("setTagline").value = s.tagline || "";
    document.getElementById("setGeminiKey").placeholder = s.hasGeminiKey ? "Kayıtlı anahtar var (değiştirmek için yazın)" : "İsteğe bağlı Gemini API anahtarı";
  }

  function fillCoachAndCourtSelects(coachEl, courtEl) {
    const coaches = state.settings.coaches || [];
    const courts = state.settings.courts || ["Kort 1"];
    coachEl.innerHTML = coaches.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
    courtEl.innerHTML = courts.map(ct => `<option value="${esc(ct)}">${esc(ct)}</option>`).join("");
  }

  function openNewLessonModal(dateStr = todayIso(), isBlock = false, memberId = "") {
    document.getElementById("nlErr").innerHTML = "";
    document.getElementById("nlStatusMode").value = isBlock ? "bloke" : "onayli";
    document.getElementById("nlModalTitle").textContent = isBlock ? "Saati Kapat (Vitrinde Dolu Görünür)" : "Takvime Ders Ekle";
    document.getElementById("nlStudentFields").classList.toggle("hidden", isBlock);

    fillCoachAndCourtSelects(document.getElementById("nlCoach"), document.getElementById("nlCourt"));

    const sel = document.getElementById("nlMember");
    sel.innerHTML = `<option value="">-- Yeni / Manuel Öğrenci --</option>` +
      state.members.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join("");
    sel.value = memberId;
    const picked = state.members.find(m => m.id === memberId);
    document.getElementById("nlMemberName").value = picked ? picked.name : "";
    document.getElementById("nlDate").value = dateStr;
    document.getElementById("newLessonModal").classList.add("open");
  }

  function openLessonDetail(id) {
    const l = state.lessons.find(x => x.id === id);
    if (!l) return;
    document.getElementById("ldErr").innerHTML = "";
    fillCoachAndCourtSelects(document.getElementById("ldCoach"), document.getElementById("ldCourt"));

    document.getElementById("ldId").value = l.id;
    document.getElementById("ldTitle").textContent = l.title || l.memberName;
    document.getElementById("ldMeta").textContent = `${l.memberName} · Tel: ${l.phone || "-"} · ${l.packageName || ""}`;
    document.getElementById("ldDate").value = l.date;
    document.getElementById("ldTime").value = l.startTime;
    if (l.coachId) document.getElementById("ldCoach").value = l.coachId;
    if (l.court) document.getElementById("ldCourt").value = l.court;
    document.getElementById("ldStatus").value = l.status;
    document.getElementById("ldDeductOnMiss").checked = Boolean(l.creditDeducted && l.status === "gelmedi");
    document.getElementById("ldNotes").value = l.notes || "";

    const wa = document.getElementById("ldWaLink");
    const waHref = lessonWhatsAppHref(l);
    if (waHref) {
      wa.href = waHref;
      wa.classList.remove("hidden");
    } else {
      wa.classList.add("hidden");
    }
    document.getElementById("lessonDetailModal").classList.add("open");
  }

  // Events
  document.getElementById("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const err = document.getElementById("loginError");
    err.innerHTML = "";
    try {
      await api("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: document.getElementById("loginPassword").value })
      });
      await loadDashboard();
    } catch (ex) {
      err.innerHTML = `<div class="alert alert-error">${esc(ex.message)}</div>`;
    }
  });

  document.getElementById("logoutBtn").addEventListener("click", async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    showLogin();
  });

  document.getElementById("bellBtn").addEventListener("click", () => switchView("genel"));
  document.querySelectorAll(".side-btn").forEach(btn => btn.addEventListener("click", () => switchView(btn.dataset.view)));

  document.getElementById("markAllReadBtn").addEventListener("click", async () => {
    await api("/api/admin/notifications/read-all", { method: "POST" });
    await loadDashboard();
  });

  document.getElementById("prevWeekBtn").addEventListener("click", () => { state.weekAnchor = addDays(state.weekAnchor, -7); renderCalendar(); });
  document.getElementById("thisWeekBtn").addEventListener("click", () => { state.weekAnchor = todayIso(); renderCalendar(); });
  document.getElementById("nextWeekBtn").addEventListener("click", () => { state.weekAnchor = addDays(state.weekAnchor, 7); renderCalendar(); });
  document.getElementById("calCoachFilter").addEventListener("change", e => { state.calCoach = e.target.value; renderCalendar(); });
  document.getElementById("calCourtFilter").addEventListener("change", e => { state.calCourt = e.target.value; renderCalendar(); });

  document.getElementById("openNewLessonBtn").addEventListener("click", () => openNewLessonModal(todayIso(), false));
  document.getElementById("openBlockHourBtn").addEventListener("click", () => openNewLessonModal(todayIso(), true));

  document.getElementById("nlMember").addEventListener("change", e => {
    const m = state.members.find(x => x.id === e.target.value);
    if (m) {
      document.getElementById("nlMemberName").value = m.name;
      document.getElementById("nlType").value = m.lessonType || "ozel";
    }
  });

  document.getElementById("newLessonForm").addEventListener("submit", async e => {
    e.preventDefault();
    const err = document.getElementById("nlErr");
    err.innerHTML = "";
    try {
      const fd = new FormData(e.target);
      await api("/api/admin/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(fd.entries()))
      });
      document.getElementById("newLessonModal").classList.remove("open");
      e.target.reset();
      await loadDashboard();
    } catch (ex) {
      err.innerHTML = `<div class="alert alert-error">${esc(ex.message)}</div>`;
    }
  });

  document.getElementById("lessonDetailForm").addEventListener("submit", async e => {
    e.preventDefault();
    const err = document.getElementById("ldErr");
    err.innerHTML = "";
    try {
      const id = document.getElementById("ldId").value;
      await api(`/api/admin/lessons/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: document.getElementById("ldDate").value,
          startTime: document.getElementById("ldTime").value,
          coachId: document.getElementById("ldCoach").value,
          court: document.getElementById("ldCourt").value,
          status: document.getElementById("ldStatus").value,
          deductCredit: document.getElementById("ldDeductOnMiss").checked,
          notes: document.getElementById("ldNotes").value
        })
      });
      document.getElementById("lessonDetailModal").classList.remove("open");
      await loadDashboard();
    } catch (ex) {
      err.innerHTML = `<div class="alert alert-error">${esc(ex.message)}</div>`;
    }
  });

  document.getElementById("ldApproveBtn").addEventListener("click", async () => {
    const id = document.getElementById("ldId").value;
    await api(`/api/admin/lessons/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "onayli", promoteMember: true })
    });
    document.getElementById("lessonDetailModal").classList.remove("open");
    await loadDashboard();
  });

  document.getElementById("ldAttendedBtn").addEventListener("click", async () => {
    await markAttendance(document.getElementById("ldId").value, "katildi", true);
    document.getElementById("lessonDetailModal").classList.remove("open");
  });

  document.getElementById("ldMissedBtn").addEventListener("click", async () => {
    await markAttendance(document.getElementById("ldId").value, "katilmadi", document.getElementById("ldDeductOnMiss").checked);
    document.getElementById("lessonDetailModal").classList.remove("open");
  });

  document.getElementById("ldAiBtn").addEventListener("click", () => {
    const l = state.lessons.find(x => x.id === document.getElementById("ldId").value);
    document.getElementById("lessonDetailModal").classList.remove("open");
    switchView("yapayzeka");
    if (l) {
      document.getElementById("aiLessonId").value = l.id;
      document.getElementById("aiStudentName").value = l.memberName;
    }
  });

  document.getElementById("ldDeleteBtn").addEventListener("click", async () => {
    const id = document.getElementById("ldId").value;
    if (!confirm("Bu ders silinsin mi?")) return;
    await api(`/api/admin/lessons/${id}`, { method: "DELETE" });
    document.getElementById("lessonDetailModal").classList.remove("open");
    await loadDashboard();
  });

  document.querySelectorAll("[data-res-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-res-filter]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.resFilter = btn.dataset.resFilter;
      renderAppointments();
    });
  });

  document.querySelectorAll("[data-mem-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-mem-filter]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.memFilter = btn.dataset.memFilter;
      renderMembers();
    });
  });

  document.getElementById("openNewMemberBtn").addEventListener("click", () => document.getElementById("newMemberModal").classList.add("open"));

  document.getElementById("newMemberForm").addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await api("/api/admin/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(fd.entries()))
    });
    document.getElementById("newMemberModal").classList.remove("open");
    e.target.reset();
    await loadDashboard();
  });

  document.getElementById("openPaymentModalBtn").addEventListener("click", () => openPaymentModal());
  document.getElementById("paymentForm").addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await api("/api/admin/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(fd.entries()))
    });
    document.getElementById("paymentModal").classList.remove("open");
    e.target.reset();
    await loadDashboard();
  });

  document.getElementById("aiLessonId").addEventListener("change", e => {
    const l = state.lessons.find(x => x.id === e.target.value);
    if (l) document.getElementById("aiStudentName").value = l.memberName;
  });

  document.getElementById("aiForm").addEventListener("submit", async e => {
    e.preventDefault();
    const statusText = document.getElementById("aiStatusText");
    const btn = document.getElementById("aiGenerateBtn");
    btn.disabled = true;
    statusText.textContent = "Öğrenci geçmişine göre benzersiz plan üretiliyor...";
    try {
      const fd = new FormData(e.target);
      await api("/api/admin/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(fd.entries()))
      });
      statusText.textContent = "Yeni plan üretildi!";
      await loadDashboard();
    } catch (ex) {
      statusText.textContent = ex.message;
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("addOptionBtn").addEventListener("click", () => {
    state.lessonOptions.push({
      id: `opt-${Date.now()}`,
      category: "ozel",
      name: "Yeni Ders Seçeneği",
      price: 1500,
      durationMin: 60,
      unit: "60 dk",
      credits: 1,
      maxCapacity: 1,
      badge: "",
      description: "",
      features: ["Kort & top dahil"],
      highlighted: false,
      active: true
    });
    renderOptionsEditor();
  });

  document.getElementById("saveOptionsBtn").addEventListener("click", async () => {
    const cards = [...document.querySelectorAll("#optionsEditorList [data-opt-idx]")];
    const updated = cards.map((c, i) => ({
      ...state.lessonOptions[i],
      name: c.querySelector(".opt-name").value,
      category: c.querySelector(".opt-cat").value,
      price: Number(c.querySelector(".opt-price").value) || 0,
      maxCapacity: Number(c.querySelector(".opt-cap").value) || 1,
      unit: c.querySelector(".opt-unit").value,
      description: c.querySelector(".opt-desc").value,
      active: c.querySelector(".opt-active").checked
    }));
    await api("/api/admin/options", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonOptions: updated })
    });
    document.getElementById("optionsFeedback").innerHTML = `<div class="alert alert-success">Seçenekler kaydedildi ve vitrin güncellendi.</div>`;
    await loadDashboard();
  });

  document.getElementById("videoUploadForm").addEventListener("submit", async e => {
    e.preventDefault();
    const fb = document.getElementById("videoFeedback");
    fb.innerHTML = "Kaydediliyor...";
    const fd = new FormData(e.target);
    fd.set("visibleOnPublic", document.getElementById("vidVisible").checked ? "true" : "false");
    try {
      await api("/api/admin/videos/upload", { method: "POST", body: fd });
      fb.innerHTML = `<div class="alert alert-success">Video kaydedildi!</div>`;
      e.target.reset();
      document.getElementById("vidVisible").checked = true;
      await loadDashboard();
    } catch (ex) {
      fb.innerHTML = `<div class="alert alert-error">${esc(ex.message)}</div>`;
    }
  });

  document.getElementById("settingsForm").addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    payload.courts = document.getElementById("setCourts").value.split(",").map(s => s.trim()).filter(Boolean);
    payload.coaches = document.getElementById("setCoaches").value.split("\n").map((line, i) => {
      const [name, specialty] = line.split("|").map(s => (s || "").trim());
      return name ? { id: state.settings.coaches?.[i]?.id || `coach-${i + 1}`, name, specialty: specialty || "" } : null;
    }).filter(Boolean);
    if (!payload.geminiApiKey) payload.geminiApiKey = "__KEEP__";

    await api("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    document.getElementById("setGeminiKey").value = "";
    document.getElementById("setNewPassword").value = "";
    document.getElementById("settingsFeedback").innerHTML = `<span class="alert alert-success">Ayarlar kaydedildi.</span>`;
    await loadDashboard();
  });

  document.querySelectorAll(".close-modal").forEach(btn => {
    btn.addEventListener("click", () => btn.closest(".modal-backdrop").classList.remove("open"));
  });

  loadDashboard();
})();
