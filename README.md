# Aplikacja muzyczna

Aplikacja muzyczna w stylu Spotify, działająca jako wersja webowa/PWA na iOS i Androidzie. Aktualna wersja: **1.4.0**.

## Jak uruchomić

Po włączeniu GitHub Pages (Settings → Pages → Source: `main`, folder `/ (root)`) aplikacja działa pod adresem:

https://komputerowy.github.io/aplikacja-muzyczna/

Każdy może otworzyć ten link na iPhonie i Androidzie oraz dodać aplikację na ekran główny (Safari: Udostępnij → Do ekranu początkowego; Chrome: menu → Zainstaluj aplikację).

Lokalnie wystarczy dowolny serwer statyczny, np. `python3 -m http.server` w katalogu repozytorium.

## Funkcje

- Strona główna z popularnymi artystami i utworami
- Wyszukiwarka utworów i artystów
- Strony artystów z dyskografią (utwory i wydania)
- Własna biblioteka: polubione utwory, obserwowani artyści, playlisty, ostatnio odtwarzane — zapisywana lokalnie na urządzeniu użytkownika
- Odtwarzacz z kolejką, losowaniem i powtarzaniem (30-sekundowe podglądy utworów)
- Układ dopasowany do iPhone'a oraz Androida

## Aktualizacje

Aplikacja sama sprawdza aktualizacje przy wejściu i przy powrocie do niej (porównuje wersję z plikiem `version.json`). Jeśli dostępna jest nowsza wersja, pokazuje baner „Dostępna jest aktualizacja” z przyciskiem „Odśwież” — jedno kliknięcie wczytuje nową wersję bez utraty biblioteki i playlist. Nie trzeba pobierać ani instalować żadnych plików.

Przy wydawaniu nowej wersji podnieś numer wersji w `app.js` (`APP_VERSION`), `version.json` oraz nazwę cache w `sw.js`.

## Uwagi

- Katalog pochodzi z publicznego iTunes Search API i zawiera wyłącznie oficjalnie wydane utwory; odtwarzane są 30-sekundowe podglądy.
- To wersja webowa/PWA, a nie plik IPA/APK.
