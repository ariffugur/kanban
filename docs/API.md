# API taslağı

Frontend ve FastAPI aynı kökenden sunulur. Bu yüzden tarayıcı `pm_session` çerezini API isteklerine otomatik ekler. JSON gövdeleri UTF-8 olarak gönderilir.

| Method | Path | Erişim | Amaç |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Açık | Servis kontrolü |
| `POST` | `/api/auth/login` | Açık | `username` ve `password` doğrular, HttpOnly oturum çerezi verir |
| `GET` | `/api/auth/me` | Oturum gerekli | Giriş yapan kullanıcının adını döndürür |
| `POST` | `/api/auth/logout` | Açık | Oturum belirtecini iptal eder, çerezi siler; `204` döndürür |
| `GET` | `/api/board` | Oturum gerekli | Kullanıcının panosunu sütun sırası ve kart kimlikleriyle döndürür |
| `POST` | `/api/chat` | Oturum gerekli | Güncel panoyu ve konuşma geçmişini modele gönderir; yanıtı ve son panoyu döndürür |
| `PATCH` | `/api/board/columns/{column_id}` | Oturum gerekli | `{ "title": "..." }` ile sütunu yeniden adlandırır |
| `POST` | `/api/board/columns/{column_id}/cards` | Oturum gerekli | `{ "title": "...", "details": "..." }` ile sütunun sonuna kart ekler |
| `PATCH` | `/api/board/cards/{card_id}` | Oturum gerekli | Kartın `title` ve/veya `details` alanını günceller |
| `DELETE` | `/api/board/cards/{card_id}` | Oturum gerekli | Kartı siler ve sütun sıralamasını sıkıştırır; `204` döndürür |
| `PATCH` | `/api/board/cards/{card_id}/move` | Oturum gerekli | `{ "column_id": "...", "position": 0 }` ile kartı taşır/sıralar ve güncel panoyu döndürür |

Geçersiz gövdeler `422`, giriş yapılmamış korumalı çağrılar `401`, pano kapsamı dışındaki veya bulunamayan kaynaklar `404` döndürür. Tüm pano değişiklikleri oturum kullanıcısının tek panosuna göre sorgulanır.

## Oturum ve kalıcılık

Backend, MVP için `user` / `password` kimlik bilgilerini kodda doğrular; parola SQLite'a yazılmaz. Oturum belirteci HttpOnly ve `SameSite=Lax` çerezinde taşınır. Belirteçler tek Uvicorn sürecinin belleğinde tutulduğu için süreç yeniden başladığında tekrar giriş gerekir. Bu yerel tek süreçli MVP davranışıdır.

SQLite dosyasının varsayılan yolu konteynerde `/app/data/kanban.sqlite3`, yerel geliştirmede `backend/data/kanban.sqlite3` olur. Başlatma betikleri kök `data/` dizinini bu konteyner yoluna bağlar.

## Yapay zekâ sohbet API'si

`POST /api/chat` gövdesi `{ "message": "...", "history": [{ "role": "user", "content": "..." }] }` biçimindedir. `history` isteğe bağlıdır; en fazla 30 önceki `user`/`assistant` mesajı gönderilebilir. Her çağrıda oturum kullanıcısının o anki panosu modele eklenir.

Yanıt `{ "message": "...", "board_update": null, "board": { ... } }` biçimindedir. Değişiklik gerekiyorsa `board_update` içinde en fazla 20 izinli işlem bulunur: `create_card`, `update_card`, `delete_card`, `move_card` veya `rename_column`. Sunucu işlemleri mevcut kullanıcı panosuna göre doğrular ve tek transaction'da uygular; yanıtın `board` alanı güncel panodur. Model yanıtı veya işlemler geçersizse `502` döner ve pano değişmeden kalır. Eksik OpenAI ayarı `503`, hatalı istek gövdesi `422`, oturumsuz istek `401` döner.

## OpenAI yapılandırması

Backend OpenAI anahtarını yalnızca çalışma anında `OPENAI_API_KEY` ortam değişkeninden okur. Kök `.env` varsa `scripts/start.sh` ve `scripts/start.ps1` bunu konteynerin ortamına geçirir; dosya imaja kopyalanmaz ve frontend derlemesine dahil edilmez. Model `gpt-6-luna` olarak sabittir; istek JSON nesnesi yanıtı zorunlu kılar.

Bağlantıyı elle kontrol etmek için anahtarı ortam değişkeni olarak ayarlayıp `backend/` dizininden `python -m app.openai_client` çalıştırın. macOS/Linux'ta örnek: `OPENAI_API_KEY=... python -m app.openai_client`; PowerShell'de: `$env:OPENAI_API_KEY = '...'; python -m app.openai_client`. Betik yalnızca model yanıtını yazar; anahtarı yazdırmaz. Bu kontrol gerçek bir model çağrısı yaptığı için sağlayıcı hesabında kullanım oluşturabilir.
