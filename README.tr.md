# DeskArc

[English](README.md)

Linux (Wayland/X11) ve Windows 10/11 için hafif, çevrimdışı çalışan odaklanma zamanlayıcısı (Pomodoro tekniği).
Tauri v2 (Rust), React, TypeScript ve Tailwind CSS ile yazıldı.

**[Son sürümü indir](https://github.com/Gokhawk/deskarc/releases/latest)**

![Çalışma seansı ve kısa mola](docs/timer.png)

## Özellikler

- Çalışma, kısa mola ve uzun mola süreleri ayarlanabilir, sonraki seans istenirse otomatik başlar
- Görevler, günlük hedef, son 7 günün özeti ve görev başına toplam süre
- Dört bildirim sesi; çalışırken brown noise, yağmur veya kütüphane sesi. Hepsi uygulama içinde sentezlenir
- Kalan süreyi gösteren tepsi ikonu, mini görünüm, koyu ve açık tema, altı renk paleti
- Türkçe ve İngilizce
- Hesap yok, internet bağlantısı gerekmez; veriler bilgisayarında kalır

| Tuş | İşlev |
|---|---|
| Boşluk | Başlat / Duraklat |
| R | Seansı sıfırla |
| S | Seansı veya molayı atla |
| M | Normal / Mini görünüm |

## Kurulum

| Sistem | Dosya |
|---|---|
| Windows 10/11 | `DeskArc_1.0.0_x64-setup.exe` |
| Debian 12+, Ubuntu 22.04+ | `DeskArc_1.0.0_amd64.deb` |
| Fedora | `DeskArc-1.0.0-1.x86_64.rpm` |
| Diğer Linux dağıtımları | `DeskArc_1.0.0_amd64.AppImage` (`chmod +x` ile çalıştırılabilir yapın) |

Paketler x86_64 içindir ve imzalı değildir. Windows SmartScreen uyarı verirse "Ek bilgi" > "Yine de çalıştır"
seçilir. `SHA256SUMS.txt` ile dosyalar doğrulanabilir: `sha256sum -c --ignore-missing SHA256SUMS.txt`

## Kaynaktan derleme

Her iki platformda da [Rust](https://rustup.rs) (stable) ve Node.js 22+ gerekir.

### Linux paketleri

**Arch / CachyOS**
```sh
sudo pacman -S --needed base-devel webkit2gtk-4.1 libayatana-appindicator librsvg gst-plugins-good
```

**Debian / Ubuntu**
```sh
sudo apt install build-essential curl file libssl-dev libwebkit2gtk-4.1-dev \
  libayatana-appindicator3-dev librsvg2-dev gstreamer1.0-plugins-good
```

**Fedora**
```sh
sudo dnf install @development-tools webkit2gtk4.1-devel openssl-devel \
  libayatana-appindicator-gtk3-devel librsvg2-devel gstreamer1-plugins-good
```

`gst-plugins-good` yoksa uygulama çalışır ama **ses çıkmaz**: WebKitGTK, Web Audio çıkışı için
bu paketteki `autoaudiosink` öğesini kullanır.

### Windows

- [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/), "Desktop development with C++" iş yüküyle
- WebView2 Runtime (Windows 11'de hazır gelir, Windows 10'da kurulum paketi gerekirse indirir)

## Geliştirme ve derleme

```sh
npm install
npm run tauri dev                              # geliştirme
npm run tauri build                            # platformun tüm paketleri
npm run tauri build -- --bundles deb,rpm       # Linux: yalnızca seçilenler
npm run tauri build -- --bundles nsis          # Windows kurulum paketi
npm run tauri build -- --no-bundle             # yalnızca çalıştırılabilir dosya

npm test                                       # frontend testleri
cargo test --manifest-path src-tauri/Cargo.toml
```

Çıktılar `src-tauri/target/release/` ve altındaki `bundle/` dizinindedir. Paketler hedef
işletim sisteminde derlenmelidir. Arch'ta AppImage derlerken `strip` hatası alınırsa komutun
başına `NO_STRIP=true` ekleyin.
AppImage, GStreamer eklentilerini derleyen makineden alır. Ses için derlemeden önce orada
`gst-plugins-good` kurulu olmalıdır.

## Renk ve dil eklemek

- **Renk paleti:** `src/palettes.json` (arayüz ve tepsi ikonu birlikte kullanır), `palette.rs` ve `ipc.ts` içindeki
  `Palette` tipi ve `src/lib/i18n.ts` içindeki palet adı.
- **Dil:** Arayüz metinleri `src/lib/i18n.ts`, tepsi, bildirim ve hata metinleri `src-tauri/src/i18n.rs` içindedir.
  "Sistem" seçiliyken Türkçe sistemlerde Türkçe, diğerlerinde İngilizce kullanılır.

## Platform notları

**Wayland**
- Uygulama yerel Wayland penceresi açar. "Her zaman üstte" bu ortamda devre dışıdır, çünkü
  protokol buna izin vermez. KDE'de pencere menüsünden veya bir pencere kuralıyla ayarlanabilir.
- XWayland ile çalıştırmak bu ayarı geri getirir: `GDK_BACKEND=x11 deskarc`
- NVIDIA'da boş pencere, `Failed to create GBM buffer` veya `Error 71 (Protocol error)` görülürse
  komutun başına `WEBKIT_DISABLE_DMABUF_RENDERER=1` ekleyin. XWayland ile NVIDIA'da bu genellikle gerekir.

**Sistem tepsisi**
- Linux'ta `StatusNotifierItem` kullanılır. Tepsi ikonuna tıklamak menüyü açar, kalan süre
  menünün ilk satırındadır. Halka ikonu da kalan süreyi gösterir.
- GNOME'da [AppIndicator eklentisi](https://extensions.gnome.org/extension/615/appindicator-support/)
  gerekir. Pencere gizliyken uygulamayı yeniden başlatmak açık olan pencereyi geri getirir.

**Bildirimler**
- Linux'ta D-Bus (`org.freedesktop.Notifications`), Windows'ta Toast kullanılır. Bildirim sunucusu
  aksiyon desteklemiyorsa buton olmadan gösterilir.
- Windows'ta kurulum yapılmadan çalıştırılan sürümde bildirimler "Windows PowerShell" adıyla görünür.

**Uyku modu:** Bilgisayar uykudayken geçen süre seanstan düşülmez, sayaç kaldığı yerden devam eder.

## Veriler

| | Linux | Windows |
|---|---|---|
| Ayarlar | `~/.config/dev.deskarc.timer/settings.json` | `%APPDATA%\dev.deskarc.timer\settings.json` |
| Görevler ve geçmiş | `~/.local/share/dev.deskarc.timer/data.json` | `%APPDATA%\dev.deskarc.timer\data.json` |

Dosyalar atomik yazılır. Okunamayan bir dosya silinmez, `.json.corrupt` uzantısıyla saklanır.
Uygulamadan çıkıldığında süren seans kaydedilmez, yalnızca tamamlanan çalışma seansları geçmişe girer.

## Mimari

- `src-tauri/src/timer.rs`: `Instant` tabanlı saf state machine
- `src-tauri/src/engine.rs`: tüm state'in sahibi, tek thread'den event, tepsi ve bildirim üretir
- `src-tauri/src/{tray,notify,platform,store,model,commands}.rs`: işletim sistemi, kalıcılık ve command katmanı
- `src/lib/{audio,noise}.ts`: Web Audio ile sentezlenen zil ve ortam sesleri
- `src/views`, `src/components`: arayüz

## Hakkında

Yapay zekâ desteğiyle (Claude) geliştirildi.

[MIT Lisansı](LICENSE)
