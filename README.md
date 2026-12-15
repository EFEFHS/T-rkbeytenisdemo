# Türkbey Tenis Academy — Randevu, Yoklama ve Yapay Zeka Paneli

İki ayrı panelden oluşan Node.js + JavaScript web platformu:
- **Müşteri Vitrini (`/`)**: Ders seçenekleri, 3 adımlı **Randevu Al** akışı (hocanın takvimine göre canlı boş/dolu saatler), **Kalan Derslerim & Yoklama Durumu** sorgulama ve ısınma videoları.
- **Yönetici / Hoca Paneli (`/yonetim`)**: Canlı randevu bildirimleri (SSE), haftalık takvim, ders başı yoklama (**Katıldı · Ders Yapıldı** / **Katılmadı**), üye ve kalan ders hakkı takibi, ısınma videosu yükleme ve yalnızca yöneticinin erişebildiği **Yapay Zeka Antrenman & Isınma Planlayıcı**.

---

## Yerelde Çalıştırma

```bash
node server.js
```
- Müşteri Vitrini: `http://localhost:3300`
- Yönetici Paneli: `http://localhost:3300/yonetim` (Varsayılan şifre: `turkbey123`)

---

## GitHub + Render.com ile İnternette Yayınlama (Adım Adım)

### 1. GitHub'a Yükle
1. [github.com](https://github.com) üzerinde ücretsiz hesap aç (veya giriş yap) ve sağ üstten **New repository** de.
2. Repo adını `turkbey-tenis-academy` yaz (Public veya Private olabilir) ve **Create repository**'ye bas.
3. Terminalden proje klasöründe şu komutları çalıştır (`KULLANICI_ADIN` yerine kendi GitHub kullanıcı adını yaz):
   ```bash
   cd /Users/efefhs/.gemini/antigravity/scratch/turkbey-tenis-academy
   git remote add origin https://github.com/KULLANICI_ADIN/turkbey-tenis-academy.git
   git push -u origin main
   ```

### 2. Render.com'da Yayına Al
1. [render.com](https://render.com) sitesine **Sign in with GitHub** ile ücretsiz giriş yap.
2. **New + → Blueprint** (veya **Web Service**) seçeneğine tıkla.
3. `turkbey-tenis-academy` reponu seç — projedeki `render.yaml` ayarları (`node server.js`, `/healthz`, `SESSION_SECRET`) otomatik tanınır.
4. **ADMIN_PASSWORD** değerini Render'daki **Environment** sekmesinden kendine özel güçlü bir şifreyle değiştir.
5. **Deploy** bittiğinde sana `https://turkbey-tenis-academy.onrender.com` gibi kalıcı bir adres verir:
   - Instagram biyografisine koyacağın link: `https://SİTENİN-ADRESİ.onrender.com`
   - Hocanın telefondan gireceği link: `https://SİTENİN-ADRESİ.onrender.com/yonetim`

> **Önemli Not (Veri Kalıcılığı):** Render'ın ücretsiz (`free`) planında sunucu yeniden başlatıldığında yerel diskteki `data/db.json` ve yüklenen videolar sıfırlanır. Gerçek öğrenci kayıtlarının ve yüklenen videoların hiç silinmemesi için Render'da kalıcı disk (**Persistent Disk**, `DATA_DIR=/var/data`, `UPLOADS_DIR=/var/data/uploads`) eklemen önerilir; videolar için de YouTube linki (Liste Dışı) eklemek ücretsiz planda disk harcamaz.
