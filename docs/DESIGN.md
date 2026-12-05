# Tasarım: sıfırdan yeniden tasarım (2026-12-05)

Branch: `redesign`. `main` dokunulmadan kalır; beğenilmezse branch bırakılır.

## Yön (kullanıcı, 2026-12-05)
- **Minimal ama premium.** Az öğe, çok boşluk, ama ucuz ya da şablon gibi görünmemeli. Kalite; tipografi, hizalama, ölçülü renk ve ince detaylardan gelmeli; süsten değil.
- **Cihazlar:** öğrenciler telefon, öğretmen bilgisayar. Şimdilik yalnızca web (PWA).
- **Okuma ekranı tipografisi** ayrıca ayarlanacak (aşağıda).

## İlkeler
1. Ekranda tek bir ana eylem olur. Ana sayfada bu "Start today's session".
2. Renk anlam taşır: tek bir vurgu rengi kullanılır. Yeşil, kırmızı ve sarı yalnızca doğru/yanlış/uyarı ya da ustalık için.
3. Derinlik önce ince çizgilerle, sonra çok yumuşak gölgeyle verilir. Cam efekti, degrade buton ve dekoratif çizim yok.
4. Telefon önce gelir (öğrenci ekranları 375 px'te kusursuz olmalı). Öğretmen ekranları 1280 px ve üstü için düzenlenir, ama telefonda da kırılmaz.
5. Hareket az ve kısa olur; `prefers-reduced-motion` desteklenir.
6. Açık ve koyu tema aynı özenle yapılır.

## Okuma ekranı ayarı
- Satır uzunluğu 60–72 karakter (`max-width` ~ 68ch). Telefonda kenar boşluğu 20 px.
- Metin serif, telefonda 18 px, masaüstünde 19 px, satır aralığı ~1.7, paragraflar arası belirgin boşluk.
- Paragraf harfleri (A, B, C…) metnin dışında, kenarda dursun; metin hizası bozulmasın.
- Kâğıt hissi veren sıcak bir yüzey, saf beyaz değil. Koyu temada saf siyah değil.
- Vurgulama ve kanıt rengi koyu temada da okunur kalsın.
- Telefonda metin ve sorular arasında geçiş kolay olsun. Şu an alt alta duruyorlar ve aralarında çok uzun kaydırma var: sekme ya da sabit bir "Passage / Questions" geçişi.

## Şimdiki tasarımda görülen sorunlar ("önce" ekran görüntülerinden)
- **Today (telefon):** sayfa ~15.000 px uzunluğunda; ana butonun altında tüm pasaj listesi var. Tek butonlu sayfa fikri kayboluyor.
- **Okuma ekranı (telefon):** pasaj ve 14 soru alt alta; soruya geçmek için çok kaydırmak gerekiyor.
- **Sorular:** her sorunun altında tekrarlayan "How sure? Guess Unsure Sure" ve "Ask the tutor" satırları görsel gürültü yaratıyor.
- **Okuma ekranı (masaüstü):** pasaj paneli kendi içinde kayıyor; boyutları ve sınırları daha net olmalı.
- **Öğretmen ısı haritası:** 14 sütunlu, başlıkları dört satıra kırılan bir tablo. Kısaltma ya da sütun gruplama gerekiyor.
- **Genel:** bileşenler hep aynı kart + kenarlık kalıbında, hiyerarşi zayıf. Başlık serif, gövde sans; ikisinin uyumu gözden geçirilecek.

## Sıra
1. **Tasarım dili:** `src/app/globals.css` (renk, tipografi ölçeği, boşluk, köşe, gölge, açık/koyu tema) ve fontlar (`src/app/layout.tsx`).
2. **Kabuk:** üst menü, telefonda menü, kullanıcı menüsü, alt bilgi.
3. **Demoda görünen ekranlar:**
   - Today ve koç oturumu (`/`, `/today`)
   - Okuma ekranı ve soru bileşenleri (`/passages/[slug]`)
   - Progress
   - Öğretmen: `/teach`, sınıf, canlı izleme, öğrenci raporu
   - Giriş ve kayıt
4. **Diğer sayfalar:**
   - Practice merkezi, dersler, seviye testi, kelimeler
   - Hız, deneme sınavı, kütüphane, plan, yol, beceriler, hatalar
   - Sınıflarım, offline, signal-test
5. **Kontrol:** `vectorlab-ux-skills:ux-audit`, birim testler, e2e testler, "sonra" ekran görüntüleri.

Her adımdan sonra kullanıcı görür ve onaylar.

## Kullanılacak skill'ler
- `frontend-design:frontend-design`: estetik yön.
- vectorlab-ux-skills:
  - `anti-slop`, `colour-palette`, `typography`, `spacing`
  - `viewports`, `page-patterns`, `surfaces`, `forms`, `labels`, `verbs`
  - `loaders`, `empty-states`, `motion`, `transitions`, `reduced-motion`
  - `keyboard`, `icon-buttons`
  - En sonda `ux-audit`.

## Bozulmaması gerekenler
- **E2E testleri** buton metinlerine, rollere ve `aria-label`'lara bakıyor:
  - Örnekler: "Start today's session", "Check answers", `Question N`.
  - `data-slug`, `data-question` ve `data-testid` öznitelikleri.
  - Bir metin değişirse testi de aynı commit'te güncellenir.
- **Cevaplar teslimden önce tarayıcıya gitmez:**
  - Yalnızca `toPublicPassage()` çıktısı kullanılır.
  - Puanlama `grading.ts`'te kalır.
  - Tasarım sırasında hiçbir veri akışı değişmez; yalnızca sunum katmanı değişir.
- Veritabanı okuyan sunucu bileşenleri `<Suspense>` içinde kalır ve `connection()` çağrısını korur.
- Menü sırası Today / Practice / Progress / Words olarak kalır, diğer sayfalar More altında. Hiçbir sayfa silinmez.
- Arayüz dili İngilizcedir.

## Ekran görüntüleri
- **"Önce":** `data/keep/design/before/`. 37 görüntü: telefon ve masaüstü öğrenci, masaüstü öğretmen, giriş ve kayıt. Git'e girmez (~32 MB).
- **"Sonra"** için:
  1. `npm run demo:seed`
  2. `npm run build`
  3. `web-demo` launch config'ini başlat
  4. Aşağıdaki komutu çalıştır:
     ```
     npx tsx scripts/capture-screens.ts data/keep/design/after
     ```
- Hackathon videosundaki önce/sonra karşılaştırması bu iki klasörden yapılabilir.
