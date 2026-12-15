const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { hashPassword } = require("./auth");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, "..", "uploads");
const DB_PATH = path.join(DATA_DIR, "db.json");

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
      subtitle: "Kort Tenisi Eğitimi · Özel & Grup Dersleri",
      tagline: "Her yaştan ve her seviyeden sporcular için sistemli tenis eğitimi, birebir teknik gelişim ve grup antrenmanları.",
      coachName: "Baş Antrenör",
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
        unit: "4 × 60 dk / 3-4 Kişi",
        credits: 4,
        badge: "Sosyal",
        description: "Aynı seviyedeki yetişkinlerle keyifli ralli, puan oyunu ve temel teknik eğitimi.",
        features: ["Seviyeye göre grup eşleştirmesi", "Tüm toplar ve ekipmanlar dahil", "Hafta içi akşam / hafta sonu"],
        highlighted: true,
        active: true
      },
      {
        id: "opt-grup-cocuk",
        category: "grup",
        name: "Çocuk & Genç Tenis Akademisi",
        price: 2800,
        durationMin: 60,
        unit: "4 × 60 dk / 6-15 Yaş",
        credits: 4,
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
        unit: "60 dk / 2 Kişi Toplam",
        credits: 1,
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
        totalCredits: 4,
        usedCredits: 2,
        notes: "Servis & file önü vole kombinasyonu çalışılıyor.",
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
        totalCredits: 8,
        usedCredits: 3,
        notes: "Her gün 14:00 saatini tercih ediyor.",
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
        totalCredits: 4,
        usedCredits: 1,
        notes: "3 kişilik grup — çapraz ralli ve çiftler pozisyonu.",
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
        packageName: "8'li Özel Ders Paketi",
        title: "Özel Ders · Zeynep Aydın",
        date: today,
        startTime: "14:00",
        durationMin: 60,
        court: "Kort 1",
        status: "onayli",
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
        packageName: "4'lü Özel Ders Paketi",
        title: "Özel Ders · Emre Karahan",
        date: today,
        startTime: "18:00",
        durationMin: 60,
        court: "Kort 1",
        status: "onayli",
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
        packageName: "Yetişkin Grup Dersi",
        title: "Grup Dersi · Yetişkin",
        date: tomorrow,
        startTime: "19:00",
        durationMin: 60,
        court: "Kort 2",
        status: "onayli",
        notes: "Çiftler maç simülasyonu",
        aiPlanId: ""
      },
      {
        id: "les-4",
        memberId: "mem-1",
        memberName: "Emre Karahan",
        phone: "0532 111 22 33",
        membershipStatus: "eski",
        type: "ozel",
        packageName: "4'lü Özel Ders Paketi",
        title: "Özel Ders · Emre Karahan",
        date: day2,
        startTime: "14:00",
        durationMin: 60,
        court: "Kort 1",
        status: "onayli",
        notes: "Servis & return",
        aiPlanId: ""
      }
    ],
    notifications: [
      {
        id: "notif-seed-1",
        type: "system",
        title: "Türkbey Tenis Academy Paneli Hazır",
        message: "Bugün 14:00 ve 18:00 saatleri takvimde dolu olduğu için müşteri vitrininde otomatik kapalı görünür.",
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

function loadDb() {
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    const initial = createSeedData();
    saveDb(initial);
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}

function saveDb(db) {
  ensureDirs();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpPath, DB_PATH);
}

module.exports = { UPLOADS_DIR, loadDb, saveDb, formatDateOffset };
