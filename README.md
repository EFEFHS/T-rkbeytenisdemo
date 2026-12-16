# Türkbey Tenis Academy — Randevu, Yoklama, Kasa & AI Paneli

İki ayrı panelden oluşan Node.js + JavaScript web platformu (PWA destekli):
- **Müşteri Vitrini (`/`)**: Ders seçenekleri, çoklu antrenör/kort ve grup kontenjanlı 3 adımlı **Randevu Al** akışı, **Kalan Derslerim & Yoklama Durumu** (24 saat kuralı içinde erteleme/iptal, son ders uyarısı, hocanın paylaştığı ev ödevi) ve ısınma videoları. *(Yönetici paneli linki vitrinden tamamen gizlenmiştir.)*
- **Yönetici / Hoca Paneli (`/yonetim`)**: Canlı bildirimler (SSE), ders başı yoklama (**Katıldı · Yapıldı** / **Katılmadı**), tek tıkla **WhatsApp** onay/hatırlatma, çoklu antrenör/kort takvimi, **Kasa & Ödemeler**, **İlerleyen AI Antrenman & Ev Ödevi Paylaşımı**, video yükleme ve giriş hız sınırı (brute-force koruması).

---

## Yerelde Çalıştırma

```bash
node server.js
```
- Müşteri Vitrini: `http://localhost:3300`
- Yönetici Paneli: `http://localhost:3300/yonetim` (Varsayılan şifre: `turkbey123`)

---

## Bulut Veritabanı (Supabase) ile Kalıcı Veri

Ücretsiz Render paketinde yeniden başlatmalarda verilerin silinmemesi için:
1. [supabase.com](https://supabase.com) üzerinden ücretsiz proje açın ve **SQL Editor**'da [supabase-schema.sql](supabase-schema.sql) dosyasını çalıştırın.
2. Render'daki **Environment** sekmesine `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` değişkenlerini ekleyin (`render.yaml` içinde tanımlıdır).
3. Değişkenler girildiğinde uygulama verileri otomatik olarak Supabase PostgreSQL'e senkronize eder.
