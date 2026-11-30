# Solar Drift

Statikusan hosztolható, böngészőben futó 3D Naprendszer-szimulátor. A bolygók, a Nap és a Hold procedurális, helyben generált textúrákat kapnak; a megjelenítés Three.js-szel készül.

## Indítás

```sh
npm install
npm run dev
```

Éles, statikus build készítése:

```sh
npm run build
```

A feltölthető fájlok a `dist/` mappába kerülnek.

## Irányítás

- Kattints a jelenetbe, majd az egérrel fordulj. Ha a böngésző nem engedélyezi a kurzorzárolást, húzd az egeret a nézet fölött.
- `W` / `S`: előre / hátra; `A` / `D`: oldalazás.
- `Space` / `Ctrl`: emelkedés / süllyedés.
- `Shift`: erősebb hajtás; `X`: fékezés.
- `Esc`: egérkurzor visszaengedése; `P`: szimuláció szüneteltetése.
- A súgó a `?` gombbal nyitható meg, az idősebesség pedig a panelen állítható.
- A célmezőben a Nap, a bolygók és a Hold választható ki a Naptól mért távolságuk szerinti listából; a képernyőn iránymutató és távolság jelenik meg. A `Jump` gomb 5–10 másodperces, a távolságtól függő animációval biztonságos közelségbe visz; az első 2 másodpercben a kamera a célra fordul.
- Az ugrás animációja alatt a szimulációs idő és a repülésvezérlés szünetel.

## Fizikai modell

A hajó mozgását a Nap, a bolygók és a Hold gravitációja, valamint a hajtómű tolóereje befolyásolja. A bolygók Nap körüli pályája egyszerűsített, kör alakú pályamodell; a megjelenített bolygóméretek a láthatóság érdekében nagyítottak, a valódi távolságok és a hajó sebessége viszont kilométerben, illetve km/s-ban szerepelnek.

## Kódszerkezet

- `src/main.ts`: az alkalmazás összeállítása és a renderelési ciklus.
- `src/simulation/`: bolygóadatok, fizikai modell és szimulációs állapot.
- `src/scene/`: Three.js-jelenet, égitestek és procedurális textúrák.
- `src/controls/`: billentyűzetes és egérvezérlés.
- `src/ui/`: telemetria, idővezérlés és súgó.

A szimuláció nem kezel DOM-elemeket vagy Three.js-mesh-eket: az állapotot a jelenet jeleníti meg, a kezelőfelület pedig ezt az állapotot olvassa és a vezérlést továbbítja.
