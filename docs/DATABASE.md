# SQLite veri modeli önerisi

Uygulama panoyu SQLite'ta ilişkisel tablolarla saklar. Makinece okunabilir tanım, tablo oluşturma ifadeleri ve başlangıç panosu [DB_SCHEMA.json](DB_SCHEMA.json) içinde yer alır.

## Tablolar ve ilişkiler

- `users` kullanıcı kimliğini ve benzersiz kullanıcı adını tutar. Bu yapı birden fazla kullanıcıyı destekler.
- `boards.user_id`, `users.id` alanına bağlıdır ve benzersizdir; her kullanıcı en fazla bir panoya sahip olur.
- `board_columns.board_id`, sütunları panoya bağlar. `position` sıralamayı saklar; pano ve sıra çifti benzersizdir.
- `cards.column_id`, kartı tek bir sütuna bağlar. `position` sütun içi sıralamayı belirler.

Kimlikler mevcut arayüzdeki sabit metin kimlikleriyle uyumlu olacak şekilde sütun ve kartlarda `TEXT`, kullanıcı ve panoda `INTEGER` olarak seçildi. İlk pano, mevcut demo ile aynı beş sütun ve sekiz kartla oluşturulur.

## Bütünlük ve başlangıç

Her SQLite bağlantısında `PRAGMA foreign_keys = ON` çalıştırılmalıdır; aksi halde SQLite yabancı anahtar kısıtlarını etkin uygulamaz. `UNIQUE` ve `CHECK` kısıtları bir pano/kullanıcı, sütun/kart sıralaması ve boş olmayan adlar için temel bütünlüğü korur. Sütun sayısının beş olması uygulama kuralıdır; SQLite tablo kısıtı değildir.

Eksik veritabanı oluşturulurken tablolar ve demo kayıtları bir işlem içinde eklenir. Sonraki başlangıçlarda var olan pano yeniden tohumlanmaz veya sıfırlanmaz. Kart taşıma ve sıralama güncellemeleri işlem içinde yapılmalı; benzersiz sıra kısıtlarına takılmamak için sıralar güncellenirken geçici bir sıra aralığı kullanılabilir.

Kapsamlı ORM veya migration altyapısı eklemek yerine MVP'de `sqlite3` ve bu şemadaki SQL ifadeleri yeterlidir. İleride şema değişiklikleri için sürümlü migration adımı eklenebilir. Konteyner kaldırıldığında verinin kaybolmaması için SQLite dosyası konteyner dışında kalıcı bir volume'a yazılmalıdır; önerilen konteyner yolu `/app/data/kanban.sqlite3` olur.

## Giriş bilgileri

`user` / `password` demo girişi Bölüm 4'te istemci tarafında uygulanmıştır. Bu şema parolayı saklamaz ve giriş bir güvenlik sınırı oluşturmaz. Backend kimlik doğrulaması daha sonra eklendiğinde parola karmasının nerede saklanacağı ve giriş/oturum doğrulaması ayrıca tasarlanmalıdır. Şimdilik `users` satırı panonun sahiplik ilişkisini kurar.

## Onay noktası

Bu şema ve SQLite yaklaşımı Bölüm 6'da kullanılmadan önce gözden geçirilip onaylanmalıdır. Onay sonrasında backend tabloları ilk çalıştırmada oluşturacak, başlangıç verisini yalnızca yeni kullanıcı/pano için ekleyecektir.
