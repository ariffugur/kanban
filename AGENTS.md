# Proje Yönetimi MVP web uygulaması

## İş Gereksinimleri

Bu proje bir Proje Yönetimi Uygulaması geliştirmektedir. Temel özellikler:
- Kullanıcı giriş yapabilir
- Giriş yapan kullanıcı, projesini temsil eden bir Kanban panosu görür
- Kanban panosunda, yeniden adlandırılabilen sabit sütunlar bulunur
- Kanban panosundaki kartlar sürükle-bırak ile taşınabilir ve düzenlenebilir
- Kenar çubuğunda bir yapay zekâ sohbet özelliği bulunur; yapay zekâ bir veya birden fazla kartı oluşturabilir / düzenleyebilir / taşıyabilir

## Sınırlamalar

MVP'de yalnızca tek bir kullanıcı girişi olacaktır ('user' ve 'password' olarak koda sabitlenmiş), ancak veritabanı ileride birden fazla kullanıcıyı destekleyecektir.

MVP'de giriş yapan her kullanıcı için yalnızca 1 Kanban panosu olacaktır.

MVP yerel ortamda (bir Docker konteynerinde) çalışacaktır.

## Teknik Kararlar

- NextJS ön yüz (frontend)
- Statik NextJS sitesini / adresinde sunma işini de üstlenen Python FastAPI arka ucu (backend)
- Her şey tek bir Docker konteynerine paketlenecek
- Docker konteynerinde Python paket yöneticisi olarak "uv" kullanılacak
- Yapay zekâ çağrıları için OpenRouter kullanılacak. Proje kök dizinindeki .env dosyasında bir OPENROUTER_API_KEY bulunmaktadır
- Model olarak `openai/gpt-oss-120b` kullanılacak
- Veritabanı olarak yerel SQLite kullanılacak; veritabanı yoksa yeni bir tane oluşturulacak
- scripts/ dizininde Mac, PC ve Linux için sunucu başlatma ve durdurma betikleri bulunacak

## Başlangıç Noktası

Ön yüzün çalışan bir MVP'si geliştirilmiştir ve frontend dizininde hazır durumdadır. Henüz Docker kurulumuna göre tasarlanmamıştır. Yalnızca ön yüzden oluşan bir demodur.

## Renk Şeması

- Vurgu Sarısı: `#ecad0a` - vurgu çizgileri, öne çıkarılan alanlar
- Ana Mavi: `#209dd7` - bağlantılar, önemli bölümler
- İkincil Mor: `#753991` - gönder düğmeleri, önemli eylemler
- Koyu Lacivert: `#032147` - ana başlıklar
- Gri Metin: `#888888` - yardımcı metinler, etiketler

## Kodlama standartları

1. Kütüphanelerin en son sürümlerini ve bugün itibarıyla dile ve araçlara en uygun (idiomatic) yaklaşımları kullan
2. Basit tut - ASLA aşırı mühendislik yapma, HER ZAMAN sadeleştir, gereksiz savunmacı programlamadan kaçın. Fazladan özellik ekleme - sadeliğe odaklan.
3. Kısa ve öz ol. README dosyasını minimumda tut. ÖNEMLİ: hiçbir zaman emoji kullanma
4. Sorunlarla karşılaştığında, bir düzeltme denemeden önce her zaman kök nedeni belirle. Tahmin yürütme. Kanıtla ispatla, ardından kök nedeni düzelt.

## Çalışma dokümantasyonu

Bu projenin planlanması ve yürütülmesine ilişkin tüm belgeler docs/ dizininde yer alacaktır.
Devam etmeden önce lütfen docs/PLAN.md belgesini incele.