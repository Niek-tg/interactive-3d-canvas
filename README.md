# Interactive 3D canvas

Bekijk een geëxtrudeerd logo in 3D, of open je eigen SVG-, STL- of glTF-bestand. Alles gebeurt lokaal in de browser; er wordt niets geüpload.

**Live:** https://niek-tg.github.io/interactive-3d-canvas/

![Screenshot van de viewer](docs/screenshot.png)

## Gebruik

- **Draaien:** sleep met de muis of met één vinger.
- **Zoomen:** scrollen, knijpen met twee vingers, of `+` / `-` op het toetsenbord.
- **Toetsenbord:** focus de viewer met Tab en gebruik de pijltjestoetsen om te draaien.
- **Eigen bestand:** sleep een bestand op de viewer of kies er een via *Bestand kiezen*.
  - `.svg` wordt geëxtrudeerd (vlakken en gaten blijven intact),
  - `.stl` (ASCII en binair) wordt direct getoond,
  - `.gltf` / `.glb` wordt als mesh geladen.
- **Terug naar logo:** de knop verschijnt zodra je een eigen bestand hebt geopend.

Een ongeldig bestand levert een Nederlandse foutmelding op en laat het huidige model staan. Bestanden boven 20 MB en modellen met meer dan 300.000 driehoeken worden geweigerd. `.gltf` met losse externe buffers wordt niet ondersteund (gebruik `.glb` of een `.gltf` met ingebedde data); dat is een bewuste beperking van de lokale, uploadvrije werking.

## Techniek

Alles draait op **three.js** (`WebGLRenderer`, `SVGLoader`, `ExtrudeGeometry`, `OrbitControls`); D3 is als renderer verdwenen. Elk model heeft nu een echte dieptebuffer in plaats van een painter's-algorithm.

| Onderdeel | Keuze |
|---|---|
| Renderer | `WebGLRenderer`, alpha 0 (de achtergrond is CSS), ACES tone mapping, DPR ≤ 2 |
| Belichting | key/fill/rim + hemisphere + procedurele `RoomEnvironment` via `PMREMGenerator` (geen HDRI-download) |
| Camera | `PerspectiveCamera` 30° (34° portret), vaste pose, afstand corner-geprojecteerd uit de bounding box (`src/lib/framing.ts`) |
| Modelnormalisatie | max. dimensie = 1, gecentreerd op x/z, onderkant op `y = 0`, 0.06 erboven (`src/lib/model.ts`) |
| SVG → 3D | `SVGLoader` → `ExtrudeGeometry` met bevel; logolagen houden hun eigen z-hoogte (`src/lib/logo.ts`) |
| STL / glTF | `STLLoader` / `GLTFLoader`, lazy via dynamic import |
| Achtergrond, vloer, particles | CSS-gradient + dotgrid; shadow-only vlak, contact-ellips en vervagend grid; 300 stofdeeltjes (`src/lib/stage.ts`) |

### Bewuste afwijkingen van het ontwerp (DESIGN-v2)

- **`PCFSoftShadowMap` bestaat niet meer in three r187** (verwijderd in r186). De schaduw gebruikt `PCFShadowMap`; `shadow.radius` heeft daar geen effect, dus de schaduw is iets scherper dan de spec-aanname.
- **Bevelde logogeometrie** (~7.8k driehoeken) in plaats van de 4k uit PLAN.md, conform §12 van de spec.
- **Bundelbudget niet gehaald.** De initiële JS is 672.78 kB raw / **172.42 kB gzip** (gzip -9: 169.6 kB), boven het budget van 155 kB gzip uit DESIGN-v2 §11. Three.js core alleen is al 130 kB gzip, `SVGLoader` 17.9 kB en `OrbitControls` 8.6 kB; het logo kan niet zonder SVGLoader. `STLLoader` (1.4 kB gzip) en `GLTFLoader` (13.6 kB gzip) zitten in losse, lazy chunks.
- **Idle-animatie** is drift (11 s) plus bob (7.5 s), start 1.2 s na de laatste interactie, helemaal uit bij `prefers-reduced-motion`; deeltjes drijven alleen mee als die voorkeur niet op `reduce` staat.

## Toegankelijkheid

- De viewer-canvas is met Tab bereikbaar, heeft een `aria-label` en een zichtbare focus-ring; pijltjestoetsen draaien, `+`/`-` zoomen.
- De verborgen file-input heeft het `hidden`-attribuut (dus `display: none`) en is daarmee geen tab-stop; de zichtbare knop opent de picker. Getest met Tab door de pagina en via de accessibility tree (geen tweede "Choose File").
- Status- en foutmeldingen staan buiten de stage met `role="status"` / `role="alert"`.

## Lokaal draaien

Met [mise](https://mise.jdx.dev) krijg je de juiste versies van Node.js en pnpm: `mise install`. Met `mise run check` draai je alle controles.

```bash
pnpm install
pnpm dev      # http://localhost:5173/interactive-3d-canvas/
pnpm test     # Vitest: logo-extrusie, STL-parser, modelnormalisatie, camera-fit en rotatie-matrix
pnpm build    # typecheck + productiebuild
```

## Logo en merkrecht

Het gebruikte bestand `src/assets/logo.svg` is **geen officieel vectorbestand**. Er is geen publiek verifieerbaar officieel Alliander-SVG gevonden: `alliander.com/assets/logo.svg` geeft 404 en de beeldbank vraagt een login. De SVG is een reconstructie van de publiek geserveerde PNG (`https://www.alliander.com/assets/logo.png`): de vlakken zijn overgetekend en de witte lettercontouren zijn uit die PNG getraceerd. Daarom heet het startmodel in de app ook "Logo (reconstructie)".

Het Alliander-logo, de naam en de beeldmerken zijn eigendom van Alliander. Dit is een persoonlijke demo, geen officiële uiting en geen door Alliander goedgekeurd gebruik. Gebruik van het logo in een publieke, commerciële of merkgebonden context vraagt toestemming van Alliander en een goedgekeurd vectorbestand. De app zelf heet daarom neutraal **interactive-3d-canvas**; `#005576` is alleen een UI-accent.

## Openstaande punten

- Officieel vectorbestand en toestemming van Alliander ontbreken (zie hierboven).
- De initiële bundel is groter dan het budget uit DESIGN-v2 §11 (zie hierboven).
- Echte iOS Safari en Android Chrome zijn niet op hardware getest; de gebaren zijn met geëmuleerde touch-events in Chromium gecontroleerd.
- `PCFShadowMap` in plaats van de verwijderde `PCFSoftShadowMap` (zie hierboven).
