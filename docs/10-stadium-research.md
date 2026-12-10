# STADIA — Famous Stadium Research (models & surroundings)

Researched 2026-12-10 for the 10 **unofficial approximate** stadium models. The research covered:
- **Public sources:** Wikipedia (EN/DE/IT), club and architect pages.
- **OpenStreetMap:** stadium and pitch outlines fetched through Overpass. A minimum-area rectangle fit gives each pitch's orientation and the outer size.
- **Nominatim:** the OpenStreetMap place search, used to geocode landmarks for direction and distance.

StadiumDB was not readable (HTTP 403).

**How it is used**
- **Stadium models:** seat colours, tiers, capacity, roof and facade colours, and signature-feature dimensions → `packages/stadium-geometry/src/famous-stadiums.ts` and `apps/web/src/components/stadium/scene/features.tsx`.
- **Surroundings:** pitch orientation, density, building heights and colours, landmarks, parks, water and hills → `apps/web/src/components/stadium/environment/presets.ts`.

**What it is not:** an official seating plan or a survey-accurate model. Blocks, rows and seat numbers are generated. Landmarks are simple masses (boxes, green areas, water, hills) placed at their real direction and approximate distance.

## Per stadium (values used → source notes)

| Stadium | Pitch axis | Tiers / capacity used | Seats | Roof / facade | Signature feature | Surroundings used |
|---|---|---|---|---|---|---|
| **Camp Nou** | 158° (OSM) | 3 / 99,354 (pre-rebuild; now 62,652 licensed, ~105k by 2028) | Maroon tiers 1 & 3, blue tier 2 (est; "Més que un club" lettering not modelled) | Open now (ring roof under construction); light concrete terraces | Open bowl + floodlight masts | Dense cream/ochre 6–10-storey blocks on a diagonal grid; Diagonal towers NE 1–1.4 km; Torre Melià W 1.2 km; Pedralbes gardens NW; Collserola/Tibidabo 4.7 km N (~510 m); Montjuïc 4 km ESE |
| **Wembley** | 90° | 3 / 90,000 | Red (est) | Silver-grey cladding, white/silver roof | Arch 133 m high, 315 m span, 22° lean to the N (OSM height 134) | Brick suburbs 2–3 storeys; Wembley Park towers N/E (30–75 m); OVO Arena NW 0.3 km; Olympic Way N; Barn Hill 1.7 km N |
| **Santiago Bernabéu** | 4° | 4 / 83,186 | Light grey + dark accents (est; post-2024 seats unconfirmed) | Stainless-steel louvre skin; white PTFE retractable roof | Steel skin | Brick/beige 6–10 storeys on a grid; AZCA SW 0.5–0.8 km (Torre Picasso 157 m); KIO towers 1.5 km N; Cuatro Torres 2.9 km N (225–250 m) |
| **Old Trafford** | 70° | 2 (3 in SAF Stand) / 74,158 | Red `#DA291C` | Grey/silver cladding, white trusses | — | Red-brick terraces + sheds; Bridgewater Canal N (~0.2 km); Ship Canal/Salford Quays NNW 0.8–1.2 km; IWM North NW; city centre ENE 3 km (Beetham 169 m); cricket ground SSE 0.8 km |
| **Anfield** | 40° | 2 (Kop single tier) / 61,276 | Red `#C8102E` | Grey cladding + red brick | — | 2-storey red-brick terraces on a grid; Stanley Park N; Goodison Park NNW 0.95 km; city centre SW 3–3.6 km |
| **Allianz Arena** | 164° | 3 / 75,024 | Red/white (since 2018) | ETFE cushion skin: white by day, red at night; translucent roof | Cushion facade (~2,760–2,784 panels) | Open heath, A9 motorway E, esplanade over the car park S (~600 × 133 m), Fröttmaninger Berg SE, church ESE, Alps far S |
| **Signal Iduna Park** | 172° | 2 / 81,365 (incl. standing) | Yellow/black (est) | Grey/black; roof hung from pylons | 8 yellow pylons, 62 m, 2 per side | 4–5-storey Kreuzviertel; Westfalenhallen NE 0.7 km; Florianturm 208 m ENE 1.8 km; Rote Erde adjacent; Westfalenpark E; B1 to the N |
| **San Siro** | 22° | 3 / 75,817 | Red/blue/orange/green by sector | Grey concrete; translucent roof on red girders | 11 ramp towers (4 corners + 2 per short side + 3 on one long side), red girders | 5–8-storey ochre/brick blocks; Ippodromo racecourse S/SE; CityLife towers 2.6 km E (175–209 m); Monte Stella NNE; car park W |
| **Maracanã** | 31° | 1 (since 2013) / 73,139 | Yellow/blue/white | Concrete ring; white membrane ring roof | Ring roof | Dense pastel 3–12 storeys; Maracanãzinho SSE; UERJ WNW; Quinta da Boa Vista NNE; canal S; Tijuca massif WSW (1,021 m); Corcovado SSE (~700 m); Guanabara Bay NE |
| **Estadio Azteca** | 7° | 3 / 87,523 (2026 renovation) | Red/white/grey (2026, single report) | Grey concrete; cantilever roof ring | — | Low pastel concrete houses 2–4 storeys; car parks ringing the stadium; Calzada de Tlalpan E; Ajusco volcano SW (far) |

## Caveats

1. **Heights:**
   - **Sourced:** Allianz 50 m, Wembley roof 52 m, Dortmund pylons 62 m.
   - **Estimated:** all others. The Bernabéu's 60 m is a 2016 plan figure.
2. **Outer sizes:** OpenStreetMap site outlines may include forecourts, and the Camp Nou polygon looks too small. The models are generated from bowl parameters instead, and roughly match.
3. **Camp Nou is under reconstruction.** The model shows the classic open three-tier bowl; the new ring roof is not modelled.
4. **Seat colours and lettering** for Bernabéu, Wembley and Azteca are estimates. Seat-mosaic lettering, such as "Més que un club" or "Stretford End", is not modelled.
5. **Landmark massing is approximate:** boxes sized to the reported height and approximate footprint.
6. **Far landmarks are moved in.** Hills beyond the camera's range (the Alps, Ajusco) are placed at about 12.5 km so they stay visible; their direction is correct.
7. **Licensing:** these remain unofficial models with real names. Selling real tickets needs each venue's licence and official seating plan.

## Sources

- **Camp Nou:** https://en.wikipedia.org/wiki/Camp_Nou · https://www.fcbarcelona.com/club/facilities/card/new-camp-nou-characteristics · https://stadiumdb.com/news/2024/08/spain_camp_nou_will_regain_the_clubs_motto_and_get_a_skywalk
- **Wembley:** https://en.wikipedia.org/wiki/Wembley_Stadium · https://populous.com/project/wembley-stadium
- **Bernabéu:** https://en.wikipedia.org/wiki/Santiago_Bernab%C3%A9u_Stadium · https://www.dezeen.com/2024/08/07/santiago-bernabeu-real-madrid-stadium-gmp-architekten/ · https://www.architecturalrecord.com/articles/16978-real-madrids-fabled-home-scores-a-winning-revamp
- **Old Trafford:** https://en.wikipedia.org/wiki/Old_Trafford
- **Anfield:** https://en.wikipedia.org/wiki/Anfield · https://www.liverpoolfc.com/news/anfield-road-expansion-update-300-tonne-roof-truss-be-installed
- **Allianz Arena:** https://en.wikipedia.org/wiki/Allianz_Arena · https://de.wikipedia.org/wiki/Allianz_Arena · https://www.muenchen.de/en/sights/allianz-arena-stadium-munich-frottmaning · https://www.herzogdemeuron.com/?p=6947
- **Signal Iduna Park:** https://en.wikipedia.org/wiki/Westfalenstadion · https://de.wikipedia.org/wiki/Signal_Iduna_Park · https://www.bvb.de/eng/BVB/Signal-Iduna-Park
- **San Siro:** https://en.wikipedia.org/wiki/San_Siro · https://it.wikipedia.org/wiki/Stadio_Giuseppe_Meazza · https://structurae.net/en/structures/stadio-giuseppe-meazza · https://archeyes.com/san-siro-stadium-cugini-stacchini-ragazzi-hoffer/
- **Maracanã:** https://en.wikipedia.org/wiki/Maracan%C3%A3_Stadium · https://www.sbp.de/en/project/stadium-maracana-estadio-jornalista-mario-filho/
- **Azteca:** https://en.wikipedia.org/wiki/Estadio_Azteca · https://www.tvazteca.com/aztecadeportes/el-estadio-azteca-inicia-colocacion-de-butacas-rumbo-a-su-reinauguracion-rumbo-al-mundial-de-2026
- **OpenStreetMap:** stadium and pitch ways for each venue (way ids recorded in the research notes), queried through Overpass; landmarks through Nominatim.

## Accuracy pass (2026-12-10)

**Method**
- **Progressive rake:** each row's riser is computed from the Green Guide sightline formula N = (C + R)(D + T) / D − R. Front rows are shallow and back rows steeper, the way real stands are designed. A constant steep rake had made every model 30–60% too tall.
- **Per-stand tiers and real stand names:**
  - Old Trafford: three-tier Sir Alex Ferguson Stand, single-tier Sir Bobby Charlton Stand.
  - Anfield: three-tier Main Stand, single-tier Kop.
  - Dortmund: single-tier Südtribüne.
  - San Siro: third ring missing on the east stand by the racecourse (per Wikipedia and Webuild).
  - Each stand is built with its own depth, height and roof.
- **Deeper cantilevers** (upper tiers overhang the tier below by up to ~14 m) and **true asymmetric footprints**, measured from the furthest seats on each side.
- **New references:**
  - Camp Nou 250 × 220 m and 48 m (FC Barcelona official).
  - San Siro width 190 m (Structurae).
- **Tests (164 passing):**
  - capacity within ±20%;
  - footprint within ±20% (measured references) or ±30% (estimates);
  - height within ±30% where a height is known;
  - every row meets its sightline target.

**Results** (model ÷ real)

| Stadium | Capacity | Length | Width | Top of seating vs height | Notes |
|---|---|---|---|---|---|
| Camp Nou | 0.93 | 1.12 | 1.08 | 61 m vs 48 m official (1.27) | Over in height. Matching 48 m would need sightlines far below 30 mm; this model uses a documented 30 mm target |
| Wembley | 0.98 | 0.77* | 0.76* | 49 m vs 52 m roof | *Reference is a rough estimate from the circumference (includes podium) |
| Santiago Bernabéu | 0.98 | 1.06 | 1.00 | 60 m vs ~60 m | |
| Old Trafford | 0.91 | 0.94 | 0.93 | 53 m vs ~42 m (est.) | Seated NE/NW quadrants added; deeper East, West and Sir Bobby Charlton stands |
| Anfield | 0.88 | 0.93 | 1.00 | 50 m vs ~45 m (est.) | |
| Allianz Arena | 0.91 | 1.03 | 1.00 | 50 m vs 50 m | |
| Signal Iduna Park | 0.87 | 0.96 | 0.95 | 46 m vs ~40 m roof (est.) | Capacity includes the standing terrace in reality |
| San Siro | 0.91 | 1.04 | 1.06 | 59 m vs ~55 m (est.) | |
| Maracanã | 1.06 | 0.95 | 0.94 | 19 m seating, roof ~30 m | |
| Estadio Azteca | 0.96 | 0.97 | 0.95 | 55 m vs ~45 m (est.) | |

## Detail pass (2026-12-10)

- **Roofs:** each stand's roof deck is now curved (rising towards the back with a slight camber), with a triangular girder along the leading edge and a back-span girder over the outer wall. `roofShape: "FLAT"` keeps a straight deck.
- **Seat lettering:** `structure.seatText` rasterises text onto a section's seat grid (left → right as seen from the pitch, front row = bottom of the letters).
  - **Camp Nou:** "MÉS QUE UN CLUB" in yellow on the blue middle tier of the East (Lateral) stand, rows 3–16. Sources: [Football Ground Guide](https://footballgroundguide.com/clubs/fc-barcelona), [StadiumDB](https://stadiumdb.com/stadiums/esp/camp_nou). The exact rows are a modelling choice, and the rebuild may change the seat design.
  - **Old Trafford:** not added. Its well-known "MANCHESTER UNITED" lettering is on the East Stand facade, and no reliable source confirmed seat lettering.
- **Old Trafford corners:** the seated three-tier NE and NW quadrants that wrap the Sir Alex Ferguson Stand into the East Stand and Stretford End are now their own sections. The SE and SW corners stay closed walls, as in reality (no seated quadrants there). Quadrant widths (±9° of the diagonal) are an estimate.

**Still simplified**
- Roofs have no individual trusses, cables or glazing panels.
- The unseated corners of separate-stand grounds (Anfield, Old Trafford SE/SW) are plain walls.
- Seat-level geometry is generated, not the venue's official block, row and seat plan.

## Features from the reference prototype (2026-12-10)

The user supplied a standalone Three.js prototype (`stadia-3d/index.html`). These of its per-stadium features are now in the app. Its seat lettering and colour schemes are **taken from the prototype and not independently verified**, except Camp Nou's motto (see above).

| Stadium | Added |
|---|---|
| Camp Nou | Construction works: 4 tower cranes, scaffolding on the top tier, steel roof ring on columns (no roof deck yet) |
| Santiago Bernabéu | Blue seats with "REAL MADRID" (Lateral Este, tier 3); retractable roof (10 panels, **Close roof** button); 360° LED ring under the roof edge |
| Old Trafford | "MANCHESTER UNITED" (Sir Alex Ferguson Stand, tier 3), "STRETFORD END" (Stretford End, tier 2) |
| Anfield | "L.F.C." on the Kop |
| Allianz Arena | "MIA SAN MIA" and "FC BAYERN MÜNCHEN" (top tier, both long sides) |
| Signal Iduna Park | Black "BORUSSIA DORTMUND" and "BVB 09" on yellow (upper tier, long sides) |
| San Siro | Sector colours: red (Tribuna Rossa), orange (Tribuna Arancio), green (Curva Nord), blue (Curva Sud) |
| Maracanã | Seeded mix of yellow, blue and white seats; more blue towards the back rows |
| Estadio Azteca | Red seats with a white top band |
| Wembley | Support cables from the arch to the north roof |
| All roofed stadiums (except the Bernabéu) | Two screens under the roof at the goal ends, showing STADIA branding (no fake match score) |
| Explorer | Find a seat by its ID (full code or e.g. `N3-B02-R05-S011`) |

**Not taken from the prototype**
- "Simulate 300 live updates": it marks random seats as sold, which is fake availability and against the brief.
- "Book selected": it marks seats as sold without a real booking.
- Evening lighting, a hospitality tier, the cricket pitch option for famous venues, and the in-page sightline obstruction check (planned for Phase 6).

## Explorer engine switched to the STADIA 3D prototype (2026-12-10)

The explorer (`/stadiums/[key]`, `/events/[slug]/seats`) now renders with the user-supplied prototype's engine, ported to TypeScript and three r187: `apps/web/src/components/stadia3d/engine.ts`. The prototype's stadium models, seats, roofs, facades, works, lighting (day / evening / night), shadows and camera are used as written. The app's hover preview, seat view, INR pricing with GST, 2D map, seat search and booking panel run on top of it.

- **Seat IDs** now follow the prototype: `S03-L-10-012` (stand + block, tier, row, seat), prefixed with the venue code (e.g. `OTR-S03-L-10-012`).
- **Removed from the prototype** (they break the brief's no-fake-data rule): random sold/held seats, "Book selected", "Simulate 300 live updates", and the invented match score on the scoreboards.
- **Not yet ported:** the prototype's in-page geometry checks and the sightline obstruction ray test.
- **The landing-page and sign-in backgrounds** still use the earlier renderer (`components/stadium/`), as does the `@stadia/stadium-geometry` package and its 166 tests.

**Important for Phase 4:** the explorer's seats no longer come from `@stadia/stadium-geometry`, which the API was meant to use to save seat inventory. Before Phase 4, either:
1. move the engine's seat generation into the geometry package with tests (recommended), or
2. keep the geometry package as the source of truth and make the engine read from it.

## City surroundings restored on the new engine (2026-12-10)

The researched surroundings (`apps/web/src/components/stadium/environment/presets.ts`) now render around the
STADIA 3D engine's stadiums. The stadium models were not changed.

- `environment/build-city.ts` is the city generator as a plain Three.js builder (`buildCity`); the R3F `<City>`
  component is now a thin wrapper around it.
- The engine gained `setSurroundings()` (environment only): adds the city group, hides the engine's plain ground,
  extends the draw distance to 14 km and the fog to 1.1–6.5 km by day (0.7–3.6 km at night) so hills show,
  and lights windows in the evening (55%) and at night.
- The city leaves a clear area sized from the engine's own seat extents plus 8 m, then the preset's plaza.
- **Orientation:** the presets were written for the old model's frame. Comparing named stands between the old and
  new models showed four venues where the engine puts a named stand on the opposite side: Camp Nou and San Siro
  (sides swapped), Signal Iduna Park (ends swapped), and Anfield (both). For those, the city is mirrored on that axis
  so landmarks stay on the correct side of each named stand (e.g. Stanley Park beside the right stand at Anfield).
  A mirrored city keeps the scene internally consistent; it does not fix the engine's stand placement itself.
- Aurora Arena and Marina Oval have no city preset and keep the plain ground.
