const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { UPLOADS_DIR, initStore, loadDb, saveDb, getStorageMode } = require("./lib/store");
const { hashPassword, verifyPassword, signToken, verifyToken } = require("./lib/auth");
const { parseMultipart, ALLOWED_VIDEO_EXTS } = require("./lib/multipart");
const { generateTrainingPlan } = require("./lib/aiPlanner");

const PORT = Number(process.env.PORT || 3300);
const PUBLIC_DIR = path.join(__dirname, "public");
const COOKIE_NAME = "turkbey_admin_session";
const sseClients = new Set();
const loginAttempts = new Map();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4"
};

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  res.end(body);
}

function broadcastEvent(eventName, payload) {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function readJsonBody(req, limitBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", chunk => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error("İstek çok büyük"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("error", reject);
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Geçersiz JSON formatı"));
      }
    });
  });
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function getSessionSecret(db) {
  return process.env.SESSION_SECRET || db.secret;
}

function getAdminSession(req, db) {
  const cookies = parseCookies(req);
  return verifyToken(cookies[COOKIE_NAME], getSessionSecret(db));
}

function buildCookieHeader(req, value, maxAgeSeconds) {
  const secureFlag = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  return `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secureFlag}`;
}

function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (fwd) return String(fwd).split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}

function checkLoginRateLimit(ip) {
  const rec = loginAttempts.get(ip);
  if (!rec) return { allowed: true };
  const now = Date.now();
  if (rec.lockUntil && rec.lockUntil > now) {
    const mins = Math.ceil((rec.lockUntil - now) / 60000);
    return { allowed: false, message: `Çok fazla hatalı giriş denemesi. ${mins} dakika sonra tekrar deneyin.` };
  }
  if (now - rec.firstAttempt > 15 * 60 * 1000) {
    loginAttempts.delete(ip);
  }
  return { allowed: true };
}

function recordLoginFailure(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip) || { count: 0, firstAttempt: now, lockUntil: 0 };
  if (now - rec.firstAttempt > 15 * 60 * 1000) {
    rec.count = 0;
    rec.firstAttempt = now;
  }
  rec.count += 1;
  if (rec.count >= 5) {
    rec.lockUntil = now + 5 * 60 * 1000;
  }
  loginAttempts.set(ip, rec);
}

function serveStaticFile(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Sayfa bulunamadı");
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Cache-Control": "no-store"
  });
  fs.createReadStream(filePath).pipe(res);
}

function serveVideoFile(req, res, filePath) {
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end();
    return;
  }
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "video/mp4";
  const range = req.headers.range;

  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    const start = match && match[1] ? Number(match[1]) : 0;
    const end = match && match[2] ? Number(match[2]) : stat.size - 1;
    if (start >= stat.size || end >= stat.size || start > end) {
      res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      "Content-Type": contentType
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    "Content-Length": stat.size,
    "Content-Type": contentType,
    "Accept-Ranges": "bytes"
  });
  fs.createReadStream(filePath).pipe(res);
}

function addDaysToIsoDate(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function sanitizePublicSettings(settings) {
  const { coachPasswordHash, geminiApiKey, ...pub } = settings;
  return pub;
}

function sanitizeAdminSettings(settings) {
  const { coachPasswordHash, geminiApiKey, ...rest } = settings;
  return {
    ...rest,
    hasGeminiKey: Boolean(geminiApiKey && geminiApiKey.trim()),
    storageMode: getStorageMode()
  };
}

function normalizeText(v, maxLen = 300) {
  return String(v || "").trim().slice(0, maxLen);
}

function normalizePhoneDigits(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function toMinutes(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
}

function lessonStartTimestamp(dateStr, startTime) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const [hh, mm] = String(startTime).split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

function canModifyLesson24h(lesson) {
  if (!lesson || !["onayli", "beklemede"].includes(lesson.status)) return false;
  const diffMs = lessonStartTimestamp(lesson.date, lesson.startTime) - Date.now();
  return diffMs >= 24 * 60 * 60 * 1000;
}

function buildHoursList(settings) {
  const start = Math.max(6, Math.min(18, Number(settings.workStartHour) || 9));
  const end = Math.max(start + 1, Math.min(23, Number(settings.workEndHour) || 22));
  const hours = [];
  for (let h = start; h <= end; h += 1) {
    hours.push(`${String(h).padStart(2, "0")}:00`);
  }
  return hours;
}

function evaluateSlot(db, { date, startTime, durationMin = 60, coachId = "", court = "", optionId = "", ignoreLessonId = "" }) {
  const newStart = toMinutes(startTime);
  const newEnd = newStart + Number(durationMin || 60);
  const opt = db.lessonOptions.find(o => o.id === optionId);
  const isGroupRequest = opt && opt.category === "grup";
  const maxCapacity = opt ? Math.max(1, Number(opt.maxCapacity || (isGroupRequest ? 4 : 1))) : 1;

  const overlapping = db.lessons.filter(l => {
    if (l.id === ignoreLessonId) return false;
    if (l.status === "iptal" || l.status === "gelmedi") return false;
    if (l.date !== date) return false;
    const s = toMinutes(l.startTime);
    const e = s + Number(l.durationMin || 60);
    if (!(newStart < e && newEnd > s)) return false;
    const sameCoach = coachId && l.coachId ? l.coachId === coachId : true;
    const sameCourt = court && l.court ? l.court === court : true;
    return sameCoach || sameCourt;
  });

  if (overlapping.length === 0) {
    return { available: true, enrolled: 0, capacity: maxCapacity };
  }

  if (isGroupRequest && maxCapacity > 1) {
    const blockingNonGroup = overlapping.some(l => l.status === "bloke" || l.type !== "grup" || (optionId && l.optionId && l.optionId !== optionId));
    if (blockingNonGroup) {
      return { available: false, enrolled: maxCapacity, capacity: maxCapacity };
    }
    const enrolled = overlapping.length;
    return {
      available: enrolled < maxCapacity,
      enrolled,
      capacity: maxCapacity
    };
  }

  return { available: false, enrolled: 1, capacity: 1 };
}

function buildSlotMapForDate(db, { date, optionId = "", coachId = "", court = "" }) {
  const hours = buildHoursList(db.settings);
  const resolvedCoach = coachId || (db.settings.coaches?.[0]?.id || "");
  const resolvedCourt = court || (db.settings.courts?.[0] || "Kort 1");

  return hours.map(hr => {
    const evalRes = evaluateSlot(db, {
      date,
      startTime: hr,
      durationMin: 60,
      coachId: resolvedCoach,
      court: resolvedCourt,
      optionId
    });
    return {
      time: hr,
      available: evalRes.available,
      enrolled: evalRes.enrolled,
      capacity: evalRes.capacity
    };
  });
}

function isSlotBusy(lessons, date, startTime, durationMin = 60, ignoreLessonId = "", coachId = "", court = "") {
  const newStart = toMinutes(startTime);
  const newEnd = newStart + Number(durationMin || 60);
  return lessons.some(l => {
    if (l.id === ignoreLessonId) return false;
    if (l.status === "iptal" || l.status === "gelmedi") return false;
    if (l.date !== date) return false;
    const s = toMinutes(l.startTime);
    const e = s + Number(l.durationMin || 60);
    if (!(newStart < e && newEnd > s)) return false;
    const sameCoach = coachId && l.coachId ? l.coachId === coachId : true;
    const sameCourt = court && l.court ? l.court === court : true;
    return sameCoach || sameCourt;
  });
}

function pushNotification(db, { type, title, message, lessonId = "" }) {
  const notification = {
    id: `notif-${crypto.randomBytes(4).toString("hex")}`,
    type,
    title,
    message,
    lessonId,
    read: false,
    createdAt: new Date().toISOString()
  };
  db.notifications.unshift(notification);
  if (db.notifications.length > 80) db.notifications = db.notifications.slice(0, 80);
  return notification;
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const db = loadDb();

  // --- PUBLIC VITRIN ENDPOINTS ---
  if (req.method === "GET" && pathname === "/api/public/overview") {
    const hours = buildHoursList(db.settings);
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    return sendJson(res, 200, {
      settings: sanitizePublicSettings(db.settings),
      lessonOptions: db.lessonOptions.filter(o => o.active !== false),
      videos: db.videos.filter(v => v.visibleOnPublic !== false),
      hours,
      todaySlots: buildSlotMapForDate(db, { date: todayIso })
    });
  }

  if (req.method === "GET" && pathname === "/api/public/slots") {
    const date = normalizeText(urlObj.searchParams.get("date"), 20);
    const optionId = normalizeText(urlObj.searchParams.get("optionId"), 60);
    const coachId = normalizeText(urlObj.searchParams.get("coachId"), 60);
    const court = normalizeText(urlObj.searchParams.get("court"), 40);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return sendJson(res, 400, { error: "Geçersiz tarih." });
    }
    return sendJson(res, 200, {
      date,
      slots: buildSlotMapForDate(db, { date, optionId, coachId, court })
    });
  }

  if (req.method === "POST" && pathname === "/api/public/book") {
    const body = await readJsonBody(req);
    const fullName = normalizeText(body.fullName, 80);
    const phone = normalizeText(body.phone, 30);
    const level = normalizeText(body.level, 40) || "Başlangıç";
    const optionId = normalizeText(body.optionId, 60);
    const date = normalizeText(body.date, 20);
    const startTime = normalizeText(body.startTime, 10);
    const notes = normalizeText(body.notes, 300);

    if (!fullName || !phone || !date || !startTime) {
      return sendJson(res, 400, { error: "İsim soyisim, telefon numarası, gün ve saat alanları zorunludur." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startTime)) {
      return sendJson(res, 400, { error: "Geçersiz tarih veya saat formatı." });
    }

    const opt = db.lessonOptions.find(o => o.id === optionId && o.active !== false) || db.lessonOptions[0];
    const durationMin = opt ? Number(opt.durationMin || 60) : 60;
    const coach = (db.settings.coaches || []).find(c => c.id === body.coachId) || db.settings.coaches?.[0] || { id: "coach-1", name: "Baş Antrenör" };
    const court = (db.settings.courts || []).includes(body.court) ? body.court : (db.settings.courts?.[0] || "Kort 1");

    const slotEval = evaluateSlot(db, {
      date,
      startTime,
      durationMin,
      coachId: coach.id,
      court,
      optionId: opt ? opt.id : ""
    });

    if (!slotEval.available) {
      return sendJson(res, 409, {
        error: `${date} tarihinde ${startTime} saati (${coach.name} / ${court}) dolu. Lütfen boş bir saat seçin.`
      });
    }

    const lessonType = opt && opt.category === "grup" ? "grup" : "ozel";
    const normPhone = normalizePhoneDigits(phone);
    let member = db.members.find(m => m.phone && normalizePhoneDigits(m.phone) === normPhone);

    if (!member) {
      member = {
        id: `mem-${crypto.randomBytes(4).toString("hex")}`,
        name: fullName,
        phone,
        membershipStatus: "yeni",
        lessonType,
        level,
        packageName: opt ? opt.name : "Özel Ders",
        packagePrice: opt ? Number(opt.price || 0) : 0,
        paidAmount: 0,
        paymentStatus: "bekliyor",
        paymentMethod: "",
        totalCredits: opt ? Number(opt.credits || 1) : 1,
        usedCredits: 0,
        notes: notes || "Vitrin üzerinden randevu aldı.",
        homework: null,
        createdAt: new Date().toISOString()
      };
      db.members.unshift(member);
    }

    const lesson = {
      id: `les-${crypto.randomBytes(4).toString("hex")}`,
      memberId: member.id,
      memberName: fullName,
      phone,
      membershipStatus: member.membershipStatus,
      type: lessonType,
      optionId: opt ? opt.id : "",
      packageName: opt ? opt.name : "Özel Ders",
      coachId: coach.id,
      coachName: coach.name,
      title: `${opt ? opt.name : "Tenis Dersi"} · ${fullName}`,
      date,
      startTime,
      durationMin,
      court,
      status: "beklemede",
      attendance: "bekliyor",
      creditDeducted: false,
      notes: `${level}${notes ? ` · ${notes}` : ""}`,
      aiPlanId: ""
    };

    const notification = pushNotification(db, {
      type: "booking",
      title: "Yeni Randevu Alındı",
      message: `${fullName} (${phone}) · ${opt ? opt.name : "Ders"} · ${coach.name} (${court}) için ${date} saat ${startTime} randevusu aldı.`,
      lessonId: lesson.id
    });

    db.lessons.push(lesson);
    saveDb(db);

    broadcastEvent("new_booking", { notification, lesson });

    return sendJson(res, 201, {
      ok: true,
      message: `${date} saat ${startTime} (${coach.name} · ${court}) için randevunuz oluşturuldu ve takvime eklendi!`,
      lesson
    });
  }

  if (req.method === "POST" && pathname === "/api/public/member-status") {
    const body = await readJsonBody(req);
    const normPhone = normalizePhoneDigits(body.phone);
    if (!normPhone || normPhone.length < 7) {
      return sendJson(res, 400, { error: "Geçerli bir telefon numarası girin." });
    }

    const member = db.members.find(m => m.phone && normalizePhoneDigits(m.phone) === normPhone);
    if (!member) {
      return sendJson(res, 404, { error: "Bu telefon numarasına kayıtlı aktif üyelik veya ders bulunamadı." });
    }

    const memberLessons = db.lessons
      .filter(l => l.memberId === member.id || (l.phone && normalizePhoneDigits(l.phone) === normPhone))
      .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`))
      .map(l => ({
        id: l.id,
        date: l.date,
        startTime: l.startTime,
        durationMin: l.durationMin,
        court: l.court,
        coachId: l.coachId,
        coachName: l.coachName,
        optionId: l.optionId,
        packageName: l.packageName,
        status: l.status,
        attendance: l.attendance || (l.status === "tamamlandi" ? "katildi" : l.status === "gelmedi" ? "katilmadi" : "bekliyor"),
        creditDeducted: Boolean(l.creditDeducted || l.status === "tamamlandi"),
        canModify: canModifyLesson24h(l)
      }));

    const totalCredits = Number(member.totalCredits || 0);
    const usedCredits = Number(member.usedCredits || 0);
    const remainingCredits = Math.max(0, totalCredits - usedCredits);

    return sendJson(res, 200, {
      member: {
        name: member.name,
        packageName: member.packageName,
        level: member.level,
        lessonType: member.lessonType,
        membershipStatus: member.membershipStatus,
        totalCredits,
        usedCredits,
        remainingCredits,
        homework: member.homework || null
      },
      lessons: memberLessons
    });
  }

  if (req.method === "POST" && pathname === "/api/public/cancel") {
    const body = await readJsonBody(req);
    const normPhone = normalizePhoneDigits(body.phone);
    const lesson = db.lessons.find(l => l.id === body.lessonId);
    if (!lesson) return sendJson(res, 404, { error: "Ders bulunamadı." });

    const member = db.members.find(m => m.id === lesson.memberId);
    const ownsLesson = normalizePhoneDigits(lesson.phone) === normPhone || (member && normalizePhoneDigits(member.phone) === normPhone);
    if (!ownsLesson) return sendJson(res, 403, { error: "Bu dersi iptal etme yetkiniz yok." });

    if (!canModifyLesson24h(lesson)) {
      return sendJson(res, 403, { error: "Derse 24 saatten az kaldığı için online iptal yapılamaz. Lütfen antrenörle iletişime geçin." });
    }

    lesson.status = "iptal";
    lesson.attendance = "bekliyor";
    const notification = pushNotification(db, {
      type: "cancel",
      title: "Müşteri Dersini İptal Etti",
      message: `${lesson.memberName}, ${lesson.date} saat ${lesson.startTime} dersini 24 saat kuralı içinde iptal etti.`,
      lessonId: lesson.id
    });
    saveDb(db);
    broadcastEvent("new_booking", { notification, lesson });
    return sendJson(res, 200, { ok: true, message: "Dersiniz iptal edildi ve saat tekrar boşa çıkarıldı." });
  }

  if (req.method === "POST" && pathname === "/api/public/reschedule") {
    const body = await readJsonBody(req);
    const normPhone = normalizePhoneDigits(body.phone);
    const newDate = normalizeText(body.date, 20);
    const newTime = normalizeText(body.startTime, 10);
    const lesson = db.lessons.find(l => l.id === body.lessonId);
    if (!lesson) return sendJson(res, 404, { error: "Ders bulunamadı." });

    const member = db.members.find(m => m.id === lesson.memberId);
    const ownsLesson = normalizePhoneDigits(lesson.phone) === normPhone || (member && normalizePhoneDigits(member.phone) === normPhone);
    if (!ownsLesson) return sendJson(res, 403, { error: "Bu dersi değiştirme yetkiniz yok." });

    if (!canModifyLesson24h(lesson)) {
      return sendJson(res, 403, { error: "Derse 24 saatten az kaldığı için online saat değişikliği yapılamaz." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate) || !/^\d{2}:\d{2}$/.test(newTime)) {
      return sendJson(res, 400, { error: "Geçersiz yeni tarih veya saat." });
    }
    if (lessonStartTimestamp(newDate, newTime) - Date.now() < 60 * 60 * 1000) {
      return sendJson(res, 400, { error: "Lütfen ileri bir tarih ve saat seçin." });
    }

    const slotEval = evaluateSlot(db, {
      date: newDate,
      startTime: newTime,
      durationMin: lesson.durationMin,
      coachId: lesson.coachId,
      court: lesson.court,
      optionId: lesson.optionId,
      ignoreLessonId: lesson.id
    });
    if (!slotEval.available) {
      return sendJson(res, 409, { error: `${newDate} saat ${newTime} dolu.` });
    }

    const oldStr = `${lesson.date} ${lesson.startTime}`;
    lesson.date = newDate;
    lesson.startTime = newTime;
    const notification = pushNotification(db, {
      type: "reschedule",
      title: "Müşteri Ders Saatini Değiştirdi",
      message: `${lesson.memberName}: ${oldStr} → ${newDate} ${newTime} olarak güncelledi.`,
      lessonId: lesson.id
    });
    saveDb(db);
    broadcastEvent("new_booking", { notification, lesson });
    return sendJson(res, 200, { ok: true, message: `Dersiniz ${newDate} saat ${newTime} olarak güncellendi.` });
  }

  // --- ADMIN AUTH ---
  if (req.method === "POST" && pathname === "/api/admin/login") {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      return sendJson(res, 429, { error: rate.message });
    }
    const body = await readJsonBody(req);
    if (!verifyPassword(String(body.password || ""), db.settings.coachPasswordHash)) {
      recordLoginFailure(ip);
      return sendJson(res, 401, { error: "Yönetici şifresi hatalı." });
    }
    loginAttempts.delete(ip);
    const token = signToken({ role: "admin" }, getSessionSecret(db));
    return sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": buildCookieHeader(req, token, 604800) }
    );
  }

  if (req.method === "POST" && pathname === "/api/admin/logout") {
    return sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": buildCookieHeader(req, "", 0) }
    );
  }

  // --- PROTECTED ADMIN ENDPOINTS ---
  if (pathname.startsWith("/api/admin/")) {
    const session = getAdminSession(req, db);
    if (!session) {
      return sendJson(res, 401, { error: "Yönetici oturumu gerekli." });
    }

    if (req.method === "GET" && pathname === "/api/admin/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive"
      });
      res.write(`event: connected\ndata: {"ok":true}\n\n`);
      sseClients.add(res);
      const keepAlive = setInterval(() => {
        try {
          res.write(": ping\n\n");
        } catch {
          clearInterval(keepAlive);
          sseClients.delete(res);
        }
      }, 25000);
      req.on("close", () => {
        clearInterval(keepAlive);
        sseClients.delete(res);
      });
      return;
    }

    if (req.method === "GET" && pathname === "/api/admin/dashboard") {
      return sendJson(res, 200, {
        settings: sanitizeAdminSettings(db.settings),
        lessonOptions: db.lessonOptions,
        members: db.members,
        lessons: db.lessons,
        payments: db.payments || [],
        notifications: db.notifications,
        videos: db.videos,
        aiPlans: db.aiPlans || []
      });
    }

    if (req.method === "POST" && pathname === "/api/admin/notifications/read-all") {
      for (const n of db.notifications) n.read = true;
      saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "PATCH" && pathname.startsWith("/api/admin/notifications/")) {
      const id = pathname.split("/").pop();
      const n = db.notifications.find(x => x.id === id);
      if (!n) return sendJson(res, 404, { error: "Bildirim bulunamadı." });
      n.read = true;
      saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "POST" && pathname === "/api/admin/lessons") {
      const body = await readJsonBody(req);
      const member = db.members.find(m => m.id === body.memberId);
      const isBlock = body.status === "bloke";
      const memberName = isBlock ? "Hoca Meşgul / Kapalı" : (member ? member.name : normalizeText(body.memberName, 80));
      const date = normalizeText(body.date, 20);
      const startTime = normalizeText(body.startTime, 10);
      const durationMin = Math.min(180, Math.max(30, Number(body.durationMin) || 60));
      const type = body.type === "grup" ? "grup" : "ozel";
      const coach = (db.settings.coaches || []).find(c => c.id === body.coachId) || db.settings.coaches?.[0] || { id: "coach-1", name: "Baş Antrenör" };
      const court = normalizeText(body.court, 40) || (db.settings.courts?.[0] || "Kort 1");
      const notes = normalizeText(body.notes, 300);
      const repeatWeeks = Math.min(12, Math.max(1, Number(body.repeatWeeks) || 1));

      if (!memberName || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startTime)) {
        return sendJson(res, 400, { error: "Öğrenci, geçerli gün ve saat zorunludur." });
      }

      const created = [];
      for (let w = 0; w < repeatWeeks; w += 1) {
        const lessonDate = addDaysToIsoDate(date, w * 7);
        if (type !== "grup" && isSlotBusy(db.lessons, lessonDate, startTime, durationMin, "", coach.id, court)) {
          return sendJson(res, 409, { error: `${lessonDate} ${startTime} saati (${coach.name} / ${court}) zaten dolu.` });
        }
        const lesson = {
          id: `les-${crypto.randomBytes(4).toString("hex")}`,
          memberId: member ? member.id : "",
          memberName,
          phone: member ? member.phone : normalizeText(body.phone, 30),
          membershipStatus: member ? member.membershipStatus : "eski",
          type,
          optionId: "",
          packageName: member ? member.packageName : (type === "grup" ? "Grup Dersi" : "Özel Ders"),
          coachId: coach.id,
          coachName: coach.name,
          title: isBlock ? `Kapalı Saat (${coach.name})` : `${type === "grup" ? "Grup Dersi" : "Özel Ders"} · ${memberName}`,
          date: lessonDate,
          startTime,
          durationMin,
          court,
          status: isBlock ? "bloke" : "onayli",
          attendance: "bekliyor",
          creditDeducted: false,
          notes,
          aiPlanId: ""
        };
        db.lessons.push(lesson);
        created.push(lesson);
      }
      saveDb(db);
      return sendJson(res, 201, { ok: true, created });
    }

    if (pathname.startsWith("/api/admin/lessons/")) {
      const id = pathname.split("/").pop();
      const idx = db.lessons.findIndex(l => l.id === id);
      if (idx === -1) return sendJson(res, 404, { error: "Ders bulunamadı." });

      if (req.method === "PATCH") {
        const body = await readJsonBody(req);
        const lesson = db.lessons[idx];
        const wasDeducted = Boolean(lesson.creditDeducted || lesson.status === "tamamlandi");

        const nextDate = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : lesson.date;
        const nextTime = body.startTime && /^\d{2}:\d{2}$/.test(body.startTime) ? body.startTime : lesson.startTime;
        const nextDur = body.durationMin ? Math.min(180, Math.max(30, Number(body.durationMin) || 60)) : lesson.durationMin;
        const nextCourt = body.court !== undefined ? (normalizeText(body.court, 40) || "Kort 1") : lesson.court;
        const nextCoach = body.coachId
          ? ((db.settings.coaches || []).find(c => c.id === body.coachId) || { id: lesson.coachId, name: lesson.coachName })
          : { id: lesson.coachId, name: lesson.coachName };

        let nextStatus = ["onayli", "beklemede", "tamamlandi", "gelmedi", "iptal", "bloke"].includes(body.status)
          ? body.status
          : lesson.status;
        let nextAttendance = ["bekliyor", "katildi", "katilmadi"].includes(body.attendance)
          ? body.attendance
          : (lesson.attendance || "bekliyor");

        if (body.attendance === "katildi") {
          nextStatus = "tamamlandi";
          nextAttendance = "katildi";
        } else if (body.attendance === "katilmadi") {
          nextStatus = "gelmedi";
          nextAttendance = "katilmadi";
        } else if (body.status === "tamamlandi" && !body.attendance) {
          nextAttendance = "katildi";
        } else if (body.status === "onayli" && !body.attendance) {
          nextAttendance = "bekliyor";
        }

        if (lesson.type !== "grup" && !["iptal", "gelmedi"].includes(nextStatus) &&
            isSlotBusy(db.lessons, nextDate, nextTime, nextDur, lesson.id, nextCoach.id, nextCourt)) {
          return sendJson(res, 409, { error: `${nextDate} ${nextTime} saatinde başka bir ders var.` });
        }

        lesson.date = nextDate;
        lesson.startTime = nextTime;
        lesson.durationMin = nextDur;
        lesson.court = nextCourt;
        lesson.coachId = nextCoach.id;
        lesson.coachName = nextCoach.name;
        lesson.status = nextStatus;
        lesson.attendance = nextAttendance;
        if (body.notes !== undefined) lesson.notes = normalizeText(body.notes, 300);
        if (body.aiPlanId !== undefined) lesson.aiPlanId = normalizeText(body.aiPlanId, 60);

        let shouldDeduct = wasDeducted;
        if (nextAttendance === "katildi" || nextStatus === "tamamlandi") {
          shouldDeduct = true;
        } else if (nextAttendance === "katilmadi" || nextStatus === "gelmedi") {
          shouldDeduct = body.deductCredit === true;
        } else if (["onayli", "beklemede", "iptal"].includes(nextStatus)) {
          shouldDeduct = false;
        }
        lesson.creditDeducted = shouldDeduct;

        if (lesson.memberId) {
          const member = db.members.find(m => m.id === lesson.memberId);
          if (member) {
            if (!wasDeducted && shouldDeduct) {
              member.usedCredits = Number(member.usedCredits || 0) + 1;
              const rem = Math.max(0, Number(member.totalCredits || 0) - Number(member.usedCredits || 0));
              if (rem <= 1) {
                const n = pushNotification(db, {
                  type: "low_credits",
                  title: "Paket Yenileme Uyarısı",
                  message: `${member.name} için kalan ders hakkı ${rem} adet kaldı!`,
                  lessonId: lesson.id
                });
                broadcastEvent("new_booking", { notification: n, lesson });
              }
            } else if (wasDeducted && !shouldDeduct) {
              member.usedCredits = Math.max(0, Number(member.usedCredits || 0) - 1);
            }
            if (body.promoteMember && member.membershipStatus === "yeni") {
              member.membershipStatus = "eski";
              lesson.membershipStatus = "eski";
            }
          }
        }
        saveDb(db);
        return sendJson(res, 200, { ok: true, lesson });
      }

      if (req.method === "DELETE") {
        db.lessons.splice(idx, 1);
        saveDb(db);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (req.method === "POST" && pathname === "/api/admin/members") {
      const body = await readJsonBody(req);
      const name = normalizeText(body.name, 80);
      if (!name) return sendJson(res, 400, { error: "Üye adı zorunludur." });
      const packagePrice = Math.max(0, Number(body.packagePrice) || 0);
      const paidAmount = Math.max(0, Number(body.paidAmount) || 0);
      const paymentStatus = paidAmount >= packagePrice && packagePrice > 0
        ? "odendi"
        : paidAmount > 0 ? "kismi" : "bekliyor";

      const member = {
        id: `mem-${crypto.randomBytes(4).toString("hex")}`,
        name,
        phone: normalizeText(body.phone, 30),
        membershipStatus: body.membershipStatus === "yeni" ? "yeni" : "eski",
        lessonType: body.lessonType === "grup" ? "grup" : "ozel",
        level: normalizeText(body.level, 40) || "Başlangıç",
        packageName: normalizeText(body.packageName, 80) || "4'lü Özel Ders Paketi",
        packagePrice,
        paidAmount,
        paymentStatus,
        paymentMethod: normalizeText(body.paymentMethod, 40),
        totalCredits: Math.max(0, Number(body.totalCredits) || 4),
        usedCredits: Math.max(0, Number(body.usedCredits) || 0),
        notes: normalizeText(body.notes, 300),
        homework: null,
        createdAt: new Date().toISOString()
      };
      db.members.unshift(member);
      if (paidAmount > 0) {
        if (!Array.isArray(db.payments)) db.payments = [];
        db.payments.unshift({
          id: `pay-${crypto.randomBytes(4).toString("hex")}`,
          memberId: member.id,
          memberName: member.name,
          amount: paidAmount,
          method: member.paymentMethod || "Nakit",
          note: `${member.packageName} ödemesi`,
          date: new Date().toISOString().slice(0, 10)
        });
      }
      saveDb(db);
      return sendJson(res, 201, { ok: true, member });
    }

    if (pathname.startsWith("/api/admin/members/")) {
      const id = pathname.split("/").pop();
      const idx = db.members.findIndex(m => m.id === id);
      if (idx === -1) return sendJson(res, 404, { error: "Üye bulunamadı." });

      if (req.method === "PATCH") {
        const body = await readJsonBody(req);
        const m = db.members[idx];
        if (body.membershipStatus === "yeni" || body.membershipStatus === "eski") {
          m.membershipStatus = body.membershipStatus;
          for (const l of db.lessons) {
            if (l.memberId === m.id) l.membershipStatus = m.membershipStatus;
          }
        }
        if (body.totalCredits !== undefined) m.totalCredits = Math.max(0, Number(body.totalCredits) || 0);
        if (body.usedCredits !== undefined) m.usedCredits = Math.max(0, Number(body.usedCredits) || 0);
        if (body.notes !== undefined) m.notes = normalizeText(body.notes, 300);
        if (body.packagePrice !== undefined) m.packagePrice = Math.max(0, Number(body.packagePrice) || 0);
        if (body.paidAmount !== undefined) m.paidAmount = Math.max(0, Number(body.paidAmount) || 0);
        if (body.paymentMethod !== undefined) m.paymentMethod = normalizeText(body.paymentMethod, 40);
        if (["odendi", "kismi", "bekliyor"].includes(body.paymentStatus)) m.paymentStatus = body.paymentStatus;
        saveDb(db);
        return sendJson(res, 200, { ok: true, member: m });
      }

      if (req.method === "DELETE") {
        db.members.splice(idx, 1);
        saveDb(db);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (req.method === "POST" && pathname === "/api/admin/payments") {
      const body = await readJsonBody(req);
      const member = db.members.find(m => m.id === body.memberId);
      const amount = Math.max(0, Number(body.amount) || 0);
      if (!member || amount <= 0) {
        return sendJson(res, 400, { error: "Üye ve geçerli tutar zorunludur." });
      }
      const method = normalizeText(body.method, 40) || "Nakit";
      const note = normalizeText(body.note, 200) || `${member.packageName} tahsilatı`;
      member.paidAmount = Number(member.paidAmount || 0) + amount;
      member.paymentMethod = method;
      if (member.packagePrice > 0 && member.paidAmount >= member.packagePrice) {
        member.paymentStatus = "odendi";
      } else {
        member.paymentStatus = "kismi";
      }
      if (!Array.isArray(db.payments)) db.payments = [];
      const payment = {
        id: `pay-${crypto.randomBytes(4).toString("hex")}`,
        memberId: member.id,
        memberName: member.name,
        amount,
        method,
        note,
        date: new Date().toISOString().slice(0, 10)
      };
      db.payments.unshift(payment);
      saveDb(db);
      return sendJson(res, 201, { ok: true, payment, member });
    }

    if (req.method === "PUT" && pathname === "/api/admin/options") {
      const body = await readJsonBody(req);
      if (!Array.isArray(body.lessonOptions)) {
        return sendJson(res, 400, { error: "Geçersiz ders seçenekleri." });
      }
      db.lessonOptions = body.lessonOptions.map(o => ({
        id: normalizeText(o.id, 60) || `opt-${crypto.randomBytes(4).toString("hex")}`,
        category: o.category === "grup" ? "grup" : "ozel",
        name: normalizeText(o.name, 80) || "Tenis Dersi",
        price: Math.max(0, Number(o.price) || 0),
        durationMin: Math.min(180, Math.max(30, Number(o.durationMin) || 60)),
        unit: normalizeText(o.unit, 60),
        credits: Math.max(1, Number(o.credits) || 1),
        maxCapacity: o.category === "grup" ? Math.max(2, Number(o.maxCapacity) || 4) : 1,
        badge: normalizeText(o.badge, 30),
        description: normalizeText(o.description, 250),
        features: Array.isArray(o.features) ? o.features.map(f => normalizeText(f, 80)).filter(Boolean) : [],
        highlighted: Boolean(o.highlighted),
        active: o.active !== false
      }));
      saveDb(db);
      return sendJson(res, 200, { ok: true, lessonOptions: db.lessonOptions });
    }

    if (req.method === "POST" && pathname === "/api/admin/videos/upload") {
      const { fields, files } = await parseMultipart(req);
      const title = normalizeText(fields.title, 100);
      const category = normalizeText(fields.category, 50) || "Genel Isınma";
      const duration = normalizeText(fields.duration, 30) || "4 dk";
      const description = normalizeText(fields.description, 400);
      const visibleOnPublic = fields.visibleOnPublic !== "false";
      const externalUrl = normalizeText(fields.externalUrl, 300);
      const steps = String(fields.steps || "").split("\n").map(s => s.trim()).filter(Boolean).slice(0, 8);

      if (!title) return sendJson(res, 400, { error: "Başlık zorunludur." });

      let sourceType = "guide";
      let url = "";
      if (files.length > 0) {
        const file = files[0];
        if (!ALLOWED_VIDEO_EXTS.has(file.ext)) {
          return sendJson(res, 400, { error: "Yalnızca .mp4, .webm, .mov veya .m4v yüklenebilir." });
        }
        fs.writeFileSync(path.join(UPLOADS_DIR, file.safeName), file.data);
        sourceType = "upload";
        url = `/uploads/${file.safeName}`;
      } else if (externalUrl) {
        if (!/^https?:\/\//i.test(externalUrl)) {
          return sendJson(res, 400, { error: "Video linki http:// veya https:// ile başlamalıdır." });
        }
        sourceType = "url";
        url = externalUrl;
      }

      const video = {
        id: `vid-${crypto.randomBytes(4).toString("hex")}`,
        title,
        category,
        duration,
        description,
        steps,
        sourceType,
        url,
        visibleOnPublic,
        createdAt: new Date().toISOString()
      };
      db.videos.unshift(video);
      saveDb(db);
      return sendJson(res, 201, { ok: true, video });
    }

    if (pathname.startsWith("/api/admin/videos/")) {
      const id = pathname.split("/").pop();
      const idx = db.videos.findIndex(v => v.id === id);
      if (idx === -1) return sendJson(res, 404, { error: "Video bulunamadı." });

      if (req.method === "PATCH") {
        const body = await readJsonBody(req);
        if (body.visibleOnPublic !== undefined) db.videos[idx].visibleOnPublic = Boolean(body.visibleOnPublic);
        saveDb(db);
        return sendJson(res, 200, { ok: true, video: db.videos[idx] });
      }
      if (req.method === "DELETE") {
        const [removed] = db.videos.splice(idx, 1);
        if (removed.sourceType === "upload" && removed.url.startsWith("/uploads/")) {
          const p = path.join(UPLOADS_DIR, path.basename(removed.url));
          if (fs.existsSync(p)) fs.unlinkSync(p);
        }
        saveDb(db);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (req.method === "POST" && pathname === "/api/admin/ai/generate") {
      const body = await readJsonBody(req);
      const plan = await generateTrainingPlan(db, {
        studentName: normalizeText(body.studentName, 80),
        level: normalizeText(body.level, 40),
        focus: normalizeText(body.focus, 80),
        durationMin: Number(body.durationMin) || 60,
        equipment: normalizeText(body.equipment, 120),
        lessonId: normalizeText(body.lessonId, 60)
      });

      if (!Array.isArray(db.aiPlans)) db.aiPlans = [];
      db.aiPlans.unshift(plan);
      if (db.aiPlans.length > 30) db.aiPlans = db.aiPlans.slice(0, 30);

      if (plan.lessonId) {
        const lesson = db.lessons.find(l => l.id === plan.lessonId);
        if (lesson) lesson.aiPlanId = plan.id;
      }

      saveDb(db);
      return sendJson(res, 201, { ok: true, plan });
    }

    if (req.method === "POST" && pathname === "/api/admin/ai/share") {
      const body = await readJsonBody(req);
      const plan = (db.aiPlans || []).find(p => p.id === body.planId);
      const member = db.members.find(m => m.id === body.memberId || m.name.toLowerCase() === String(plan?.studentName || "").toLowerCase());
      if (!plan || !member) {
        return sendJson(res, 400, { error: "Paylaşmak için kayıtlı bir öğrenci ve AI planı seçin." });
      }
      member.homework = {
        title: plan.title,
        warmupName: plan.warmup?.name || "",
        warmupBlocks: plan.warmup?.blocks || [],
        coachTip: plan.coachTip || "",
        sharedAt: new Date().toISOString()
      };
      saveDb(db);
      return sendJson(res, 200, { ok: true, memberName: member.name });
    }

    if (req.method === "DELETE" && pathname.startsWith("/api/admin/ai/")) {
      const id = pathname.split("/").pop();
      db.aiPlans = (db.aiPlans || []).filter(p => p.id !== id);
      saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "PUT" && pathname === "/api/admin/settings") {
      const body = await readJsonBody(req);
      if (body.academyName) db.settings.academyName = normalizeText(body.academyName, 80);
      if (body.subtitle !== undefined) db.settings.subtitle = normalizeText(body.subtitle, 100);
      if (body.tagline !== undefined) db.settings.tagline = normalizeText(body.tagline, 250);
      if (body.coachName) db.settings.coachName = normalizeText(body.coachName, 80);
      if (body.location !== undefined) db.settings.location = normalizeText(body.location, 100);
      if (body.phone !== undefined) db.settings.phone = normalizeText(body.phone, 40);
      if (body.instagram !== undefined) db.settings.instagram = normalizeText(body.instagram, 50);
      if (body.workStartHour !== undefined) db.settings.workStartHour = Math.max(6, Math.min(18, Number(body.workStartHour) || 9));
      if (body.workEndHour !== undefined) db.settings.workEndHour = Math.max(db.settings.workStartHour + 1, Math.min(23, Number(body.workEndHour) || 22));
      if (Array.isArray(body.courts) && body.courts.length) {
        db.settings.courts = body.courts.map(c => normalizeText(c, 40)).filter(Boolean);
      }
      if (Array.isArray(body.coaches) && body.coaches.length) {
        db.settings.coaches = body.coaches
          .map((c, i) => ({
            id: normalizeText(c.id, 40) || `coach-${i + 1}`,
            name: normalizeText(c.name, 60),
            specialty: normalizeText(c.specialty, 80)
          }))
          .filter(c => c.name);
        if (db.settings.coaches[0]) db.settings.coachName = db.settings.coaches[0].name;
      }
      if (body.geminiApiKey !== undefined && body.geminiApiKey !== "__KEEP__") {
        db.settings.geminiApiKey = normalizeText(body.geminiApiKey, 200);
      }
      if (body.newPassword && String(body.newPassword).trim().length >= 4) {
        db.settings.coachPasswordHash = hashPassword(String(body.newPassword).trim());
      }
      saveDb(db);
      return sendJson(res, 200, { ok: true, settings: sanitizeAdminSettings(db.settings) });
    }
  }

  return sendJson(res, 404, { error: "API uç noktası bulunamadı." });
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = urlObj.pathname;

    if (pathname === "/healthz") {
      return sendJson(res, 200, { ok: true, storage: getStorageMode() });
    }

    if (pathname.startsWith("/api/")) {
      await handleApi(req, res, urlObj);
      return;
    }

    if (pathname.startsWith("/uploads/")) {
      serveVideoFile(req, res, path.join(UPLOADS_DIR, path.basename(pathname)));
      return;
    }

    if (pathname === "/" || pathname === "/vitrin") {
      serveStaticFile(res, path.join(PUBLIC_DIR, "index.html"));
      return;
    }

    if (pathname === "/yonetim" || pathname === "/hoca" || pathname === "/yonetim/" || pathname === "/hoca/") {
      serveStaticFile(res, path.join(PUBLIC_DIR, "yonetim.html"));
      return;
    }

    const rel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
    const target = path.join(PUBLIC_DIR, rel);
    if (!target.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end();
      return;
    }
    serveStaticFile(res, target);
  } catch (err) {
    console.error("İstek hatası:", err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || "Sunucu hatası" });
    }
  }
});

initStore().then(() => {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`\nTürkbey Tenis Academy Platformu çalışıyor (${getStorageMode()}):`);
    console.log(`  Müşteri Vitrini  : http://localhost:${PORT}`);
    console.log(`  Yönetici Paneli  : http://localhost:${PORT}/yonetim`);
    for (const list of Object.values(os.networkInterfaces())) {
      for (const n of list || []) {
        if (n.family === "IPv4" && !n.internal) {
          console.log(`  Telefondan Vitrin: http://${n.address}:${PORT}`);
          console.log(`  Telefondan Panel : http://${n.address}:${PORT}/yonetim`);
        }
      }
    }
  });
});
