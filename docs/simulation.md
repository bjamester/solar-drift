# Szimuláció és fizikai modell

A kód a [`src/simulation/`](../src/simulation) mappában található, és nem függ DOM-tól vagy Three.js-meshektől (csak a `THREE.Vector3` / `Quaternion` típusokat használja).

## Koordináták és mértékegységek

| Mennyiség | Egység | Megjegyzés |
| --- | --- | --- |
| Pozíció | km | Nap-középpontú, ekliptikai; a bolygópályák az `xz` síkban vannak, `y` a „felfelé" |
| Sebesség | km/s | |
| Gyorsulás | km/s² | A felület m/s²-ben jeleníti meg (×1000) |
| Idő | s (szimulációs) | `elapsedSeconds` |
| Jelenet | 1 egység = `KM_PER_UNIT` = 10⁶ km | Átváltás a `scene` rétegben és a `main.ts`-ben |

Állandók ([`constants.ts`](../src/simulation/constants.ts)):

| Név | Érték | Jelentés |
| --- | --- | --- |
| `AU_KM` | 149 597 870,7 | csillagászati egység km-ben |
| `SUN_MU` | 1,32712440018·10¹¹ | a Nap gravitációs paramétere (km³/s²) |
| `TIME_STEPS` | 1, 10, 100, 1000, 5000 | az idősebesség lépcsői |
| `MIN_/MAX_JUMP_DURATION_MS` | 5000 / 10 000 | ugrás időtartamának határai |
| `JUMP_TURN_DURATION_MS`, `TRACK_DURATION_MS` | 2000 | a fordulás és a sebességigazítás ideje |

## Égitestek ([`bodies.ts`](../src/simulation/bodies.ts))

A `CelestialBody` leírja az égitestet: `id`, `name`, `radiusKm`, `mu`, `orbitAU`, `periodDays`, `phase` (kezdő szög, rad), megjelenési adatok (`color`, `texture`, `kind`, `visualScale`, `ring`, `atmosphere`).

- `PLANETS`: Merkúr … Neptunusz. `SATELLITES`: az ISS, a Föld Holdja és a Jupiter négy Galilei-holdja; mindegyik megadja a szülőjét (`parentId`) és a keringési sugarát (`orbitRadiusKm`). Az ISS (`kind: 'station'`) pályája 51,64°-kal dőlt (`orbitInclinationRad`), sugara a felnagyított Föld felszíne + 3 × 420 km, keringési ideje a Föld `mu` értékéből adódik (kb. 8 óra), hogy a mellé ugró hajó vele együtt keringjen.
- `ALL_BODIES = [...PLANETS, ...SATELLITES]`.
- `TARGET_OBJECTS`: a Nap + `ALL_BODIES`, a Naptól mért névleges távolság szerint rendezve; ez adja a célválasztó sorrendjét és a feliratokat is.

## Állapot ([`physics.ts`](../src/simulation/physics.ts))

```ts
type SimulationState = {
  shipPosition: THREE.Vector3;               // km
  shipVelocity: THREE.Vector3;               // km/s
  bodyPositions: Map<string, THREE.Vector3>; // égitestek (km), kulcs: body.id
  elapsedSeconds: number;                    // szimulációs idő
  timeScaleIndex: number;                    // index a TIME_STEPS tömbbe
  paused: boolean;
  thrusting: boolean;
};
```

A `createSimulation()` a Földtől `INITIAL_EARTH_DISTANCE_KM` (80 000 km) távolságra, az `(0, 1, 1)` irányban helyezi a hajót, és **kör alakú Föld körüli pályára** állítja: a sebessége a Föld keringési sebessége plusz egy, a Földtől mutató iránnyal merőleges (`getOrbitTangent`) `√(mu_Föld / távolság)` ≈ 2,23 km/s nagyságú komponens. A pálya síkja az ekliptikához képest dőlt. A Hold zavaró hatása miatt a távolság néhány százalékot ingadozik. A `bodyPositions` az `elapsedSeconds = 0` pillanathoz tartozó pozíciókkal töltődik fel.

## Égitestek mozgása

A bolygók **kör alakú, ekliptikai síkú, analitikus pályán** mozognak (nem numerikusan integráltak):

```text
szög     = phase + 2π / (periodDays · 86 400) · t
pozíció  = (cos(szög) · orbitAU · AU_KM, 0, sin(szög) · orbitAU · AU_KM)
sebesség = (−sin(szög), 0, cos(szög)) · szögsebesség · sugár
```

A **Hold** a Föld pozíciójához adott eltolással keringő test (`getMoonOrbitOffset`): 384 400 km sugarú kör az `xz` síkban, kiegészítve egy `sin(0,44 · szög) · 18 000 km` függőleges kilengéssel. A négy Galilei-hold egyszerűsített, kör alakú pályán kering a Jupiter körül; mindegyik a `getSatelliteOrbitOffset` által számolt relatív pozíciót használja. A műhold sebessége (`getOrbitalVelocity`) a szülőbolygó sebessége és a saját pályasebessége.

Mivel a pozíció az időből zárt alakban számolható, az `updateCelestialPositions(state, t)` bármely időpontra meghívható (pl. részlépésekben, ugrás indításakor).

## Egy szimulációs lépés (`advanceSimulation`)

1. Szünetben a `thrusting` hamis lesz, és a függvény visszatér.
2. `simulationDelta = deltaSeconds × TIME_STEPS[timeScaleIndex]`.
3. A lépést részlépésekre osztja: `steps = max(1, ceil(simulationDelta / 120))`, azaz egy részlépés legfeljebb 120 szimulációs másodperc. Ez nagy időskálán is stabilan tartja az integrálást.
4. Minden részlépésben:
   1. az égitestek pozíciója az adott részlépés idejére frissül;
   2. gyorsulás = **gravitáció** + **tolóerő** + **fékezés**;
   3. `v += a·dt`, a sebesség 120 km/s-ra korlátozva;
   4. `x += v·dt` (félig implicit Euler);
   5. ütközéskezelés.
5. Végül `elapsedSeconds += simulationDelta`.

### Gyorsulások

| Tag | Képlet | Megjegyzés |
| --- | --- | --- |
| Nap gravitációja | `−SUN_MU · r / max(|r|, 100 000)³` | a Nap közelében simítva (nincs szingularitás) |
| Égitestek gravitációja | `body.mu · Δ / max(|Δ|, sugár + 100)³` | minden bolygóra és a Holdra (a `mu` már GM, km³/s²); közelben simítva |
| Tolóerő | `0,018 km/s²` a bemeneti irányban, `Shift`-tel ×4 | a gyorsulás a szimulációs idő szerint hat, ezért nagy idősebességnél arányosan erősebb a hatása a valós időhöz képest |
| Fékezés (`X`) | `−0,035 km/s²` a sebesség irányában | csak akkor, ha a sebesség nem nulla |

### Ütközés (`resolveCollisions`)

Ha a hajó egy égitest megjelenített (`getVisualRadiusKm`) sugarának 1,001-szeresén belülre kerül, a pozíciója a felszín fölé tolódik, és a testbe mutató sebességkomponense megszűnik (a hajó „csúszik" a felszínen, nem pattan vissza). A 0,1%-os ráhagyás (a Földnél kb. 19 km) a gömbháló sík lapjai fölött tartja a kamerát; az ISS-nél ez a valós, kb. 55 m-es sugár.

## Lekérdezések

| Függvény | Feladat |
| --- | --- |
| `getTelemetry(state, targetId)` | Sebesség, legközelebbi égitest és távolsága, távolság a Naptól (AU), eltelt idő, `thrusting`, célpont-adatok |
| `getTargetTelemetry(state, targetId)` | A célpont neve, távolsága és a hajótól mutató irányvektor (a Nap az origó) |
| `getTargetVelocity(state, targetId)` | A célpont keringési sebessége az aktuális időben (Track) |
| `getJumpDestination(state, targetId)` | Az ugrás célpozíciója, -sebessége, a célpont helye és a távolság |
| `getJumpDurationMs(distanceKm)` | Az ugrás időtartama |
| `getMoonOrbitOffset(time, target?)` | A Hold Földhöz viszonyított eltolása (a jelenet is ezt használja a pályavonalhoz) |

### Ugrás-célpont (`getJumpDestination`)

1. Frissíti az égitestek pozícióját az aktuális időre.
2. **Közelítési távolság**: a célpont `approachDistanceKm` értéke (ISS: 0,3 km), egyébként `max(5 · sugár, 25 000 km)`; a Napnál 10 millió km.
3. A hajó a célpontot a jelenlegi helyétől összekötő egyenesen áll meg: `célpozíció + radiális irány · közelítési távolság`. (Ha a hajó pontosan a célponton van, az irány `+x`.)
4. **Sebesség**: a célpont keringési sebessége + egy érintőirányú komponens `min(√(mu / távolság), 100)` km/s nagysággal. Az érintő a `±y` vagy `x` tengely és a radiális irány vektoriális szorzata.
5. Az időtartam `5 s + 5 s · ln(1 + min(AU, 30)) / ln(31)`.

## Mozgásmérő ([`motionMeter.ts`](../src/simulation/motionMeter.ts))

A `createMotionMeter` az előző képkocka sebességét és kamera-forgatását tárolja, és `sample(...)` híváskor visszaadja a `MotionReading`-et:

- **Gyorsulás** = Δsebesség / Δidő, a kamera keretébe forgatva. Az osztó a szimulációs idő változása, kivéve ugrás közben vagy ha a szimuláció nem halad (ekkor a valós idő).
- **Szögsebesség** = a két forgatás közötti relatív kvaternió tengely-szög alakja / valós idő. A kvaternió előjelét normalizálja (`w < 0` esetén invertál), hogy mindig a rövidebb forgatást mérje.
- Ha a `realDelta` nem pozitív vagy meghaladja a 0,25 s-ot, a mérés nullát ad vissza (hosszú képkockák kihagyása).

## Ismert egyszerűsítések és korlátok

- A pályák körök és közös síkban vannak; nincs excentricitás, inklináció (a Hold függőleges kilengése csak közelítés).
- A hajó nem hat az égitestekre; N-test szimuláció nincs, az égitestek a pályájukat az idő függvényeként követik.
- A bolygók megjelenített mérete nagyított (`visualScale`, alapértelmezetten ×3, a gázóriásoknál ×1,25); a gravitáció a valós `radiusKm` értékkel, az ütközés a megjelenített sugárral (`getVisualRadiusKm`) számol, hogy a hajó ne repülhessen bele a látható gömbbe.
- A `mu` értékek gravitációs paraméterek (GM, km³/s²); a gravitáció számítása és az ugrás körüli keringési sebesség is közvetlenül ezt használja, további gravitációs állandó nélkül. A kezdeti Föld körüli pálya ezért stabil, de a Hold vonzása kissé torzítja.
