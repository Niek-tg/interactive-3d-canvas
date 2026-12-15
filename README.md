# Alliander 3D

Bekijk het Alliander-logo als geëxtrudeerd 3D-model, of open je eigen SVG-, STL- of glTF-bestand. Alles gebeurt lokaal in de browser; er wordt niets geüpload.

**Live:** https://niek-tg.github.io/alliander-3d/

![Screenshot van de viewer](docs/screenshot.png)

## Gebruik

- **Draaien:** sleep met de muis of met één vinger.
- **Zoomen:** scrollen, knijpen met twee vingers, of `+` / `-` op het toetsenbord.
- **Toetsenbord:** focus de viewer met Tab en gebruik de pijltjestoetsen om te draaien.
- **Eigen bestand:** sleep een bestand op de viewer of kies er een via *Bestand kiezen*.
  - `.svg` wordt geëxtrudeerd (vlakken en gaten blijven intact),
  - `.stl` (ASCII en binair) wordt direct getoond,
  - `.gltf` / `.glb` wordt als driehoeksmesh geladen.
- **Terug naar logo:** de knop verschijnt zodra je een eigen bestand hebt geopend.

Een ongeldig bestand levert een Nederlandse foutmelding op en laat het huidige model staan. Modellen met meer dan 300.000 driehoeken worden geweigerd.

## Techniekkeuze

De opdracht schreef D3 voor, het vooronderzoek adviseerde three.js. Beslispunt ligt bij de opdrachtgever; tot die beslissing is **D3 de renderer** gebleven:

| Onderdeel | Keuze |
|---|---|
| Projectie | Eigen orthografische projectie (`src/lib/geometry.ts`): yaw om de Y-as, pitch om de X-as, `z` bepaalt de diepte. |
| Tekenen | Canvas 2D, aangestuurd via `d3-selection`; kleur/shading via `d3-color`. Achtervlakken worden in een aparte pass eerst geschilderd, daarna de voorvlakken, elk back-to-front gesorteerd en flat-shaded. |
| Extrusie | `earcut` voor de kapvlakken (inclusief gaten), eigen wandtriangulatie (`src/lib/extrude.ts`). |
| SVG-parsing | `svgpath` normaliseert het pad (arcs → cubics), eigen flattening en ring/hole-detectie (`src/lib/svg-path.ts`). |
| STL | Eigen parser voor ASCII en binair (`src/lib/stl.ts`). |
| glTF/GLB | Eigen minimale parser: GLB-container, accessors, node-transformaties (`src/lib/gltf.ts`), lazy geladen. |

Gevolg: geen 3D-engine in de bundel (hoofdbundel ≈ 24 kB gzip), maar ook geen z-buffer. De renderer gebruikt een painter's algorithm met laagbanden voor de gestapelde logolagen; bij sterk doorkruisende of in elkaar grijpende modellen kan de dieptevolgorde plaatselijk afwijken. Bij een keuze voor three.js later vervalt die beperking, maar dan verdwijnt ook de D3-renderer.

Overige keuzes:

- **Accentkleur** `#005576`, een donkerblauw uit het kleurenpalet van alliander.com. De huisstijl van die site is groen/oranje; er is geen publiek merkkleur-Blauw gedocumenteerd, dus dit is de dichtstbijzijnde blauwtint uit hun eigen CSS.
- **Geen auto-rotatie**: niets beweegt zonder invoer van de gebruiker; `prefers-reduced-motion` schakelt alle overgangen uit.
- **`touch-action: none`** staat alleen op het canvas, niet op de pagina.
- **Lazy parsers**: STL- en glTF-parsers zitten in aparte chunks en worden pas bij gebruik geladen.

## Lokaal draaien

```bash
pnpm install
pnpm dev      # http://localhost:5173/alliander-3d/
pnpm test     # Vitest: extrusie, SVG-flattening, STL- en glTF-parsers, projectie
pnpm build    # typecheck + productiebuild
```

## Logo en merkrecht

Het gebruikte bestand `src/assets/logo.svg` is **geen officieel vectorbestand**. Er is geen publiek verifieerbaar officieel Alliander-SVG gevonden: `alliander.com/assets/logo.svg` geeft 404 en de beeldbank vraagt een login. De SVG is een reconstructie van de publiek geserveerde PNG (`https://www.alliander.com/assets/logo.png`): de vlakken zijn overgetekend en de witte lettercontouren zijn uit die PNG getraceerd. Dat is zichtbaar aan de licht getrapte letterranden.

Het Alliander-logo, de naam en de beeldmerken zijn eigendom van Alliander. Dit is een persoonlijke demo, geen officiële uiting en geen door Alliander goedgekeurd gebruik. Gebruik van het logo in een publieke, commerciële of merkgebonden context vraagt toestemming van Alliander en een goedgekeurd vectorbestand.

## Openstaande punten

- Officieel vectorbestand en toestemming van Alliander ontbreken (zie hierboven).
- Openstaande beslissing: D3 aanhouden of alsnog three.js gebruiken.
- De painter's algorithm kan bij extreme camerahoeken kleine diepte-artefacten geven; bij de logolagen is dat met laagbanden en een aparte achtervlak-pass opgelost.
- `.gltf` met losse externe buffers wordt niet ondersteund (gebruik `.glb` of een `.gltf` met ingebedde data); dat is een bewuste beperking van de lokale, uploadvrije werking.
