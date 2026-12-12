# Megjelenítés és kezelőfelület

## Fő jelenet ([`scene/createScene.ts`](../src/scene/createScene.ts))

A `createSpaceScene(canvas)` egy `SpaceScene` objektumot ad vissza (`scene`, `camera`, `renderer`, `sun`, `sunGlow`, `stars`, `bodyMeshes`, `orbitLines`, `moonOrbit`).

| Elem | Beállítás |
| --- | --- |
| Renderer | `antialias`, `high-performance`, pixelarány legfeljebb 2, sRGB kimenet, ACES Filmic tónusleképezés (expozíció 1,05) |
| Háttér | `#050812` |
| Kamera | `PerspectiveCamera`, 68° látószög, Euler-sorrend `YXZ` (az egérforgatás miatt). A `renderSpaceScene` három mélységtartományban rajzol, távolról közelre: 0,001–12 000 egység, majd a mélységpuffer törlése után 1 km–1000 km, végül 1 m–1 km (a közelebbi tartományok 0,2%-kal átfednek a következővel, hogy a határon ne maradjon rés). Egy tartomány legfeljebb kb. 1000-szeres arányt fog át, így a mélységpontosság és a vágósíkok `Float32` pontossága is elegendő; a felszín közelében és az ISS mellett sem vágódik le vagy villog a geometria |
| Fények | halvány környezeti fény (`0x9aafd8`, 0,32) + pontfény a Nap helyén (intenzitás 5000, `decay 1,15`) – stilizált, a bolygók éjszakai oldalát is látni |
| Nap | `SphereGeometry(0,696)` (valós méret), `MeshBasicMaterial` (nem kap fényt), additív fényudvar-sprite (`sunGlow`) |
| Csillagmező | 5600 pont véletlen gömbi eloszlásban, 1500–8000 egység sugárral, enyhe színezéssel; `sizeAttenuation: false` |
| Aszteroidaöv | 2600 pont 2,05–3,3 AU között, függőlegesen ±0,425 egység szórással |
| Pályavonalak | bolygónként egy 361 pontos `LineLoop`, alapból halvány (0,18 átlátszóság) |
| Égitest-meshek | lásd lent |

### Égitest-mesh (`createBodyMesh`)

- Sugár: `getVisualRadiusKm(body) / KM_PER_UNIT`, azaz `max(radiusKm · visualScale, minimum)`; alapértelmezett `visualScale = 3`, a gázóriásoknál 1,25; a minimum 8500 km (holdaknál 4500 km), hogy a kis testek is láthatók maradjanak.
- A gömbök 128×96 szegmensből állnak, hogy alacsony repülésnél a sík lapok az ütközési ráhagyáson belül maradjanak.
- `MeshStandardMaterial`, a textúra szorzószíne égitestenként felülírható (`bodyColorOverrides`: Hold, Merkúr, Vénusz sötétítése).
- **Gyűrű** (Szaturnusz, Uránusz): `RingGeometry`, `DoubleSide`, átlátszó, eltérő dőléssel.
- **Légkör** (Vénusz, Föld): kissé nagyobb, `BackSide` gömb, nagyon halvány színnel.
- **Felhők** (Föld): 2,5%-kal nagyobb gömb, `earth_clouds.jpg` textúrával.

### Űrállomás (`scene/station.ts`)

- Az ISS (`kind: 'station'`) nem gömb, hanem egy `Group` horgony (`createStation`), amely a szimulációs pozíciót követi; a `bodyObjects` térkép a gömböket és ezt a horgonyt is tartalmazza (címkék, szinkron).
- A modell (`src/assets/models/iss.glb`, NASA-modell meshopt-tömörítéssel és WebP-textúrákkal, kb. 4,8 MB) lustán töltődik: 5000 km-en belül, vagy ugrás indításakor (`preloadStationModel`). A `GLTFLoader` és a meshopt-dekóder dinamikus importtal külön darabba kerül.
- Valós méretű (méter → egység: 1e-9), ezért csak 400 km-en belül látható; a tájolás: rácsszerkezet a pálya normálisa mentén, modulsor a haladási irányban, felső oldal a Föld felől kifelé.

### Szinkron minden képkockán

- `syncBodyMeshes(space, bodyPositions)` – a szimulációs pozíciók (km) átszámítva jelenet-egységre.
- `syncMoonOrbit(...)` – csak akkor számol, ha a Hold pályája látható: a Föld körüli 361 pontot a `getMoonOrbitOffset` alapján újraszámolja a következő egy holdperiódusra.
- `setHighlightedOrbit(space, targetId)` – a kiválasztott bolygó pályája türkiz (`#6ae3d1`) és teljesen átlátszatlan; a Hold esetében a `moonOrbit` vonal jelenik meg.
- `resizeSpaceScene(space)` – ablakméret-változáskor a képarány, a vetítési mátrix, a pixelarány és a méret frissítése.

## Textúrák ([`scene/textures.ts`](../src/scene/textures.ts))

- A képek a `src/assets/planets/` mappában vannak; az URL-ek `new URL('…', import.meta.url).href` formában készülnek, hogy a Vite a buildben kezelje és fingerprintelje őket.
- `createPlanetTexture(type, baseColor, anisotropy)`: 512×256-os, determinisztikus (a név alapján magolt) **procedurális** textúra szinuszalapú zajjal; égitest-típusonként eltérő mintázat (sávok, viharok, kráterek, kontinensek, napfoltok). Azonnali tartalékként szolgál.
- `loadPlanetTexture` / `loadCloudTexture`: `TextureLoader`; betöltés után sRGB színtér és anizotrópia beállítása, majd az `onLoad` callback cseréli ki az anyag textúráját. Hiba esetén konzolhiba, a procedurális textúra marad.
- `createSunGlowTexture`: radiális színátmenet a Nap körüli fényudvarhoz.

## Hajóréteg ([`scene/shipView.ts`](../src/scene/shipView.ts))

A hajó és a pilótafülke **külön `Scene`-ben és kamerán** van (50° látószög), mert a csillagászati lépték miatt nem lehetne méretarányosan a fő jelenetben tartani.

- Renderelés: a fő jelenet után, `renderer.clearDepth()` után, `autoClear = false` mellett – így a hajót az égitestek nem takarják el.
- **Külső nézet**: a hajó modellje látszik, a kamera (0, 4,2, 10,5) pontból néz rá. **Belső nézet**: a kamera az origóban van, csak a pilótafülke-keretek látszanak. A váltás a `render(renderer, external)` paramétere.
- A modell primitívekből épül (fuselage, kabin, szárnyak, hajtóművek, szárnyfelek); anyagok: `hull`, `dark`, `trim`, `glass`.
- **Hajtóműlángok**: 10 fúvóka, mindegyik egy `Thruster { direction, flames }`. Az `update(localThrust, boost, now)` akkor kapcsolja be a lángot, ha a hajó keretében vett tolóerő vetülete a fúvóka tolóirányára `> 0,001`; a láng enyhén villog (`sin`), `boost` esetén 1,5× hosszú.
- `resize(aspect)`: a kamera képarányát és a pilótafülke szélességi skáláját (`aspect / (16/9)`) frissíti.

## Kezelőfelület

### DOM-váz ([`index.html`](../index.html))

A teljes felület statikus HTML, amit a `dashboard.ts` `id` alapján keres meg (`querySelector(...)!`). **A HTML-ben szereplő azonosítók a `dashboard.ts` szerződésének részei**: átnevezésük vagy törlésük futásidejű hibát okoz az indításkor.

Főbb területek: állapotsáv és gombok (hang, nézet, súgó), `#viewfinder`, `#body-labels`, `#jump-overlay`, `#target-guide`, `#scene-hint`, mozgásmérő, `#body-info-panel` + `#info-toggle`, `#telemetry-panel` (cél, sebesség, legközelebbi égitest, tolóerő, idő), `#time-panel`, `#help-panel`. A stílusok a [`style.css`](../src/style.css) fájlban vannak.

### Műszerfal ([`ui/dashboard.ts`](../src/ui/dashboard.ts))

A `createDashboard(callbacks)` egyszer köti be az eseménykezelőket, és egy `Dashboard` API-t ad vissza.

| Terület | Működés |
| --- | --- |
| Telemetria | `updateTelemetry` – sebesség (km/s) és sebességsáv (80 km/s = 100%), legközelebbi égitest, távolság, tolóerő-állapot, távolság a Naptól, eltelt idő és „NAP nnn" kijelző. Ugrás közben a sebesség „—" |
| Idővezérlés | Csúszka és `1`–`5` gombok → `onTimeScaleChange`; szünet gomb → `onPauseToggle` |
| Célválasztó | ARIA `combobox` + `listbox`; nyilak, `Home`, `End`, `Enter`, `Esc` és betűs előreugrás; a lista pozícióját a nyitás és az ablakmérettel összhangban számolja (alulra vagy felülre nyílik) |
| Célműveletek | Jump (`J`), Track (`T`), Center (`C`), törlés; kijelölt cél nélkül és ugrás alatt letiltva |
| Irányjelző | `updateTargetGuide` – a célirányt a kamera keretébe forgatja, perspektívával képernyőpontra vetíti; ha a pont a `#viewfinder` (22 px margó) belül van, ott jelenik meg, egyébként a kerethez szorított nyílként; a címke a szélek közelében átfordul |
| Égitest-címkék | `updateBodyLabels` – minden célpontot kivetít a képernyőre; a láthatók közül a kamerához legközelebbi `MAX_VISIBLE_LABELS = 10` kap címkét; a szélhez közel balra igazítva |
| Mozgásmérő | `updateMotionMeter` – a türkiz pont a gyorsulást (x/z komponens), a borostyán a fordulási sebességet jelzi; a szám a teljes gyorsulás m/s²-ben |
| Ismertető | `BODY_INFO[targetId]` adataiból épül (`dt`/`dd` lista, külső linkek `rel="noopener noreferrer"`); `I` vagy gomb nyitja/zárja |
| Ugrás-átfedés | `setJumping`, `updateJumpProgress` – a cél neve, folyamatjelző és időtartam; közben a célválasztás, a szünet és az idővezérlés le van tiltva |
| Panelek | Összecsukhatók (`inert` + `aria-expanded`, a fókusz a megfelelő gombra kerül); súgó (`?`); hang- és nézetváltó gombok |
| Állapotkijelző | `UGRÁS AKTÍV` / `SZÜNETELTETVE` / `KORMÁNYZÁS AKTÍV` / `FELFEDEZŐ MÓD` |

**Teljesítményszabályok**: a DOM-ot csak változáskor írjuk (`setText`, gyorsítótárazott `translate` és `label-left`), a viewfinder méretét `ResizeObserver` tárolja, a vetítéshez újrahasznosított vektorok szolgálnak, a telemetria pedig 0,1 másodpercenként frissül.

**Formázás**: számok `hu-HU` lokalizációval (`Intl.NumberFormat`, kompakt jelölés a gyorsulásnál), a felület szövegei magyarul vannak.

### Minőségmegőrző teljesítmény-optimalizálások

- A textúrák felbontása, anizotrópiája, a DPR-korlát, az MSAA, a PBR-anyagok és az égitestgeometriák változatlanok. A Föld felszíne, felhőrétege és légköre nem egyszerűsödik.
- A procedurális fallback továbbra is ugyanazt az 512×256-os képet állítja elő; a színobjektumok újrahasznosulnak, a csak az általános ágban szükséges zaj csak ott számolódik.
- A statikus hajótest anyagonként összevont geometriákat használ (13 helyett 4 mesh), a cockpit 2 helyett 1 mesh. A transzformációk, normálok és UV-k a geometriába vannak sütve; a mozgó hajtóműlángok külön maradnak, közös anyagokkal.
- A `getInput()` eredménye képkockánként újrahasznosul, megtartáshoz másolat kell. A `sample(..., target)` és `getTargetTelemetry(..., result)` opcionális kimeneti objektummal allokációmentesen használható; nélküle továbbra is önálló pillanatképet adnak.
- A HUD továbbra is minden képkockán mozog. A számformázó megosztott, a stílus- és szövegírások változásellenőrzöttek, a telemetria nem építi újra a távolság HTML-jét. A mozgásmérő transzformációval mozgatja a pontokat, nem `left/top` átírásával.
- A Nap lecserélt fallback textúrája felszabadul. A kétlépcsős világ/hajó renderelés és a fizikai modell változatlan.

### Égitest-ismertetők ([`ui/bodyInfoData.ts`](../src/ui/bodyInfoData.ts))

`BODY_INFO: Record<string, BodyInfo>` – a kulcs a célpont `id`-ja. Egy bejegyzés: `description`, `diameter`, `mass`, `temperature`, `composition`, `atmosphere`, `sunDistance`, `orbit`, `additional`, valamint legalább egy `sources` (`label`, `url`). A [`tests/body-info.test.mjs`](../tests/body-info.test.mjs) ellenőrzi, hogy minden választható célpontnak teljes, forrásokkal ellátott bejegyzése van.
