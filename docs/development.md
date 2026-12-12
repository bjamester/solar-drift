# Fejlesztői útmutató

## Előfeltételek és parancsok

- Node.js (a projekt Node 24-gyel lett kipróbálva) és npm.

| Parancs | Feladat |
| --- | --- |
| `npm install` | Függőségek telepítése |
| `npm run dev` | Vite fejlesztői szerver |
| `npm run build` | `tsc -b` típusellenőrzés + `vite build` → `dist/` |
| `npm run preview` | A `dist/` mappa kiszolgálása helyben |
| `node --test tests/*.test.mjs` | Egységtesztek (nincs külön npm-szkript) |

> A `node --test tests/` (glob nélkül) nem a tesztfájlokat találja meg, ezért használd a `tests/*.test.mjs` mintát.

A TypeScript `strict` módban fut (`noEmit`, `verbatimModuleSyntax`): típusimportokhoz `import type` kell. A `tsconfig.json` csak a `src/` mappát fedi le.

## Mappaszerkezet

```text
index.html            DOM-váz, indítóképernyő, indítási hibakezelő
src/
  main.ts             összeállítás + főciklus
  style.css           a teljes felület stílusa
  simulation/         állapot, fizika, égitestadatok, mozgásmérő
  scene/              Three.js jelenet, Starship, pilótafülke-réteg, textúrák
  controls/           bemenet, kamerafordítás, sebességigazítás
  ui/                 műszerfal, égitest-ismertetők
  audio/              hangkezelés + hyper-jump.mp3
  assets/planets/     bolygótextúrák (Solar System Scope és NASA/JPL)
tests/                node:test alapú tesztek
docs/                 ez a dokumentáció
```

## Tesztek

A tesztek a Vite szerverét `middlewareMode`-ban indítják (`createServer`), és az `ssrLoadModule` hívással töltik be a TypeScript modulokat, így külön fordítás nem kell.

| Fájl | Mit ellenőriz |
| --- | --- |
| `tests/navigation.test.mjs` | Track, Center, célsebességek (Nap, Hold), pályakiemelés |
| `tests/motion-meter.test.mjs` | Gyorsulás- és szögsebesség-mérés, kameraforgatás keretében |
| `tests/body-info.test.mjs` | Minden célponthoz teljes, forrásokkal ellátott ismertető tartozik |

Mivel a `simulation/` és a `controls/` segédfüggvényei DOM nélkül futnak, új logikát lehetőleg ezekbe a rétegekbe tegyél, hogy tesztelhető maradjon.

## Gyakori módosítások

### Új égitest vagy célpont hozzáadása
1. Vedd fel a `PLANETS` (vagy műhold esetén a megfelelő műholdlistába) a `bodies.ts`-ben (`id`, adatok, `texture`, `kind`). Műholdnál add meg a `parentId` és `orbitRadiusKm` értékét is.
2. Add hozzá a textúrafájlt a `src/assets/planets/` mappához, és az URL-térképet a `scene/textures.ts`-ben.
3. Készíts bejegyzést a `BODY_INFO`-ban (`ui/bodyInfoData.ts`) forrásokkal – a `body-info` teszt ezt számon kéri.
4. A `TARGET_OBJECTS`, a célválasztó, a címkék és a jelenet-meshek automatikusan követik a listát; a műholdak behúzva jelennek meg a szülőbolygójuk alatt. Új műholdpályához a pozíció- és sebességszámítást is bővítsd a `physics.ts`-ben.
5. Ha új procedurális mintázat kell, bővítsd a `createPlanetTexture` elágazásait.

### Új idősebesség
Bővítsd a `TIME_STEPS` tömböt (`constants.ts`), a `#time-speed` csúszka `max` értékét és a `.time-shortcuts` gombokat az `index.html`-ben (`data-speed` = index), valamint a billentyűkezelő `[1-5]` mintáját a `dashboard.ts`-ben.

### Új felületi elem vagy parancs
1. Vedd fel a HTML-t az `index.html`-ben egyedi `id`-val.
2. Kérd le a `createDashboard`-ban (`querySelector`), és add hozzá a szükséges `Dashboard` metódust vagy `DashboardCallbacks` callbacket.
3. A viselkedést a `main.ts`-ben implementáld; a felület ne módosítsa közvetlenül a szimulációt.
4. Frissítsd a súgópanelt (`#help-panel`) és a [README.md](../README.md) irányítás-szakaszát.

### Új vezérlés
A `controls/flightControls.ts` a `keys` halmazból épít `FlightInput`-ot; új bemenethez bővítsd a `FlightInput` típust (`physics.ts`) és az `advanceSimulation` gyorsulás-számítását.

### Hang módosítása
A `sounds.ts` publikus API-ja (`setEngine`, `startJump`, `updateJump`, `stopJump`, `setEnabled`, `unlock`, `updateVisibility`, `dispose`) a `main.ts`-ből hívódik; ügyelj arra, hogy az `AudioContext` csak felhasználói művelet után indulhat.

## Kódolási konvenciók

- Tiszta kód (clean code): olvasható, moduláris, jól elnevezett függvények és típusok, felesleges komplexitás nélkül (lásd [AGENTS.md](../AGENTS.md)).
- A felhasználói felület szövegei és a konzolon naplózott hibaüzenetek magyarul vannak.
- Allokációkerülés a képkockánkénti kódban: használj meglévő „scratch" vektorokat (pl. `thrustScratch`), ne hozz létre újakat a ciklusban.
- A szimuláció rétege nem importálhat DOM-ot és Three.js-meshet; a felület a `main.ts`-en keresztül kommunikál vele.
- Hibakezelés: a váratlan állapotokat (hiányzó célpont, textúra, hang) a kód `console.error`-ral jelzi, és az alkalmazás tovább működik.

## Build és telepítés

A `npm run build` kimenete a `dist/` mappa (a `.gitignore` kihagyja), amely bármely statikus tárhelyre feltölthető. A textúrákat és a hangfájlt a Vite a build során hash-elt néven csomagolja, mivel az URL-ek `import.meta.url` alapúak.

## Licenc és források

A bolygótextúrák a [Solar System Scope](https://www.solarsystemscope.com/textures/) munkái (CC BY 4.0), módosítás nélkül használva. Részletek: [../README.md](../README.md).
