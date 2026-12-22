<img src="assets/icon.svg" width="64" height="64" alt="">

# Boguś

Klikana gra 3D na komputer. Boguś, weteran serwerowni z lat 60., rozwala wszystko na wyspie, zbiera karty dziurkowane i uruchamia Wielki Komputer.

Zagraj: https://bogus.axile.pl

Sterowanie: klik (cios), przytrzymanie i puszczenie (wielki cios), spacja (turbo kawa), 1–6 (ulepszenia), M (dźwięk).

## Uruchamianie

```
npm install
npm run dev      # http://127.0.0.1:3012 (dopisz ?test, żeby mieć w konsoli obiekt game)
npm run build    # wynik w dist/, do skopiowania na serwer plików statycznych
```

## Publikowanie

- `scripts/deploy-www.sh`: https://bogus.axile.pl, uruchamiany z komputera w sieci domowej. Wycina z `index.html` nakładkę do komentarzy (`/_agentation/overlay.js`), bo działa ona tylko w coopie.
- `scripts/publish.sh`: https://bogus.coop.axile.pl, uruchamiany w kontenerze coop (wersja robocza, za logowaniem).

Scalenie do `main` niczego samo nie publikuje. Powrót do starszej wersji: przełącz się na wcześniejszy commit i uruchom skrypt jeszcze raz.

## Budowa

Three.js rysuje obraz, a Rapier (WebAssembly) liczy fizykę. Muzyka i część efektów powstają w kodzie (`src/audio.js`).

- `src/game.js`: zasady, trafienia, etapy, ekonomia (`TYPES`, `UP`, `STAGES`)
- `src/bogus.js`: postać; `src/world.js`: wyspa, morze, komputer; `src/fx.js`, `src/post.js`: efekty
- `scripts/pack-models.mjs`, `scripts/build-sfx.sh`: skąd wzięły się pliki w `public/`
- `scripts/shot.mjs`: odtwarzanie scenariuszy w Chromium i zrzuty

## Źródła i licencje

Wszystko leży lokalnie przy grze. Postać Bogusia, bugi i komputer są zrobione w kodzie.

| Co | Autor | Licencja |
| --- | --- | --- |
| Modele: [Medieval Hexagon Pack](https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0), [City Builder Bits](https://github.com/KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0), [Space Base Bits](https://github.com/KayKit-Game-Assets/KayKit-Space-Base-Bits-1.0), [Furniture Bits](https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0), [Restaurant Bits](https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0) | Kay Lousberg (KayKit) | CC0 |
| Dźwięki: [Interface Sounds](https://opengameart.org/content/interface-sounds) | Kenney | CC0 |
| Dźwięki: [75 breaking/falling/hit](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx), [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx), [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) | rubberduck | CC0 |
| Dźwięki: [Impact](https://opengameart.org/content/impact), [Punch](https://opengameart.org/content/punch) | qubodup | CC0 |
| Dźwięk: [Muffled Distant Explosion](https://opengameart.org/content/muffled-distant-explosion) | NenadSimic | CC0 |
| Czcionki: Titan One, Baloo 2 | Rodrigo Fuenzalida; Ek Type | SIL OFL 1.1 |
| three.js; Rapier | autorzy projektów | MIT; Apache 2.0 |
