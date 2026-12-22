# CLAUDE.md

Bu dosya, bu depodaki kodla çalışırken Claude Code'a (claude.ai/code) yol gösterir.

@AGENTS.md

Yukarıda içe aktarılan `AGENTS.md` ürün gereksinimlerini, teknik kararları, renk şemasını ve kodlama standartlarını içerir. `backend/`, `frontend/` ve `scripts/` dizinlerinin her birinde ayrı bir `AGENTS.md` vardır; ilgili dizinde çalışmadan önce onu oku. `docs/PLAN.md` geliştirme aşamalarını izler, `docs/API.md` ise uç noktaların ve hata kodlarının sözleşmesidir.

## Komutlar

Uygulamanın tamamı Docker'da, http://localhost:8000 adresinde çalışır (giriş: `user` / `password`):

- Windows: `./scripts/start.ps1` (portu değiştirmek için `-Port 9000`), `./scripts/stop.ps1`
- macOS/Linux: `sh scripts/start.sh` (portu değiştirmek için `PORT=9000`), `sh scripts/stop.sh`

Backend, `backend/` dizininden:

- Tüm testler: `uv run --group dev pytest`
- Tek test: `uv run --group dev pytest tests/test_api.py::test_column_rename_and_validation`
- Canlı OpenAI kontrolü (gerçek ve ücretli çağrı; kabukta `OPENAI_API_KEY` tanımlı olmalı): `uv run python -m app.openai_client`

`backend/static/` dizini bulunmalıdır (boş olabilir); yoksa `app.main` içe aktarılamaz ve testler de çalışmaz. Dizin git'te olmadığından yeni bir klonda elle oluştur.

Frontend, `frontend/` dizininden:

- `npm run lint`, `npm run build`, `npm run test:unit`, `npm run test:e2e`
- Tek birim testi: `npx vitest run src/lib/kanban.test.ts -t "<test adı>"`
- Tek e2e testi: `npx playwright test -g "adds a card to a column"`

`npm run dev` backend'e proxy yapmaz; bu yüzden `/api` çağrıları başarısız olur ve giriş yapılamaz. Gerçek yığını denemek için konteyneri kullan. Playwright, geliştirme sunucusuna karşı çalışır ve `/api/**` çağrıları `tests/kanban.spec.ts` içinde taklit edilir.

## Mimari

Tek konteyner, tek Uvicorn süreci: Dockerfile, Next.js statik çıktısını (`frontend/out`) derleyip `/app/static` dizinine kopyalar; FastAPI bunu `/api/*` ile birlikte `/` altında sunar. Çalışma anında Next.js sunucusu yoktur, dolayısıyla Next.js'in sunucu tarafı özellikleri kullanılamaz.

**Şema ve başlangıç verisi.** `docs/DB_SCHEMA.json` yalnızca belge değil, çalışma zamanı girdisidir: `backend/app/db.py` açılışta içindeki `create_sql` ifadelerini çalıştırır ve demo panoyu buradan oluşturur. Var olan pano yeniden tohumlanmaz ve migration yoktur; şema değişikliklerinde mevcut `data/kanban.sqlite3` dosyalarının ne olacağı planlanmalıdır.

**Oturumlar.** Belirteçler `app.state` üzerindeki bellek içi bir sözlükte tutulur; yeniden başlatma herkesin oturumunu kapatır, birden fazla worker ise girişi bozar. Kimlik bilgileri `main.py` içinde sabittir; tüm pano sorguları oturum kullanıcısıyla sınırlıdır.

**Kart sıralaması.** `position` değerleri sütun içinde benzersizdir. Yeniden sıralarken `reset_card_positions` (`main.py`) ve `_write_column_order` (`assistant.py`) gibi önce satırları geçici bir aralığa kaydır, sonra son konumları yaz; doğrudan güncelleme benzersizlik kısıtına takılır. Pano yazan her blok `write_transaction` (`db.py`) kullanmalıdır; kilit ilk okumadan önce alınmazsa eş zamanlı istekler aynı konumu hesaplar.

**Pano biçimi.** API `{ columns: [{ id, title, cardIds }], cards: { id: card } }` döndürür. Bu biçim `backend/app/assistant.py` ve `frontend/src/lib/kanban.ts` içindeki `BoardData` tiplerinde tekrarlanır; ikisini uyumlu tut. Playwright taklidi de API'yi aynı biçimle yeniden uygular; sözleşme değişince onu da güncelle.

**Yapay zekâ sohbet akışı.** `POST /api/chat` güncel panoyu, geçmişi ve mesajı OpenAI'a gönderir, yanıtı katı JSON (`AssistantReply`) olarak ayrıştırır. Model çağrısından sonra panoyu yeniden okur, tüm işlemleri bir kopya üzerinde doğrular ve tek transaction'da uygular; geçersiz çıktı veya işlem 502 döndürür ve pano değişmez. İşlemler aynı yanıtta oluşturulan bir karta başvuramaz. Yeni bir işlem türü eklerken `SYSTEM_PROMPT`, `BoardAction` birleşimi, `apply_board_update` ve `_apply_to_board` birlikte güncellenmelidir.

**Frontend durumu.** Pano durumu `KanbanBoard` bileşenindedir ve yalnızca sunucu onayından sonra güncellenir; iyimser güncelleme yoktur. Taşıma ve sohbet yanıtları panonun tamamını sunucudaki sürümle değiştirir. Her 401, `onSessionExpired` üzerinden `AuthGate` bileşenine döner. Sohbet geçmişi yalnızca `AiChatSidebar` durumunda tutulur; sunucuya son 30 mesaj gönderilir. Kartlar yalnızca "Move" tutamacından sürüklenir (fare, dokunma, klavye).
