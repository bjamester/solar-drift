# Solar Drift

Statikusan hosztolható, böngészőben futó 3D Naprendszer-szimulátor. A bolygók helyben tárolt képi textúrákat kapnak, a Nap és a Hold textúrája procedurálisan készül; a megjelenítés Three.js-szel történik.

## Textúrák forrása

A bolygók 2K textúrái a [Solar System Scope](https://www.solarsystemscope.com/textures/) munkái, [Creative Commons Nevezd meg! 4.0](https://creativecommons.org/licenses/by/4.0/) licenc alatt. A letöltött képeket változtatás nélkül használjuk. A készítő leírása szerint a térképek NASA-adatokon alapulnak, de hiányos területeiken kiegészítéseket és módosított színeket tartalmazhatnak.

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

Indításkor statikus betöltőképernyő látható az első képkocka elkészültéig.

## Irányítás

- Kattints a jelenetbe, majd az egérrel fordulj. Ha a böngésző nem engedélyezi a kurzorzárolást, húzd az egeret a nézet fölött.
- `W` / `S`: előre / hátra; `A` / `D`: oldalazás.
- `Space` / `Ctrl`: emelkedés / süllyedés.
- `Shift`: erősebb hajtás; `X`: fékezés.
- `Esc`: egérkurzor visszaengedése; `P`: szimuláció szüneteltetése.
- `V` vagy a felső nézetváltó gomb: váltás a belső pilótafülke és a külső űrhajónézet között.
- A felső Hang gombbal az ugrás és a hajtómű hangja némítható. A hangok az első vezérlési művelet után indulnak el a böngésző szabályai szerint.
- `1` / `2` / `3` / `4` / `5`: idősebesség beállítása 0.1× / 1× / 10× / 100× / 1000× értékre.
- A súgó a `?` gombbal nyitható meg, az idősebesség pedig a panelen állítható.
- A célmezőben a Nap, a bolygók és a Hold választható ki a Naptól mért távolságuk szerinti listából; a képernyőn iránymutató és távolság jelenik meg. A `Jump` gomb 5–10 másodperces, a távolságtól függő animációval biztonságos közelségbe visz; `Shift` nyomva tartásával az ugrás háromszor gyorsabb. Az első 2 másodpercben a kamera a célra fordul.
- Az ugrás animációja alatt a szimulációs idő és a repülésvezérlés szünetel; a hang az utolsó 0,5 másodpercben fokozatosan elhalkul.

## Fizikai modell

A hajó mozgását a Nap, a bolygók és a Hold gravitációja, valamint a hajtómű tolóereje befolyásolja. A bolygók Nap körüli pályája egyszerűsített, kör alakú pályamodell; a megjelenített bolygóméretek a láthatóság érdekében nagyítottak, a valódi távolságok és a hajó sebessége viszont kilométerben, illetve km/s-ban szerepelnek.

A bolygók megvilágítása a jobb láthatóság érdekében stilizált: a napfény tompított, az éjszakai oldalt pedig környezeti fény világosítja.

Az űrhajó és a pilótafülke a csillagászati lépték miatt külön, kamerához rögzített 3D rétegen jelenik meg; nem méretarányosak, és az égitestek nem takarják el őket. A hajtóművek fénye a vezérlés irányát és a fékezést követi, szünetben és ugrás közben kikapcsol.

## Kódszerkezet

- `src/main.ts`: az alkalmazás összeállítása és a renderelési ciklus.
- `src/simulation/`: bolygóadatok, fizikai modell és szimulációs állapot.
- `src/scene/`: Three.js-jelenet, égitestek és textúrák betöltése.
- `src/scene/shipView.ts`: 3D űrhajó, pilótafülke és animált hajtóművek.
- `src/audio/`: az ugráshoz használt hangfájl és a böngészőben előállított hajtóműhang.
- `src/assets/planets/`: a bolygók helyi textúrafájljai.
- `src/controls/`: billentyűzetes és egérvezérlés.
- `src/ui/`: telemetria, idővezérlés és súgó.

A szimuláció nem kezel DOM-elemeket vagy Three.js-mesh-eket: az állapotot a jelenet jeleníti meg, a kezelőfelület pedig ezt az állapotot olvassa és a vezérlést továbbítja.
