# Aplikacja muzyczna

Aplikacja muzyczna w stylu Spotify. Dostępna jako **APK na Androida** (do pobrania z Releases) oraz wersja webowa/PWA na iOS i Androidzie. Aktualna wersja: **1.8.1**.

## Pobierz APK na Androida

Najnowszy plik APK znajdziesz w zakładce **Releases**:

https://github.com/komputerowy/aplikacja-muzyczna/releases/latest

Pobierz `aplikacja-muzyczna.apk`, otwórz go na telefonie i zezwól na instalowanie aplikacji z tego źródła, jeśli Android o to poprosi. APK buduje się automatycznie w GitHub Actions (`.github/workflows/build-apk.yml`) przy każdej zmianie aplikacji na gałęzi `main` i publikuje w Release oznaczonym numerem wersji z `version.json`. Kod aplikacji Android jest w katalogu `android/`.

## Jak uruchomić wersję webową

Po włączeniu GitHub Pages (Settings → Pages → Source: `main`, folder `/ (root)`) aplikacja działa pod adresem:

https://komputerowy.github.io/aplikacja-muzyczna/

Każdy może otworzyć ten link na iPhonie i Androidzie oraz dodać aplikację na ekran główny (Safari: Udostępnij → Do ekranu początkowego; Chrome: menu → Zainstaluj aplikację).

Lokalnie wystarczy dowolny serwer statyczny, np. `python3 -m http.server` w katalogu repozytorium.

## Funkcje

- Strona główna z popularnymi artystami i utworami
- Wyszukiwarka utworów i artystów
- Strony artystów z pełną dyskografią (do 200 utworów i 200 wydań) oraz otwieranie albumów z listą utworów
- Własna biblioteka: polubione utwory, obserwowani artyści, playlisty, ostatnio odtwarzane — zapisywana lokalnie na urządzeniu użytkownika
- Odtwarzacz z kolejką, losowaniem i powtarzaniem
- **Radio na żywo** (RMF FM, Radio ZET, ESKA, Radio Plus) i **publiczne pełne utwory polskich artystów** z Openverse (licencje Creative Commons: polska muzyka, polski hip-hop, pop i rock) — grają w aplikacji od początku do końca, z kolejką
- **Pełne wersje utworów w aplikacji**: kliknięcie utworu gra jego oficjalną pełną wersję bezpośrednio w aplikacji (osadzony odtwarzacz), a kolejne utwory z listy włączają się same. Przycisk „30 s” gra podgląd z katalogu, a własne pliki MP3 dodane w Bibliotece grają w całości z urządzenia
- Układ dopasowany do iPhone'a oraz Androida

## Aktualizacje

Aplikacja sama sprawdza aktualizacje przy wejściu i przy powrocie do niej (porównuje wersję z plikiem `version.json` w tym repozytorium). W wersji webowej baner „Dostępna jest aktualizacja” ma przycisk „Odśwież”, który wczytuje nową wersję bez utraty biblioteki i playlist. W wersji APK baner prowadzi do pobrania nowego pliku APK z Releases.

Przy wydawaniu nowej wersji podnieś numer wersji w `app.js` (`APP_VERSION`), `version.json` oraz nazwę cache w `sw.js`.

## Uwagi

- Katalog pochodzi z publicznego iTunes Search API i zawiera wyłącznie oficjalnie wydane utwory. W aplikacji grają 30-sekundowe podglądy z katalogu, pełne wersje grają w osadzonym oficjalnym odtwarzaczu wewnątrz aplikacji, a własne pliki MP3 użytkownika grają w całości lokalnie.
- Wersja APK jest podpisana kluczem debug, więc Android może pokazać ostrzeżenie przy instalacji spoza Google Play.
