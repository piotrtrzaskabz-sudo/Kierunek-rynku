# Kierunek rynku

Pulpit tradera dla futures Bitget (BTC, ETH, SOL, HYPE, LINK, XRP, złoto, srebro, ropa, Nvidia) (USDT-M): kierunek z interwałów 1h/2h/4h, setupy od stref, plan pozycji, test historii z 12 miesięcy i dziennik automatu.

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
