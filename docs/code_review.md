# Kod incelemesi

Tarih: 2026-12-22. Kapsam: `41798ec` commit'indeki backend, frontend, testler, Docker, betikler ve belgeler.

Sonradan: yapay zekâ sağlayıcısı OpenAI olarak değiştirildi. `openrouter.py` artık `openai_client.py`; O2 (`response_format`) giderildi.

## Özet

Yapı küçük, okunabilir ve MVP hedefiyle uyumlu. SQL sorguları parametreli, pano erişimi oturum kullanıcısıyla sınırlı, yapay zekâ çıktısı doğrulanıp tek transaction'da uygulanıyor.

Önce ele alınması gerekenler: ağa açık yayınlanan port (Y1), eş zamanlı yazmalarda 500 hatası (Y2) ve uzun sohbetlerin kesilmesi (Y3).

Aynı gün alınan test sonuçları: backend 23/23, frontend birim 21/21, Playwright 9/9 (Edge ile, API taklitli), lint ve derleme başarılı. Aşağıdaki hataların hiçbirini mevcut testler yakalamıyor.

"Doğrulandı" notu olan bulgular geçici veritabanında yeniden üretildi (Y3 çalışan konteynerde). Diğerleri kod okumasına dayanır.

Durum (2026-12-22): yüksek ve orta öncelikli bulguların tümü giderildi ve test edildi. Aşağıdaki açıklamalar inceleme anındaki durumu anlatır. Vitest 5 yükseltmesi de yapıldı; `eslint` ve `typescript` ana sürümleri hâlâ ayrı bir iş.

## Yüksek öncelik

### Y1. Uygulama yerel ağa açık

`scripts/start.ps1:25`, `scripts/start.sh:16` ve `:18` portu adres belirtmeden yayınlıyor; Docker bu durumda tüm ağ arayüzlerini dinler. Parola koda sabit ve giriş ekranında yazılı. Aynı ağdaki biri panoyu değiştirebilir ve `.env` anahtarıyla ücretli model çağrısı yapabilir.

Aksiyon:
- [x] `--publish "127.0.0.1:${PORT}:8000"` kullan (üç satır).

### Y2. Eş zamanlı yazmalar 500 döndürüyor (doğrulandı)

100 eş zamanlı kart ekleme isteğinin 73'ü, 100 taşıma isteğinin 24'ü 500 döndü. Kök neden: Python `sqlite3` transaction'ı ilk yazma ifadesinde başlatır. `position` okuması (`backend/app/main.py:253`, `:314`) transaction dışında kaldığı için iki istek aynı konumu hesaplıyor ve benzersizlik kısıtı patlıyor. Arayüzde hızlı art arda tıklama bunu tetikleyebilir.

Aksiyon:
- [x] Yazma yapan her blokta okumadan önce `connection.execute("BEGIN IMMEDIATE")` çalıştır (`/api/chat` dahil altı yer). Kopya üzerinde denendi: 100/100 başarılı, 23 test geçti.
- [x] Eş zamanlı ekleme için bir test ekle.

### Y3. 30 mesajı aşan sohbet reddediliyor (doğrulandı)

`frontend/src/components/AiChatSidebar.tsx:75` tüm geçmişi gönderiyor, backend en fazla 30 mesaj kabul ediyor. 32 mesajlık geçmiş 422 döndürdü. Kullanıcı "Check your connection" mesajını görüyor (`:93`) ve sayfayı yenilemeden sohbete devam edemiyor.

Aksiyon:
- [x] `sendChat(content, priorMessages.slice(-30))` kullan ve test ekle.

## Orta öncelik

### O1. `title: null` 500 döndürüyor (doğrulandı)

`PATCH /api/board/cards/{id}` gövdesi `{"title": null, "details": "x"}` olduğunda `exclude_unset` null başlığı koruyor ve `NOT NULL` kısıtı ihlal ediliyor (`backend/app/main.py:279`).

- [x] `model_dump(exclude_unset=True, exclude_none=True)` kullan ve test ekle.

### O2. Model yanıt biçimi zorlanmıyor

`backend/app/openrouter.py:34` yalnızca `model` ve `messages` gönderiyor. Kod bloğu içinde dönen geçerli JSON 502 ile reddediliyor (doğrulandı). Gerçek modelin bunu ne sıklıkla yaptığı, anahtar olmadığı için ölçülemedi.

- [x] İsteğe `response_format` ekle (tercihen JSON şeması); OpenRouter belgesinden model ve sağlayıcı desteğini kontrol et.
- [x] `.env` anahtarı ile gerçek bir sohbet ve kart güncelleme denemesi yap.

### O3. Yarım kalan sağlayıcı yanıtı 500 döndürüyor (doğrulandı)

`http.client.IncompleteRead`, `OSError` alt sınıfı değil; `backend/app/openrouter.py:49` yakalamıyor.

- [x] `http.client.HTTPException`'ı yakalanan istisnalara ekle.

### O4. İkinci kullanıcıya pano oluşturulamıyor (doğrulandı)

Sütun ve kart kimlikleri tüm tabloda birincil anahtar, tohum verisi ise sabit kimlik kullanıyor (`col-backlog`, `card-1`). İkinci bir pano `UNIQUE constraint failed: board_columns.id` ile başarısız oluyor. Gereksinim veritabanının birden fazla kullanıcıyı desteklemesini istiyor. MVP tek kullanıcılı olduğu için bugün görünür bir etkisi yok.

- [x] Çoklu kullanıcıdan önce tohumlamada pano başına benzersiz kimlik üret (ör. `seed_demo_board` içinde pano kimliğiyle önek). Mevcut veritabanları etkilenmez.

### O5. Formlar çift gönderime açık

`NewCardForm.tsx:13` ve kart düzenleme formunda bekleme durumu yok. Yavaş yanıtta ikinci tıklama ikinci kartı oluşturur.

- [x] Gönderim sürerken düğmeyi devre dışı bırak.

### O6. Sürükle-bırak klavye ve dokunmatikle çalışmıyor

`KanbanBoard.tsx:55` yalnızca `PointerSensor` tanımlıyor. `KanbanCard.tsx:42` kartı odaklanabilir bir düğme yapıyor ama klavyeyle taşınamıyor; içinde ayrıca düğmeler var. `touch-action` ayarlanmadığı için dokunmatik ekranda sürükleme sayfa kaydırmasıyla çakışır.

- [x] `KeyboardSensor` ekle.
- [x] Sürükleme dinleyicilerini ayrı bir tutamaca taşı ve tutamaca `touch-action: none` ver.

### O7. Bağımlılıklarda bilinen açıklar

`npm audit --omit=dev` 7 açık bildiriyor (1 kritik, 4 yüksek, 2 orta). Geliştirme bağımlılıklarında da kritik kayıtlar var (`vite`, `vitest`, `cross-spawn`). Üretimde statik dosya sunulduğu için Next.js sunucu açıkları çalışma anında geçerli değil; geliştirme sunucusu ve derleme etkilenebilir. Kodlama standardı ayrıca en son sürümleri istiyor.

- [x] `npm audit fix` çalıştır, `next` ve `eslint-config-next` sürümünü yükselt, testleri yeniden çalıştır.
- [x] Ana sürüm yükseltmelerini (`vitest`, `eslint`, `typescript`) ayrı bir iş olarak ele al.

## Düşük öncelik

- [ ] `backend/static/` git'te olmadığı için temiz klonda backend testleri içe aktarma hatası veriyor (doğrulandı). `.gitkeep` ekle ya da dizin yoksa mount etme (`backend/app/main.py`).
- [ ] Arayüzdeki alanlarda `maxLength` yok (yalnızca sohbette var); sınır aşılınca genel bir hata görünüyor. Başlık 200, ayrıntı 5000, sütun 120.
- [ ] Taşıma sunucu yanıtına kadar ekrana yansımıyor, kart eski yerine dönüp sonra atlıyor. İyimser güncelleme düşün; hata durumunda geri al.
- [ ] Konteyner root kullanıcısıyla çalışıyor (`Dockerfile`). Bağlı `data/` dizininin izinlerini gözeterek `USER` ekle.
- [ ] `createId` kullanılmıyor (`frontend/src/lib/kanban.ts:164`); sil. `initialData` yalnızca testlerde kullanılıyor; test verisine taşı.
- [ ] `frontend/public/` altındaki şablon SVG dosyaları kullanılmıyor; sil.

## Test boşlukları

- [ ] Playwright testleri API'yi tamamen taklit ediyor. Konteynere karşı tek bir duman testi ekle (giriş, kart ekleme, yeniden başlatma sonrası kalıcılık).
- [ ] Sürükle-bırak hatasında ve oturum süresi dolmasında (401) arayüz davranışı için test ekle.
- [ ] `npm run test:e2e` Chromium kurulumu gerektiriyor; `docs/DEVELOPMENT.md` içine `npx playwright install chromium` adımını yaz.

## Belgeler

- [ ] `docs/DATABASE.md:24` ve `docs/DB_SCHEMA.json:60` girişin yalnızca istemci tarafında olduğunu söylüyor; artık backend doğruluyor.
- [ ] `docs/DATABASE.md` içindeki "öneri" ve "Onay noktası" ifadelerini güncelle; şema onaylandı.
- [ ] `docs/API.md` başlığındaki "taslağı" ifadesini kaldır.

## Bilinçli MVP tercihleri

Aksiyon gerektirmiyor, kapsam büyürse yeniden bakılmalı:
- Sabit kimlik bilgileri ve bellekte, süresi dolmayan oturumlar.
- Migration altyapısı yok.
- Sohbet geçmişi yalnızca tarayıcı belleğinde.
- Model beklerken pano değişirse işlemler güncel panoya uygulanır.

## Önerilen sıra

1. Y1, Y3, O1, O3: birkaç satırlık düzeltmeler.
2. Y2 ve testi.
3. O2: gerçek anahtarla doğrulama.
4. O5, O7.
5. O4, O6 ve düşük öncelikliler.
