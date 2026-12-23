# Hackathon sunumu: yaklaşık 3 dakika

**Ana mesaj:** Bu uygulama "her gün 20 dakika İngilizceyle meşgul ol" demiyor. Her gün senin en zayıf noktanı bulup onu kendi hatalarından öğretiyor ve işe yarayıp yaramadığını ölçerek gösteriyor.

## Hazırlık (sunumdan önce, bir kez)

```powershell
npm run demo:seed
```

```powershell
npm run build
```

Ardından launch config'teki `web-demo` ile ya da elle başlat:

```powershell
$env:DATABASE_URL = "file:data/demo.db"; npx next start -p 3300
```

`demo:seed`, `data/demo.db` dosyasını sıfırdan oluşturur. Bu dosyada iki haftalık geçmişi olan bir demo öğrenci var:
- Band 6'ya yerleştirilmiş bir seviye testi
- NOT GIVEN ile FALSE'u karıştıran hatalar
- Günlük koçlu oturumlar
- Gelişme gösteren iki haftalık kontrol

Geçmişin tamamı gerçek uygulama fonksiyonlarıyla üretilir, yalnızca saat geriye alınır. Bugün için oturum yoktur, bu yüzden demo "Start today's session" butonuyla başlar. Sunumdan hemen önce yeniden çalıştır: her çalıştırma, o günün tarihine göre taze bir geçmiş oluşturur. Senin `data/local.db` dosyana dokunmaz.

**Demo hesapları** (yalnızca yerel `data/demo.db` için; şifre hepsinde `demo-password-1`):
- Öğrenci: `learner@demo.test` (iki haftalık geçmiş)
- Öğretmen: `teacher@demo.test`. "IELTS Prep – Demo class" sınıfında demo öğrenci ve üç sınıf arkadaşı (Daniel, Olivia, Jack) var. Bitmiş bir sınıf okumasında Olivia uygulamadan iki kez çıkmış, Jack'te bir odak kaybı işareti var. İki ödev var: geçen haftaki (Jack kaçırdı, "This week" tablosunda "Missed homework") ve 5 gün sonra teslim edilecek açık ödev (üç sınıf arkadaşı yaptı, demo öğrenci henüz yapmadı, `/classes` sayfasında "Open homework").

Canlı izlemeyi göstermek için iki ayrı tarayıcı penceresi kullan (biri gizli pencere): öğretmen olarak yeni bir okuma başlat, öğrenci olarak katıl.

## Öğretmen akışı (Aşama 10, yaklaşık 1 dakika)

| Ekran | Ne söylenir |
|---|---|
| `/teach` → sınıf | "Öğretmen bir sınıf kuruyor, öğrenciler 6 haneli kodla katılıyor." Isı haritasında her öğrencinin soru tiplerindeki ustalığı ve "Who needs what" grupları. |
| Start reading → canlı görünüm | Öğrenci tarafında okumayı aç. Öğretmen ekranında öğrencinin hangi soruda olduğu, o soruda ne kadar kaldığı ve kaç soru cevapladığı birkaç saniyede güncellenir. Öğrenci sekme değiştirince "Left the app" görünür. "Cevaplar teslimden önce tarayıcıya hiç gitmiyor; yapay zekâ öğretmen de teslimden sonra açılıyor." |
| Öğrenci raporu | Beceri haritası, hata günlüğü ve öğrencinin kendi açıklamaları. "Öğrenci hatasını saklasa da veri gösteriyor." |

## Akış

| Süre | Ekran | Ne söylenir |
|---|---|---|
| 0:00–0:20 | Ana sayfa | "24 özellik vardı ama hepsi ayrı ayrı duruyordu. Şimdi tek bir buton var: Start today's session." |
| 0:20–0:50 | **Diagnose** | Koç, kayıtlı cevaplardan tek bir hedef seçer ve nedenini sade bir cümleyle söyler (ör. "You confused NOT GIVEN with FALSE in 6 of your last 10…"). Hedef tipteki eski başarı ve beceri haritasındaki ustalık da görünür. "Rastgele değil, senin verine dayanıyor." |
| 0:50–1:20 | **Learn from a mistake** | Öğrencinin kendi yanlış cevabı, doğru cevap, metindeki kanıt cümlesi (pasajda vurgulu) ve o soru tipinin stratejisi. "Genel bir ders değil: senin hatan üzerinden çözülmüş bir örnek." |
| 1:20–2:00 | **Targeted practice** | Yalnızca hedef tip, seviyenin biraz üstünde. Bir soruyu bilerek yanlış cevapla: altında kanıt cümlesi, isteğe bağlı bir "neden yanlış yaptım" kutusu ve "Tutor" düğmesi çıkar. Açıklama yazmak zorunlu değil. Set bitince: "%85 üstü, sonraki set daha zor" ya da "%70 altı, bir adım kolay". "Başarı oranını %70–85'te tutuyoruz: kolay soru iyi hissettirir ama öğretmez." |
| 2:00–2:20 | **Timed passage** | Hedef tipi içeren, seviyede, 20 dakikalık tam pasaj. Öğretmen yalnızca teslimden sonra açılır. "Öğrenilen şey sınav koşulunda işe yarıyor mu?" (Sunumda birkaç soru cevaplayıp teslim et.) |
| 2:20–2:40 | **Review → Summary** | Günü gelen kelimeler ve eski hatalar yeniden soruluyor. Özette hedef tipteki önce/sonra değeri yer alır ve bu değer yalnızca kayıtlı cevaplardan hesaplanır. Sonuç değişmediyse ya da düştüyse bunu da açıkça söyler. Bir sonraki oturumun hedefi bugünün sonucuna göre belirlenir. |
| 2:40–3:00 | **Progress → Measured progress** | Haftalık kontroller (ör. %50 → %71) ve son oturumların ölçülen sonuçları. Rozetler seriye değil ölçülen gelişmeye bağlı. "Ödül, giriş yapmak değil, gelişmek." |

## Sorulursa

- **Bilimsel temel:** odaklı ve zayıf noktaya yönelik pratik (Ericsson 1993), istenen zorluk düzeyi (Bjork 1994), kendi hatasından çözülmüş örnek, kendine açıklama (Chi et al. 1994), geri çağırma ve aralıklı tekrar (Dunlosky et al. 2013).
- **Cevaplar tarayıcıya gider mi?** Hayır. Cevaplar teslimden önce asla tarayıcıya gönderilmez; bunu unit ve e2e testleri denetler.
- **İçerik:** Tüm pasajlar özgündür (Cambridge materyali yok). AI ile üretilir ve başka bir modelin kör doğrulamasından geçer.
- **Maliyet:** Koç katmanı yeni bir model çağrısı yapmaz; yalnızca kayıtlı cevapları kullanır. Öğretmen mesajı başına yaklaşık $0.0003.
