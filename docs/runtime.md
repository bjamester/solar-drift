# Futásidejű működés

## Indítási folyamat

1. A `index.html` azonnal megjeleníti a statikus `#startup-screen` elemet; egy beágyazott `error` figyelő hibaüzenetre cseréli a szöveget, ha a modulscript betöltése meghiúsul.
2. A `#space` elem `inert`, a `main.ts` pedig capture fázisban lenyeli a billentyűeseményeket (`blockStartupKeys`), így az indítás alatt semmi nem reagál.
3. A `main.ts` felépíti a `<canvas>`-t, a szimulációt, a hangot (még nem indul el), a jelenetet, a Starshipet, a pilótafülke-réteget, a vezérlést és a műszerfalat. A kamera a hajó pozíciójára kerül, és a Föld felé néz.
4. A `main.ts` a Földet előre kiválasztja célpontnak (`dashboard.selectTarget('earth')`), így az irányjelző és a célműveletek már az első képkockától elérhetők. Az első `requestAnimationFrame`-ben lefut egy `animate` hívás, majd az `inert` feloldódik, a billentyűtiltás megszűnik, és a `#startup-screen` eltűnik.
5. A hang az első tolóerő-billentyű lenyomásakor (`onThrustKeyDown` → `sounds.unlock`) vagy ugrás indításakor él fel, a böngészők autoplay-szabályai miatt.

## A főciklus (`animate` a `main.ts`-ben)

Minden képkockán, a következő sorrendben:

| # | Lépés | Megjegyzés |
| --- | --- | --- |
| 1 | `realDelta` és `delta` számítása | `delta = min(realDelta, 0.05)` – hosszú képkockák (pl. háttérfül) nem okoznak időugrást a szimulációban |
| 2 | `controls.getInput()` | `thrustDirection` (világkeretben, normalizált), `boost`, `brake` |
| 3 | Helyi tolóerő a hajónézethez | Csak ha nincs ugrás és nincs szünet. Nagysága 0,018 (×4 `Shift`-tel), fékezéskor a sebességgel ellentétes 0,035 komponens; a kamera inverz forgatásával a hajó keretébe fordítva. Ezt használja az `updateStarshipEngines` és a hajtóműhang |
| 4 | Ugrás **vagy** szimulációs lépés | `advanceJumpTransition` aktív ugrásnál, különben `advanceSimulation(simulation, delta, input)` |
| 5 | Track | Ha nincs ugrás és van `trackTransition`: `advanceVelocityTrack` |
| 6 | Kamera pozíció és tájolás | A pozíció a hajó pozíciója / `KM_PER_UNIT`; ugrásnál a célra nézés, különben Center (ha aktív); ezután az `updateStarshipPose` külső nézetben a hajót ide helyezi, a kamerát pedig mögé és fölé tolja |
| 7 | Mozgásmérő | `motionMeter.sample(...)` → `dashboard.updateMotionMeter` |
| 8 | Jelenet szinkron | `syncBodyMeshes`, `syncMoonOrbit`, `updateBodyLabels`, `updateTargetGuide` |
| 9 | Égbolt és dekoratív forgás | A Nap lassú forgása; az égbolt (`updateSkyDome`) a kamera helyére kerül és lassan elfordul |
| 10 | Renderelés | `renderSpaceScene(space)` (három mélységtartomány, távolról közelre; a Starship a legközelebbiben), majd belső nézetben `cockpitView.render(renderer)` |
| 11 | Telemetria | A DOM-ot terhelő `updateTelemetry` csak kb. 0,1 másodpercenként fut |

### Az idő kezelése

- A valós idő (`performance.now()` / `requestAnimationFrame`) hajtja az animációkat (ugrás, Center, Track) és a hangot.
- A szimulációs időt az `advanceSimulation` növeli: `deltaSeconds × TIME_STEPS[timeScaleIndex]` (1×, 10×, 100×, 1000×, 5000×).
- Az `elapsedSeconds` az égitestek pályafázisát adja, és a felület „NAP nnn" / eltelt idő kijelzője is ezt mutatja.

## Állapotgépek

A `main.ts` három, egymást részben kizáró átmeneti állapotot kezel.

```text
                 onJump                 haladás = 1
   (nincs ugrás) ───────► jumpTransition ───────────► (nincs ugrás)
        │                       ▲
        │ onCenter / onTrack    │ ugrás közben mindkettő tiltott
        ▼                       │ (és onJump nullázza őket)
  centerTransition   trackTransition
```

### Ugrás (`jumpTransition`)

- **Indítás** (`onJump`): ha már van ugrás, nem történik semmi. A `getJumpDestination` kiszámolja a célpozíciót és -sebességet; a Center és Track megszakad; a hajtóműhang leáll, az ugrás hangja elindul; a felület ugrás üzemmódba kapcsol (`setJumping`).
- **Időtartam**: `getJumpDurationMs(distanceKm)` – 5–10 s, a távolság (legfeljebb 30 AU-ig számolt) logaritmusával arányosan; `Shift`-tel az érték harmada.
- **Mozgás**: a pozíció `lerp(start → cél, smootherStep(haladás))`; a sebesség a képkockák közötti pozícióváltozásból adódik (csak megjelenítésre és mozgásmérőre).
- **Tájolás**: az első 2 s-ban (`JUMP_TURN_DURATION_MS`) a kamera `slerp`-pel a célra fordul, utána folyamatosan a célpontra néz.
- **Közben**: a szimulációs idő áll, a tolóerő és a repülésvezérlés nincs hatással, a szünet és az idővezérlés le van tiltva.
- **Befejezés**: a pozíció és a sebesség a `destination` értékére áll (a cél körüli kör menti sebesség), a hang leáll, a felület visszaáll.

### Center (`centerTransition`)

- Tárolja a kezdő kvaterniót; minden képkockán `turnCameraTowards` a célpont **aktuális** irányába forgat 2 s alatt `smootherStep` easing-gel.
- A szimuláció közben tovább fut. Cél- vagy ugrásváltásra megszakad. Ha a cél nem található, vagy az irány nulla hosszúságú, hibát naplóz és leáll.
- Az átmenet alatt a kamera kvaterniója felülíródik, így az egérforgatás ekkor nem látszik.

### Track (`trackTransition`)

- 2 s (`TRACK_DURATION_MS`) alatt a hajó sebességvektorát a célpont **aktuális** keringési sebességéhez közelíti (`getTargetVelocity`; a Nap sebessége nulla, a Holdé a Földé + a Föld körüli keringés).
- Az `advanceVelocityTrack` az easing haladásából minden képkockán a hátralévő távolság arányos részét lépi, ezért a közben fellépő gravitációs/tolóerő-hatások is beleolvadnak, a végén pedig pontosan a célsebesség áll be.
- Cél- vagy ugrásváltás megszakítja.

## Bemenetkezelés

### Vezérlés (`controls/flightControls.ts`)

| Bemenet | Hatás |
| --- | --- |
| Kattintás a vásznon | `requestPointerLock()`; ha elutasítják, `onPointerLockUnavailable` → húzásos mód |
| Egérmozgás (zárt kurzor vagy húzás) | `camera.rotation.y/x` módosítása 0,0022 rad/képpont érzékenységgel; a dőlés ±0,49π közé szorítva (a kamera Euler-sorrendje `YXZ`) |
| `W` `S` `A` `D` | Előre / hátra / jobbra / balra a kamera keretében |
| `Space` / `Ctrl` | Felfelé / lefelé a kamera keretében |
| `Shift` | `boost` (4× tolóerő) |
| `X` | `brake` |
| `Esc` | Kurzor visszaengedése; a lenyomott billentyűk törlése |
| `blur` esemény | A lenyomott billentyűk törlése |

A tolóerő-irány a kamera aktuális forgatása szerint, a világ keretében kerül kiszámításra és normalizálásra. A nyilak és a `Space` alapértelmezett böngészőműveletét letiltja.

### Felület billentyűparancsai (`ui/dashboard.ts`, `onKeyDown`)

| Billentyű | Parancs | Feltétel |
| --- | --- | --- |
| `?` | Súgó ki/be | – |
| `P` | Szünet | nincs ugrás |
| `V` | Belső/külső nézet váltása (2 s, simított átmenet) | – |
| `M` | Tejút fénylése és ködök ki/be; a csillagok változatlanul láthatók | – |
| `1`–`5` | Idősebesség | nincs ugrás |
| `I` | Ismertető ki/be | van cél |
| `L` | Irányjelző címkéje ki/be | van cél |
| `J` / `Shift+J` | Ugrás / gyors ugrás | van cél, nincs ugrás |
| `T` | Track | van cél |
| `C` | Center | van cél |
| `O` | Pálya kiemelése | van cél |

A parancsok nem aktívak, amíg a célválasztó lista nyitva van, és szöveges beviteli mezőben figyelmen kívül maradnak. A gomboknál a `Space` megállítja a buborékolást, hogy ne váltson ki repülési tolóerőt.

## Hang (`audio/sounds.ts`)

- **Hajtómű**: akkor aktív, ha a helyi tolóerő nem nulla és az oldal látható. Fűrészfog-oszcillátor (70 Hz, boostnál 100 Hz) és aluláteresztő szűrt zaj (450 / 800 Hz); a hangerő 0,15 / 0,22. Az elhalkulás után 600 ms-mal a node-ok megszűnnek, majd az `AudioContext` felfüggesztésre kerül, hogy ne terhelje az audioszálat.
- **Ugrás**: `hyper-jump.mp3`, a `startJump(startedAt, durationMs)` az ugrás hosszához igazítja az utolsó 0,5 s elhalkulását, az `updateJump` pedig a hangóra és az animáció eltéréseit korrigálja.
- **Láthatóság / némítás**: a mester hangerő (0,35) a fül láthatóságától és a Hang gombtól függ.
- Minden hiba (nem támogatott API, lejátszási hiba) a konzolra kerül, nem szakítja meg az alkalmazást.
