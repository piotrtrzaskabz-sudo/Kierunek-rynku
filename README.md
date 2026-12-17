# Kierunek rynku

Pulpit tradera dla futures Bitget (BTC, ETH, SOL, HYPE, LINK, SUI, NEAR, AAVE, ZEC, złoto, srebro, ropa) (USDT-M): kierunek z interwałów 1h/2h/4h, setupy od stref, plan pozycji, test historii z 12 miesięcy i dziennik automatu.

Ten sam plik `index.html` działa w dwóch miejscach:

- **Komputer** – jako aplikacja zainstalowana z Claude desktop (pobiera dane przez `curl`, dziennik w folderze „Kierunek rynku”).
- **iPhone** – jako aplikacja z ekranu głównego (PWA z GitHub Pages, dane prosto z Bitget, dziennik w pamięci telefonu).

## Instalacja na iPhonie

1. Otwórz adres strony z GitHub Pages w **Safari**.
2. Stuknij **Udostępnij** → **Do ekranu początkowego** → **Dodaj**.
3. Uruchamiaj aplikację z ikony „Kierunek”. Powiadomienia włączysz przyciskiem w aplikacji (iOS 16.4 lub nowszy).

## Aktualizacje

Każdy push na gałąź `main` publikuje nową wersję (workflow `.github/workflows/pages.yml` wpisuje numer wersji do `index.html` i `sw.js`).
Aplikacja na telefonie sprawdza wersję przy każdym otwarciu i co 30 minut, a gdy znajdzie nową, sama się przeładowuje. Dziennik, zasady i wyniki testu zostają.
Numer wersji widać na dole strony, w sekcji „Jak to jest liczone”.

To narzędzie analityczne. Nie składa zleceń i nie jest poradą inwestycyjną.

## Badacz AI (Claude i ChatGPT)

Codziennie o 03:17 UTC `.github/workflows/badacz.yml` uruchamia `scripts/badacz.mjs`:

1. Claude (`claude-opus-5-5`) i ChatGPT (domyślnie `gpt-5`, zmienna repozytorium `OPENAI_MODEL`) proponują po 6 strategii w języku reguł (JSON z warunkami na wskaźnikach).
2. Serwer liczy je na prawdziwych danych Bitget: walidacja z okresem kontrolnym, ostatnie 30 dni, 1000 losowych wykresów (p ≤ 0,01) i 6 wariantów ustawień (co najmniej 5 na plusie).
3. Strategie, które przejdą, trafiają do `strategies.json`, a wszystkie próby do `badacz-log.json`. Tester co 6 godzin sprawdza je ponownie, a w aplikacji przechodzą jeszcze sito Stratega i 14 dni na papierze.

AI nie składa zleceń i nie zmienia zasad. Klucze dodaje się tylko jako sekrety repozytorium (Settings → Secrets and variables → Actions): `ANTHROPIC_API_KEY` i `OPENAI_API_KEY`. Bez nich badacz po prostu się pomija.

## Testy

`sh tests/run.sh` uruchamia testy silnika (bez sieci). Te same testy uruchamiają się przed każdą publikacją, więc zepsuty kod nie trafi na telefon.
