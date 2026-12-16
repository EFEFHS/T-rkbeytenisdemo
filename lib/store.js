const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { hashPassword } = require("./auth");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, "..", "uploads");
const DB_PATH = path.join(DATA_DIR, "db.json");

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || "";

let memoryCache = null;
let supabaseSyncQueue = Promise.resolve();

function isSupabaseEnabled() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

function getStorageMode() {
  return isSupabaseEnabled() ? "supabase" : "local";
}

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function formatDateOffset(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function createSeedData() {
  const today = formatDateOffset(0);
  const tomorrow = formatDateOffset(1);
  const day2 = formatDateOffset(2);

  return {
    secret: crypto.randomBytes(32).toString("hex"),
    settings: {
      academyName: "Türkbey Tenis Academy",
      subtitle: "Kort Tenisi Eğitimi · Özel & Grup",
      tagline: "Her yaştan ve her seviyeden sporcular için sistemli tenis eğitimi, birebir teknik gelişim ve grup antrenmanları.",
      coachName: "Oğuz Hoca",
      coaches: [
        { id: "coach-1", name: "Oğuz Hoca", specialty: "Baş Antrenör · Özel & Performans" },
        { id: "coach-2", name: "Gülçin Hoca", specialty: "Grup & Altyapı Antrenörü" }
      ],
      courts: ["Kort 1", "Kort 2"],
      location: "Türkbey Tenis Kortları",
      phone: "0555 000 00 00",
      instagram: "@turkbeytenisacademy",
      workStartHour: 9,
      workEndHour: 22,
      slotMinutes: 60,
      geminiApiKey: process.env.GEMINI_API_KEY || "",
      coachPasswordHash: hashPassword(process.env.ADMIN_PASSWORD || "turkbey123")
    },
    lessonOptions: [
      {
        id: "opt-ozel-tek",
        category: "ozel",
        name: "Birebir Özel Ders (Tek Seans)",
        price: 1500,
        durationMin: 60,
        unit: "60 dk / 1 Kişi",
        credits: 1,
        maxCapacity: 1,
        badge: "En Esnek",
        description: "Forehand, backhand, servis ve ayak çalışmasına odaklanan birebir kort antrenmanı.",
        features: ["Kort & antrenman topları dahil", "Seviye analizi & teknik düzeltme", "Raket temini (gerekirse)"],
        highlighted: false,
        active: true
      },
      {
        id: "opt-ozel-4",
        category: "ozel",
        name: "4'lü Özel Ders Paketi",
        price: 5400,
        durationMin: 60,
        unit: "4 × 60 dk / Aylık",
        credits: 4,
        maxCapacity: 1,
        badge: "Popüler",
        description: "Haftada 1 gün düzenli özel ders ile hızlı ve kalıcı teknik gelişim programı.",
        features: ["Seans başı avantajlı fiyat", "Haftalık sabit saat önceliği", "Kişiye özel ısınma planı"],
        highlighted: true,
        active: true
      },
      {
        id: "opt-ozel-8",
        category: "ozel",
        name: "8'li Özel Ders Paketi",
        price: 10000,
        durationMin: 60,
        unit: "8 × 60 dk / Aylık",
        credits: 8,
        maxCapacity: 1,
        badge: "Performans",
        description: "Haftada 2 gün yoğun vuruş tekrarı, kondisyon ve maç taktiği çalışması.",
        features: ["Maç simülasyonu & puan oyunu", "Esnek telafi dersi imkanı", "Haftalık gelişim takibi"],
        highlighted: false,
        active: true
      },
      {
        id: "opt-grup-yetiskin",
        category: "grup",
        name: "Yetişkin Grup Dersi",
        price: 3200,
        durationMin: 60,
        unit: "4 × 60 dk / Maks. 4 Kişi",
        credits: 4,
        maxCapacity: 4,
        badge: "Sosyal",
        description: "Aynı seviyedeki yetişkinlerle keyifli ralli, puan oyunu ve temel teknik eğitimi.",
        features: ["Kontenjanlı 4 kişilik grup", "Tüm toplar ve ekipmanlar dahil", "Hafta içi akşam / hafta sonu"],
        highlighted: true,
        active: true
      },
      {
        id: "opt-grup-cocuk",
        category: "grup",
        name: "Çocuk & Genç Tenis Akademisi",
        price: 2800,
        durationMin: 60,
        unit: "4 × 60 dk / Maks. 6 Kişi",
        credits: 4,
        maxCapacity: 6,
        badge: "Altyapı",
        description: "Yaşa uygun toplarla el-göz koordinasyonu, çeviklik ve oyun odaklı temel tenis eğitimi.",
        features: ["Kırmızı, turuncu ve yeşil top grupları", "Oyun & refleks drilleri", "Disiplin ve spor kültürü"],
        highlighted: false,
        active: true
      },
      {
        id: "opt-partner",
        category: "grup",
        name: "2 Kişilik Partner / Aile Dersi",
        price: 2100,
        durationMin: 60,
        unit: "60 dk / Maks. 2 Kişi",
        credits: 1,
        maxCapacity: 2,
        badge: "Yarı Özel",
        description: "Eşiniz, arkadaşınız veya çocuğunuzla aynı kortta paylaşabileceğiniz yarı özel ders.",
        features: ["Karşılıklı ralli & çiftler taktiği", "Ortak saat belirleme", "Kort & top dahil"],
        highlighted: false,
        active: true
      }
    ],
    members: [
      {
        id: "mem-1",
        name: "Emre Karahan",
        phone: "0532 111 22 33",
        membershipStatus: "eski",
        lessonType: "ozel",
        level: "Orta",
        packageName: "4'lü Özel Ders Paketi",
        packagePrice: 5400,
        paidAmount: 5400,
        paymentStatus: "odendi",
        paymentMethod: "IBAN / Havale",
        totalCredits: 4,
        usedCredits: 2,
        notes: "Servis & file önü vole kombinasyonu çalışılıyor.",
        homework: null,
        createdAt: new Date(Date.now() - 20 * 86400000).toISOString()
      },
      {
        id: "mem-2",
        name: "Zeynep Aydın",
        phone: "0533 222 33 44",
        membershipStatus: "eski",
        lessonType: "ozel",
        level: "Başlangıç",
        packageName: "8'li Özel Ders Paketi",
        packagePrice: 10000,
        paidAmount: 5000,
        paymentStatus: "kismi",
        paymentMethod: "Nakit",
        totalCredits: 8,
        usedCredits: 7,
        notes: "Her gün 14:00 saatini tercih ediyor. Son 1 dersi kaldı!",
        homework: null,
        createdAt: new Date(Date.now() - 32 * 86400000).toISOString()
      },
      {
        id: "mem-3",
        name: "Yetişkin Akşam Grubu",
        phone: "0542 333 44 55",
        membershipStatus: "eski",
        lessonType: "grup",
        level: "Orta",
        packageName: "Yetişkin Grup Dersi",
        packagePrice: 3200,
        paidAmount: 0,
        paymentStatus: "bekliyor",
        paymentMethod: "",
        totalCredits: 4,
        usedCredits: 1,
        notes: "3 kişilik grup — çapraz ralli ve çiftler pozisyonu.",
        homework: null,
        createdAt: new Date(Date.now() - 14 * 86400000).toISOString()
      }
    ],
    lessons: [
      {
        id: "les-1",
        memberId: "mem-2",
        memberName: "Zeynep Aydın",
        phone: "0533 222 33 44",
        membershipStatus: "eski",
        type: "ozel",
        optionId: "opt-ozel-8",
        packageName: "8'li Özel Ders Paketi",
        coachId: "coach-1",
        coachName: "Oğuz Hoca",
        title: "Özel Ders · Zeynep Aydın",
        date: today,
        startTime: "14:00",
        durationMin: 60,
        court: "Kort 1",
        status: "onayli",
        attendance: "bekliyor",
        creditDeducted: false,
        notes: "Hocanın mevcut 14:00 dersi (Vitrinde otomatik Dolu görünür)",
        aiPlanId: ""
      },
      {
        id: "les-2",
        memberId: "mem-1",
        memberName: "Emre Karahan",
        phone: "0532 111 22 33",
        membershipStatus: "eski",
        type: "ozel",
        optionId: "opt-ozel-4",
        packageName: "4'lü Özel Ders Paketi",
        coachId: "coach-1",
        coachName: "Oğuz Hoca",
        title: "Özel Ders · Emre Karahan",
        date: today,
        startTime: "18:00",
        durationMin: 60,
        court: "Kort 1",
        status: "onayli",
        attendance: "bekliyor",
        creditDeducted: false,
        notes: "Topspin forehand tutarlılık çalışması",
        aiPlanId: ""
      },
      {
        id: "les-3",
        memberId: "mem-3",
        memberName: "Yetişkin Akşam Grubu",
        phone: "0542 333 44 55",
        membershipStatus: "eski",
        type: "grup",
        optionId: "opt-grup-yetiskin",
        packageName: "Yetişkin Grup Dersi",
        coachId: "coach-2",
        coachName: "Gülçin Hoca",
        title: "Grup Dersi · Yetişkin",
        date: tomorrow,
        startTime: "19:00",
        durationMin: 60,
        court: "Kort 2",
        status: "onayli",
        attendance: "bekliyor",
        creditDeducted: false,
        notes: "Çiftler maç simülasyonu (Kontenjanlı grup)",
        aiPlanId: ""
      },
      {
        id: "les-4",
        memberId: "mem-1",
        memberName: "Emre Karahan",
        phone: "0532 111 22 33",
        membershipStatus: "eski",
        type: "ozel",
        optionId: "opt-ozel-4",
        packageName: "4'lü Özel Ders Paketi",
        coachId: "coach-1",
        coachName: "Oğuz Hoca",
        title: "Özel Ders · Emre Karahan",
        date: day2,
        startTime: "14:00",
        durationMin: 60,
        court: "Kort 1",
        status: "onayli",
        attendance: "bekliyor",
        creditDeducted: false,
        notes: "Servis & return",
        aiPlanId: ""
      }
    ],
    payments: [
      {
        id: "pay-1",
        memberId: "mem-1",
        memberName: "Emre Karahan",
        amount: 5400,
        method: "IBAN / Havale",
        note: "4'lü Özel Ders Paketi peşin ödeme",
        date: formatDateOffset(-10)
      },
      {
        id: "pay-2",
        memberId: "mem-2",
        memberName: "Zeynep Aydın",
        amount: 5000,
        method: "Nakit",
        note: "8'li Özel Ders Paketi ilk taksit",
        date: formatDateOffset(-5)
      }
    ],
    notifications: [
      {
        id: "notif-seed-1",
        type: "system",
        title: "Türkbey Tenis Academy Paneli Hazır",
        message: "Çoklu antrenör/kort, grup kontenjanı, kasa takibi ve yoklama sistemi aktif.",
        lessonId: "les-1",
        read: false,
        createdAt: new Date().toISOString()
      }
    ],
    videos: [
      {
        id: "vid-1",
        title: "Dinamik Omuz & Servis Isınması",
        category: "Omuz & Servis",
        duration: "4 dk",
        description: "Servis ve smaç öncesi rotator cuff aktivasyonu ve omuz mobilizasyon serisi.",
        steps: [
          "10 ileri / 10 geri kontrollü kol çevirme",
          "Dirsek 90° dışa rotasyon (2 × 12 tekrar)",
          "Raketle yavaş servis salınımı (10 tekrar)"
        ],
        sourceType: "guide",
        url: "",
        visibleOnPublic: true,
        createdAt: new Date().toISOString()
      },
      {
        id: "vid-2",
        title: "Split-Step & Kort İçi Ayak Çabukluğu",
        category: "Ayak Çalışması",
        duration: "5 dk",
        description: "Baseline üzerinde yan kayma, çapraz adım ve vuruş öncesi patlayıcı split-step ritmi.",
        steps: [
          "Çizgi üzerinde 30 sn hızlı ayak dokunuşu",
          "Yan shuffle + split-step zıplaması (4 × 20 sn)",
          "Öne kısa sprint ve geri denge adımı"
        ],
        sourceType: "guide",
        url: "",
        visibleOnPublic: true,
        createdAt: new Date().toISOString()
      }
    ],
    aiPlans: []
  };
}

function migrateDb(db) {
  if (!db.settings) db.settings = {};
  if (!Array.isArray(db.settings.coaches) || !db.settings.coaches.length) {
    db.settings.coaches = [
      { id: "coach-1", name: db.settings.coachName || "Oğuz Hoca", specialty: "Baş Antrenör · Özel & Performans" },
      { id: "coach-2", name: "Gülçin Hoca", specialty: "Grup & Altyapı Antrenörü" }
    ];
  }
  if (!Array.isArray(db.settings.courts) || !db.settings.courts.length) {
    db.settings.courts = ["Kort 1", "Kort 2"];
  }
  for (const o of db.lessonOptions || []) {
    if (!o.maxCapacity) {
      o.maxCapacity = o.category === "grup" ? 4 : 1;
    }
  }
  for (const m of db.members || []) {
    if (m.packagePrice === undefined) {
      const matched = (db.lessonOptions || []).find(o => o.name === m.packageName);
      m.packagePrice = matched ? matched.price : 0;
    }
    if (m.paidAmount === undefined) m.paidAmount = m.paymentStatus === "odendi" ? m.packagePrice : 0;
    if (!m.paymentStatus) m.paymentStatus = m.paidAmount >= m.packagePrice && m.packagePrice > 0 ? "odendi" : "bekliyor";
    if (m.paymentMethod === undefined) m.paymentMethod = "";
    if (m.homework === undefined) m.homework = null;
  }
  const defaultCoach = db.settings.coaches[0];
  for (const l of db.lessons || []) {
    if (!l.coachId) l.coachId = defaultCoach.id;
    if (!l.coachName) l.coachName = defaultCoach.name;
    if (!l.attendance) l.attendance = l.status === "tamamlandi" ? "katildi" : l.status === "gelmedi" ? "katilmadi" : "bekliyor";
    if (l.creditDeducted === undefined) l.creditDeducted = l.status === "tamamlandi";
  }
  if (!Array.isArray(db.payments)) db.payments = [];
  if (!Array.isArray(db.aiPlans)) db.aiPlans = [];
  if (!Array.isArray(db.notifications)) db.notifications = [];
  if (!Array.isArray(db.videos)) db.videos = [];
  return db;
}

async function fetchSupabaseState() {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/app_state?id=eq.main&select=payload`, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`
    }
  });
  if (!res.ok) throw new Error(`Supabase okuma hatası: ${res.status}`);
  const rows = await res.json();
  return rows && rows[0] ? rows[0].payload : null;
}

async function pushSupabaseState(db) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/app_state`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates"
    },
    body: JSON.stringify({
      id: "main",
      payload: db,
      updated_at: new Date().toISOString()
    })
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Supabase yazma hatası: ${res.status} ${txt}`);
  }
}

async function initStore() {
  ensureDirs();
  if (isSupabaseEnabled()) {
    try {
      const remote = await fetchSupabaseState();
      if (remote) {
        memoryCache = migrateDb(remote);
        saveLocalFile(memoryCache);
        console.log("Bulut Veritabanı: Supabase bağlantısı aktif ve veri yüklendi.");
        return memoryCache;
      }
      const initial = fs.existsSync(DB_PATH)
        ? migrateDb(JSON.parse(fs.readFileSync(DB_PATH, "utf8")))
        : createSeedData();
      memoryCache = initial;
      saveLocalFile(initial);
      await pushSupabaseState(initial);
      console.log("Bulut Veritabanı: Supabase başlangıç verisi oluşturuldu.");
      return memoryCache;
    } catch (err) {
      console.error("Supabase başlatma hatası (yerel dosyaya düşülüyor):", err.message);
    }
  }
  return loadDb();
}

function saveLocalFile(db) {
  ensureDirs();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpPath, DB_PATH);
}

function loadDb() {
  if (memoryCache) return memoryCache;
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    const initial = createSeedData();
    memoryCache = initial;
    saveLocalFile(initial);
    return initial;
  }
  const parsed = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
  memoryCache = migrateDb(parsed);
  return memoryCache;
}

function saveDb(db) {
  memoryCache = db;
  saveLocalFile(db);
  if (isSupabaseEnabled()) {
    const snapshot = JSON.parse(JSON.stringify(db));
    supabaseSyncQueue = supabaseSyncQueue
      .then(() => pushSupabaseState(snapshot))
      .catch(err => console.error("Supabase senkronizasyon hatası:", err.message));
  }
}

module.exports = {
  UPLOADS_DIR,
  initStore,
  loadDb,
  saveDb,
  formatDateOffset,
  getStorageMode
};
