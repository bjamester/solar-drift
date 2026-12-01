export type BodyInfo = {
  description: string;
  diameter: string;
  mass: string;
  temperature: string;
  composition: string;
  atmosphere: string;
  sunDistance: string;
  orbit: string;
  additional: string;
  sources: { label: string; url: string }[];
};

const planetFactSheet = {
  label: 'NASA: bolygóadatok és mérési meghatározások',
  url: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/index.html',
};

export const BODY_INFO: Record<string, BodyInfo> = {
  sun: {
    description: 'A Nap a Naprendszer központi csillaga. Magjában a hidrogén héliummá alakuló fúziója termeli a kisugárzott energia nagy részét.',
    diameter: 'Kb. 1 391 400 km',
    mass: '1,9884 × 10³⁰ kg',
    temperature: 'Fotoszféra: kb. 5500 °C; mag: kb. 15 millió °C',
    composition: 'Elsősorban hidrogénből és héliumból álló plazma.',
    atmosphere: 'Fotoszféra, kromoszféra és a kiterjedt napkorona; nincs szilárd felszíne.',
    sunDistance: '0 km – a Nap a viszonyítási pont.',
    orbit: 'A Tejútrendszer középpontját kb. 230 millió év alatt kerüli meg.',
    additional: 'A Nap tartalmazza a Naprendszer tömegének mintegy 99,8%-át. Egyenlítője nagyjából 25, sarkvidékei körülbelül 36 földi nap alatt fordulnak körbe. A napkitörések és koronakidobódások energiája és részecskéi a Földet is elérhetik.',
    sources: [
      { label: 'NASA: a Nap', url: 'https://science.nasa.gov/sun/facts/' },
      { label: 'NASA: a Nap adatai', url: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html' },
    ],
  },
  mercury: {
    description: 'A Merkúr a Naphoz legközelebbi és a legkisebb bolygó. Erősen kráterezett felszíne a Holdéra emlékeztet.',
    diameter: '4879 km (egyenlítői)',
    mass: '3,30 × 10²³ kg',
    temperature: 'Átlag: 167 °C; nappal akár 430 °C, éjjel kb. −180 °C',
    composition: 'Kőzetburok és a bolygó méretéhez képest nagy fémes mag.',
    atmosphere: 'Rendkívül ritka exoszféra; többek között oxigént, nátriumot és héliumot tartalmaz.',
    sunDistance: 'Átlagosan 57,9 millió km',
    orbit: '88 földi nap a Nap körül.',
    additional: 'Nincs holdja; a sarki kráterek állandó árnyékában vízjég is előfordulhat. Egy napfelkeltétől a következőig 176 földi nap telik el a Merkúron. Felszínét hosszú sziklafalak szabdalják, amelyek a bolygó belsejének lehűlése és összehúzódása során keletkeztek.',
    sources: [planetFactSheet, { label: 'NASA: Merkúr', url: 'https://science.nasa.gov/mercury/facts/' }],
  },
  venus: {
    description: 'A Vénusz a Földhöz hasonló méretű kőzetbolygó, de sűrű légköre miatt a Naprendszer legforróbb bolygója.',
    diameter: '12 104 km (egyenlítői)',
    mass: '4,87 × 10²⁴ kg',
    temperature: 'Átlagos felszíni hőmérséklet: kb. 464 °C',
    composition: 'Kőzetbolygó fémes maggal; felszínén sok vulkáni képződmény található.',
    atmosphere: 'Főként szén-dioxid; sűrű kénsavfelhők és kb. 92 bar felszíni nyomás.',
    sunDistance: 'Átlagosan 108,2 millió km',
    orbit: '224,7 földi nap a Nap körül.',
    additional: 'A legtöbb bolygóhoz képest ellentétes irányban, nagyon lassan forog; nincs holdja. Egy tengely körüli fordulata körülbelül 243 földi napig tart, hosszabb ideig, mint a Vénusz éve. A Földről nézve a Vénusz a Holdhoz hasonlóan fázisokat mutat.',
    sources: [planetFactSheet, { label: 'NASA: Vénusz', url: 'https://science.nasa.gov/venus/venus-facts/' }],
  },
  earth: {
    description: 'A Föld a Naprendszer harmadik bolygója és az egyetlen ismert égitest, amelyen élet található.',
    diameter: '12 756 km (egyenlítői)',
    mass: '5,97 × 10²⁴ kg',
    temperature: 'Átlagos felszíni hőmérséklet: kb. 15 °C',
    composition: 'Kőzetkéreg és köpeny, valamint vasban és nikkelben gazdag mag.',
    atmosphere: 'Kb. 78% nitrogén és 21% oxigén, kisebb mennyiségű egyéb gázzal.',
    sunDistance: 'Átlagosan 149,6 millió km (1 csillagászati egység)',
    orbit: 'Kb. 365,2 földi nap a Nap körül.',
    additional: 'Felszínének mintegy 71%-át óceán borítja; egy természetes holdja van. Forgástengelyének körülbelül 23,4 fokos dőlése okozza az évszakok váltakozását. Mágneses tere eltéríti a napszél töltött részecskéinek egy részét, amelyek sarki fényt is létrehozhatnak.',
    sources: [planetFactSheet, { label: 'NASA: Föld', url: 'https://science.nasa.gov/earth/facts/' }],
  },
  moon: {
    description: 'A Hold a Föld egyetlen természetes holdja. Kráterei és megszilárdult lávasíkságai a korai Naprendszerről őriznek nyomokat.',
    diameter: '3475 km',
    mass: '7,3 × 10²² kg',
    temperature: 'Átlag: kb. −20 °C; napsütésben kb. 127 °C, sötétben kb. −173 °C',
    composition: 'Kőzetkéreg és köpeny, viszonylag kicsi, vasban gazdag mag.',
    atmosphere: 'Rendkívül ritka, nem lélegezhető exoszféra.',
    sunDistance: 'Kb. 149,6 millió km; a Földdel együtt változik.',
    orbit: 'Átlagosan 384 400 km-re kering a Földtől; egy keringés kb. 27,3 nap.',
    additional: 'Kötött keringése miatt közel ugyanazt az oldalát mutatja a Föld felé; sarki árnyékos területein vízjég található. A Hold valószínűleg egy korai, Földet érő hatalmas ütközés törmelékéből alakult ki. Az Apollo-program űrhajósai összesen körülbelül 382 kg holdkőzetet és talajmintát hoztak a Földre.',
    sources: [planetFactSheet, { label: 'NASA: Hold', url: 'https://science.nasa.gov/moon/facts/' }],
  },
  mars: {
    description: 'A Mars hideg, poros kőzetbolygó. Vöröses színét a felszínén lévő oxidált vas adja.',
    diameter: '6792 km (egyenlítői)',
    mass: '6,42 × 10²³ kg',
    temperature: 'Átlagos felszíni hőmérséklet: kb. −65 °C',
    composition: 'Kőzetkéreg és köpeny, vasat, nikkelt és ként tartalmazó mag.',
    atmosphere: 'Ritka légkör, főként szén-dioxiddal, nitrogénnel és argonnal.',
    sunDistance: 'Átlagosan 228 millió km',
    orbit: 'Kb. 687 földi nap a Nap körül.',
    additional: 'Két kis holdja a Phobos és a Deimos; felszínén az egykori folyékony víz nyomai láthatók. Itt található az Olympus Mons, a Naprendszer legnagyobb vulkánja, valamint a hatalmas Valles Marineris kanyonrendszer. A bolygón a földihez hasonlóan évszakok váltakoznak, de ezek hosszabbak és eltérő hosszúságúak.',
    sources: [planetFactSheet, { label: 'NASA: Mars', url: 'https://science.nasa.gov/mars/facts/' }],
  },
  jupiter: {
    description: 'A Jupiter a Naprendszer legnagyobb bolygója. Felhősávjai és hosszan fennmaradó viharai jellegzetesek.',
    diameter: '142 984 km (egyenlítői)',
    mass: '1,898 × 10²⁷ kg',
    temperature: 'Átlagosan kb. −110 °C az 1 bar nyomású légköri szinten',
    composition: 'Gázóriás, főként hidrogénből és héliumból; belsejében nagy nyomású folyékony anyag található.',
    atmosphere: 'Főként hidrogén és hélium; felhőiben ammónia és víz is előfordul.',
    sunDistance: 'Átlagosan 778,5 millió km',
    orbit: 'Kb. 11,9 földi év a Nap körül.',
    additional: 'A Nagy Vörös Folt hatalmas vihar; a bolygót halvány gyűrűk és sok hold veszi körül. A Jupiter tengely körüli fordulata mindössze körülbelül 9,9 órát vesz igénybe. Négy legnagyobb holdját, az Iót, az Európát, a Ganümédészt és a Kallisztót Galilei 1610-ben figyelte meg.',
    sources: [planetFactSheet, { label: 'NASA: Jupiter', url: 'https://science.nasa.gov/jupiter/jupiter-facts/' }],
  },
  saturn: {
    description: 'A Szaturnusz a második legnagyobb bolygó, amelyet különösen látványos gyűrűrendszer vesz körül.',
    diameter: '120 536 km (egyenlítői)',
    mass: '5,68 × 10²⁶ kg',
    temperature: 'Átlagosan kb. −140 °C az 1 bar nyomású légköri szinten',
    composition: 'Gázóriás, főként hidrogénből és héliumból, sűrű belső régióval.',
    atmosphere: 'Hidrogénben és héliumban gazdag, felhősávokkal és erős szelekkel.',
    sunDistance: 'Átlagosan 1432 millió km',
    orbit: 'Kb. 29,4 földi év a Nap körül.',
    additional: 'Gyűrűi főként jég- és kőzetdarabokból állnak; holdjai közé tartozik a Titan és az Enceladus. Északi pólusa körül egy különleges, hatszög alakú légköri áramlás figyelhető meg. A Cassini űrszonda 2004 és 2017 között vizsgálta a bolygót és környezetét.',
    sources: [planetFactSheet, { label: 'NASA: Szaturnusz', url: 'https://science.nasa.gov/saturn/facts/' }],
  },
  uranus: {
    description: 'Az Uránusz hideg jégóriás, amelynek forgástengelye szinte a keringési síkjába dől.',
    diameter: '51 118 km (egyenlítői)',
    mass: '8,68 × 10²⁵ kg',
    temperature: 'Átlagosan kb. −195 °C az 1 bar nyomású légköri szinten',
    composition: 'Forró, sűrű víz-, ammónia- és metántartalmú belső rétegek, kis kőzetmaggal.',
    atmosphere: 'Főként hidrogén és hélium; a metán hozzájárul kékeszöld színéhez.',
    sunDistance: 'Átlagosan 2867 millió km',
    orbit: 'Kb. 84 földi év a Nap körül.',
    additional: 'Tengelyferdesége kb. 98°; halvány gyűrűi és számos holdja van. Szélsőséges tengelydőlése miatt egy-egy sarkvidékén körülbelül 21 évig tarthat a sötét tél. William Herschel 1781-ben fedezte fel távcső segítségével.',
    sources: [planetFactSheet, { label: 'NASA: Uránusz', url: 'https://science.nasa.gov/uranus/facts/' }],
  },
  neptune: {
    description: 'A Neptunusz a Naptól legtávolabbi bolygó. Hideg légkörében rendkívül erős szelek és viharok alakulnak ki.',
    diameter: '49 528 km (egyenlítői)',
    mass: '1,02 × 10²⁶ kg',
    temperature: 'Átlagosan kb. −200 °C az 1 bar nyomású légköri szinten',
    composition: 'Jégóriás: belsejében vízben, ammóniában és metánban gazdag sűrű anyag és kőzetmag található.',
    atmosphere: 'Elsősorban hidrogén és hélium, kisebb mennyiségű metánnal.',
    sunDistance: 'Átlagosan 4515 millió km',
    orbit: 'Kb. 165 földi év a Nap körül.',
    additional: 'Legnagyobb holdja a Triton; a bolygónak halvány gyűrűi is vannak. A Neptunuszt 1846-ban matematikai számítások alapján találták meg. Légkörében a szelek sebessége meghaladhatja a 2000 km/h-t.',
    sources: [planetFactSheet, { label: 'NASA: Neptunusz', url: 'https://science.nasa.gov/neptune/neptune-facts/' }],
  },
};
