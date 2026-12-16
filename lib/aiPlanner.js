const crypto = require("crypto");

const WARMUP_BANK = [
  {
    id: "wu-1",
    focusTags: ["all", "ayak", "mac"],
    name: "Çizgi Üstü Ritmik Ayak & Split-Step Serisi",
    duration: "10 dk",
    blocks: [
      "2 dk hafif kort çevresi koşu + yan gallop (sağ ve sol)",
      "Baseline çizgisinde 3 × 20 sn hızlı ayak dokunuşu (pogo hop)",
      "Servis çizgisinden fileye 4 adet hızlanan split-step + gölge forehand",
      "Kalça açıcı yürüyüş (world's greatest stretch) her bacak 6 tekrar"
    ]
  },
  {
    id: "wu-2",
    focusTags: ["all", "servis", "forehand"],
    name: "Rotator Cuff, Gövde Rotasyonu & Bilek Aktivasyonu",
    duration: "10 dk",
    blocks: [
      "Kollar yanlarda küçükten büyüğe 15 ileri / 15 geri daire",
      "Direnç bandı veya raketle 2 × 12 dış omuz rotasyonu",
      "Raket iki elle tutulup gövde rotasyonlu lunge yürüyüşü (12 adım)",
      "Bilek fleksiyon/ekstansiyon esnetme ve hafif sekiz çizme (30 sn)"
    ]
  },
  {
    id: "wu-3",
    focusTags: ["all", "ayak", "vole"],
    name: "Koni Çeviklik & Reaksiyon Isınması",
    duration: "12 dk",
    blocks: [
      "T-koni düzeninde ileri sprint, yan kayma, geri çapraz koşu (4 tur)",
      "Tenis topu elden sekme-yakalama (her seferinde daha alçak pozisyonda 20 tekrar)",
      "Tek ayak denge üzerinde mini paslaşma / top sektirme (her ayak 30 sn)",
      "Dinamik hamstring tekme yürüyüşü (16 adım)"
    ]
  },
  {
    id: "wu-4",
    focusTags: ["all", "cocuk", "backhand"],
    name: "Koordinasyon Merdiveni & Çift Top Refleks Isınması",
    duration: "10 dk",
    blocks: [
      "Kort çizgileri arasında zikzak sıçrama ve tek ayak sekme (3 set)",
      "İki topla koordinasyon: birini havaya atarken diğerini yere sektir-tut",
      "Raket kafasıyla topu yere düşürmeden 30 sn kontrol yürüyüşü",
      "Gölge backhand dönüş + ağırlık aktarma (12 yavaş, 8 tempolu tekrar)"
    ]
  },
  {
    id: "wu-5",
    focusTags: ["all", "mac", "servis"],
    name: "Patlayıcı İlk Adım & Üst Gövde Elastik Isınma",
    duration: "11 dk",
    blocks: [
      "İp atlama veya hayali ip ile 3 × 45 sn ritim tutma",
      "Kısa yan sıçrama sonrası 3 adım patlayıcı çapraz çıkış (sağ/sol 5'er kez)",
      "Sağlık topu veya hayali topla yan fırlatma rotasyonu (2 × 10)",
      "Servis ritmi: topsuz 10 kez tam salınım ve denge duruşu"
    ]
  }
];

const DRILL_BANK = {
  forehand: [
    {
      id: "dr-fh-1",
      title: "Semi-Open Stance Topspin Tutarlılık",
      duration: "15 dk",
      setup: "Hoca karşı servis kutusundan orta hızlı besleme yapar; öğrenci baseline ortasından çapraza hedefler.",
      goal: "Üst üste 10 topu filenin 1 metre üzerinden derin bölgeye düşürmek.",
      cue: "Vuruş sonrası raketi omuz üstünden tam bitir, sol el dengeyi korusun."
    },
    {
      id: "dr-fh-2",
      title: "İçten Dışa (Inside-Out) Forehand Hücum",
      duration: "15 dk",
      setup: "Backhand köşesine gelen orta kısa toplara etrafından dönüp çapraz veya paralel vuruş.",
      goal: "Hızlı ayak dönüşüyle 12 vuruşun 9'unu hedef koni bölgesine indirmek.",
      cue: "Topa yaklaşırken küçük ayar adımları at, vurduktan sonra merkeze dön."
    },
    {
      id: "dr-fh-3",
      title: "Derinlik & Açı Değişimi (2 Derin + 1 Kısa Çapraz)",
      duration: "12 dk",
      setup: "Ralli içinde iki kez derin çapraz oynayıp üçüncü topta kısa açı bulma.",
      goal: "Ritim bozulmadan 6 set hatasız tamamlamak.",
      cue: "Açılı vuruşta bilek hızını artır, aşırı güç yerine spin kullan."
    }
  ],
  backhand: [
    {
      id: "dr-bh-1",
      title: "Erken Hazırlık & Çift Adım Backhand",
      duration: "15 dk",
      setup: "Baseline backhand tarafından sepet beslemesi; her topta omuz dönüşü top zıplamadan tamamlanır.",
      goal: "File hatası olmadan 15 derin backhand.",
      cue: "Raket ucunu geri çekerken göğsün yan çizgiye baksın."
    },
    {
      id: "dr-bh-2",
      title: "Slice Savunma + Topspin Geçiş",
      duration: "15 dk",
      setup: "Derin gelen topa alçak slice ile zaman kazan, kısa gelen ikinci topta topspin backhand vur.",
      goal: "Savunmadan hücuma geçişte 8 başarılı seri.",
      cue: "Slice'ta raket yüzünü hafif açık tut ve topun altından ileri uzan."
    },
    {
      id: "dr-bh-3",
      title: "Çapraz Ralli & Paralel Sürpriz",
      duration: "14 dk",
      setup: "En az 3 çapraz backhand rallisi sonrası uygun topta çizgiye paralel bitirici.",
      goal: "Paralel vuruşlarda %70 isabet.",
      cue: "Paralel vururken topu biraz daha önde karşıla."
    }
  ],
  servis: [
    {
      id: "dr-sv-1",
      title: "Top Atışı (Toss) Sabitleme & Pronasyon",
      duration: "15 dk",
      setup: "Önce servis çizgisinden hedef kutusuna, ardından baseline'dan Trophy Pozisyonu duraklamalı servis.",
      goal: "20 ilk serviste en az 13 kutu içi isabet.",
      cue: "Sol kol yukarıda 1 saniye kalsın; raket sırtı düşerken bilek gevşek olsun."
    },
    {
      id: "dr-sv-2",
      title: "T ve Wide Hedefli Servis + 1. Vuruş",
      duration: "15 dk",
      setup: "Kutu içindeki iki koniye (T ve dış köşe) sırayla servis atıp gelen return'e ilk forehand.",
      goal: "Servis + ilk vuruş kombinasyonunda 10 başarılı puan başlangıcı.",
      cue: "Servis düştüğü anda split-step ile iniş yap."
    },
    {
      id: "dr-sv-3",
      title: "İkinci Servis Güvenli Spin (Kick/Topspin)",
      duration: "12 dk",
      setup: "File yüksekliğini artıran bant/hedef üzerinden güvenli dönüşlü ikinci servis.",
      goal: "Çift hata yapmadan arka arkaya 12 ikinci servis.",
      cue: "Topu başın hafif arkasında yakala ve yukarı doğru fırçala."
    }
  ],
  ayak: [
    {
      id: "dr-ak-1",
      title: "Baseline Köşeden Köşeye Recovery Drili",
      duration: "15 dk",
      setup: "Sağ forehand sonrası merkeze yan kayma, ardından sol backhand köşesine koşu.",
      goal: "4 set × 8 top boyunca her vuruş öncesi denge duruşu.",
      cue: "Koşarken değil, vurmadan yarım saniye önce dur."
    },
    {
      id: "dr-ak-2",
      title: "Kısa Topa Öne Sprint & Vole Kapanışı",
      duration: "14 dk",
      setup: "Baseline arkasından kısa drop topa öne patlayıcı sprint, yaklaşma vuruşu ve filede bitirme.",
      goal: "8 seride topu ikinci sıçramadan önce yakalamak.",
      cue: "İlk 2 adım uzun, topa son 2 adım küçük ve hızlı."
    },
    {
      id: "dr-ak-3",
      title: "Koni Etrafı Şekillendirilmiş Ayak İşi",
      duration: "12 dk",
      setup: "Her vuruştan sonra merkez koninin etrafından dolaşıp yeni topa hazırlanma.",
      goal: "Yorulunca da raket hazırlığını düşürmemek.",
      cue: "Kalça alçak, ağırlık ayak parmak uçlarında."
    }
  ],
  vole: [
    {
      id: "dr-vl-1",
      title: "File Önü Punch Vole & Kısa Blok",
      duration: "15 dk",
      setup: "Servis çizgisinden gelen orta hızlı toplara kısa geri çekişle (no backswing) karşıya blok vole.",
      goal: "16 topta 13 derin vole.",
      cue: "Raket başı bilekten yukarıda, karşı adımla topun içine gir."
    },
    {
      id: "dr-vl-2",
      title: "Yaklaşma Vuruşu -> Split-Step -> 2 Vole -> Smaç",
      duration: "16 dk",
      setup: "Baseline'dan yaklaşma vuruşu yapıp fileye yürü, 2 vole sonrası lob topa smaç vur.",
      goal: "6 tam sekansı hatasız tamamlamak.",
      cue: "Smaçta sol elle topu işaret et ve geri adımla pozisyon al."
    }
  ],
  mac: [
    {
      id: "dr-mc-1",
      title: "7'lik Şampiyonluk Tie-Break (Kısıtlı Puan)",
      duration: "16 dk",
      setup: "Her puan cross-court ralliden başlar; 4. vuruştan sonra tüm kort açılır.",
      goal: "Sabırlı puan kurma ve gereksiz risk almama.",
      cue: "Zor pozisyonda ortaya yüksek, kolay pozisyonda köşeye oyna."
    },
    {
      id: "dr-mc-2",
      title: "Servis Atan vs Return Yapan Puan Oyunu",
      duration: "15 dk",
      setup: "4 puan üst üste servis, sonra 4 puan return; skor takibiyle.",
      goal: "Return oyununda derin blok ile ilk vuruşu nötrlemek.",
      cue: "Return öncesi aktif split-step zamanlaması."
    }
  ],
  cocuk: [
    {
      id: "dr-cc-1",
      title: "Renkli Hedef Avı (Koni Devirme Oyunu)",
      duration: "15 dk",
      setup: "Karşı korttaki 4 renkli koniye forehand ve backhand vuruşlarıyla isabet yarışı.",
      goal: "Eğlenerek doğru kavrama ve yön kontrolü kazanmak.",
      cue: "Topu gözünle raketin buluştuğu ana kadar takip et."
    },
    {
      id: "dr-cc-2",
      title: "Raket Üstünde Top Taşıma & Mini Ralli",
      duration: "15 dk",
      setup: "Servis kutuları içinde 10 paslık işbirliği rallisi rekoru kırma.",
      goal: "Takım halinde en uzun kesintisiz ralliyi yapmak.",
      cue: "Yavaş ve kontrollü salınım, raket yüzü karşıya baksın."
    }
  ]
};

const COOLDOWN_BANK = [
  "3 dk kort çevresi yavaş yürüyüş + derin nefes, ardından baldır, hamstring, kuadriseps ve omuz-triceps statik esnetme (her biri 20 sn).",
  "2 dk hafif sallanma + raket bırakıp bilek, önkol, göğüs ve kalça fleksör esnetmesi (her bölge 25 sn). Günün 1 teknik notunu öğrencinin profiline işle.",
  "Kort içi yavaş yürüyüşle nabzı düşür; bel rotasyon açıcı çocuk pozu/kedi-deve mobilizasyonu ve bir sonraki ders için kısa ev ödevi (gölge vuruş 3 dk)."
];

function pickNonRepeating(pool, usedIds, count) {
  const fresh = pool.filter(item => !usedIds.has(item.id));
  const source = fresh.length >= count ? fresh : pool;
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

const CURRICULUM_SEQUENCE = [
  { key: "forehand", label: "Forehand & Tutarlılık" },
  { key: "backhand", label: "Backhand & Ritim" },
  { key: "ayak", label: "Ayak Çabukluğu & Split-Step" },
  { key: "servis", label: "Servis & Return" },
  { key: "vole", label: "File Önü & Vole" },
  { key: "mac", label: "Maç Taktiği & Puan Oyunu" }
];

function getFocusKey(focus) {
  const f = String(focus || "").toLowerCase();
  if (f.includes("servis")) return "servis";
  if (f.includes("backhand")) return "backhand";
  if (f.includes("ayak")) return "ayak";
  if (f.includes("vole") || f.includes("file")) return "vole";
  if (f.includes("maç") || f.includes("taktik")) return "mac";
  if (f.includes("çocuk")) return "cocuk";
  if (f.includes("forehand")) return "forehand";
  const keys = Object.keys(DRILL_BANK);
  return keys[Math.floor(Math.random() * keys.length)];
}

function resolveStudentHistory(db, params) {
  const nameLower = String(params.studentName || "").trim().toLowerCase();
  const member = (db.members || []).find(m => m.name.toLowerCase() === nameLower);
  const pastPlans = (db.aiPlans || []).filter(p => nameLower && p.studentName.toLowerCase() === nameLower);
  const pastLessonNotes = (db.lessons || [])
    .filter(l => nameLower && l.memberName.toLowerCase() === nameLower && l.notes)
    .slice(-3)
    .map(l => `${l.date}: ${l.notes}`);

  let chosenFocusLabel = params.focus || "Teknik & Kondisyon";
  let focusKey = getFocusKey(chosenFocusLabel);
  let progressionNote = "";

  if (String(params.focus || "").toLowerCase().includes("geçmiş") || String(params.focus || "").toLowerCase().includes("otomatik")) {
    const lastPlan = pastPlans[0];
    if (lastPlan) {
      const lastKey = getFocusKey(lastPlan.focus);
      const curIdx = CURRICULUM_SEQUENCE.findIndex(c => c.key === lastKey);
      const nextStep = CURRICULUM_SEQUENCE[(curIdx + 1) % CURRICULUM_SEQUENCE.length];
      focusKey = nextStep.key;
      chosenFocusLabel = nextStep.label;
      progressionNote = `Önceki çalışma (${lastPlan.focus}) üzerine sıradaki aşama olan "${nextStep.label}" seçildi.`;
    } else {
      focusKey = "forehand";
      chosenFocusLabel = "Forehand & Tutarlılık";
      progressionNote = "Öğrenci için ilk kayıtlı müfredat adımı olarak temel Forehand & Tutarlılık ile başlandı.";
    }
  } else if (pastPlans[0]) {
    progressionNote = `Son plan (${pastPlans[0].focus}) baz alınarak önceki ısınma ve driller tekrar edilmeden yeni seri üretildi.`;
  }

  return {
    memberNotes: member ? member.notes : "",
    pastLessonNotes,
    chosenFocusLabel,
    focusKey,
    progressionNote
  };
}

async function callGeminiIfConfigured(apiKey, params, recentTitles) {
  if (!apiKey || !apiKey.trim()) return null;
  const prompt = [
    "Sen Türkbey Tenis Academy baş antrenörünün yapay zeka asistanısın.",
    "Aşağıdaki bilgilere göre tamamen özgün, önceki antrenmanlardan farklı bir ISINMA + ANA ANTRENMAN + OYUN + SOĞUMA planı oluştur.",
    `Öğrenci: ${params.studentName || "Genel"} | Seviye: ${params.level} | Odak: ${params.focus} | Süre: ${params.durationMin} dk | Ekipman: ${params.equipment}`,
    recentTitles.length ? `Şu önceki başlıklardan FARKLI hareketler seç: ${recentTitles.join(", ")}` : "",
    "Yanıtı YALNIZCA şu JSON formatında ver:",
    `{"title":"...","warmup":{"name":"...","duration":"10 dk","blocks":["..."]},"drills":[{"title":"...","duration":"15 dk","setup":"...","goal":"...","cue":"..."}],"game":{"title":"...","duration":"10 dk","rule":"..."},"cooldown":"...","coachTip":"..."}`
  ].join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.9 }
        })
      }
    );
    if (!resp.ok) return null;
    const json = await resp.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    const parsed = JSON.parse(rawText);
    if (!parsed.warmup || !Array.isArray(parsed.drills)) return null;
    return { ...parsed, engine: "Gemini AI" };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function generateTrainingPlan(db, params) {
  const recentPlans = (db.aiPlans || []).slice(0, 6);
  const usedWarmupIds = new Set(recentPlans.map(p => p.warmupId).filter(Boolean));
  const usedDrillIds = new Set(recentPlans.flatMap(p => p.drillIds || []));
  const recentTitles = recentPlans.map(p => p.title);

  const hist = resolveStudentHistory(db, params);
  const effectiveParams = { ...params, focus: hist.chosenFocusLabel };

  const geminiResult = await callGeminiIfConfigured(
    db.settings?.geminiApiKey,
    {
      ...effectiveParams,
      equipment: `${effectiveParams.equipment || ""} ${hist.pastLessonNotes.length ? "| Geçmiş ders notları: " + hist.pastLessonNotes.join("; ") : ""}`
    },
    recentTitles
  );
  if (geminiResult) {
    return {
      id: `ai-${crypto.randomBytes(4).toString("hex")}`,
      studentName: params.studentName || "Genel Sporcu",
      level: params.level || "Orta",
      focus: hist.chosenFocusLabel,
      durationMin: Number(params.durationMin) || 60,
      equipment: params.equipment || "Raket, Top, Koni",
      lessonId: params.lessonId || "",
      progressionNote: hist.progressionNote,
      createdAt: new Date().toISOString(),
      ...geminiResult
    };
  }

  const focusKey = hist.focusKey;
  const matchingWarmups = WARMUP_BANK.filter(w => w.focusTags.includes(focusKey) || w.focusTags.includes("all"));
  const [warmup] = pickNonRepeating(matchingWarmups, usedWarmupIds, 1);

  const primaryPool = DRILL_BANK[focusKey] || DRILL_BANK.forehand;
  const secondaryKey = focusKey === "mac" ? "forehand" : "mac";
  const secondaryPool = DRILL_BANK[secondaryKey] || DRILL_BANK.ayak;

  const primaryDrills = pickNonRepeating(primaryPool, usedDrillIds, 2);
  const [closingDrill] = pickNonRepeating(secondaryPool, usedDrillIds, 1);
  const drills = [...primaryDrills, closingDrill].filter(Boolean);

  const cooldown = COOLDOWN_BANK[Math.floor(Math.random() * COOLDOWN_BANK.length)];
  const focusLabel = hist.chosenFocusLabel;

  return {
    id: `ai-${crypto.randomBytes(4).toString("hex")}`,
    engine: "Akıllı Tenis Planlayıcı",
    studentName: params.studentName || "Genel Sporcu",
    level: params.level || "Orta",
    focus: focusLabel,
    durationMin: Number(params.durationMin) || 60,
    equipment: params.equipment || "Raket, Sepet Topu, Koni",
    lessonId: params.lessonId || "",
    progressionNote: hist.progressionNote,
    warmupId: warmup.id,
    drillIds: drills.map(d => d.id),
    title: `${focusLabel} · ${params.level || "Orta"} Seviye Antrenmanı`,
    warmup: {
      name: warmup.name,
      duration: warmup.duration,
      blocks: warmup.blocks
    },
    drills,
    game: {
      title: "Puan & Hedef Simülasyonu",
      duration: "10 dk",
      rule: `${focusLabel} odağında çalışılan tekniği kullanarak 7 puanlık kısa maç (her başarılı hedef vuruş +2 puan).`
    },
    cooldown,
    coachTip: `Seviye (${params.level || "Orta"}) için tempo kontrolünü koru; son 10 dakikada yorgunluk altında formu bozma.`,
    createdAt: new Date().toISOString()
  };
}

module.exports = { generateTrainingPlan };
