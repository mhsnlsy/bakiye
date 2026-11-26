# Bakiye

Toplam varlık, hisse portföyü, banka bakiyeleri, döviz, altın ve aylık yükümlülükleri tek ekranda gösteren kişisel panel. Cloudflare Worker + R2 üzerinde çalışır.

## Canlı sayfa
https://bakiye.muhsin-ulusoy.workers.dev/

## Mimari
- `worker/index.js`: Cloudflare Worker. `/api/quotes` (fiyatlar), `/api/dashboard` (birleşik değerleme), `/api/tlref`, `/api/balance`, `/api/positions`, `/api/history`, `/api/closing-history`. Hisseler OYAK Yatırım'dan, ALTINS1 yalnızca Mynet Finans'tan, kur ve gram altın Döviz.com'dan alınır. Hafta içi 09:00–20:00 TSİ arası her 2 dakikada cron ile yenilenir, her gün 18:40 TSİ'de günlük kayıt alınır; ALTINS1 taze değilse `/api/quotes` ve `/api/dashboard` çağrıları fiyatı kendisi yeniler.
- R2 (`bakiye-data`): canlı depo. Fiyat önbelleği, günlük snapshot geçmişi (`history.json`) ve 30 günlük kapanış arşivi (`history/stock-closing.json`) burada yaşar. Repodaki kopyalar yalnızca tohumdur: deploy onları R2'ye yalnızca orada yoksa yazar.
- `index.html`: Worker'dan `/api/dashboard` ile birleşik değerlemeyi alır; ulaşamazsa aynı hesabı tarayıcıda yapar. İki hesap uygulaması (Worker `portfolioSummary`, sayfa `calc`) aynı sonucu vermelidir.

## Veri dosyaları
- `data/balance.json`: Elle girilen hesap bakiyeleri ve aylık ödemeler.
- `data/positions.json`: Pozisyonlar (adet, ortalama maliyet, reel maliyet, isteğe bağlı `lots`).
- `data/tlref.json`: Borsa İstanbul TLREF oranları (günlük workflow günceller).
- `data/stock-sources.json`: Her sembolün fiyat kaynağı (hisseler OYAK, ALTINS1 Mynet Finans).
- `data/quotes.json`: Boş tohum; canlı fiyatlar R2'de tutulur.

## Toplam bakiye hesabı
Her hesap `balance.json` içindeki `category` alanına göre toplama bağlanır: `try` ve `receivable` değer üzerinden, `fx` para birimi miktarı × güncel kur, `gold` gram × gram altın fiyatı. Kimliği `bnc`, `doviz`, `bankaDoviz` olan döviz hesapları kendi kartlarında, diğer döviz hesapları "Nakit Döviz"de görünür. Tanınmayan bir kategori toplama girmez, sayfada ve deploy doğrulamasında hata verir.

Midas hesabı (`midas`) yalnızca nakit TL bakiyesidir; Midas'taki hisse ve fonlar pozisyonlardan tek tek değerlenir, böylece çift sayım olmaz. "Ödemeler sonrası" bakiye, bu ay henüz ödenmemiş (kalan) tutarı düşer; ödenmiş tutarlar zaten bakiyelerden çıkmıştır.

## Günlük kayıtlar (18:40 TSİ)
Snapshot ve 30 günlük kapanış arşivi, Cloudflare Worker'ın cron'uyla her gün tam **18:40 TSİ**'de (`40 15 * * *` UTC, Türkiye'de yaz saati yok) alınır; 18:50'de (`50 15 * * *`) bir tekrar daha çalışır. Worker önce fiyatları yeniler (ALTINS1 için Mynet fiyatı gelene kadar 3 deneme), sonra `history.json` ve `history/stock-closing.json` dosyalarını doğrudan R2'ye yazar. Gün anahtarı, 18:40 eşiğinin en son geçtiği günden hesaplanır ve ilk tam kayıt günü kilitler; eksik fiyatla (ör. Mynet erişilemezken) kaydedilmiş bir gün 18:50 tekrarıyla ya da sonraki tam çalışmayla değiştirilir.

`archive-closing-prices.yml` yalnızca geç bir yedektir (20:30 ve 22:30 TSİ civarı; GitHub çalışmaları saatlerce gecikebildiği için saat garantisi vermez). Gün Worker tarafından tam kaydedildiyse hiçbir şeyi değiştirmez. Kayıtlardaki `capturedBy` alanı `worker-cron` ya da `github-fallback` olur.

## Yayınlama
`.github/workflows/cloudflare.yml`, `main` dalına her push'ta Worker'ı dağıtır, verileri R2'ye (gerekirse tohum olarak) yazar ve değerlemeyi doğrular.

## Gizlilik
Depo herkese açık olduğu için `data/*.json` içindeki bakiyeler, adetler ve maliyetler de herkese açıktır. Gizli tutmak için depoyu private yapıp Worker'ı kimlik doğrulamalı hale getirin.

## Reel maliyet ve lotlar
`scripts/update_real_cost.py` her pozisyonun reel maliyetini günlük net TLREF (brüt × (1 − %17,5 stopaj) / 365) ile bileşikler; her gün için o günün yayımlanmış TLREF oranı kullanılır. Farklı tarihlerde alım yapılan pozisyonlarda `data/positions.json` içinde `lots` listesi tutun:

```json
"lots": [
  {"qty": 83, "cost": 177.92, "realCost": 203.5382, "realCostDate": "2026-11-25"},
  {"qty": 5, "cost": 179.20, "date": "2026-11-25"}
]
```
Yeni alım yalnızca kendi alım tarihinden itibaren TLREF maliyeti biriktirir; `qty`, `avgCost`, `realCost` lotlardan her çalışmada yeniden türetilir. Lot tanımlamadan `qty`/`avgCost`'u elle harmanlamak, yeni hisselere eski hisselerin birikmiş maliyetini taşır.
