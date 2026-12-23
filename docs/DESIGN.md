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

## Tasarım sistemi (2026-12-05, uygulandı)
Fikir: **mürekkep ve fosforlu kalem.** IELTS Reading'in özü, cevabı kanıtlayan cümleyi bulmak. Uygulamanın kimliği de bu: kraliyet mavisi mürekkep her şeyi etkileşimli yapar, limon sarısı fosforlu kalem kanıtı işaretler.

- **Renk** (`src/app/globals.css`, açık ve koyu tema):
  - Zemin `--bg` #f4f5f8 (soğuk kâğıt, krem değil). Paneller `--surface` beyaz, 1 px çizgi ve çok hafif gölge.
  - Vurgu `--accent` #3343d1: yalnızca buton, link, aktif menü ve odak.
  - `--highlight` #e6f27a: kanıt ve kullanıcı vurguları.
  - `--warn` (amber): yalnızca "dikkat" durumları (orta ustalık, odak kaybı).
  - `--paper`: pasaj yüzeyi.
- **Yazı:**
  - Arayüz: Instrument Sans. Pasaj metni ve pasaj başlıkları: Newsreader (optik boyutlu serif).
  - Ağırlıklar 400/500/600, 12 px altı yazı yok.
  - Büyük harfli küçük etiketler kaldırıldı; etiketler cümle düzeninde.
- **Hareket** (100/150/200/300 ms, yalnızca transform ve opacity, `prefers-reduced-motion` ile kapanır):
  - Sayfa geçişinde 4 px'lik yumuşak giriş; ana sayfada sıralı giriş (`.rise`).
  - Ana sayfadaki band ölçeği yüklenince seviyeye kayar (`.marker-in`, `.fill-in`).
  - Kanıt cümlesi kalemle çizilir gibi soldan sağa işaretlenir (`.evidence-mark`). Belgelenmiş tek istisna: `background-size`, çünkü vurgu birden çok satıra yayılıyor.
  - Menüler açılırken küçük bir pop-in. Canlı izlemede "Reading" durumunda yanıp sönen nokta (işlevsel döngü).
  - Grafikler bir kez çizilerek gelir.
- **Kabuk:**
  - Masaüstünde yapışkan üst menü; aktif sayfanın altında bir çizgi.
  - Telefonda alttaki sekme çubuğu (Today / Practice / Progress / Words / More). More bir sayfa paneli açar.
  - Öğretmen için menüde ilk sırada "Classes" var.
- **Okuma ekranı:**
  - Kâğıt yüzey, satır başına en fazla 68 karakter, telefonda 18 px serif.
  - Paragraf harfleri solda ayrı bir sütunda.
  - Telefonda yüzen bir "Questions / Passage" düğmesi metin ile sorular arasında geçiş yapar.
  - Üst çubukta süre, cevaplanan soru sayısı ve cevaplandıkça dolan bir ilerleme çizgisi var.
- **Bileşen kuralları:**
  - Kartlar `rounded-2xl border border-line bg-surface`.
  - Ana butonlar `h-11 rounded-xl bg-accent`.
  - Statik bilgi için hap (pill) yok, düz metin kullanılır.
  - Isı haritası tam hücre renkli; sütun başlıkları kısaltılmış, tam adı ipucunda.
- **Yeni dosyalar:**
  - `src/components/shell/`: menü, sekme çubuğu, ikonlar, marka işareti, band ölçeği.
  - `src/components/auth/auth-shell.tsx`: giriş sayfası. Yanında kanıt kartıyla uygulamanın ana fikrini gösterir.

## Landing sayfası (2026-12-05)
- `/` artık herkese açık. Giriş yapmamış ziyaretçi landing sayfasını (`src/components/landing/`), giriş yapan kişi kendi ana sayfasını görüyor. Diğer sayfalar hâlâ girişe yönlendiriyor (`src/proxy.ts`).
- Akış: hero → bir günün 4 adımı → öğretmenler → araştırma temeli → tekrar çağrı.
- Hero'da iki buton var: "Find your level" (kayıt) ve "Set up a class" (`/signup?role=teacher`, öğretmen hesabı seçili gelir).
- Sayfadaki her bilgi gerçek; uydurma sayı ya da iş ortağı yok. Pasaj sayısı veritabanından okunuyor.
- Hareketli kutucuklar: dört özellik ve ortada marka rozeti. Her kutucuk hafifçe süzülüyor ve ikonu kendi özelliğini canlandırıyor:
  - Kanıt satırı fosforlu kalemle çiziliyor.
  - Odak halkası hedefe daralıyor.
  - Tekrar kartı dönüyor.
  - Sınıf arkadaşları sırayla çevrimiçi oluyor.
- Sürekli döngüler yalnızca bu bölümde kullanıldı (kullanıcı isteği). Hepsi transform ve opacity ile çalışıyor ve azaltılmış hareket ayarında duruyor.
- Test: `e2e/landing.spec.ts`.

## Ana yapı: boş değil, bilgi dolu (2026-12-05, kullanıcı onayladı)
Kullanıcının tespiti: animasyonlar ve fontlar iyi, ama ana yapı yorucu ve çok boş. Kök neden: "minimal" kelimesi az gürültü olarak değil, **az bilgi** olarak uygulanmıştı. Sayfalar kullanıcının durumunu değil, nereye gidebileceğini gösteriyordu. Her sayfa da aynı kalıptaydı: başlık, gri alt yazı, aynı kart ızgarası.
Kural: her sayfa ilk ekranda kullanıcıya ait bir şey gösterir. Today, Practice ve Progress bir "dashboard" (bir bakışta durum) olarak kuruldu; düzenleme yok, eylemler başka sayfaya götürür.

- **Today** (`src/components/home/student-home.tsx`):
  - Solda **günün odağı kartı**, butondan önce. İçinde şunlar var:
    - Koçun seçeceği hedef ve nedeni. `todayPreview()` bunu `startSession` ile aynı mantıktan hesaplar ve hiçbir şey yazmaz; bir test ikisinin aynı hedefi verdiğini denetliyor.
    - Bu tipteki son başarı ve ustalık, büyük sayılarla.
    - Oturumun 5 adımı (telefonda gizli).
  - Yarım kalmış oturumda kart hangi adımda kalındığını gösteriyor ve buton "Continue today's session" oluyor. Haftalık kontrol günündeyse kart kontrolü anlatıyor.
  - Sağda iki kart:
    - **Due now:** günü gelen kelimeler ve tekrar edilecek hatalar, sayılarıyla (`mistakeCounts()`).
    - **Where you are:** band ölçeği, son iki kontrol (ör. 50% → 64%), bir sonraki kontrole kalan gün ve son 3 oturum.
  - Yükleme sırasında boş ekran yerine sayfanın iskeleti görünüyor.
- **Practice:**
  - En üstte tek bir **"Recommended next"** kartı. Öncelik sırası: günü gelen hatalar, sonra geçilmemiş ilk ders, sonra seviyeye uygun pasaj.
  - Altında liste satırları var; her satırın sağında kullanıcının durumu yazıyor: "0 / 14 passed", "58 due", "Band 6.5", "Not taken".
- **Progress:**
  - En üstte sayfanın cevabı: haftalık kontroller (önce → sonra) ve değişimin bir cümlelik yorumu.
  - Radar grafiği kaldırıldı. Yerine alt beceriler en zayıftan başlayarak çubuklarla gösteriliyor: %60 altı kırmızı, %80 ve üstü yeşil, 80% çizgisi işaretli.
  - Band grafiği yalnızca 2 ya da daha fazla sonuç varsa çiziliyor. Tek sonuçta büyük sayı ve "tek sonuç bir nokta, trend değil" notu görünüyor.
- **Ortak düzen:**
  - Öne çıkan iş için üstünde 1 px vurgu çizgisi olan ana kart; gezinme için liste satırları; durum için büyük sayılar ve ince çubuklar.
  - Koyu temada `--muted` rengi #a7adbb'ye açıldı.
  - Izgaralarda `grid-cols-1` ve `min-w-0` kullanılıyor, böylece telefonda yatay taşma olmuyor.

## Fosforlu kalem dili (2026-12-06, kullanıcı seçti; Today onaylandı)
Önceki dil (lacivert-siyah zemin, tek parlak vurgu, her şey aynı kart) kurallara uyuyordu ama "ölü" görünüyordu. Ölçüm: Today sayfasında 99 öğenin hepsi tek yazı tipindeydi, %79'u 400 ağırlığındaydı, vurgu rengi yalnızca 4 yerde kullanılmıştı. Kullanıcı üç yön arasından **fosforlu kalemi** seçti.

- **Renk** (`globals.css`, şimdilik yalnızca açık tema; gece teması sonra eklenecek):
  - Zemin `#f7f7f3`, beyaz paneller, mürekkep `#121417`.
  - Ana renk gerçek fosforlu sarı `#e9f542`. Günün odağı, aktif sekme, kanıt ve önemli sayılar bu renkle işaretlenir.
  - İki ek kalem rengi yalnızca kategori ayırmak için: pembe `#ff6fa3` hatalar, camgöbeği `#5fd3e6` kelimeler.
  - Butonlar mürekkep siyahı, üstünde sarı yazı. Gölge yok; derinlik ince çizgilerden geliyor.
- **Yazı:**
  - Arayüz ve başlıklar: Bricolage Grotesque. `public` değil `src/app/fonts/` içinde, kendi sunucumuzdan yükleniyor (OFL); Google'a bağlı değil.
  - Başlıklar `.display` sınıfıyla 800 ağırlıkta, sıkı aralıkla yazılıyor.
  - Pasajlar ve koçun açıklama cümlesi Newsreader ile.
- **Araçlar:**
  - `.marker`: kelimenin altına ince kalem çizgisi.
  - `.marker-full`: kelimenin tamamını boyayan kalem vurgusu.
  - `.draw`: vurguyu soldan sağa bir kez çizer; sayfanın tek orkestre edilmiş hareketi bu.
  - Metin içindeki linklerde renk yerine kalın sarı alt çizgi var.
- **Today:**
  - Kart yok. Günün odağı sayfa başlığı olarak yazılıyor ve sarıyla işaretleniyor.
  - Altında kalın bir mürekkep çizgisi, ardından koçun cümlesi (serif), iki büyük sayı ve buton.
  - Günü gelen işler pembe ve camgöbeği alt çizgilerle gösteriliyor. Alt bölümde (konum ve bu hafta) kutu yok.
- **Sıradaki adımlar:** Practice, Progress, Words, okuma ekranı, öğretmen görünümleri, giriş sayfası, landing. Ardından gece teması.
- **Diğer sayfalar (2026-12-06):**
  - Tüm uygulamada kutular "kâğıt yaprağı"na çevrildi: üstte kalın mürekkep çizgisi, çerçeve yok, köşeler neredeyse düz (`globals.css`, "sheets, not boxes" kuralı). Form alanları, butonlar ve açılır menüler bu kuralın dışında; kendi kutularını koruyor.
  - Sayfa başlıkları büyük ve kalın (`display`).
  - **Practice:** önerilen adım Today gibi sarı başlıkla gösteriliyor; listeler mürekkep çizgili satırlar.
  - **Progress:** en üstte kontrol sonucu dev bir sayıyla, sarıyla işaretli. Sayılar satırı kutusuz.
  - **Words:** günü gelen kelime sayısı dev ve sarı; Paraphrase hunter camgöbeği çizgiyle.
  - **Passages:** 63 kutuluk ızgara yerine band'e göre gruplanmış liste. Her band başlığı sarı çizgiyle işaretli.
  - **Lessons:** 14 kutu yerine numaralı liste; ustalık %80 ve üstündeyse çubuk yeşil.
- **Okuma ekranı (2026-12-06):** her sorunun altındaki "How sure? / Tutor" satırı sadeleşti. Kutusu kalktı, seçilen güven derecesi sarıyla işaretleniyor ve "Ask the tutor" yerine kısa "Tutor" yazıyor (ekran okuyucu için adı aynı kaldı). Satır, soru cevaplanana ya da üzerine gelinene kadar soluk duruyor; görünür ve tıklanabilir kalıyor. Boşluk doldurma gruplarında her soru tek satıra indi.
- **Gece teması (2026-12-06):** sistem koyu temadaysa açılıyor. Zemin `#17181c`, yazı kâğıt beyazı; fosforlu sarı aynı kalıyor ve sarının üstündeki her yazı koyu mürekkeple yazılıyor. Siyah butonlar gece sarı butona dönüşüyor. Metin içi linklerin sarı çizgisi gece harflerin altına iniyor.
- **Yazı tipleri:** Bricolage Grotesque ve Newsreader artık `src/app/fonts/` içinden yükleniyor (ikisi de SIL Open Font License 1.1). Google Fonts'a erişim olmasa da (önizleme sunucusu, çevrimdışı PWA) doğru yazı tipi görünüyor.
- **Tema düğmesi (2026-12-06, kullanıcı önerisi):** üst menüde güneş/ay düğmesi (`src/components/shell/theme-toggle.tsx`). Seçim tarayıcıda saklanıyor (`localStorage "ielts:theme"`) ve sayfa çizilmeden önce uygulanıyor, böylece ekran bir an beyaz yanıp sönmüyor. Hiç seçim yapılmadıysa site cihazın ayarına uyuyor. Test: `e2e/landing.spec.ts`.

## Cila turu (2026-12-23)
Fikir: **hareket bir şey anlatır.** Kalem kanıtı çizer, sayı sonuca kadar sayar, sınıf canlı akar; süs için hareket yok.

- **Açılış sayfası** uygulamanın diliyle yeniden yazıldı (`src/components/landing/`):
  - `evidence-demo.tsx`: ziyaretçi gerçek bir True / False / Not Given sorusu cevaplar, kalem kanıt cümlesini çizer. NOT GIVEN'da kalem bütün satırları tarar ve boş kalkar.
  - `day-story.tsx`: koçlu bir günün dört sahnesi; masaüstünde kâğıt sabit kalır, okunan adımın sahnesi oynar.
  - `live-class.tsx`: örnek sınıfın canlı görünümü. Yalnızca ekrandayken çalışır, `prefers-reduced-motion` ile durur.
- **Hareket parçaları** (`src/components/motion/`): `InView` (ekrana gelince bir kez çiz; JavaScript yoksa bitmiş hâl görünür), `CountUp` (yalnızca CSS ile sayan rakam).
- **Uygulama içi:** menüdeki sarı çizgi sayfalar arasında kayar; tema düğmeden daire olarak açılır (View Transitions); liste satırlarında başlığın altından kalem geçer; seçilen kelime boşluğa kalemle yazılır; sonuç ekranlarında puan işaretlenir. Koç özetinde yalnızca ölçülen ilerleme sarıya boyanır, "No real change yet" düz mürekkep kalır.
- **Tek ana buton:** `:is(a, button).bg-accent.text-surface` her yerde mürekkep hap ve sarı yazı (`globals.css`).
- `--success` ve `--danger` açık temada koyulaştırıldı (renkli zeminde kontrast).
