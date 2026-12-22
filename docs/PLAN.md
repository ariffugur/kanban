# Proje Yönetimi MVP çalışma planı

## Bölüm 1: Plan

- [x] Uygulamanın mevcut başlangıç noktası ve teknik kapsamı incelendi.
- [x] Bölüm 2–10 için uygulama adımları, doğrulama ve başarı ölçütleri yazıldı.
- [x] Mevcut frontend kodunu açıklayan `frontend/AGENTS.md` oluşturuldu.
- [x] Kullanıcı planı gözden geçirdikten sonra Bölüm 2'ye geçilmesini istedi.

**Doğrulama:** Planın her uygulama bölümünde tamamlanabilir kontrol listesi, test/doğrulama adımları ve gözlemlenebilir başarı ölçütleri bulunmalı. Frontend rehberi mevcut dosyaları doğru açıklamalı.

**Başarı ölçütü:** Kullanıcı sonraki uygulama adımlarına geçmeden önce bu planı inceleyip onaylar. Bu onay alınana kadar Bölüm 2 başlatılmaz.

## Bölüm 2: İskelet kurulumu

- [x] Repo kökünde FastAPI uygulaması, bağımlılık tanımı ve `uv` ile kilit dosyası oluştur.
- [x] Geliştirme ve konteyner çalıştırması için tek imajlı Docker kurulumunu ekle; statik dosyalar ve API aynı FastAPI sürecinden sunulsun.
- [x] `/` için geçici, küçük bir Hello World HTML sayfası ve kontrol edilebilir bir API rotası (ör. `/api/health`) ekle.
- [x] `scripts/` altında macOS/Linux (`.sh`) ve Windows (`.ps1`) başlatma/durdurma betikleri ekle; portu ve konteyner adını tutarlı kullan.
- [x] Kök `.env` dosyasını imaja kopyalama; OpenRouter anahtarı daha sonraki aşamada çalışma zamanı ortam değişkeni olarak verilecek.

**Doğrulama:** İmajı oluştur; konteyneri başlat; HTTP ile `/` ve `/api/health` yanıtlarını doğrula; durdurma betiğini çalıştır. Docker bulunmayan ortamlarda FastAPI uygulamasını `uv` ile yerel başlatma da doğrulanmalı.

**Başarı ölçütü:** Tek konteyner başlar, kök URL HTML döndürür, API rotası geçerli JSON döndürür ve başlatma/durdurma betikleri beklenen konteyneri yönetir.

## Bölüm 3: Ön yüzün eklenmesi

- [x] Mevcut Next.js uygulamasını üretim için statik çıktı üretecek şekilde ayarla; istemci tarafında çalışmayan sunucu özellikleri varsa belirle ve uygun biçimde düzelt.
- [x] Docker derleme aşamasında frontend bağımlılıklarını kurup statik çıktıyı üret; çıktıyı backend'in sunduğu statik dizine kopyala.
- [x] Geçici ana sayfanın yerine mevcut Kanban demosunu `/` altında sun.
- [x] Birim testlerini yardımcı fonksiyonlar ve bileşen davranışı için; Playwright entegrasyon testlerini açılış, sütun/kart görünümü ve temel etkileşimler için tamamla.

**Doğrulama:** Frontend lint, birim testleri ve Playwright testlerini çalıştır; üretim imajını oluşturup ana sayfayı konteyner üzerinden aç.

**Başarı ölçütü:** `/` mevcut demo panosunu gösterir; statik çıktı backend'den sunulur; kapsam içindeki test ve lint komutları başarılıdır.

## Bölüm 4: Sahte kullanıcı girişi

- [x] Giriş ekranını ve `user` / `password` demo kimlik bilgileriyle doğrulama akışını ekle.
- [x] Giriş yapılmadığında pano yerine giriş ekranı göster; başarılı girişten sonra panoya geç.
- [x] Oturumu tarayıcı yenilemesinde koru ve çıkışta temizle; demo sınırını arayüzde açıkça belirt.
- [x] Geçerli/geçersiz giriş, oturum devamlılığı, çıkış ve yetkisiz görünüm için birim ve e2e testlerini yaz.

**Doğrulama:** Birim testleri ve tarayıcıda giriş/yenileme/çıkış akışını kapsayan Playwright testleri.

**Başarı ölçütü:** Giriş yapılmadan pano görünmez; doğru kimlik bilgileri panoyu açar; yanlış bilgiler hata gösterir; çıkış panoyu kapatır.

## Bölüm 5: Veritabanı modelleme

- [x] Kullanıcı, pano, sabit sıralı sütunlar ve kartlar için SQLite ilişkisel şemasını tasarla; kullanıcı başına tek pano kuralını modelle.
- [x] Şema tanımını makinece okunur JSON olarak `docs/DB_SCHEMA.json` altında sakla.
- [x] `docs/` içinde ilişkileri, kimlikleri, sıralama yaklaşımını, kısıtları ve başlangıç verisi stratejisini açıklayan kısa karar belgesi oluştur.
- [x] Örnek kayıtlarla ilişki bütünlüğünü ve kullanıcı başına pano kuralını doğrula.
- [x] Kullanıcı şema ve yaklaşımı gözden geçirip onayladı; Bölüm 5 tamamlandı.

**Doğrulama:** JSON ayrıştırılabilir olmalı; örnek şema SQLite'ta oluşturulup temel ekleme/okuma ve kısıt senaryoları denenmeli.

**Başarı ölçütü:** Şema JSON'u ve karar belgesi birbiriyle uyumlu, MVP gereksinimlerini karşılıyor ve kullanıcı tarafından onaylanmış.

## Bölüm 6: Arka uç API'si

- [x] SQLite bağlantısını ve uygulama başlangıcında eksik veritabanı/tabloların oluşturulmasını ekle.
- [x] Demo kullanıcıyı ve ilk pano verisini deterministik biçimde hazırla; mevcut veriyi her başlangıçta sıfırlama.
- [x] Giriş/oturum, pano okuma, sütun adlandırma ve kart oluşturma/düzenleme/silme/taşıma için gerekli API uçlarını ekle.
- [x] Girdileri doğrula, bulunamayan kayıtlar ve geçersiz istekler için tutarlı HTTP hata yanıtları döndür.
- [x] Başarılı ve hatalı API akışları, veri kalıcılığı, kullanıcı/pano kapsamı ve boş veritabanı başlangıcı için backend birim/entegrasyon testleri yaz.

**Doğrulama:** Testlerde geçici SQLite kullan; uygulama ilk çalıştırma ve tekrar başlatma senaryolarını doğrula.

**Başarı ölçütü:** Temiz ortam ilk çalıştırmada şema ve demo panoyu oluşturur; API değişiklikleri kalıcıdır ve testler hata senaryolarını da kapsar.

## Bölüm 7: Ön yüz ve arka uç entegrasyonu

- [x] Demo başlangıç durumunu API'den yüklenen pano ile değiştir; yükleniyor/hata durumlarını göster.
- [x] Sütun ve kart düzenleme, oluşturma, silme ve sürükle-bırak değişikliklerini API'ye kaydet.
- [x] API istemcisini tek yerde tut; başarısız kayıtları kullanıcıya anlaşılır biçimde bildir ve arayüz durumunu tutarlı tut.
- [x] Frontend birim testlerine API istemcisi ve durum akışlarını; entegrasyon testlerine temel CRUD/taşıma akışlarını ekle.
- [x] Konteyner API'si ve kalıcı SQLite verisiyle pano değişikliklerini yapıp konteyner yeniden başlatıldıktan sonra doğrula.

**Doğrulama:** Frontend birim/e2e testleri, backend testleri ve API ile gerçek SQLite kullanan konteyner e2e senaryosu.

**Başarı ölçütü:** Kullanıcı arayüzündeki değişiklikler backend'e kaydolur ve yenileme/konteyner yeniden başlatma sonrasında korunur.

## Bölüm 8: OpenRouter bağlantısı

**Not (2026-12-22):** Sağlayıcı OpenAI API (`gpt-6-luna`, `OPENAI_API_KEY`) olarak değiştirildi. Aşağıdaki maddeler ilk uygulamayı anlatır.

- [x] Anahtarı yalnızca backend çalışma zamanı ortamından oku; istemci paketine veya loglara koyma.
- [x] Model `openai/gpt-oss-120b` ile OpenRouter istemci çağrısı için küçük bir servis ve ayar ekle.
- [x] Eksik anahtar, ağ/HTTP hatası ve hatalı yanıtları anlaşılır backend hatalarına dönüştür.
- [x] Ağ çağrısını taklit eden otomatik testler ekle; ayrıca anahtar mevcut olduğunda elle çalıştırılacak kısa `2+2` bağlantı kontrolünü belgeye yaz.

**Doğrulama:** Sahte ağ yanıtlarıyla istemci isteği ve hata dönüşümü test edildi. Canlı `2+2` çağrısı bu ortamda çalıştırılamadı: kök `.env` ve `OPENROUTER_API_KEY` ortam değişkeni mevcut değil. Elle çalıştırma yönergesi [API.md](API.md) içinde.

**Başarı ölçütü:** Yapılandırılmış anahtarla backend seçili modeli çağırıp yanıt alır; otomatik testler anahtar/ağ hatalarını güvenli biçimde kapsar.

## Bölüm 9: Kanban bağlamlı yapılandırılmış yapay zekâ yanıtı

- [x] Sohbet API'si her çağrıda oturum kullanıcısının güncel pano JSON'unu, soruyu ve konuşma geçmişini modele iletsin.
- [x] Yanıt şemasını kullanıcı metni ve isteğe bağlı pano güncellemesi olarak tanımla; dönen JSON'u sunucu tarafında doğrula.
- [x] Pano güncellemesini izin verilen kart/sütun işlemleriyle sınırla, kullanıcı panosuna uygula ve tutarlı sonucu döndür.
- [x] Bozuk şema, reddedilen istek, model hatası ve güncellemesiz yanıt durumlarını işle.
- [x] İstek içeriği, yanıt ayrıştırma, pano değişikliği, geçmiş ve hata senaryoları için servis/API testleri yaz.

**Doğrulama:** Sahte model yanıtlarıyla tam test kapsamı; şema geçerliliği ve veritabanına yazılan pano durumu denetimi.

**Başarı ölçütü:** Her çağrı doğru kullanıcı panosu ve geçmişle yapılır; geçerli yapılandırılmış güncelleme kalıcı olur; geçersiz çıktı panoyu değiştirmez.

## Bölüm 10: Yapay zekâ sohbet arayüzü

- [x] Renk şemasına ve mevcut görsel dile uygun, erişilebilir sohbet kenar çubuğu ekle.
- [x] Mesaj gönderme, konuşma geçmişini gösterme, bekleme/hata durumu ve yanıtı görüntüleme akışlarını ekle.
- [x] Backend'in uyguladığı pano güncellemesi yanıtlandığında pano verisini yeniden yükle veya güncel yanıt durumuyla eşitle.
- [x] Kenar çubuğu etkileşimleri, API istekleri, hata/bekleme durumları ve AI güncellemesinin panoda görünmesi için birim ve e2e testleri yaz.

**Doğrulama:** Frontend testleri, backend testleri ve uçtan uca sohbet; güncelleme içeren yanıt sonrası kart/sütun durumunun yenilendiğini doğrula.

**Başarı ölçütü:** Sohbet kullanıcı mesajlarını ve geçmişi yönetir; model yanıtı gösterilir; geçerli pano değişikliği ekranda otomatik görünür ve kalıcı kalır.
