# Yol Haritası: IELTS Reading Uygulaması

Kurallar:
- Her aşamanın sonunda uygulama **çalışır durumda** olur; testler geçer ve commit atılır.
- Her aşama, kullanıcı deneyip onay verdikten sonra kapanır. Onay olmadan bir sonraki aşamaya geçilmez.
- Özellik numaraları `docs/FEATURES.md`'deki onaylı özellik listesine göre verilmiştir.
- Süreler kabaca tahmindir ("oturum" = Claude ile birkaç saatlik çalışma).

Durum: ✅ bitti · 🔄 devam ediyor · ⬜ bekliyor

---

## Aşama 0: Kurulum ✅
Araçlar test edildi, Next.js 16 iskeleti kuruldu, paketler yüklendi, ilk commit atıldı.

---

## Aşama 1: Temel ✅ (onaylandı 2026-11-29)
**Amaç:** Bundan sonraki her şeyin üzerine kurulacağı veri yapısı ve uygulama kabuğu.

- Veritabanı şeması (Drizzle + SQLite):
  - Passage: metin, track (academic/general), zorluk, kelime profili
  - Question: tip, soru verisi (JSON), doğru cevap, metindeki kanıt aralığı
  - Attempt / Answer: cevap, süre, güven derecesi, doğru/yanlış
  - SkillScore, ErrorLog, VocabCard (FSRS durumu), StudyPlan
- 11+ soru tipinin her biri için Zod şeması. Bu, içerik ile kod arasındaki sözleşme olacak.
- Uygulama kabuğu: navigasyon, tasarım dili (renkler, yazı tipi, okuma ekranı için tipografi), mobil uyum.
- Tek yerel kullanıcı profili. Giriş sistemi bu aşamada yok.
- Elle hazırlanmış ve kontrol edilmiş 2–3 örnek pasaj (seed).

**Bitti sayılır:** Örnek pasajlar veritabanından okunup ekranda gösteriliyor ve şema testleri geçiyor.
**Senin kontrolün:** Tasarım dili ve genel görünüm.

---

## Aşama 2: Okuma ve soru motoru ✅ (onaylandı 2026-11-29)
**Amaç:** Bir pasajı okuyup soruları çözebilmek ve anlamlı geri bildirim almak.
**Özellikler:** 11, 12, 13, 14 + 17'nin araçları (vurgulama, not alma)

- Okuma ekranı: pasaj ve sorular yan yana (masaüstü), sekmeli (telefon). Metin vurgulama ve not alma.
- 11+ soru tipinin her biri için cevaplama bileşeni ve puanlama mantığı (birim testli).
- Kanıtlı geri bildirim (11): metindeki ilgili cümle vurgulanır, sorudaki ifadeyle paraphrase eşleşmesi gösterilir.
- Güven derecesi (12) ve yanlış cevaptan sonra kendine açıklama (14).
- Hata günlüğü (13): hatalar türlerine göre sınıflandırılarak kaydedilir.

**Bitti sayılır:** Örnek pasajların tüm soruları baştan sona çözülebiliyor ve puanlama testleri geçiyor.
**Senin kontrolün:** Gerçek bir pasaj çözüp deneyimi değerlendirmek.

---

## Aşama 3: İçerik üretim hattı ✅ (onaylandı 2026-11-29)
**Sonuç (2026-11-29):** 60 üretilen + 3 elle yazılmış = 63 Academic pasaj (band 4.0–8.5, her seviyede 6–7). Kör doğrulama 701 sorunun %100'ünde anahtarla uyuştu; bozulmuş anahtarlı kontrol testinde doğrulayıcı 3 hatanın 3'ünü yakaladı. Toplam üretim maliyeti $6.35 (pasaj başına ~$0.106). 19 pasajda otomatik onarım gerekti.
**Amaç:** Güvenilir, özgün ve seviyelere göre derecelendirilmiş bir soru bankası.
**Özellikler:** 21, 4

- Üretim: pasaj ve sorular `OPENROUTER_MODEL_CONTENT` ile üretilir, çıktı Zod şemasıyla doğrulanır.
- **Cevap anahtarı doğrulaması:** Başka bir model soruları cevap anahtarını görmeden çözer. Sonuçlar uyuşmazsa soru elenir veya inceleme listesine düşer.
- Kelime profili (4): pasajdaki kelimeler frekans bantlarına ayrılır ve buna göre zorluk belirlenir.
- Basit bir inceleme ekranı: kullanıcı soruları onaylayabilir veya reddedebilir.
- İlk banka: Academic, her seviyeden ve her soru tipinden yeterli sayıda (hedef yaklaşık 60 pasaj).

**Bitti sayılır:** Banka dolu, doğrulamadan geçen soruların oranı ölçülmüş, maliyet kaydedilmiş.
**Senin kontrolün:** Rastgele seçilen 5–10 pasajı okuyup kaliteyi onaylamak.
**Karar (2026-11-29):** Frekans listesi olarak NGSL + NAWL kullanılacak (lisans doğrulanıp atıf eklenecek). AWL kullanılmayacak.

---

## Aşama 4: Soru tipi dersleri ✅ (onaylandı 2026-11-30)
**Sonuç (2026-11-30):** 14 ders (strateji + çözülmüş örnek → ipuçlu pratik → bağımsız pratik, %80 ile geçme), Not Given eğitmeni (gerekçe zorunlu + karışıklığa özel geri bildirim), 6 temel ders geçilince açılan karışık pratik. 14 dersin tamamı tarayıcı testinde baştan sona tamamlandı; karışık pratik 4 turuyla test edildi.
**Özellikler:** 8, 9, 10

- Her soru tipi için ders akışı: çözülmüş örnek → ipuçlu pratik → bağımsız pratik.
- T/F/NG ve Y/N/NG eğitmeni (9): "Not Given" cevabı için gerekçe istenir.
- Karışık pratik (10): temel dersler tamamlandıktan sonra soru tipleri karışık gelir.

**Bitti sayılır:** 11 tipin tamamı için ders akışı çalışıyor.

---

## Aşama 5: Seviye testi ve ilerleme ✅ (onaylandı 2026-11-30)
**Sonuç (2026-11-30):**
- Seviye testi (`/placement`): Rasch (1PL) modeli, soru grubu bazlı uyarlanabilir test. 4–6 set, yaklaşık 15 dakika; test, tahminin hassasiyeti yeterli olunca (SE ≤ 0.45), 6 sette ya da süre dolunca biter. Sonuç: tahmini band, CEFR, olası aralık ve yolun başladığı seviye; veritabanına (`placement_tests`) kaydedilir, yarıda kalan test kaldığı yerden sürer.
- Soru zorlukları bankadan tahmin edilir (pasaj bandı + soru tipi + alt beceri). `npm run irt:calibrate` gerçek cevaplardan zorlukları yeniden hesaplar (önsel dağılıma doğru büzülen ortak MAP kestirimi). Simülasyonda öğrenciler gerçek bantlarından ortalama 0.6 bandın altında sapmayla yerleştirildi.
- Beceri haritası (`/skills`): 14 soru tipi ve 7 alt beceri için ustalık; en zayıf alan (en az 3 cevapla) ders ve pasaj önerisiyle gösterilir.
- Seviye yolu (`/path`): Band 4.0 → 8.5 → 9. Yalnızca seviyeye ulaşıldıktan sonra o banddaki pasajlara verilen cevaplar sayılır (son 20 puan, en az 12); seviyeler tek tek açılır, eski cevaplarla seviye atlanmaz; Band 7 altında %80, Band 7 ve üstünde %85 ile sonraki seviye açılır. Seviyeye uygun, henüz çözülmemiş pasajlar önerilir; en zayıf tipi içerenler önce gelir.

**Özellikler:** 1, 2, 3

- Seviye testi (1): Başlangıçta zorluk değerleri Aşama 3'teki tahminlerden gelir. Gerçek cevap verisi biriktikçe IRT ile kalibre edilir.
- Beceri haritası (2): her soru tipi ve alt beceri için ayrı puan. Öğrenci en zayıf alanına yönlendirilir.
- Ustalığa dayalı seviye yolu (3): seviye atlamak için %80–85 başarı şartı.

**Bitti sayılır:** Yeni bir kullanıcı testi çözüyor, seviyesi belirleniyor ve kendisine uygun yol açılıyor.

---

## Aşama 6: Kelime sistemi ✅ (onaylandı 2026-12-01)
**Sonuç (2026-11-30):**
- Sözlük: Open English WordNet 2025 (CC BY 4.0) indirildi ve süzüldü. Bankadaki tüm pasajların, NGSL ve NAWL'ın kelimeleri için 7.655 lemma, tür başına en sık 3 anlam ve kısa örnek. 2,3 MB, yalnızca sunucuda. Çekimli ve düzensiz biçimler köke bağlandı (studied → study, went → go, mice → mouse). WordNet'te olmayan 425 biçim (özel adlar, nadir terimler) için "sözlükte yok" mesajı çıkıyor. Lisans ve Princeton notu `src/content/dictionary/` altında.
- Kelimeye dokunma: okuma ekranında bir kelimeye tıklanınca kök hâli, türü, telaffuzu, tanımları ve geçtiği pasaj cümlesi çıkıyor; tek tıkla desteye ekleniyor. Birden çok kelime seçmek vurgulama aracını açmaya devam ediyor. Seviye testinde kapalı.
- Tekrar (`/words`): FSRS-7 (ts-fsrs). Kelime kendi pasaj cümlesi içinde gösteriliyor; önce hatırlanıyor, tanım ancak "Show answer" ile sunucudan geliyor; Again/Hard/Good/Easy düğmeleri bir sonraki tekrar süresini gösteriyor. Menüde günü gelen kart sayısı görünüyor. Her tekrar `vocab_reviews` tablosuna kaydediliyor.
- Paraphrase avcısı (`/practice/paraphrase`): bankadaki soru ifadesi ve pasajdan 4 cümle; doğru cümle kanıt cümlesi. Metni kelimesi kelimesine kopyalayan sorular ayıklanıyor. Doğru seçenek sunucuda yeniden hesaplanıyor, tarayıcıya gönderilmiyor. Sonuçlar beceri haritasındaki paraphrase becerisine işleniyor. Yeni OpenRouter maliyeti yok.

**Özellikler:** 5, 6, 7

- Okurken kelimeye tıklayınca anlamı ve örneği gösterilir, kelime desteye eklenir (6).
- FSRS ile aralıklı tekrar (5). Kelimeler her zaman cümle içinde gösterilir.
- Paraphrase avcısı alıştırmaları (7).

**Karar (2026-11-30):** Sözlük kaynağı Open English WordNet (CC BY 4.0, yalnızca atıf; Princeton WordNet telif notu da korunur). Pasajlardaki, NGSL ve NAWL kelimelerine göre süzülüp uygulamaya küçük bir JSON olarak eklenir. Ana örnek, kelimenin geçtiği pasaj cümlesidir; WordNet örnekleri ek olarak gösterilir. Wiktionary (CC BY-SA, çok büyük ve dağınık) ve yapay zekâyla tanım üretimi şimdilik kullanılmaz.

---

## Aşama 7: Hız, zaman ve deneme sınavı ✅ (onaylandı 2026-12-01)
**Sonuç (2026-12-01):**
- Hız (`/practice/speed`): zamanlı okuma ve tekrarlı okuma (aynı metin en fazla 3 kez). Okuma bitince metin gizleniyor ve pasajın kendi soru bankasından 4 hatırlama sorusu (T/F/NG, Y/N/NG, tek cevaplı çoktan seçmeli) soruluyor. %70 altı anlama ile okunan ya da 800 WPM'den hızlı (okuma değil göz gezdirme) olan hız "sayılmadı" olarak kaydediliyor ve ortalamaya girmiyor. Her okuma `speed_records` tablosunda.
- Skimming: bir paragraf yaklaşık 400 WPM hızına göre birkaç saniye gösterilip gizleniyor, ana fikri 4 başlıktan seçiliyor (bankadaki matching headings maddeleri). Scanning: bir bilginin hangi paragrafta olduğunu bulma, 30 saniye hedefli, süre ölçülüyor. Doğru cevaplar sunucuda; sonuçlar beceri haritasındaki skimming ve scanning becerilerine işleniyor.
- Zaman koçu: pratikte sayaç "/ 20:00" hedefini gösteriyor; her pasajdan sonra toplam süre, soru tipi başına ortalama süre (≈90 sn bütçeye göre), en çok vakit kaybettiren tipler, 10 saniyenin altında verilip yanlış çıkan cevaplar ve bir öneri.
- Deneme sınavı (`/mock`): 60 dakika, artan zorlukta 3 pasaj, toplamı tam 40 eden pasajlar (en az 5.5 bandından; düşük bantlardaki pasajlar kısa), 1–40 sürekli numaralandırma, vurgulama ve not, soru gezgini, otomatik kaydetme. Süreyi sunucu tutuyor: sayfa yenilense de bitiş saati aynı; 00:00'da otomatik teslim, süresi geçmiş sınav açıldığında kayıtlı cevaplarla teslim ediliyor. Sonuç: /40, "tahmini" etiketli band (Academic tablo), pasaj ve soru tipi dökümü, zaman analizi, kanıtlı geri bildirim. Her pasaj `mock` denemesi olarak kaydediliyor, beceri haritası ve seviye yolunu besliyor. Yeni OpenRouter maliyeti yok.

**Özellikler:** 15, 16, 17

- Okuma hızı (WPM) ölçümü, süreli tekrar okuma, skimming ve scanning alıştırmaları (15).
- Zaman koçu (16): soru başına süre analizi.
- Tam deneme sınavı (17): 60 dakika, 3 pasaj, 40 soru, tahmini band (Academic dönüşüm tablosuyla, "tahmini" etiketi ile).

---

## Aşama 8: AI öğretmen ve motivasyon ✅ (onaylandı 2026-12-01)
**Sonuç (2026-12-01):**
- AI öğretmen: pratik, ipuçlu ve bağımsız ders, karışık pratikte her sorunun altında "Ask the tutor". Model `OPENROUTER_MODEL_TUTOR`. Öğrenci cevaplamadan önce modele cevap verilmiyor; Sokratik ipucu istenir ve her yanıt sunucuda denetlenir. Cevabı, cevap etiketini ("It's NOT GIVEN", "B") ya da kanıt cümlesinden 6+ kelimeyi içeren yanıt güvenli bir ipucuyla değiştiriliyor (unit + e2e testli). Cevapladıktan sonra "neden"i açıklıyor. Günlük 20 mesaj limiti var. Her çağrının modeli, token sayısı ve maliyeti `tutor_messages` tablosunda. E2E sahte öğretmenle (`TUTOR_MOCK=1`) çalışıyor. Geliştirmedeki gerçek harcama yaklaşık $0.0024 (7 yanıt; panoda da raporlanıyor).
- Çalışma planı (`/plan`): hedef band, sınav tarihi ve günlük 20/30/45 dakika. Seviye, en zayıf soru tipi, günü gelen kelimeler ve son deneme sınavına göre 7 günlük kısa ve karışık oturumlar üretiliyor; tempo uyarısı (yetişir / iddialı / çok sıkı) ve son haftada iki deneme sınavı var. `study_plans` tablosuna kaydediliyor.
- İlerleme panosu (`/progress`): seviye testi ve deneme sınavlarından tahmini band trendi (hedef çizgisiyle), alt beceri radarı, son 14 günün çalışma ritmi, ölçülü birkaç rozet ve günlük öğretmen kullanımı.
- Okuma kütüphanesi (`/library`): mevcut onaylı pasajlar konu ve seviyeye göre filtreleniyor (varsayılan: seviyenin bir band altına kadar "kolay"). Soru yok, kelimeye dokunma açık. Yeni içerik üretilmedi.
- PWA: `app/manifest.ts` ve ikonlar (`scripts/make-icons.mjs`) ile kurulabiliyor. Elle yazılmış `public/sw.js` açılan pasaj ve kütüphane sayfalarını ve statik dosyaları önbelleğe alıyor; çevrimdışıyken kayıtlı pasajlar okunabiliyor, diğer sayfalarda kayıtlı pasajları listeleyen `/offline` sayfası çıkıyor ve çevrimdışı bandı görünüyor. Serwist'in Next eklentisi yerine bu yol seçildi (bağımlılıksız ve Turbopack derlemesiyle uyumlu).
- İlke kontrolü: `docs/PRINCIPLES.md`. Bulunan açık düzeltildi: hatalar artık 1 gün sonra "Ready to retry" olarak geri geliyor ve doğru cevaplanınca listeden çıkıyor; plan "hatalara bak" yerine "günü gelen hataları yeniden çöz" diyor.

**Özellikler:** 19, 20, 22, 23, 24

- AI öğretmen (20): `OPENROUTER_MODEL_TUTOR` ile Sokratik ipuçları verir, cevabı doğrudan söylemez. Kullanım limiti olur.
- Kişisel çalışma planı (22): hedef band ve sınav tarihinden günlük program çıkarılır.
- İlerleme panosu (23): band trendi, beceri radarı, seri.
- Keyif için okuma kütüphanesi (19).
- PWA'nın tamamlanması: telefona kurulum, çevrimdışı okuma.
- İlke kontrolü (24): uygulamada düşük etkili yöntemlere yer verilmediğinin gözden geçirilmesi.

**Bitti sayılır:** Ücretsiz sürüm uçtan uca kullanılabilir durumda.

---

## Aşama 9: Koç ve günlük oturum ✅ (onaylandı 2026-12-02, hackathon teslimi 2026-12-26, 02:00 GMT+4)
**Sonuç (2026-12-02):**
- **Tek buton:** Ana sayfada yalnızca "Start today's session" var. Seviye testi yapılmamış kullanıcı önce `/placement` sayfasına gidiyor. Yarım kalmış oturum kaldığı yerden sürüyor (18 saat sonra bırakılmış sayılıyor).
- **Koç mantığı** (`src/lib/coach/`, saf fonksiyonlar, 16 unit test + 9 veritabanı testi): hedef, son 10 cevapta yakın tarihli olanları daha ağır tartan hata oranıyla seçiliyor (en az 3 cevap gerekiyor). T/F/NG ve Y/N/NG'de karışıklığın adı veriliyor ("You confused NOT GIVEN with FALSE in 6 of your last 10 …"). %85 üstüyle geçilen hedef bir oturum dinleniyor.
- **Oturum** (`coach_sessions` tablosu, sunucu tarafında, yenileme sonrası devam ediyor):
  1. Teşhis ve gerekçe.
  2. Öğrencinin son yanlışından çözülmüş örnek: eski cevabı, doğru cevap, pasajda vurgulu kanıt, strateji. Yanlış yoksa dersin çözülmüş örneği.
  3. İki set hedefli pratik: seviye +0.5 bandından başlıyor; %85 üstünde zorlaşıyor, %70 altında kolaylaşıyor. Yanlıştan sonra kendi açıklamanı yazma kutusu çıkıyor; 2026-12-07 kullanıcı kararıyla isteğe bağlı: açıklama yazmadan da öğretmen açılıyor ve sonraki sete geçilebiliyor.
  4. Hedef tipi içeren, seviyede, 20 dakikalık süreli pasaj. Öğretmen teslimden sonra açılıyor, süre dolunca otomatik teslim.
  5. Tekrar: okunan pasajlardan günü gelen kelimeler ve en fazla 3 günü gelen hata.
  6. Özet: hedef tipte önce/sonra değerleri ve beceri haritası ustalığı (yalnızca kayıtlı cevaplardan), sonraki oturumun hedefi.
- **Uyarlama:** İkinci oturumun hedefi ve zorluğu ilk oturumun sonucuna göre değişiyor; bu veritabanı testiyle doğrulanıyor. Geçilen hedef dinleniyor; başarısız hedef bir adım kolay devam ediyor.
- **Haftalık kontrol:** İlk kontrol 2 günlük oturumdan sonra geliyor (başlangıç değeri), sonra 7 günde bir: seviyede tam pasaj, 20 dakika. Öncekiyle karşılaştırılıyor; daha zor pasajda aynı başarı da gelişme sayılıyor. İki kontrol arasında gelişme yoksa bir sonraki oturumda koç planı değiştiriyor ve bunu söylüyor: yeni odak (kontrolde en çok kaybedilen tip), son iki hedeften kaçınma, bir adım kolay başlangıç.
- **Menü:** Today / Practice / Progress / Words. Diğer sayfalar "More" menüsünde ve `/practice` merkez sayfasında; hiçbir sayfa silinmedi.
- **Ödüller:** Rozetler yalnızca ölçülen gelişmeyle kazanılıyor (odak beceride artış, %85+ set, önceki kontrolü geçme, seviye atlama). Katılım rozetleri ve "X gün üst üste" gösterimi kaldırıldı. İlerleme sayfasına "Measured progress" bölümü eklendi (kontroller ve son oturumlar). İlke kontrolü: `docs/PRINCIPLES.md`.
- **Demo:** `npm run demo:seed` gerçek uygulama fonksiyonlarıyla iki haftalık geçmişi olan bir demo öğrenci oluşturuyor (`data/demo.db`; kontroller %50 → %71). Sunum akışı `docs/DEMO.md`'de.
- **Maliyet:** Yeni içerik üretilmedi. Bu aşamada gerçek OpenRouter harcaması $0: koç model çağırmıyor ve testler sahte öğretmenle çalışıyor. Toplam geliştirme harcaması Aşama 8'deki $0.0024 olarak kalıyor.

**Neden:** 24 özellik ayrı ayrı çalışıyor ama onları her gün bir araya getiren bir akış yok. Menüde 10'dan fazla bölüm var ve "bugün ne yapmalıyım?" sorusunu öğrenci kendisi cevaplamak zorunda. Amaç vakit geçirtmek değil, gerçekten öğretmek: seri ve rozet yerine **ölçülen gelişme** ödüllendirilir.
**Özellik:** 25

- **Ana sayfada tek buton: "Start today's session".** Oturumu uygulama kurar. Akış: teşhis → öğret → zorla → aktar → ölç.
  1. **Teşhis:** beceri haritası ve hata günlüğünden günün tek hedefi seçilir ve gerekçesiyle gösterilir ("Son 10 NOT GIVEN sorusunun 6'sını FALSE ile karıştırdın").
  2. **Kısa öğretim (2–3 dk):** öğrencinin kendi yanlışı üzerinden çözülmüş örnek.
  3. **Hedefe yönelik pratik:** yalnızca hedef tip, seviyenin biraz üstünde (hedef başarı %70–85), adım adım geri bildirim, yanlışta önce kendine açıklama, sonra öğretmen.
  4. **Aktarım:** süreli tam pasaj; öğrenilen beceri gerçek sınav metninde denenir.
  5. **Dürüst özet:** hedef becerideki değişim (önce/sonra), yarının hedefi. Kelime ve hata tekrarı yalnızca öğrencinin okuduğu metinlerden gelir.
- **Haftalık kontrol:** süreli bir sınav bölümü; gelişme yoksa plan değişir.
- **Menünün sadeleştirilmesi:** öne çıkanlar Bugün, Pratik, İlerleme, Kelimeler. Diğer bölümler (hız, deneme sınavı, kütüphane, beceri haritası) "More" altında. Hiçbir özellik silinmez.
- **Hackathon sunumu:** hazır demo verisi ve kısa sunum akışı (aç → bugünkü oturum → ölçülen gelişme).

**Takvim:** 1–5 Aralık koç mantığı, oturum ekranı ve menü · 6–7 Aralık uçtan uca test ve düzeltme · 8–9 Aralık demo verisi ve sunum · 26 Aralık 02:00 (GMT+4) teslim.
**Bitti sayılır:** Yeni bir kullanıcı tek butonla teşhisten özete kadar bir oturumu tamamlıyor; ikinci oturumda hedef ve zorluk ilk oturumun sonucuna göre değişiyor; testler geçiyor.
**Senin kontrolün:** Birkaç gün boyunca her gün bir oturum yapıp gerçekten bir şey öğrenip öğrenmediğini değerlendirmek.

---

## Aşama 10: Öğretmen ve sınıf modu ✅ (onaylandı 2026-12-19)
**Sonuç (2026-12-04):**
- **Hesaplar:** Better Auth ile e-posta + şifre; kayıt olurken "Student" ya da "Teacher" seçiliyor (rol sunucuda denetleniyor). Kayıt, giriş (yanlış şifre uyarısıyla) ve çıkış e2e ile denetleniyor; çıkıştan sonra sayfa tamamen yenileniyor, böylece ortak bir sınıf cihazında önceki kişinin sayfaları önbellekte kalmıyor. Giriş yapmamış ziyaretçi `/login` sayfasına gidiyor. Sabit `local` kullanıcı 28 sayfa ve sunucu işleminde giriş yapmış kullanıcıyla değişti (`src/lib/auth/session.ts`). Yerel veriler kaybolmadı: ilk kayıt olan öğrenci hesabı eski `local` öğrencinin tüm verisini (denemeler, ustalık, kelimeler, planlar, oturumlar, seviye) devralıyor. Bu, `data/preview.db` üzerinde denendi; senin `data/local.db` dosyan yalnızca migrate edildi, verin ilk öğrenci kaydını bekliyor (yedek: `data/local.before-accounts.db`).
- **Sınıf ve katılma (26):** Öğretmen `/teach` sayfasında sınıf kuruyor; 6 haneli kod, karışan karakterler olmadan (0/O, 1/I/L yok). Öğrenci `/classes` sayfasında kodu küçük harf ya da boşlukla yazsa da katılıyor.
- **Okuma atama (26):** Öğretmen pasajı ve süreyi seçip okumayı başlatıyor; öğrencinin ana sayfasında ve `/classes` sayfasında "Start reading" çıkıyor. Bitiş saati herkes için aynı (öğretmenin başlattığı an + süre); süre dolunca otomatik teslim. Öğretmen okumayı istediği an bitirebiliyor.
- **Canlı izleme (28):** Öğrencinin sayfası 2,5 saniyede bir sinyal gönderiyor, öğretmen sayfası aynı sıklıkta yokluyor (WebSocket yok). Öğretmen her öğrenci için durumu (Reading / Left the app / Focus lost / No signal / Submitted), hangi soruda olduğunu ve o soruda ne kadar kaldığını (3 dakikayı geçince kırmızı), cevaplanan soru sayısını ve teslimden sonra puanı görüyor.
- **Uygulamadan çıkma (29):** Sayfa gizlendiğinde (sekme, başka uygulama, ana ekran, ekran kilidi) sinyal anında gidiyor (`sendBeacon`); çıkış sayısı ve toplam süre sayılıyor, olay akışında "Ali left the app at Q3 (0:40)" gibi görünüyor. Sayfa görünür kalıp odağı kaybederse "Focus lost" olarak ayrı sayılıyor ve ekranda bunun kanıt değil işaret olduğu açıkça yazıyor. Herkese açık `/signal-test` sayfası, telefonda hangi hareketin hangi sinyali verdiğini gösteriyor; Gemini paneli testi senin telefonunda yapılacak.
- **Kopya koruması:** Cevaplar teslimden önce tarayıcıya gitmiyor (e2e ile denetlendi). Açık bir sınıf okuması sırasında yapay zekâ öğretmen ve aynı pasajın normal pratik sayfası o pasaj için cevap vermiyor; böylece cevap başka sekmeden alınamıyor. Öğretmen paneli teslimden sonra açılıyor.
- **Öğretmen analizi (27):** Sınıf sayfasında öğrenciler × soru tipleri ısı haritası (%60 altı kırmızı, %80 ve üstü yeşil), en zayıf tipe göre "Who needs what" grupları, her okuma için ortalama ve en zor sorular (kimin yanlış yaptığıyla). Öğrenci raporunda soru tipi ve alt beceri ustalığı, sınıf okuma sonuçları (çıkış sayılarıyla) ve hata günlüğü (öğrencinin kendi açıklamalarıyla).
- **Erişim:** Öğretmen yalnızca kendi sınıflarını, öğrenci yalnızca katıldığı sınıfları görüyor. Başkası sayfalarda yalnızca "bulunamadı" ekranını görüyor (sınıf adı, kod ya da öğrenci verisi yok); API 404 ya da 401 dönüyor. Bu kurallar `src/db/classes.ts` içinde; unit testlerle (16 test) ve iki öğretmen, üç öğrenci ve giriş yapmamış bir ziyaretçiyle çalışan bir e2e testiyle denetleniyor. Giriş deneme sınırı, bir sınıfın aynı okul IP adresinden birlikte kayıt olabileceği şekilde dakikada 60 isteğe çıkarıldı.
- **Demo:** `npm run demo:seed` artık demo öğrenci hesabının yanında bir öğretmen, bir sınıf, üç sınıf arkadaşı ve bitmiş bir sınıf okuması oluşturuyor (hesaplar `docs/DEMO.md` içinde).
- **Maliyet:** Yeni model çağrısı yok ($0).

**Neden (2026-12-04):** Öğretmen sınıfta bir reading verdiğinde öğrenciler hemen yapay zekâyı ya da cevap anahtarını açıyor. Ayrıca öğrenciler hatalarını saklıyor ve öğretmen her öğrencinin gerçek zayıflıklarını göremiyor; itiraf etseler bile her öğrenci için ayrıntılı bir tablo çıkarmak zor.
**Özellikler:** 26, 27, 28, 29

- Öğretmen hesabı ve sınıf (26): öğretmen sınıf oluşturur, öğrenciler katılır, öğretmen sınıf içinde bir reading atar.
- Öğretmen analizi (27): her öğrenci ve tüm sınıf için uygulamanın zaten hesapladığı istatistikler (takıldığı sorular, soru tipi ustalığı, güçlü ve zayıf beceriler, hata günlüğü).
- Canlı izleme (28): atanan reading sırasında her öğrencinin uygulama içindeki durumu (hangi soruda, ilerleme, o soruda geçen süre). Yalnızca uygulama içi hareketler, ekran yayını yok.
- Uygulamadan çıkma tespiti (29): sekme değiştirme, başka uygulamaya geçme ve ekran kapatma güvenilir şekilde yakalanır. Güç tuşuyla açılan asistan paneli gibi odak kayıpları ise kısmen yakalanır; öğretmene kanıt olarak değil, işaret olarak gösterilir.

**Karar:** Öğrenciler kendi telefonlarını kullanıyor. Web uygulaması cihazı kilitleyemez, bu yüzden ana çözüm tespit + canlı izleme. Cevap anahtarı zaten güvende (cevaplar teslimden önce tarayıcıya hiç gitmiyor).
**Karar (2026-12-04):** Giriş sistemi Better Auth (Drizzle, e-posta + şifre, Google isteğe bağlı), öğrenci / öğretmen rolleri. Geliştirme yerel SQLite ile sürüyor; Turso ve Vercel'e yalnızca uygulama tamamlanınca geçilecek, bu aşamada yayın yok. Canlı izleme 2–3 saniyede bir yoklama (polling) ile çalışacak.

**Sıra:**
1. Hesaplar ve roller: giriş, kayıt, çıkış; sabit `local` kullanıcı yerine giriş yapmış kullanıcı; mevcut yerel veri ilk hesaba taşınır.
2. Sınıf oluşturma ve kodla katılma (26).
3. Reading atama, canlı izleme ve uygulamadan çıkma tespiti (26, 28, 29). Gemini paneli için önce telefonda denenecek küçük bir sinyal test sayfası.
4. Öğretmen analiz paneli (27).

**Bitti sayılır:** Bir öğretmen hesap açıp sınıf kuruyor; iki öğrenci kodla katılıyor; öğretmen bir reading atıyor ve öğrencilerin hangi soruda olduğunu ve uygulamadan çıkışlarını canlı görüyor; teslimden sonra öğrenci ve sınıf analizini görüyor; bir öğrenci başka bir öğrencinin ya da başka bir sınıfın verisini göremiyor; testler geçiyor.
**Karar (2026-12-19):** Hackathon demo videosu öğretmen moduyla açılıyor; canlı sınıf akışı yayındaki sitede (Turso + Vercel) uçtan uca denendi.
**Açık:** Gemini panelinin tespiti gerçek telefonda test edilecek.

---

## Aşama 11: Kendi materyalini yükleme ✅ (onaylandı 2026-12-19)
**Sonuç (2026-12-08):**
- **Yükleme (`/upload`, menüde "More → My material"):** Fotoğraf (JPEG, PNG, WebP) ya da PDF. Telefonda fotoğraf göndermeden önce tarayıcıda küçültülüyor (uzun kenar 2000 px, JPEG). Ayrı bir rota (`/api/upload`) var; oturum denetleniyor (giriş yoksa 401). Sınırlar: fotoğraf 4 MB, PDF 8 MB. Dosya türü adından değil baytlarından anlaşılıyor. Günlük limit `UPLOAD_DAILY_LIMIT` (varsayılan 10) ve ekranda kalan hak yazıyor. Görüntü modeli `OPENROUTER_MODEL_VISION` env değişkeninden geliyor. PDF modele dosya olarak gidiyor, görüntüye çevrilmiyor. Her model çağrısı `model_calls` tablosuna yazılıyor (model, token, maliyet, hata).
- **Uyarı:** Yükleme ekranı dosyanın bir yapay zekâ modeline (OpenRouter) gönderildiğini, kişisel bilgi yüklenmemesi gerektiğini, metnin özel kaldığını ve sorumluluğun yükleyende olduğunu söylüyor. "I understand" işaretlenmeden yükleme yapılamıyor.
- **Kontrol ekranı:** Orijinal (resim ya da PDF) ile okunan metin yan yana duruyor. Kullanıcı başlığı ve metni düzeltip "The text is correct" ile onaylıyor. Onaydan önce pasaj hiçbir yerde kullanılamıyor. Taslak kaydedilip sonra sürdürülebiliyor ya da silinebiliyor. Orijinal dosya yalnızca sahibine gösteriliyor ve yayınlanınca siliniyor.
- **Yol 2 (sorular üretilsin):** Mevcut üretim hattının soru biçimleriyle TFNG, çoktan seçmeli ve kısa cevap soruları yazılıyor. Kör doğrulama ve resmi kural denetimi yapılmıyor, sorular "Not verified" etiketiyle gösteriliyor. Yayından önce yükleyen yalnızca soru sayısını ve türlerini görüyor; soruları görse cevaplar tarayıcıya gitmiş olurdu.
- **Yol 1 (kitabın soruları):** Sorular ve cevap anahtarı fotoğraftan okunuyor ya da elle yazılıyor. Beş tür var: TFNG, YNNG, çoktan seçmeli, kısa cevap, paragraf eşleştirme. Kullanıcı her soruyu ve cevabı kontrol ediyor; ekleyip silebiliyor. Kanıt cümlesi isteğe bağlı ve metinde geçmese bile yazıldığı gibi saklanıyor.
- **Doğrulama yok (2026-12-08 kararı):** Yüklenen pasaj `validatePassage`, `standards.ts`, kanıt ve kelime sınırı denetiminden geçmiyor ve metni değişmiyor. Yalnızca gevşek `UploadedPassageSchema` (en az bir paragraf ve bir soru) ve yinelenmeyen numara ile paragraf harfi denetleniyor. Bunu bir test denetliyor: kurallara uymayan bir pasaj, `validatePassage` onu reddederken bayt bayt aynı saklanıyor.
- **Gizlilik:** Durum `private`, `ownerUserId` dolu, slug `own-` ile başlıyor. Tek erişim kuralı `canReadPassage` / `getReadablePassage` (`src/db/uploads.ts`): pasajı sahibi ve pasajın atandığı sınıfın öğrencileri görebiliyor. Bu kural pratik ve kitaplık sayfasında, sınıf okumasında, teslimde (`recordAttempt`), AI öğretmende, kelimeye dokunmada, `/mistakes` sayfasında ve öğretmenin atamasında kullanılıyor. Ortak sorguların hepsi `inBank` (yalnızca `approved`) süzgecinden geçiyor: kitaplık listesi, öğretmenin pasaj seçimi, deneme sınavı, hız, koç, seviye testi, IRT kalibrasyonu, dersler, parafraz, öneriler ve seviye yolu (`levelHistory`). `public/sw.js` `own-*` sayfalarını kaydetmiyor (`VERSION` v2). Taslak sayfası ve orijinal dosya da yalnızca sahibine açık.
- **Ne beslemez:** Seviye yolu, beceri haritası (ustalık), IRT ve koç yüklenen pasajın cevaplarını saymıyor. Hata günlüğü ve `/mistakes` çalışıyor. Pratik ekranında "Results here do not change your level or skill map." yazıyor.
- **Çalışanlar:** Kelime profili ve tahmini seviye hesaplanıyor, ancak bant boş kalıyor ve "Own material" gösteriliyor. Kelimeye dokunma, AI öğretmen ve kanıtlı geri bildirim (kanıt varsa) çalışıyor. Cevaplar teslimden önce tarayıcıya gitmiyor (e2e ile denetlendi).
- **Öğretmen:** Kendi yüklediği pasajı "Start a reading" ekranında "My uploads" süzgeciyle seçip sınıf okuması olarak atayabiliyor. Sınıftaki öğrenci pasajı açabiliyor, sınıf dışındaki öğrenci açamıyor.
- **Veritabanı:** `0009_own_material` migration'ı elle yazıldı. Yeni tablolar `uploads` ve `model_calls` eklendi, `passages` tablosuna `owner_user_id` eklendi, `track` ve `difficulty` boş olabiliyor. `data/preview.db` üzerinde denendi: 63 pasaj, 17 deneme ve 94 cevap korundu. Senin `data/local.db` dosyan migrate edildi (yedek: `data/local.before-uploads.db`). Ortak banka ve mevcut doğrulama kuralları değişmedi.
- **Testler:** `src/db/uploads.test.ts` (10 test) şunları denetliyor: başka kullanıcının hiçbir yoldan erişememesi, ortak sorgulardan ve seviye yolundan dışlanma, doğrulama uygulanmaması, taslağın yalnızca sahibine açık olması, öğretmen ataması, yol 1 ve silme. Ayrıca `src/lib/upload/upload.test.ts` (10 test) ve `sw.test.ts` (2 test) var. `e2e/upload.spec.ts` (3 test) sahte görüntü modeliyle (`UPLOAD_MOCK=1`) yol 2, yol 1 ve öğretmen atamasını uçtan uca, başka bir kullanıcıyla ve girişsiz istekle denetliyor.
- **Gerçek model denemesi:** `anthropic/claude-sonnet-5.5` ile denendi (görüntü ve soru üretimi; içerik modeliyle aynı). Ekran görüntüsüne çevrilmiş 3 paragraflık bir sayfa, başlık, metin, 3 kitap sorusu ve cevap anahtarı dahil harfi harfine doğru okundu. İlk denemede model bazı alanlara `null` yazdığı için kitap soruları düşüyordu. Artık her soru ayrı ve hoşgörülü okunuyor; uymayan soru tek başına atılıyor. Soru üretimi 7 soru verdi (TFNG 3, MC 2, kısa cevap 2). **Harcama: 3 çağrı, toplam ≈ $0,035** (okuma ≈ $0,0075 × 2, üretim ≈ $0,020).
- **Yayın (2026-12-18):** `OPENROUTER_MODEL_VISION` `.env.example` dosyasında ve Vercel'de ayarlı. Açık: telefon fotoğrafıyla canlıda bir deneme.

**Neden (2026-12-07):** Öğrenciler kitaplardan ve deneme setlerinden de çalışıyor; öğretmenlerin elinde kendi ders materyali var. Bu metinler uygulamaya girdiğinde kanıtlı geri bildirim, hata günlüğü, kelimeye dokunma ve sınıf okuması gibi araçların hepsi onlarla da çalışır.
**Özellik:** 30

**İlke (2026-12-08, kullanıcı kararı):** Yüklenen pasaj yükleyenin kendi sorumluluğundadır: **hiçbir içerik doğrulamasından geçmez ve değiştirilmez.** Resmi format kuralları (`standards.ts`), kör cevap anahtarı doğrulaması, kanıt ve kelime sınırı denetimi, bant uyumu uygulanmaz. Metin ve sorular yükleyenin onayladığı gibi saklanır. Yalnızca uygulamanın çökmemesi için gereken en az yapı denetlenir (paragraflar, soru türü, her sorunun bir cevabı olması).

- **Yükleme:** fotoğraf (telefon kamerası), resim veya PDF. Görüntüyü okuyabilen bir model (`OPENROUTER_MODEL_VISION` env değişkeni, sabit kodlanmadan) metni ve varsa paragraf harflerini çıkarır. Telefonda fotoğraf yüklemeden önce küçültülür.
- **Kontrol ekranı:** çıkan metin orijinalin yanında gösterilir; kullanıcı düzeltir ve onaylar. Onaylanmadan pasaj kullanılmaz. Modelin okuma hatasını yakalayan tek kontrol budur.
- **Sorular, iki yol (önce yol 2, sonra yol 1):**
  2. Yalnızca metin yüklenir; sorular mevcut üretim hattıyla üretilir. Kör doğrulama ve resmi kural denetimi yapılmaz; sorular "doğrulanmadı" etiketiyle gösterilir.
  1. Kitaptaki sorular ve cevap anahtarı da yüklenir (fotoğraftan okunur ya da elle yazılır, sonra kullanıcı kontrol eder). Kanıt cümlesi **isteğe bağlıdır**: yoksa geri bildirim kanıtsız çalışır (vurgu yok, doğru cevap ve açıklama gösterilir).
- **Ayrı kayıt biçimi:** Yüklenen pasaj `validatePassage` ve `PassageSchema`'nın sıkı kurallarından geçmez; gevşek bir şema (`UploadedPassageSchema`) kullanır. `passages.source` değerine `uploaded` eklenir, `difficulty` ve `track` boş olabilir (bant bilinmez; tahmini seviye yalnızca bilgi için gösterilir). Yeni alan: `ownerUserId`. Durum: `private`.
- **Gizlilik (sızıntıya karşı):** `private` durumundaki pasaj hiçbir ortak sorguda çıkmaz: kitaplık, öğretmenin pasaj seçimi, deneme sınavı, hız, koç, seviye testi, ilerleme. `src/db/progress.ts` seviye yolu sorgusu da durum süzecek şekilde düzeltilir. Pasaja yalnızca sahibi ve pasajın atandığı sınıftaki öğrenciler ulaşır; denetim sayfada, sunucu işlemlerinde, AI öğretmende ve API'de aynı yardımcıyla yapılır.
- **Ne beslemez:** Seviye yolu, IRT kalibrasyonu, deneme sınavı ve koç seçimi. Beceri haritası da yüklenen pasajın cevaplarını **saymaz** (zorluk ve soru kalitesi belirsiz); hata günlüğü ve `/mistakes` yine çalışır.
- **Profil:** kelime profili ve tahmini seviye hesaplanır ("tahmini" etiketiyle). Kelimeye dokunma ve AI öğretmen çalışır; cevaplar yine teslimden önce tarayıcıya gitmez.
- **Öğretmen:** yüklediği pasajı sınıf okuması olarak atayabilir (canlı izleme ve analizle birlikte).
- **Çevrimdışı önbellek:** `public/sw.js` özel pasaj sayfalarını kaydetmez (`VERSION` artırılır); ortak cihazda metin kalmaz.
- **Gizlilik uyarısı ve telif:** yükleme ekranı, fotoğrafın metin okuma için bir yapay zekâ modeline gönderildiğini ve içeriğin yükleyenin sorumluluğunda olduğunu açıkça söyler. Yüklenen metin ortak bankaya hiç girmez.
- **Altyapı:** Next'in varsayılan 1 MB gövde sınırı fotoğrafa yetmez: ayrı bir yükleme rotası (boyut sınırlı, oturum denetimli). PDF için sayfa görüntüye çevrilir ya da modele dosya olarak verilir (seçim örnek dosyalarla denenir). Yeni tablo: yükleme ve model çağrısı kaydı (kullanıcı, model, token, maliyet) ve günlük limit.
- **Maliyet:** model çağrıları OpenRouter kredisi harcar; günlük yükleme limiti olur, her çağrının maliyeti kaydedilir.

**Bitti sayılır:** Bir öğrenci telefonla bir pasajın fotoğrafını çekip yüklüyor, metni düzeltip onaylıyor, sorularını (kendi ya da üretilmiş) çözüp geri bildirim alıyor; yüklenen pasaja hiçbir doğrulama uygulanmıyor ve metni değişmiyor; bir öğretmen yüklediği pasajı sınıfına atıyor; başka bir kullanıcı bu pasajı hiçbir sayfadan, API'den ya da önbellekten göremiyor; pasaj seviye yolunu ve deneme sınavını etkilemiyor; testler geçiyor.
**Karar (2026-12-07):** İki soru yolu da ilk sürümde var; hangisini kullanacağını yükleyen seçer. **Karar (2026-12-08):** Yüklenen pasaj doğrulanmaz; sorumluluk yükleyende.
**Açık:** Görüntü modeli için ilk deneme `anthropic/claude-sonnet-5.5` ile iyi sonuç verdi (çağrı başına ≈ $0,0075); daha ucuz bir model gerçek telefon fotoğraflarıyla denenebilir. Günlük limit şimdilik 10 (`UPLOAD_DAILY_LIMIT`).

---

## Aşama 12: Ders dışı sınıf: ödev, haftalık özet, isimsiz istatistik ✅ (onaylandı 2026-12-19)
**Sonuç (2026-12-19):**
- **Ödev (31):** Öğretmen "Start a reading" sayfasında "In class now / Homework" seçiyor; ödevde son tarih (varsayılan: bir hafta sonra 23:59, öğretmenin saat diliminde) ve dakika. Çok yakın ya da 60 günden uzak tarih gönderilmeden reddediliyor. Sınıf sayfasında "Homework" bölümü (açık ödevler, "3 of 4 submitted") ve okumalar listesinde "Not submitted: Cara (not started)", "Mert (missed)". Ayrıntı sayfası canlı görünümü kullanıyor: geri sayım yerine son tarih, öğrenci durumu "Missed", "End homework now".
- **Öğrenci:** Ana sayfa bandı ve `/classes` ödevi son tarihle gösteriyor. "Open homework" → başlat ekranı (süre, son tarih, öğretmenin neyi gördüğü) → "Start now". Süre o an başlıyor, son tarihi geçemiyor; sayfayı yenilemek süreyi sıfırlamıyor. Başlamadan metin tarayıcıya gitmiyor.
- **Haftalık özet (32):** Sınıf sayfasında "This week" tablosu: aktif gün, cevap, doğruluk, dakika, ödev (yapılan / yapılan + kaçırılan), "No practice" ve "Missed homework" işaretleri, sınıfın haftalık en zayıf soru tipi.
- **İsimsiz istatistik (33):** Öğrencinin `/classes` sayfasında "My results": kendi yüzdesi ve sınıf ortalaması; 3 tesliminden az olunca "Class average after 3 submissions". Başka öğrencinin adı ya da puanı yok.
- **Testler:** Unit testler (ödev, haftalık özet ve isimsiz ortalama için yeni DB ve saf testler) ve 58 e2e (yeni ödev akışı: 3 öğrenci, biri kaçırıyor) geçiyor. Demo verisinde iki ödev var: geçen haftaki (Mert kaçırdı) ve açık olan (demo öğrenci henüz yapmadı).
- **Maliyet:** Yeni model çağrısı yok ($0). Veritabanına iki sütun eklendi (`drizzle/0010_homework.sql`); canlı Turso veritabanında deploy'dan önce migrate gerekir.

**Neden (2026-12-19, Ülvi onayı):** Öğretmenin uygulamayı her hafta kullanması için yalnız sınıf içi canlı okuma yetmiyor: ödev verip takip edebilmeli ve sınıfın haftasını tek bakışta görebilmeli. Öğrenci de sınıf içindeki yerini isim ve sıralama görmeden bilmeli.
**Özellikler:** 31, 32, 33

**Tasarım:**
- Ödev, mevcut `class_assignments` tablosunda `kind = "homework"` ve `due_at` alanıyla tutulur (yeni tablo yok). Canlı okuma `kind = "live"`; "sınıfta tek açık okuma" kuralı yalnız canlı okumalar için geçerli.
- Öğrencinin süresi "Start" düğmesine bastığı an başlar (`assignment_progress.started_at`); bitiş = min(başlangıç + süre, son tarih). Son tarihten sonra başlanamaz; teslim, kişisel bitiş + 2 dk tolerans içinde kabul edilir. Ödev son tarihte (+tolerans) kendiliğinden kapanır.
- Bütünlük kuralları aynı: açık ve teslim edilmemiş ödevin pasajında AI öğretmen ve normal değerlendirme kapalı; cevaplar teslimden önce tarayıcıya gitmez; uygulamadan çıkma kaydedilir ve öğretmen ödev ayrıntısında görür.
- Haftalık özet ve isimsiz istatistik yalnız var olan verilerden (denemeler, cevaplar, ödev teslimleri) hesaplanır; yeni model çağrısı yok ($0). Sınıf ortalaması en az 3 teslimle gösterilir.

**Sıra:**
1. Veri modeli + ödev mantığı (`src/db/classes.ts`, migration, unit testler).
2. Öğretmen: "Start a reading" sayfasında "In class now / Homework" seçimi, son tarih; sınıf sayfasında ödev listesi (teslim eden / etmeyen / kaçıran).
3. Öğrenci: `/classes` ve ana sayfada ödevler, başlat ekranı, kişisel süre, teslim.
4. Haftalık sınıf özeti (32).
5. Öğrenci tarafında isimsiz sınıf ortalaması (33).
6. Demo verisi, e2e testleri, dokümanlar.

**Bitti sayılır:** Öğretmen son tarihli bir ödev veriyor; iki öğrenci farklı zamanlarda başlayıp teslim ediyor, biri kaçırıyor; öğretmen kimin teslim ettiğini, kimin kaçırdığını ve soru analizini görüyor; sınıf sayfasında haftalık özet doğru; öğrenci kendi puanını sınıf ortalamasıyla görüyor ama başkasının adını ya da puanını görmüyor; testler geçiyor.

---

## Aşama 13: Öğretmenin pasajları, dosya modu, profiller ✅ (onaylandı 2026-12-19)
**Sonuç (2026-12-19):**
- **Passages sekmesi (34):** Öğretmen menüsü artık üç sekme: Classes, Passages, My material (telefonda da üç sekme). `/teach/passages` sayfası bankadaki 63 pasajı arama, band ve soru tipi filtresiyle listeliyor. Bir pasaj açılınca tam metin (paragraf harfleriyle), bütün sorular, cevap anahtarı ve kanıt cümlesi görünüyor. "Start in class" ya da "Set as homework" düğmesi, pasaj seçili gelecek şekilde sınıfın başlatma sayfasını açıyor.
- **Cevap anahtarı kilidi:** Herkes öğretmen hesabı açabildiği için, pasaj başka bir öğretmenin sınıfında açık bir okuma ya da ödevse cevap anahtarı o süre boyunca gizli kalıyor ("Another class is doing this passage right now"). Sorular yine görünüyor. Sınıfın kendi öğretmeni anahtarı görmeye devam ediyor (`answerKeyLocked`).
- **Dosya modu (35):** Öğretmen My material'da "Turn it into text?" sorusuna "No, keep it as a file" diyebiliyor. Dosya (PDF ya da fotoğraf) yapay zekâya gönderilmiyor, model çağrısı ve günlük okuma limiti yok (dosya limiti günde 20). Öğretmen yalnız cevap anahtarını yazıyor: soru başına True/False/Not Given, Yes/No/Not Given, listeden harf ya da roma rakamı (A–D, i–viii...), ya da kelime (kabul edilen cevaplar "/" ile, kelime sınırıyla). Öğrenci dosyayı uygulamanın içinde görüyor: PDF sayfaları pdf.js ile çiziliyor, böylece Android telefonlarda da açılıyor ve yeni sekme açmak gerekmiyor (sınıf okumasında "Left the app" sayılmıyor). Cevaplar "Answer sheet"e giriliyor ve diğer pasajlar gibi puanlanıyor. Sınıf okuması, ödev, canlı izleme ve öğretmen analizi değişmeden çalışıyor. Dosya pasajında yapay zekâ öğretmen yok (açıklayacağı bir metin yok).
- **Profiller (36):** Herkesin profili var (`/profile` düzenleme, `/profile/[id]` görüntüleme): ad, fotoğraf (tarayıcıda 256 px'e küçültülüyor), kısa tanıtım; öğretmende okul. Öğrencinin hedef bandı ve sınav tarihi yalnız kendisine ve öğretmenine görünüyor (düzenleme Study plan'da). Profili yalnız aynı sınıfı paylaşan kişiler açabiliyor, başkası "bulunamadı" görüyor. Öğrencinin `/classes` sayfasında öğretmen ve sınıf arkadaşları fotoğraf ve adlarıyla listeleniyor; puan hiçbir profilde yok. Öğretmen öğrenci raporundan "Profile and goal" ile profile geçiyor. Başlıktaki hesap menüsünde fotoğraf ve "My profile" var.
- **Testler:** Unit testler (cevap anahtarı, anahtar kilidi, dosya erişimi, profil görünürlüğü) ve yeni bir e2e (`e2e/teacher-tools.spec.ts`: Passages, kilit, dosya modu ile ödev ve puan, profil) geçiyor.
- **Veritabanı:** `drizzle/0011_profiles.sql` (`users.bio`, `users.school`). Canlı Turso veritabanında deploy'dan önce migrate gerekir. Dosya modu için migration gerekmiyor.
- **Maliyet:** Yeni model çağrısı yok ($0). Yeni bağımlılık: `pdfjs-dist`.

**Neden (2026-12-19, Ülvi'nin isteği):** Öğretmen bankadaki pasajları sınıfa vermeden önce baştan sona okuyabilmeli. Elindeki kitap sayfasını yapay zekâya okutmadan, olduğu gibi sınıfa verebilmeli. Öğretmen ve öğrenciler birbirini adıyla ve yüzüyle tanımalı.
**Özellikler:** 34, 35, 36
**Karar (2026-12-19):** Öğretmen menüsü üç sekme (Classes + Passages + My material). Bu, "iki sekme kalır" kararının yerini alıyor.
**Açık:** Telefonda A4 bir PDF sayfası küçük görünüyor (iki parmakla yakınlaştırılabiliyor); "dosya / cevaplar" sekmeli bir telefon görünümü sonra düşünülebilir. Yayınlanmış bir dosyanın cevap anahtarı şimdilik değiştirilemiyor (diğer yüklemeler gibi); yanlış anahtar için silip yeniden yüklemek gerekiyor.

---

## Aşama 14: Vocabulary bölümü ✅ (ikinci sürüm onaylandı 2026-12-23)
**Neden (2026-12-21, Ülvi):** Üniversite sınavlarında Grammar ve Vocabulary ayrı bir bölüm ve öğrencilerin çoğu en çok orada zorlanıyor. Uygulama yalnız okumaya yardımcı kelime çalışmasıyla kalmamalı; bu bölümün kendisine hazırlamalı. Önce vocabulary, sonra grammar.
**Format:** Ülvi'nin sınavı (Bakü Ali Neft Okulu): vocabulary ~15 soru, 15 dakika; grammar ayrıca 15 dakika; seviye B2 civarı, altı değil. Soru tipleri: word formation, boşluk doldurma ve standart sorular. En yaygın biçim (Cambridge "Use of English", Aptis ve onları örnek alan üniversite sınavları) esas alındı: 5 word formation + 5 kutudan boşluk doldurma (7 kelime, 2 fazla) + 5 dört şıklı soru.
**İlk sürümde:** `/practice/vocabulary` (Practice sayfasında "Vocabulary and grammar" başlığı altında). Her test bankadan rastgele 15 soru, yalnız B2 ve C1; 15 dakikalık sayaç (engellemez, sonuçta harcanan süre görünür); cevaplar teslimden önce tarayıcıya gitmez; sonuçta bölüm bölüm puan, her sorunun doğru cevabı ve kısa açıklaması. Banka elle yazıldı (38 word formation + 7 kutu × 5 + 38 çoktan seçmeli; B1 sorular bankada durur, testte çıkmaz), model çağrısı yok ($0). Sonuçlar henüz kaydedilmiyor.
**İkinci sürüm (2026-12-22, Ülvi: "B2 seviyesinde değildi, biraz basitti"):** Test 4 word formation + 5 kutudan boşluk + 3 phrasal verb + 3 collocation. Kelime seviyeleri artık CEFR-J ve Octanove listelerinden; bir unit test B2 altı cevabı reddediyor. Kolay sorular B1 olarak ayrıldı. `phrases.json`: 150 phrasal verb + 150 collocation, seviye ve konuya göre (seviyeleri elle verildi). Ülvi onayladı (2026-12-23).
**Sonra:** Sonuçları kaydetmek ve ilerlemeyi göstermek; seviyeye göre soru seçimi (B1/B2/C1 etiketleri hazır); yanlış yapılan kelimeleri kelime kartlarına (FSRS) eklemek; bankayı büyütmek (yapay zekâ üretimi + otomatik kontrol + öğretmen onayı); öğretmenin bu testi ödev olarak vermesi; ileride daha kolay bir B1 yolu.
**Özellik:** 37

---

## Cila turu ✅ (2026-12-23, Ülvi'nin isteği ve onayıyla canlıda)
Tüm site test edildi, bulunan hatalar düzeltildi; açılış sayfası ve animasyonlar yenilendi (`docs/DESIGN.md`). Yeni özellik ve migration yok.

---

## Sonra (yayından önce veya sonra)
- Kelime ve gramer modülleri (uygulamayı Reading'in ötesine genişletme; gramer, okuma için cümle çözme, gönderim ve bağlaçlarla başlar)
- General Training yolu (18)
- Gerçek cihaz kilidi için yerel uygulama (Android lock task, iOS Assessment Mode; Apple izni gerekiyor)
- Yayın: Turso + Vercel (uygulama tamamlanınca; giriş sistemi Aşama 10'da geliyor)
- Ücretlendirme
- Gerçek kullanıcı verisiyle IRT kalibrasyonu ve yöntemlerin etkinliğinin ölçülmesi
