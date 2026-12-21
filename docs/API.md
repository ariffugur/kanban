# API taslağı

Frontend ve FastAPI aynı kökenden sunulur. Bu yüzden tarayıcı `pm_session` çerezini API isteklerine otomatik ekler. JSON gövdeleri UTF-8 olarak gönderilir.

| Method | Path | Erişim | Amaç |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Açık | Servis kontrolü |
| `POST` | `/api/auth/login` | Açık | `username` ve `password` doğrular, HttpOnly oturum çerezi verir |
| `GET` | `/api/auth/me` | Oturum gerekli | Giriş yapan kullanıcının adını döndürür |
| `POST` | `/api/auth/logout` | Açık | Oturum belirtecini iptal eder, çerezi siler; `204` döndürür |
| `GET` | `/api/board` | Oturum gerekli | Kullanıcının panosunu sütun sırası ve kart kimlikleriyle döndürür |
| `PATCH` | `/api/board/columns/{column_id}` | Oturum gerekli | `{ "title": "..." }` ile sütunu yeniden adlandırır |
| `POST` | `/api/board/columns/{column_id}/cards` | Oturum gerekli | `{ "title": "...", "details": "..." }` ile sütunun sonuna kart ekler |
| `PATCH` | `/api/board/cards/{card_id}` | Oturum gerekli | Kartın `title` ve/veya `details` alanını günceller |
| `DELETE` | `/api/board/cards/{card_id}` | Oturum gerekli | Kartı siler ve sütun sıralamasını sıkıştırır; `204` döndürür |
| `PATCH` | `/api/board/cards/{card_id}/move` | Oturum gerekli | `{ "column_id": "...", "position": 0 }` ile kartı taşır/sıralar ve güncel panoyu döndürür |

Geçersiz gövdeler `422`, giriş yapılmamış korumalı çağrılar `401`, pano kapsamı dışındaki veya bulunamayan kaynaklar `404` döndürür. Tüm pano değişiklikleri oturum kullanıcısının tek panosuna göre sorgulanır.

## Oturum ve kalıcılık

Backend, MVP için `user` / `password` kimlik bilgilerini kodda doğrular; parola SQLite'a yazılmaz. Oturum belirteci HttpOnly ve `SameSite=Lax` çerezinde taşınır. Belirteçler tek Uvicorn sürecinin belleğinde tutulduğu için süreç yeniden başladığında tekrar giriş gerekir. Bu yerel tek süreçli MVP davranışıdır.

SQLite dosyasının varsayılan yolu konteynerde `/app/data/kanban.sqlite3`, yerel geliştirmede `backend/data/kanban.sqlite3` olur. Başlatma betikleri kök `data/` dizinini bu konteyner yoluna bağlar.
