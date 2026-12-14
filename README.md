# Solar Drift

Statikusan hosztolható, böngészőben futó 3D Naprendszer-szimulátor. A bolygók, a Nap és a Hold helyben tárolt képi textúrákat kapnak (betöltésig procedurális tartaléktextúrával). A Nap részletes textúrája csak akkor töltődik be, amikor a hajó 50 000 000 km-en belül van a Nap középpontjától; a megjelenítés Three.js-szel történik.

## Textúrák forrása

A Merkúr, a Vénusz, a Szaturnusz, az Uránusz és a Neptunusz 2K textúrái, valamint a Föld, a földi felhők, a Mars, a Jupiter és a Nap textúrái a [Solar System Scope](https://www.solarsystemscope.com/textures/) munkái, [Creative Commons Nevezd meg! 4.0](https://creativecommons.org/licenses/by/4.0/) licenc alatt. A Föld és a Mars 8K térképeit 4096×2048 pixelre méreteztük; a Jupiter és a Nap 8K néven kínált képei eredetileg is ekkora felbontásúak, és változatlanok. A földi felhőtérképet szintén 4096×2048 pixelre méreteztük, és fényességét átlátszóságként használjuk. A készítő leírása szerint a térképek NASA-adatokon alapulnak, de hiányos területeiken kiegészítéseket és módosított színeket tartalmazhatnak.

A Hold 4096×2048 pixeles textúrája a [NASA Scientific Visualization Studio CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/) LRO-megfigyelésekből összeállított, 2019-es színes térképének JPEG-változata. A térkép sarki régióit a forrásban alacsonyabb felbontású monokróm adatok egészítik ki.

A Föld éjszakai városfényei a [Solar System Scope éjszakai térképének](https://www.solarsystemscope.com/textures/) 4096×2048 pixelre méretezett változatát használják, a fenti CC BY 4.0 licenc alatt. A fények a Nappal ellentétes oldalon láthatók, az alkonyi sávban fokozatos átmenettel.

A Jupiter Galilei-holdjainak 4096×2048 pixeles textúrái az [USGS Astrogeology](https://astrogeology.usgs.gov/) NASA Galileo- és Voyager-felvételekből készített globális térképeinek optimalizált változatai. Io és Ganümédész színes térképet kapott; Ganümédész színes mozaikjának hiányzó részeit a monokróm globális térkép egészíti ki. Európa és Kallisztó monokróm térképét visszafogott, jégszínű, illetve barnás árnyalatokkal dolgoztuk fel:

- [Io — Galileo SSI/Voyager színes globális mozaik](https://astrogeology.usgs.gov/search/map/io_galileo_ssi_voyager_color_merged_global_mosaic_1km)
- [Európa — Voyager/Galileo SSI globális mozaik, 500 m/pixel](https://astrogeology.usgs.gov/search/map/europa_voyager_galileo_ssi_global_mosaic_500m)
- [Ganümédész — Voyager/Galileo SSI színes globális mozaik, 1,4 km/pixel](https://astrogeology.usgs.gov/search/map/ganymede_voyager_galileo_ssi_color_global_mosaic_1_4km)
- [Ganümédész — Voyager/Galileo SSI monokróm globális mozaik, 1 km/pixel](https://astrogeology.usgs.gov/search/map/ganymede_voyager_galileo_ssi_global_mosaic_1km)
- [Kallisztó — Galileo/Voyager egyszerű hengeres globális térkép](https://astrogeology.usgs.gov/search/map/callisto_galileo_voyager_simple_cylindrical_global_map)

A Nemzetközi Űrállomás 3D-modellje a [NASA Visualization Technology Applications and Development (VTAD)](https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/i/ISS_stationary.glb) nyilvános `ISS_stationary.glb` modelljének optimalizált változata (meshopt-geometriatömörítés, legfeljebb 1024 pixeles WebP-textúrák; 44,5 MB helyett kb. 4,8 MB). A modell csak akkor töltődik be, ha a hajó 5000 km-en belül van az állomástól, vagy ugrás indul hozzá.

A Starship (2018-as BFR-terv) 3D-modellje Forest Katsch [„SpaceX BFR (WIP)”](https://sketchfab.com/3d-models/spacex-bfr-wip-91d20e0deeb74a56b7f8b3b3b0a38044) modelljének optimalizált változata ([CC BY 4.0](http://creativecommons.org/licenses/by/4.0/)); a textúrák 2048 pixeles WebP formátumúak, a geometria meshopt-tömörítésű, a modell 50 m hosszúra van méretezve.

## Indítás

```sh
npm install
npm run dev
```

A megjelenő címen a bemutatóoldal fogad; az **Alkalmazás indítása** gombbal indítható a szimulátor. A pillanatképek között görgetéssel vagy a nyilakkal lehet lapozni; alattuk külön füleken található a részletes leírás és a billentyűkezelés. A szimulátor közvetlenül az `app.html` útvonalon is elérhető, a bal felső Solar Drift logó pedig visszavezet a kezdőlapra.

Éles, statikus build készítése:

```sh
npm run build
```

A feltölthető fájlok a `dist/` mappába kerülnek.
GitHub Pageshez a repozitórium nevének megfelelő alapútvonallal készül a build: `npm run build -- --base=/solar-drift/`.

Indításkor statikus betöltőképernyő látható az első képkocka elkészültéig.

## Irányítás

- Kattints a jelenetbe, majd az egérrel vagy trackpaddel nézz körül az űrhajó elfordítása nélkül. Ha a böngésző nem engedélyezi a kurzorzárolást, húzd az egeret a nézet fölött. Külső nézetben `Shift` + egérmozgás a hajó körül mozgatja a kamerát.
- Egérgörgő: nagyítás / kicsinyítés; `U` / `Z`: nagyítás / kicsinyítés. Külső nézetben az űrhajó a korábbi kicsinyítési határhoz képest negyedakkorára kicsinyíthető. Az `Enter` animálva visszaállítja a nagyítást és a nézetet: belül előre, kívül a hajó felé.
- `W` / `S`: előre / hátra; `A` / `D`: oldalazás.
- `E` / `X`: emelkedés / süllyedés.
- A balra / jobbra nyíl a hajót fordítja, a fel / le nyíl az orrát buktatja / emeli; `Shift` + balra / jobbra nyíl a hossztengelye körül forgatja. A forgás fokozatosan gyorsul, és elengedéskor is folytatódik. A `Space` egyszeri lenyomása elindítja a forgás fokozatos fékezését a manőverező hajtóművekkel; egy nyílbillentyű megszakítja azt.
- `Shift`: erősebb hajtás; `B`: fékezés.
- `Esc`: egérkurzor visszaengedése; `P`: szimuláció szüneteltetése.
- `V` vagy a felső nézetváltó gomb: 2 másodperces, fokozatos váltás a belső pilótafülke és a hajót hátulról-felülről mutató külső Starship-nézet között.
- `N`: a Föld éjszakai városfényeinek váltása kikapcsolt, közepes és teljes erősség között; induláskor teljes erősségűek.
- `M`: az űrhajó kiválasztott célponthoz viszonyított mozgásvektorának ki- és bekapcsolása. A nyíl a sebességkülönbség képernyőre vetített irányát mutatja, hossza a kijelzett, automatikusan változó, legalább 10 m/s-os skálán arányos a teljes sebességkülönbséggel. 0,5 m/s alatt a nyíl és az infódoboz eltűnik. A sebesség m/s egységben jelenik meg: 10 m/s alatt fix egy tizedesjeggyel (pl. `0,5 m/s`), 10 m/s-tól tizedesek nélkül. Belső nézetben a nyíl a látómező alsó részéről indul. A pontosan a kamera felé vagy attól távolodó mozgást `⊙` / `⊗` jelöli. Célpont nélkül a kijelző célpontválasztást kér.
- `K`: a Tejút fénylésének és a ködöknek a ki- és bekapcsolása; a csillagok mindig láthatók maradnak.
- A felső Hang gombbal az ugrás és a hajtómű hangja némítható. A hangok az első vezérlési művelet után indulnak el a böngésző szabályai szerint.
- `1` / `2` / `3` / `4` / `5`: idősebesség beállítása 1× / 10× / 100× / 1000× / 5000× értékre.
- A súgó a `?` gombbal nyitható meg, az idősebesség pedig a panelen állítható. Az idősebességgel a hajó tolóereje arányosan, a forgása mérsékeltebben (az idősebesség négyzetgyökével) gyorsul; a nyilakkal való forgatás 10× feletti idősebességnél le van tiltva (ezt rövid üzenet jelzi), és ha forgás közben kapcsolsz 10× fölé, a hajó forgása fokozatosan leáll (alaphelyzetbe áll), a `Space` fékezés viszont ilyenkor is működik. Az üzenetek a `src/ui/notifications.ts` `createNotifier` függvényével jeleníthetők meg, pár másodpercig látszanak.
- A repülési adatok fejlécében lévő `››` gombbal a vezérlőpanel összecsukható; a `‹‹` gombbal újra megnyílik.
- A látótérben a legfeljebb tíz legközelebbi égitest neve a helyén jelenik meg.
- Kiválasztott égitest esetén a bal oldali `i` gombbal vagy az `I` billentyűvel nyitható meg és zárható be a forrásokat is tartalmazó ismertető.
- A célmezőben a Nap, a bolygók, a Hold, a Jupiter négy Galilei-holdja és a Nemzetközi Űrállomás (ISS) választható ki a Naptól mért távolságuk szerinti listából; a holdak és az ISS behúzva, a saját bolygójuk alatt jelennek meg. A képernyőn iránymutató és távolság jelenik meg (1 km alatt méterben). A `J` (Jump) előbb az `Enter` billentyűvel megegyezően animálva visszaállítja a nézetet és a nagyítást, majd 5–10 másodperces, a távolságtól függő animációval biztonságos közelségbe visz; `Shift` nyomva tartásával az ugrás háromszor gyorsabb. A hajó és a kamera az ugrás kezdetétől legfeljebb 2 másodperc alatt a cél felé fordul.
- `J`: ugrás a célponthoz; `Shift` + `J`: gyorsított ugrás. A `T` (Track) gomb vagy billentyű 2 másodperc alatt igazítja a sebességet a kiválasztott célpont aktuális sebességéhez; utána a további mozgást ismét a szimuláció határozza meg. Célváltás vagy ugrás megszakítja az igazítást.
- `C` (Center): az űrhajó és a kamera fokozatosan a kiválasztott célpont felé fordul, a manőverező hajtóművek használatával; a szimuláció közben tovább működik. A hajó előbb lefékezi az esetleges forgását; a nyilak vagy a `Space` megszakítják az automatikus fordulást.
- `L`: a kijelölt célpont melletti adatpanel elrejtése vagy megjelenítése; az irányjelző látható marad.
- A bal alsó műszer türkiz pontja a hajóhoz viszonyított előre/hátra és oldalirányú gyorsulást, borostyán pontja a fordulási sebességet jelzi. A szám a teljes gyorsulás nagysága m/s²-ben, beleértve a függőleges összetevőt is; ugráskor a valós idő, egyébként a szimulációs idő szerinti változást mutatja.
- `O`: a kiválasztott célpont pályájának zöld kiemelése ki- vagy bekapcsolható. A Napnak nincs megjeleníthető pályája; a Hold és a Galilei-holdak pályája a saját bolygójuk körül látható.
- A nézet visszaállítása és az ugrás animációja alatt a szimulációs idő és a repülésvezérlés szünetel; az ugrás hangja az utolsó 0,5 másodpercben fokozatosan elhalkul.

## Fizikai modell

A hajó mozgását a Nap, a bolygók és a Hold gravitációja, valamint a hajtómű tolóereje befolyásolja. A Föld a szimulált idővel arányosan, valós csillagnapi periódussal (kb. 23 óra 56 perc) forog a tengelye körül. A bolygók Nap körüli pályája egyszerűsített, kör alakú pályamodell; a megjelenített bolygóméretek a láthatóság érdekében nagyítottak, a valódi távolságok és a hajó sebessége viszont kilométerben, illetve km/s-ban szerepelnek. Az ütközés a megjelenített (nagyított) felszínnel számol, így az égitestek felszínéig – a Földnél kb. 20 km-ig – le lehet ereszkedni anélkül, hogy a felszín kilyukadna.

Az ISS valós méretű, 51,6°-os hajlású pályán kering a Föld körül. A pálya magassága a nagyított Földhöz igazodik (3 × 420 km), ezért egy keringés kb. 8 óra; így az állomás mellé ugró hajó vele együtt kering. Az ugrás 300 m-re visz az állomás mellé; a modell kb. 400 km-en belül látható, távolabbról csak a címkéje jelzi a helyét.

A bolygók megvilágítása a jobb láthatóság érdekében stilizált: a napfény tompított, az éjszakai oldalt pedig környezeti fény világosítja.

Az űrhajó egy valós méretű, 50 m hosszú SpaceX Starship, amely a fő 3D-jelenetben, az ISS-sel azonos léptékben jelenik meg, ezért az égitestek és az állomás eltakarhatják. Külső nézetben a kamera alaphelyzetben kb. 90 m-rel a hajó mögött és 30 m-rel fölötte követi. A nézet iránya és a hajó tájolása egymástól független; a hajtás a hajó tájolását követi. A hét Raptor hajtómű (3 tengerszinti, 4 vákuumoptimalizált) csóvája a tolóerővel fokozatosan felpörög, a fúvókánál fehéren izzó, kifelé táguló, kékből lilába halványuló, enyhén lobogó fényként jelenik meg, gyorsításkor hosszabb és fényesebb. Oldalirányú, emelkedő, süllyedő, hátrafelé ható és forgató vezérléskor a megfelelő manőverező fúvókák villannak. A fúvókák a forgás fékezését, valamint a Track és Center manővert is követik; ugráskor a főhajtómű működik. Belső nézetben csak a pilótafülke kerete látszik.

## Kódszerkezet

- `src/main.ts`: az alkalmazás összeállítása és a renderelési ciklus.
- `src/simulation/`: bolygóadatok, fizikai modell és szimulációs állapot.
- `src/scene/`: Three.js-jelenet, égitestek és textúrák betöltése.
- `src/scene/skyDome.ts`: a kamerát követő égbolt – csillagok, Tejút és távoli ködök.
- `src/scene/starship.ts`: a Starship modellje, hajtóművei, manőverező fúvókái és a külső nézet kamerája.
- `src/scene/enginePlume.ts`: a hajtóműcsóvák shadere.
- `src/scene/bakeSkinning.ts`: a csontozott modell statikus hálóvá sütése a pontos megjelenítéshez.
- `src/scene/cockpitView.ts`: a belső nézet pilótafülke-kerete.
- `src/audio/`: az ugráshoz használt hangfájl és a böngészőben előállított hajtóműhang.
- `src/assets/planets/`: a bolygók helyi textúrafájljai.
- `src/controls/`: billentyűzetes és egérvezérlés.
- `src/ui/`: telemetria, idővezérlés és súgó.
- `src/ui/bodyInfoData.ts`: az égitestek magyar ismertetői és forrásai.

A részletes fejlesztői dokumentáció a [`docs/`](docs/README.md) mappában található.

A szimuláció nem kezel DOM-elemeket vagy Three.js-mesh-eket: az állapotot a jelenet jeleníti meg, a kezelőfelület pedig ezt az állapotot olvassa és a vezérlést továbbítja.
