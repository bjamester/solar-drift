# Megjelenítés és kezelőfelület

## Fő jelenet ([`scene/createScene.ts`](../src/scene/createScene.ts))

A `createSpaceScene(canvas)` egy `SpaceScene` objektumot ad vissza (`scene`, `camera`, `renderer`, `sun`, `sunGlow`, `sky`, `bodyMeshes`, `orbitLines`, `moonOrbit`).

| Elem | Beállítás |
| --- | --- |
| Renderer | `antialias`, `high-performance`, pixelarány legfeljebb 2, sRGB kimenet, ACES Filmic tónusleképezés (expozíció 1,05) |
| Háttér | `#050812` |
| Kamera | `PerspectiveCamera`, 68° látószög, Euler-sorrend `YXZ` (az egérforgatás miatt). A `renderSpaceScene` három mélységtartományban rajzol, távolról közelre: 0,001–12 000 egység, majd a mélységpuffer törlése után 1 km–1000 km, végül 1 m–1 km (a közelebbi tartományok 0,2%-kal átfednek a következővel, hogy a határon ne maradjon rés). Egy tartomány legfeljebb kb. 1000-szeres arányt fog át, így a mélységpontosság és a vágósíkok `Float32` pontossága is elegendő; a felszín közelében és az ISS mellett sem vágódik le vagy villog a geometria |
| Fények | halvány környezeti fény (`0x9aafd8`, 0,32) + pontfény a Nap helyén (intenzitás 5000, `decay 1,15`) – stilizált, a bolygók éjszakai oldalát is látni |
| Nap | `SphereGeometry(0,696)` (valós méret), `MeshBasicMaterial` (nem kap fényt), additív fényudvar-sprite (`sunGlow`) |
| Égbolt ([`scene/skyDome.ts`](../src/scene/skyDome.ts)) | Végtelen távoli égboltként minden képkockán a kamera helyére kerül (`updateSkyDome`), így mozgáskor nincs parallaxis, és a távoli bolygóknál sem vágja le a távoli vágósík; a csillagok 10 000–10 800, a fénylés 11 200 egység sugáron van. Az átlátszó objektumok közül elsőként rajzolódik (`renderOrder` −2/−1), mélységírás nélkül, ezért mélységet író átlátszó réteg nem takarhatja ki. **Csillagmező**: 5600 csillag, saját pontshaderrel: minden csillag látszó fényességet kap (−1,5 … 6,5 magnitúdó, a halványabbakból magnitúdónként kb. 2,8× több), ebből adódik a fényessége, a mérete, valamint a fényesebbek lágy fényudvara és négyágú diffrakciós fénytüskéi; a színe a színképosztályok (B, A, F, G, K, M) gyakorisága szerint kékesfehértől narancsig változik. **Tejút**: 110 000 halvány csillag a galaktikus sávban (az ekliptikához kb. 60°-ban dől), a középpont felé vastagabb és melegebb tónusú, csillagfelhőkbe csomósodik, és egy sötét porsáv (Nagy Hasadék) osztja ketté. Alatta halvány, zajjal tagolt shader-fénylés adja a fel nem bontott csillagfényt, ugyanazzal a porsávval. **Ködök**: egy rózsaszínes emissziós köd a sávban és egy kékes-ibolyás köd mellette. Additív keverés, a csillagméret képernyőpixelben (`uPixelRatio`) |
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

## Starship ([`scene/starship.ts`](../src/scene/starship.ts))

A hajó a **fő jelenetben**, az ISS-hez hasonlóan méterben modellezve, `1e-9` skálájú gyökér alatt van (1 egység = 10⁹ m). A modelltranszformációt a Three.js dupla pontossággal számolja, így a hajó a Naptól távol is pontos; a legközelebbi mélységtartomány (1 m – 1 km) fedi le.

- **Modell**: `src/assets/models/starship.glb` (Forest Katsch: „SpaceX BFR (WIP)”, CC BY 4.0), aszinkron `GLTFLoader` + `MeshoptDecoder`, 50 m hosszra méretezve. A `+Z` a hajó hátulja, az orr `-Z` felé, a kamera előre irányába néz.
- **Csontozás sütése** ([`scene/bakeSkinning.ts`](../src/scene/bakeSkinning.ts)): a GLB csontozott hálót tartalmaz; a Three.js a csontmátrixokat float32 világkoordinátákban adja a GPU-nak, ami az origótól távol pontatlan. Ezért betöltéskor, még az origó közelében, a `bakeSkinnedMeshes` a nyugalmi pózt statikus `Mesh`-be süti (pozíció, normál, tangens).
- **Nézetek**: az `updateStarshipPose(starship, camera, external)` külső nézetben a hajót a kamera (vezérlési) helyére és tájolására teszi, majd a kamerát a hajó keretében `CHASE_OFFSET_M` = (0, 30, 88) m-rel hátra és fölfelé tolja. A kamera tájolása nem változik, mert a vezérlés és a tolóerő iránya a kamera kvaterniójából származik. Belső nézetben a hajó rejtett.
- **Hajtóművek**: 3 tengerszinti (0,7 m sugarú körön) és 4 vákuum-Raptor (2,37 m-en, 45°-kal elforgatva); mindegyikhez csóva, fehéren izzó mag és additív fénysprite tartozik. Manőverező fúvókák az orron és a faron (±X, ±Y), valamint előre az orron a hátrafelé tolóerőhöz.
- **Vezérlés**: az `updateStarshipEngines(starship, localThrust, boost, now)` fúvókánként a tolóerő tolóirányra eső vetületéből (`/ 0,018`, 0–1 közé szorítva) célszintet számol, és ehhez fokozatosan közelít (felfelé 9/s, lefelé 5/s). Enyhe vibrálást ad hozzá; `boost` esetén ×1,3 fény és ×1,45 hossz.

### Hajtóműcsóva ([`scene/enginePlume.ts`](../src/scene/enginePlume.ts))

- Egy közös, nyitott egységhenger, amelyet a vertex shader fúvókasugárból kimeneti sugárba tágít (`expansion` kitevő) és `uLength * uStretch` hosszra nyújt.
- A fragment shader nézetirányfüggő sűrűséget, tengelyirányú halványodást, `uTime`-mal mozgó értékzaj-turbulenciát és mag → közép → vég színátmenetet használ. Additív keverés, `DoubleSide`, mélységírás nélkül, `frustumCulled = false`.
- A `PlumeDrive` (`createPlumeDrive`) a közös idő-uniformot tartja, így a csóvák egyetlen értékadással animálódnak.

## Pilótafülke ([`scene/cockpitView.ts`](../src/scene/cockpitView.ts))

Belső nézetben a két pilótafülke-keret **külön `Scene`-ben és kamerán** (50° látószög) jelenik meg: a fő jelenet után, `renderer.clearDepth()` után rajzolódik. A `resize(aspect)` a kamera képarányát és a keret szélességi skáláját (`aspect / (16/9)`) frissíti.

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
- A Starship modellje egyetlen sütött, statikus háló; a hajtóműcsóvák egy közös hengergeometriát és közös idő-uniformot használnak. A cockpit 1 mesh.
- A `getInput()` eredménye képkockánként újrahasznosul, megtartáshoz másolat kell. A `sample(..., target)` és `getTargetTelemetry(..., result)` opcionális kimeneti objektummal allokációmentesen használható; nélküle továbbra is önálló pillanatképet adnak.
- A HUD továbbra is minden képkockán mozog. A számformázó megosztott, a stílus- és szövegírások változásellenőrzöttek, a telemetria nem építi újra a távolság HTML-jét. A mozgásmérő transzformációval mozgatja a pontokat, nem `left/top` átírásával.
- A Nap lecserélt fallback textúrája felszabadul. A fizikai modell változatlan.

### Égitest-ismertetők ([`ui/bodyInfoData.ts`](../src/ui/bodyInfoData.ts))

`BODY_INFO: Record<string, BodyInfo>` – a kulcs a célpont `id`-ja. Egy bejegyzés: `description`, `diameter`, `mass`, `temperature`, `composition`, `atmosphere`, `sunDistance`, `orbit`, `additional`, valamint legalább egy `sources` (`label`, `url`). A [`tests/body-info.test.mjs`](../tests/body-info.test.mjs) ellenőrzi, hogy minden választható célpontnak teljes, forrásokkal ellátott bejegyzése van.
