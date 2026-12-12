# Architektúra

## Technológiai verem

- **TypeScript** (`~5.7`, a `tsc -b` típusellenőrzés a build része) és **Vite 6** (fejlesztői szerver, statikus build).
- **Three.js 0.175** a megjelenítéshez; nincs UI-keretrendszer, a kezelőfelület sima DOM.
- **Web Audio API** a hajtóműhanghoz, `HTMLAudioElement` az ugrás hangjához.
- Nincs backend: a build eredménye (`dist/`) bármilyen statikus tárhelyre feltölthető.

## Rétegek és felelősségek

```text
┌──────────────────────────── src/main.ts ────────────────────────────┐
│ összeköti a rétegeket, birtokolja az átmeneti állapotokat           │
│ (ugrás, Center, Track), futtatja a requestAnimationFrame ciklust    │
└──────┬───────────────┬───────────────┬───────────────┬──────────────┘
       │               │               │               │
 simulation/        scene/          controls/          ui/        audio/
 (állapot, fizika)  (Three.js)      (bemenet)       (DOM)       (hang)
```

| Réteg | Mappa | Felelősség | Függ tőle |
| --- | --- | --- | --- |
| Szimuláció | [`src/simulation/`](../src/simulation) | Égitestek adatai, pozíciók, gravitáció, ütközés, ugrás-célpont, telemetria, mozgásmérő | csak `three` (vektor-matematika) |
| Jelenet | [`src/scene/`](../src/scene) | Three.js jelenet, égitest-meshek, pályák, csillagmező, Starship, pilótafülke-réteg, textúrák | `simulation` |
| Vezérlés | [`src/controls/`](../src/controls) | Billentyű- és egérbemenet, kameraforgatás, sebességigazítás | `simulation` (csak típus) |
| Felület | [`src/ui/`](../src/ui) | DOM-frissítés, billentyűparancsok, célválasztó, ismertetők | `simulation`, `scene` (típus) |
| Hang | [`src/audio/`](../src/audio) | Hajtómű- és ugráshang | – |
| Összeállítás | [`src/main.ts`](../src/main.ts) | Életciklus, állapotgépek, a rétegek összekötése | mind |

### Alapszabály

A **szimuláció nem kezel DOM-elemeket és Three.js-meshek-et**. Az állapotot (`SimulationState`) a jelenet jeleníti meg, a felület pedig csak olvassa, és a felhasználói szándékot **callbackeken** keresztül adja át a `main.ts`-nek. Ezért a fizika és a navigációs segédfüggvények Node-ban, böngésző nélkül tesztelhetők.

> Kivétel: a `scene/createScene.ts` a `simulation/physics.ts`-ből importálja a `getMoonOrbitOffset` függvényt, hogy a Hold pályavonalát ugyanazzal a képlettel rajzolja, mint amivel a fizika számol.

### Kommunikációs minták

- **Felület → alkalmazás**: a `createDashboard(callbacks)` egy `DashboardCallbacks` objektumot kap (`onJump`, `onTrack`, `onCenter`, `onTargetChange`, `onTimeScaleChange`, `onPauseToggle`, `onSoundToggle`, `onViewToggle`, `onOrbitToggle`). A `main.ts` ezekben módosítja az állapotot.
- **Alkalmazás → felület**: a `Dashboard` objektum `set*` és `update*` metódusai (pl. `setPaused`, `setJumping`, `updateTelemetry`). A DOM-írás csak változás esetén történik (`setText`, gyorsítótárazott `translate` stb.).
- **Vezérlés → alkalmazás**: a `createFlightControls` `getInput()` metódusát a ciklus minden képkockán lekérdezi (polling); a mutatózár és az első tolóerő-billentyű eseményeit callback jelzi.
- **Megosztott, módosítható állapot**: a `simulation` objektum (`SimulationState`) és a kamera. Az átmeneti állapotok (`jumpTransition`, `centerTransition`, `trackTransition`) a `main.ts` modulszintű változói.

## Modulok részletesen

### `src/main.ts`
- Létrehozza a szimulációt, a hangot, a jelenetet, a Starshipet, a pilótafülke-réteget, a vezérlést és a műszerfalat.
- Kezdő helyzet: a hajó a Föld közelében van, a kamera a Föld felé néz.
- Az `animate(now)` függvény a teljes képkockalogika (lásd [runtime.md](./runtime.md)).
- Indítás: az első képkocka kirajzolása után eltávolítja a `#startup-screen` elemet, feloldja az `inert` állapotot a `#space` elemen, és leveszi az indítás alatti billentyűtiltást.
- Leállás: `beforeunload`-nál felszabadítja a vezérlést, a hangot és a renderert.

### `src/simulation/`
| Fájl | Tartalom |
| --- | --- |
| `constants.ts` | `KM_PER_UNIT`, `AU_KM`, `SUN_MU`, `TIME_STEPS`, ugrás- és Track-időtartamok |
| `bodies.ts` | `CelestialBody` típus, `PLANETS`, `MOON`, `ALL_BODIES`, rendezett `TARGET_OBJECTS` |
| `physics.ts` | `createSimulation`, `advanceSimulation`, telemetria, célpont-lekérdezések, ugrás-célpont és -időtartam, gravitáció, ütközés |
| `motionMeter.ts` | A hajó gyorsulásának és szögsebességének becslése a kamera keretében |

### `src/scene/`
| Fájl | Tartalom |
| --- | --- |
| `createScene.ts` | `createSpaceScene`, `syncBodyMeshes`, `syncMoonOrbit`, `setHighlightedOrbit`, `resizeSpaceScene`; aszteroidaöv, pályák |
| `skyDome.ts` | A kamerát követő égbolt: csillagmező, csillagokból álló Tejút, galaktikus fénylés és ködök (`createSkyDome`, `updateSkyDome`) |
| `starship.ts` | A Starship modellje a fő jelenetben (méterben, `1e-9` skálán), hajtómű- és manőverező fúvókák, külső nézetes követőkamera |
| `enginePlume.ts` | Hajtóműcsóva-shader (`createPlume`, `createPlumeDrive`) |
| `bakeSkinning.ts` | Csontozott háló sütése statikus hálóvá a float32 csontmátrixok pontatlansága ellen |
| `cockpitView.ts` | Külön jelenet és kamera a belső nézet pilótafülke-keretének |
| `textures.ts` | Helyi képtextúrák betöltése, procedurális textúrák és a Nap-fényudvar |

### `src/controls/`
| Fájl | Tartalom |
| --- | --- |
| `flightControls.ts` | Mutatózár, húzásos fordulás, billentyűk → `FlightInput` |
| `cameraTurn.ts` | `smootherStep` easing és `turnCameraTowards` (Center) |
| `velocityTrack.ts` | `advanceVelocityTrack` (Track) |

### `src/ui/`
| Fájl | Tartalom |
| --- | --- |
| `dashboard.ts` | A teljes DOM-kezelés: telemetria, idővezérlés, célválasztó (ARIA combobox), súgó, ismertető, irányjelző, címkék, ugrás-átfedés, billentyűparancsok |
| `bodyInfoData.ts` | `BODY_INFO`: az égitestek magyar ismertetői és forrásai |

### `src/audio/`
`sounds.ts` – `createSounds()`: lustán létrehozott `AudioContext`, procedurális hajtómű (fűrészfog-oszcillátor + szűrt zaj), az ugrás `hyper-jump.mp3` hangja `GainNode`-on keresztül, elhalkítással az utolsó 0,5 s-ban.

## Fontos tervezési döntések

1. **Két léptékű koordináta-rendszer.** A fizika km-ben számol (dupla pontosságú `number`), a jelenet millió km-es egységekben, hogy a `Float32` GPU-pontosság kezelhető maradjon; a kamera három mélységtartományban rajzol (`near/far` 0,001 / 12 000, 1e-6 / 0,001, 1e-9 / 1e-6). Átváltás: `KM_PER_UNIT`.
2. **Kör alakú, analitikus pályák.** A bolygók pozícióját az idő zárt képlete adja (nem integrált), így a pozíció bármely időpontban számolható (pályavonal, Track-sebesség), és az időlépték változtatása nem halmoz hibát.
3. **A hajó méretarányos, a pilótafülke külön réteg.** A Starship a fő jelenetben, valós méretben (50 m) jelenik meg, így az ISS-sel összevethető, és az égitestek eltakarhatják; külső nézetben a kamera a hajó mögé és fölé kerül. A belső nézet pilótafülke-kerete saját `Scene` + `PerspectiveCamera`, a fő jelenet után, `clearDepth` hívással rajzolva.
4. **Ugrás = animáció, nem fizika.** Ugrás közben a szimuláció szünetel, a hajó pozícióját `lerp` + `smootherStep` adja, a végén a célhoz tartozó pozíció és keringési sebesség íródik az állapotba.
5. **Textúrák progresszív betöltése.** Minden égitest először egy procedurális `CanvasTexture`-t kap, amelyet a helyi képtextúra betöltődése után a jelenet lecserél (a Nap és a Hold is így működik).
6. **Allokációkerülés a ciklusban.** A `main.ts`-ben és a dashboardban újrahasznosított „scratch" vektorok / kvaterniók csökkentik a GC-terhelést.
7. **Hozzáférhetőség.** Az `#space` indításig `inert`; a panelek, a célválasztó és az ismertető ARIA-attribútumokat és `inert`-et használ; a billentyűparancsok figyelmen kívül hagyják a szövegbeviteli mezőket.
