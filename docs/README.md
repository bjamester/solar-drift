# Solar Drift – fejlesztői dokumentáció

A Solar Drift egy böngészőben futó, statikusan hosztolható 3D Naprendszer-szimulátor (TypeScript, Three.js, Vite). Ez a dokumentáció fejlesztőknek szól; a felhasználói leírás a [../README.md](../README.md) fájlban található.

## Tartalom

| Dokumentum | Téma |
| --- | --- |
| [architecture.md](./architecture.md) | Rétegek, modulok, függőségek, kommunikációs minták, tervezési döntések |
| [runtime.md](./runtime.md) | A renderelési ciklus lépései, állapotgépek (ugrás, Center, Track), bemenetkezelés |
| [simulation.md](./simulation.md) | Fizikai modell, koordináta-rendszer, egységek, pályák, ugrás-célpont számítása |
| [rendering-and-ui.md](./rendering-and-ui.md) | Three.js jelenet, Starship, pilótafülke-réteg, textúrák, hang, HTML/DOM kezelőfelület |
| [development.md](./development.md) | Fejlesztői környezet, build, tesztek, gyakori módosítások lépései |

## Gyors áttekintés

```text
index.html ── #startup-screen, a teljes DOM-váz (panelek, gombok)
src/main.ts ── összeállítás + requestAnimationFrame ciklus
 ├─ simulation/  tiszta állapot és fizika (nincs DOM, nincs mesh)
 ├─ scene/       Three.js jelenet, Starship + kamerához rögzített pilótafülke-réteg
 ├─ controls/    billentyű/egér bemenet, kamerafordítás, sebességigazítás
 ├─ ui/          DOM-frissítés, billentyűparancsok, ismertetők
 └─ audio/       Web Audio hajtómű- és ugráshang
```

## Alapfogalmak

- **Szimulációs tér**: kilométerben megadott, Nap-középpontú ekliptikai koordináta-rendszer (`y` = felfelé, a pályák az `xz` síkban vannak).
- **Jelenettér**: a szimulációs tér osztva `KM_PER_UNIT = 1 000 000`-val (1 Three.js-egység = 1 millió km).
- **Célpont (target)**: a Nap, a bolygók, a holdak vagy az ISS; a `TARGET_OBJECTS` lista elemei.
- **Ugrás (jump)**: animált, nem fizikai áthelyezés egy égitest közelébe.
- **Track / Center**: sebesség-, illetve tekintetirány-igazítás a kiválasztott célponthoz.
