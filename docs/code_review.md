# Kod incelemesi

Tarih: 2026-12-24. Kapsam: `086cc5c` commit'indeki tüm depo (backend, frontend, testler, Docker, betikler, belgeler). Aynı gün çalışan `pm-app` konteyneri de salt okunur olarak denendi.

## Özet

Yüksek öncelikli bulgu yok. Kod küçük ve okunabilir, MVP kapsamıyla uyumlu. SQL sorguları parametreli (`UPDATE ... SET {assignments}` yalnızca model alanlarından üretiliyor), her pano sorgusu oturum kullanıcısıyla sınırlı, yapay zekâ işlemleri doğrulanıp tek transaction'da uygulanıyor, `.env` imaja girmiyor ve konteyner portu yalnızca `127.0.0.1`'e açık.

Önce ele alınması gerekenler: sohbet uç noktasının olay döngüsünü kilitlemesi (O1), sohbet panelinde odağın kaybolması (O2) ve yapay zekânın yaptığı silmelerin kullanıcıya gösterilmemesi (O3).

Önceki incelemenin (`086cc5c` öncesinde `docs/code_review.md`) yüksek ve orta bulguları giderilmiş görünüyor; açık kalan düşük öncelikli maddeler aşağıda yeniden listelendi.

"Doğrulandı" notu olan bulgular çalıştırılarak yeniden üretildi. Diğerleri kod okumasına dayanır.

## Test sonuçları

| Kontrol | Sonuç |
| --- | --- |
| Backend `pytest` | 27/27 geçti |
| Frontend `vitest` | 23/23 geçti |
| Playwright | 10/10 geçti (Edge kanalıyla); varsayılan yapılandırmada 10/10 başarısız, bkz. T1 |
| `eslint`, `next build` | Hatasız |
| `npm audit` | 0 açık |
| AI işlem uygulayıcısı, rastgele sınama | 400 rastgele işlem dizisinde (oluştur, taşı, sil, güncelle karışık) sonuç, bağımsız bir liste modeliyle ve sütun içi konumların 0..n-1 olmasıyla birebir eşleşti |

Bu makinede `uv` kurulu değil ve `backend/.venv` başka bir ortamda (Linux düzeni, Python 3.12) oluşturulmuş; backend testleri geçici bir Python 3.14 ortamında koşuldu.

## Orta öncelik

### O1. `/api/chat` olay döngüsünü bloklar ve kilit zaman aşımında 500 döner (doğrulandı)

`backend/app/main.py:188` uç noktası `async def`, ama içinde eşzamanlı SQLite çağrıları var (`:189`, `:215`). Diğer tüm uç noktalar düz `def` olduğu için iş parçacığı havuzunda çalışıyor. `write_transaction` yazma kilidini en çok 5 saniye bekliyor (`backend/app/db.py:24`). Bu sürede olay döngüsü duruyor.

Denemede başka bir bağlantı yazma kilidini tutarken `/api/chat` çağrıldı: aynı anda gönderilen `/api/health` 4,97 saniyede yanıtlandı, sohbet isteği 5,4 saniye sonra `sqlite3.OperationalError: database is locked` ile 500 döndü. Yalnızca `IntegrityError` yakalanıyor (`main.py:228`). Aynı 500, kilit uzun tutulursa diğer yazma uç noktalarında da oluşur. Tek kullanıcıda nadir, ama sohbet uzun süren tek uç nokta olduğu için en olası tetikleyici o.

- [ ] İki veritabanı bloğunu `await asyncio.to_thread(...)` içine al (ya da modeli çağıran kısmı ayır ve uç noktayı `def` yap).
- [ ] `sqlite3.OperationalError` için 503 gibi anlaşılır bir yanıt döndür.

### O2. Sohbet panelinde odak kayboluyor ve Tab modalın dışına çıkıyor (doğrulandı)

`frontend/src/components/AiChatSidebar.tsx:181` gönderim sırasında metin kutusunu `disabled` yapıyor. Odaktaki öğe devre dışı kalınca tarayıcı odağı `body`'ye bırakıyor. Yanıt gelince odak geri verilmiyor. Tarayıcıda ölçüldü: gönderimden sonra `document.activeElement` `BODY`, sonraki Tab'lar paneli bırakıp arkadaki panoya (`Log out`, `AI assistant`, `Column title`, `Move ...`) gidiyor. Panel `aria-modal` (`:113`) olmasına rağmen arka plan etkileşimli kalıyor; odak tuzağı (`:41`) yalnızca odak panelin ilk ya da son öğesindeyken çalışıyor.

- [ ] Metin kutusunu `disabled` yerine `readOnly` yap ya da yanıttan sonra odağı metin kutusuna geri ver.
- [ ] Panel açıkken arka plan sarmalayıcısına `inert` ver.

### O3. Yapay zekânın silmeleri ve değişiklikleri kullanıcıya gösterilmiyor

Backend yanıtı `board_update` içinde uygulanan işlemleri döndürüyor, ama arayüz yalnızca `message` ve `board` alanını kullanıyor (`AiChatSidebar.tsx:76-81`). Model tek istekte en fazla 20 işlem uygulayabilir ve bunlara `delete_card` dahil (`assistant.py`, `BoardUpdate`). Kart başlıkları ve ayrıntıları modele veri olarak gidiyor. Sistem istemi bunları talimat saymamasını söylüyor, ama sunucu tarafında silmeyi sınırlayan bir şey yok. Modelin "tamam, düzenledim" demesi yeterli; kullanıcı neyin silindiğini ancak panoya bakarak fark eder ve geri alma yok.

- [ ] Sohbette uygulanan işlemleri kısa bir listeyle göster (ör. "1 kart silindi, 2 kart taşındı").
- [ ] Silme için onay iste ya da bir yanıtta silinebilecek kart sayısını sınırla.

### O4. Hızlı art arda taşımada eski yanıt panoyu geri alabilir

`KanbanBoard.tsx:118` her taşıma yanıtında panonun tamamını değiştiriyor. İki sürüklemeyi arka arkaya yapınca ikinci isteğin yanıtı birincisinden önce gelirse, geç gelen birinci yanıt ekranı eski duruma çeker (sunucu doğru durumda kalır, ekran bir sonraki yüklemeye kadar yanlış görünür). Kod okumasına dayanır.

- [ ] Her taşımaya artan bir sayaç ver ve yalnızca en son isteğin yanıtını uygula, ya da taşımaları sıraya al.

### O5. Temiz klonda backend içe aktarılamıyor

`backend/static/` git'te yok (boş dizin). `main.py:372` içindeki `StaticFiles(directory=...)` dizin yoksa hata veriyor ve `app = create_app()` modül yüklenirken çalıştığı için testler de başlamıyor. `CLAUDE.md` bunu elle dizin açmaya bağlıyor. Önceki incelemeden beri açık.

- [ ] `backend/static/.gitkeep` ekle ve `.gitignore` içinde dizinin içeriğini ayrı ele al, ya da `create_app` içinde dizin yoksa mount etme.

## Düşük öncelik

### Güvenlik ve işletim

- [ ] `/docs` ve `/openapi.json` oturumsuz erişilebilir (konteynerde doğrulandı, ikisi de 200). `FastAPI(docs_url=None, openapi_url=None)` ile kapat.
- [ ] Bilinmeyen `/api/...` yolları JSON yerine Next.js'in 404 HTML sayfasını döndürüyor (doğrulandı), çünkü `/` altındaki statik mount hepsini yakalıyor. `/api` için ayrı bir 404 rotası ekle.
- [ ] Konteyner root olarak çalışıyor (`uid=0`, doğrulandı) ve `HEALTHCHECK` yok. Windows dışı bir ana makinede `data/` içindeki dosyalar root'a ait olur. Önceki incelemeden beri açık.
- [ ] Oturumlar bellekte, süresiz ve her girişte bir kayıt ekliyor (`main.py:158`); giriş denemesi sınırı yok, parola `!=` ile karşılaştırılıyor. Sabit kimlik bilgisi MVP tercihi olduğu için yalnızca çoklu kullanıcıya geçerken ele alınmalı.
- [ ] `data/kanban.sqlite3` OneDrive ile eşitlenen bir klasörde ve Docker Desktop'ta Windows klasörüne bağlanıyor. Eşitleme ve bağlama katmanı SQLite kilitleriyle sorun çıkarabilir. Bu makinede 2 gündür sorunsuz çalışıyor, bu yüzden yalnızca risk olarak not edildi, doğrulanmadı. Projeyi OneDrive dışına taşımak ya da `data/` dizinini eşitlemeden hariç tutmak yeterli.

### Arayüz

- [ ] Kart düzenleme formu açıkken yapay zekâ aynı kartı değiştirirse form eski değerleri gösterir ve kaydetme yapay zekânın değişikliğinin üzerine yazar (`KanbanCard.tsx:15-16`).
- [ ] Beş sütunun başlık alanı aynı `aria-label="Column title"` değerini taşıyor (`KanbanColumn.tsx:76`) ve sütun `section`'larının erişilebilir adı yok. Ekran okuyucu sütunları ayıramaz. Başlıklar da `h1`'den `h4`'e atlıyor.
- [ ] Alanlarda `maxLength` yok (başlık 200, ayrıntı 5000, sütun 120); sınır aşılınca genel bir hata görünüyor. Önceki incelemeden beri açık.
- [ ] "Remove" onaysız siliyor, geri alma yok.
- [ ] Taşıma sunucu yanıtına kadar ekrana yansımıyor; kart eski yerinde kalıp sonra atlıyor. Önceki incelemeden beri açık.

### Kod temizliği

- [ ] `createId` hiçbir yerde kullanılmıyor (`frontend/src/lib/kanban.ts:164`). `initialData` (`:18`) yalnızca üç test dosyası ve Playwright taklidinde kullanılıyor; test verisine taşı.
- [ ] `frontend/public/` altındaki beş şablon SVG'si hiçbir yerden başvurulmuyor.
- [ ] `backend/docs/` boş bir dizin.
- [ ] `assistant.py` `apply_board_update` işlemleri iki kez yürütüyor (kopyada doğrulama, sonra SQL) ve oluşturulan kartlara başvuruyu `card-ai-pending-` önek denetimiyle engelliyor (`:290`, `:300`, `:309`). Sınamada doğru çalışıyor, ama yeni işlem türü eklemek beş yeri değiştirmeyi gerektiriyor. `_apply_to_board` dönüş değeri kullanılmıyor.
- [ ] `ruff` 9 küçük uyarı veriyor (7 uzun satır, `db.py` içinde `typing.Iterator`, iç içe `with`). Projede linter yapılandırması yok.
- [ ] Her sohbet isteği panonun tamamını modele gönderiyor; kart sayısı sınırsız olduğundan büyük panolarda maliyet ve zaman aşımı riski var (istek süresi 30 sn, `openai_client.py`).
- [ ] `next/font/google` derleme sırasında ağ gerektiriyor; çevrimdışı `docker build` başarısız olur.

### Bağımlılıklar

`npm audit` temiz, ama `AGENTS.md` en son sürümleri istiyor. Geride kalanlar: `react`/`react-dom` 19.2.3 (son 19.3.1), `@playwright/test` 1.58 (1.66), `tailwindcss` 4.1 (4.3), `eslint` 9 (10), `typescript` 5 (7). `next` 16.5.3 ve `react` sürümleri tam sürüm olarak sabitlenmiş, bu yüzden `npm update` bunları yükseltmez. Backend kilit dosyasında `fastapi` 0.168.3, `pydantic` 2.14.4, `starlette` 1.11.2.

## Test boşlukları

- [ ] T1. `npm run test:e2e` yeni bir makinede çalışmıyor: Playwright Chromium kurulu olmadığında 10 testin tamamı başarısız oluyor (doğrulandı). `docs/DEVELOPMENT.md`, `CLAUDE.md` ve `frontend/README.md` kurulum adımını (`npx playwright install chromium`) anmıyor. Bu makinede kurulum tamamlanmadığı için testler Edge kanalıyla çalıştırıldı.
- [ ] Playwright API'yi tamamen taklit ediyor ve taklit, sunucunun taşıma davranışını frontend'in `moveCard` fonksiyonuyla yeniden yazıyor (`tests/kanban.spec.ts`). Taşıma testleri bu yüzden sunucuyu değil taklidi sınıyor. Konteynere karşı tek bir duman testi ekle (giriş, kart ekle, taşı, konteyneri yeniden başlat, kalıcılığı doğrula).
- [ ] Eşzamanlılık testi yalnızca ekleme ve taşımayı kapsıyor. `/api/chat` yazması ve kilit zaman aşımı (O1) için test yok.
- [ ] Karışık işlem dizileri (taşı, sil, oluştur aynı sütunda) için yalnızca elle yazılmış birkaç örnek var. Rastgele sınama 400/400 geçti; sürekli korunacak tek bir parametreli test yeterli.
- [ ] Yapay zekâ sohbetinde odak davranışı (O2) ve sürükleme hatasında arayüz davranışı için test yok.
- [ ] Canlı OpenAI çağrısı çalıştırılmadı (gerçek ve ücretli). `gpt-6-luna` modelinin `response_format: json_object` ile gerçek yanıtı doğrulanmadı.

## Belgeler

- [ ] `docs/DATABASE.md:24` ve `docs/DB_SCHEMA.json:60` girişin istemci tarafında olduğunu söylüyor; artık backend doğruluyor. `DB_SCHEMA.json` çalışma zamanında okunduğu için bu bir yorum değil, şema belgesinin kendisi.
- [ ] `docs/DATABASE.md` başlığı "öneri", `:26` "Onay noktası" diyor; şema onaylandı.
- [ ] `docs/API.md` başlığı "taslağı".
- [ ] `docs/PLAN.md` Bölüm 2 ve 8 hâlâ OpenRouter ve `openai/gpt-oss-120b` diyor (Bölüm 8'de not var, Bölüm 2'de yok).
- [ ] `backend/AGENTS.md` `assistant.py` ve `openai_client.py` dosyalarını anmıyor. `frontend/AGENTS.md` `AiChatSidebar.tsx` dosyasını anmıyor.

## Bilinçli MVP tercihleri

Aksiyon gerektirmiyor; kapsam büyürse yeniden bakılmalı:

- Sabit kimlik bilgileri, bellekte ve süresiz oturumlar.
- Migration altyapısı yok; şema `CREATE TABLE IF NOT EXISTS` ile kuruluyor.
- Sohbet geçmişi yalnızca tarayıcı belleğinde; sunucu geçmişi istemciden alıyor, bu yüzden istemci sahte `assistant` mesajı gönderebilir (yalnızca kendi panosunu etkiler).
- Model beklerken pano değişirse işlemler güncel panoya uygulanır; kaybolan karta başvuran işlem 502 ile reddedilir.

## Önerilen sıra

1. O1, O2 ve O5: küçük, yerel düzeltmeler.
2. O3: sohbette işlem özeti ve silme sınırı.
3. T1 belge satırı ve konteyner duman testi.
4. O4, `/docs` kapatma, `/api` 404.
5. Belge tutarlılığı ve düşük öncelikli temizlik.
