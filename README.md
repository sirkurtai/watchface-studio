# Watch Face Studio

Tarayıcıda çalışan, özgün bir yuvarlak kadran (watch face) tasarım aracı. Kurulum gerektirmez: `index.html` dosyasını bir tarayıcıda açmanız yeterli.

## Ne yapar

- 466 × 466 px yuvarlak tuval üzerinde katman tabanlı tasarım
- Katman türleri: görsel, el görseli (saat/dakika/saniye veya sabit), metin, dikdörtgen, daire
- Metinde saat tokenleri: `{HH} {mm} {ss} {Y} {MM} {DD}` (önizlemede canlı çalışır)
- Sürükle-bırak, katman sıralama, kopyalama, gizleme, geri al / yinele
- Dışa aktarma:
  - **PNG**: tasarımın anlık görüntüsü
  - **JSON**: tekrar açılabilen proje dosyası (`.wfs.json`)
  - **Markdown**: koordinat tablosu, dinamik metinler ve uyarılar (geliştiriciye ya da tasarımcıya iletmek için)
- Yuvarlak ekran dışına taşan katmanlar ve yüklenmemiş görseller için uyarılar

## Ne yapmaz

- Bu araç, herhangi bir akıllı saatin kadran dosyasını (ör. Huawei'nin `.hwt` paketi) üretmez veya okumaz. Çıktısı PNG, JSON ve Markdown'dır.
- Sensör verilerini (pusula, barometre, GPS vb.) canlı göstermez. Önizlemedeki değerler yalnızca tasarım amaçlıdır.
- Bir üreticinin resmi aracı değildir, o araçla bağlantılı değildir.

Saate yüklemek için, ilgili üreticinin kendi tasarım aracına PNG katmanlarını ve koordinat özetini aktarmanız gerekir.

## Çalıştırma

```bash
# Tarayıcıda aç
open index.html          # macOS
xdg-open index.html      # Linux

# Testler (Node 18+)
npm test

# Tarayıcı testi (Python 3, playwright ve Chrome gerekir)
pip install playwright
CHROME_PATH=/usr/bin/google-chrome npm run test:browser
```

## Kısayollar

| Tuş | İşlev |
|-----|-------|
| Delete / Backspace | Seçili katmanı sil |
| Ctrl/⌘ + Z | Geri al |
| Ctrl/⌘ + Shift + Z veya Ctrl/⌘ + Y | Yinele |

## Dosya yapısı

```
index.html          Arayüz
src/model.js        Saf veri mantığı (çizim ve DOM yok), test edilebilir
src/app.js          Tuval çizimi, panel, sürükleme, dışa aktarma
test/model.test.js  model.js için birim testleri
test/smoke.py       Chrome ile uçtan uca duman testi
```

## Lisans

Kendi kodunuz için istediğiniz lisansı ekleyin.
