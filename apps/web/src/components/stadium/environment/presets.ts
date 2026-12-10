import type { EnvironmentSpec } from "./types";

/**
 * Surroundings per venue — stylised and approximate. Values come from web research (Wikipedia,
 * club/architect sites, OpenStreetMap outlines and Nominatim geocoding); sources and caveats in
 * docs/10-stadium-research.md. Bearings are compass degrees from the stadium centre; distances in metres.
 * Landmarks are represented by simple massing (boxes, green areas, water, hills), not detailed models.
 */
export const ENVIRONMENTS: Record<string, EnvironmentSpec> = {
  // Les Corts, Barcelona. Pitch axis 158°. Cream/ochre 6–10 storey blocks; Diagonal towers NE; Collserola N; Montjuïc ESE.
  "camp-nou": {
    pitchBearing: 158, density: "dense-urban", storeys: [6, 10], street: "grid", gridBearing: 135, plaza: 45,
    buildingColors: ["#d9c9a7", "#cdb892", "#e4d7bd", "#c2a684", "#b98f6b", "#d6c4a2"],
    towers: [
      { bearing: 45, distance: [1000, 1400], count: 5, height: [70, 110], name: "Avinguda Diagonal / L'Illa towers", color: "#b9c6cf" },
      { bearing: 270, distance: [1150, 1250], count: 1, height: [85, 95], width: [30, 36], name: "Torre Melià", color: "#c9cfd4" },
    ],
    parks: [
      { bearing: 135, distance: 240, radius: 55, name: "Jardins de Bacardí" },
      { bearing: 45, distance: 330, radius: 80, name: "Jardins de la Maternitat" },
      { bearing: 315, distance: 700, radius: 160, name: "Palau de Pedralbes gardens" },
      { bearing: 315, distance: 270, radius: 70, name: "Cementiri de les Corts" },
    ],
    hills: [
      { bearing: 0, distance: 4700, height: 510, width: 9000, color: "#5f7149" },   // Collserola / Tibidabo
      { bearing: 112, distance: 4000, height: 180, width: 1800, color: "#6b7a52" }, // Montjuïc
    ],
    sun: { bearing: 190, elevation: 55 }, caption: "Les Corts, Barcelona — dense cream-stone blocks, Collserola hills to the north",
  },

  // Wembley Park, NW London. Pitch E–W. Suburban brick semis + new 8–25 storey Wembley Park blocks N/E; Barn Hill N.
  wembley: {
    pitchBearing: 90, density: "suburban", storeys: [2, 3], street: "organic", gridBearing: 20, plaza: 70,
    buildingColors: ["#8f4f3c", "#a0614a", "#b27455", "#c9c1b3", "#8d8f93"],
    towers: [
      { bearing: 0, distance: [450, 900], count: 10, height: [30, 75], width: [24, 40], name: "Wembley Park residential blocks", color: "#b8a596" },
      { bearing: 70, distance: [400, 800], count: 7, height: [30, 65], width: [24, 40], name: "Wembley Park east blocks", color: "#c3b3a0" },
      { bearing: 315, distance: [290, 320], count: 1, height: [22, 26], width: [95, 105], name: "OVO Arena Wembley", color: "#9aa3ab" },
      { bearing: 270, distance: [300, 340], count: 2, height: [14, 18], width: [70, 90], name: "London Designer Outlet", color: "#c9c4b8" },
    ],
    parking: [
      { bearing: 0, distance: 500, width: 40, length: 620, angle: 0, name: "Olympic Way" },
      { bearing: 60, distance: 420, width: 130, length: 280, name: "Event car parks" },
    ],
    hills: [{ bearing: 0, distance: 1700, height: 55, width: 1400, color: "#5d7a45" }], // Barn Hill
    sun: { bearing: 185, elevation: 45 }, caption: "Wembley Park, London — brick suburbs, new towers on Olympic Way",
  },

  // Chamartín, Madrid. Pitch ~N–S. Brick/beige 6–10 storeys; AZCA SW, KIO + Cuatro Torres N.
  bernabeu: {
    pitchBearing: 4, density: "dense-urban", storeys: [6, 10], street: "grid", gridBearing: 4, plaza: 22,
    buildingColors: ["#a8644a", "#b97b5c", "#d8c8a8", "#c9b496", "#8e5a46", "#e2d6c2"],
    towers: [
      { bearing: 210, distance: [500, 850], count: 7, height: [80, 157], name: "AZCA business district", color: "#9eb0c2" },
      { bearing: 0, distance: [1450, 1550], count: 2, height: [110, 116], width: [34, 38], spread: 3, name: "Puerta de Europa (KIO)", color: "#7f93a6" },
      { bearing: 0, distance: [2800, 3000], count: 4, height: [225, 250], width: [42, 48], spread: 4, name: "Cuatro Torres", color: "#a9bfd3" },
    ],
    sun: { bearing: 195, elevation: 58 }, caption: "Paseo de la Castellana, Madrid — Cuatro Torres on the northern skyline",
  },

  // Trafford, Manchester. Pitch axis 70°. Red-brick terraces S/SE, sheds W/NW; Salford Quays NNW; Bridgewater Canal N.
  "old-trafford": {
    pitchBearing: 70, density: "urban", storeys: [1, 3], street: "organic", gridBearing: 70, plaza: 55,
    buildingColors: ["#8c4a36", "#9a5a44", "#7a7e84", "#a3a19c", "#6e4a3a", "#8b95a0"],
    towers: [
      { bearing: 337, distance: [900, 1250], count: 9, height: [55, 100], name: "Salford Quays / MediaCityUK", color: "#a9b9c8" },
      { bearing: 67, distance: [2900, 3200], count: 4, height: [90, 169], name: "Manchester city centre (Beetham Tower)", color: "#8fa0b1" },
      { bearing: 315, distance: [880, 920], count: 1, height: [30, 34], width: [50, 60], name: "Imperial War Museum North", color: "#b5b8bc" },
    ],
    water: [
      { bearing: 20, distance: 230, width: 16, length: 1800, angle: 110, name: "Bridgewater Canal" },
      { bearing: 337, distance: 800, width: 110, length: 1600, angle: 70, name: "Manchester Ship Canal / Quays" },
    ],
    parks: [{ bearing: 157, distance: 800, radius: 110, name: "Emirates Old Trafford (cricket)" }],
    parking: [{ bearing: 20, distance: 330, width: 90, length: 260, name: "Car parks" }, { bearing: 270, distance: 330, width: 90, length: 200 }],
    sun: { bearing: 185, elevation: 42 }, caption: "Trafford, Greater Manchester — canal and Salford Quays to the north",
  },

  // Anfield, Liverpool. Pitch axis 40°. 2-storey red-brick terraces; Stanley Park N; Goodison NNW; city centre SW.
  anfield: {
    pitchBearing: 40, density: "suburban", storeys: [2, 2], street: "grid", gridBearing: 40, plaza: 20,
    buildingColors: ["#93432f", "#a14d36", "#874030", "#b0603f", "#7c3b2b", "#9b5038"],
    parks: [{ bearing: 0, distance: 600, radius: 320, name: "Stanley Park" }],
    towers: [
      { bearing: 337, distance: [930, 970], count: 1, height: [26, 30], width: [140, 160], name: "Goodison Park", color: "#5b6c8f" },
      { bearing: 225, distance: [3000, 3600], count: 5, height: [60, 138], name: "Liverpool city centre", color: "#9aa8b5" },
    ],
    sun: { bearing: 185, elevation: 42 }, caption: "Anfield, Liverpool — red-brick terraces, Stanley Park to the north",
  },

  // Fröttmaning, Munich. Pitch axis 164°. Open heath, A9 motorway E, car-park esplanade S, landfill hill SE.
  "allianz-arena": {
    pitchBearing: 164, density: "edge-of-city", storeys: [1, 3], street: "motorway", gridBearing: 164, plaza: 110,
    buildingColors: ["#d3cfc4", "#b9b6ad", "#e2ddd0"],
    groundColor: "#7f8a62",
    parking: [
      { bearing: 180, distance: 310, width: 133, length: 600, angle: 90, name: "Esplanade over the car park" },
      { bearing: 90, distance: 520, width: 32, length: 2400, angle: 0, name: "A9 motorway" },
    ],
    parks: [{ bearing: 0, distance: 650, radius: 420, name: "Fröttmaninger Heide" }, { bearing: 270, distance: 750, radius: 420, name: "Fröttmaninger Heide" }],
    hills: [
      { bearing: 135, distance: 750, height: 45, width: 900, color: "#7d8f5c" },      // Fröttmaninger Berg (landfill hill)
      { bearing: 180, distance: 12500, height: 2400, width: 32000, color: "#8696a6" }, // Alps (far)
    ],
    towers: [{ bearing: 112, distance: [380, 420], count: 1, height: [12, 16], width: [16, 20], name: "Heilig-Kreuz-Kirche", color: "#e6e0d2" }],
    sun: { bearing: 190, elevation: 48 }, caption: "Fröttmaning heath, Munich — motorway, esplanade and open fields",
  },

  // Dortmund. Pitch axis 172°. Kreuzviertel 4–5 storeys N/NW; Westfalenhallen NE; Florianturm ENE; Westfalenpark E.
  "signal-iduna-park": {
    pitchBearing: 172, density: "urban", storeys: [4, 5], street: "grid", gridBearing: 10, plaza: 55,
    buildingColors: ["#d8cdb8", "#c8b9a3", "#a9a196", "#e3dacb", "#8f8a84"],
    towers: [
      { bearing: 67, distance: [1780, 1820], count: 1, height: [205, 210], width: [10, 12], name: "Florianturm", color: "#d0d4d8" },
      { bearing: 45, distance: [650, 800], count: 3, height: [18, 26], width: [80, 120], name: "Westfalenhallen", color: "#a7adb3" },
      { bearing: 0, distance: [2600, 2900], count: 4, height: [50, 90], name: "City centre", color: "#9aa7b3" },
    ],
    parks: [
      { bearing: 67, distance: 260, radius: 75, name: "Stadion Rote Erde" },
      { bearing: 90, distance: 1750, radius: 420, name: "Westfalenpark" },
      { bearing: 180, distance: 950, radius: 380, name: "Woods to the south" },
    ],
    parking: [{ bearing: 0, distance: 480, width: 30, length: 2200, angle: 90, name: "B1 Ruhrschnellweg" }, { bearing: 225, distance: 340, width: 110, length: 260 }],
    sun: { bearing: 185, elevation: 45 }, caption: "Dortmund — Westfalenhallen and the Florianturm to the east",
  },

  // San Siro, Milan. Pitch axis 22°. 5–8 storey ochre/brick blocks; Ippodromo S/SE; CityLife towers E; Monte Stella NNE.
  "san-siro": {
    pitchBearing: 22, density: "urban", storeys: [5, 8], street: "grid", gridBearing: 22, plaza: 50,
    buildingColors: ["#d9c4a0", "#c9a98a", "#e0d3bd", "#b89a7c", "#a76a50"],
    towers: [{ bearing: 90, distance: [2550, 2650], count: 3, height: [175, 209], width: [30, 45], spread: 4, name: "CityLife towers", color: "#b3c4d4" }],
    parks: [
      { bearing: 160, distance: 480, radius: 260, name: "Ippodromo San Siro" },
      { bearing: 315, distance: 1400, radius: 300, name: "Ippodromo La Maura" },
    ],
    hills: [{ bearing: 22, distance: 1600, height: 45, width: 700, color: "#5f7a48" }], // Monte Stella
    parking: [{ bearing: 270, distance: 380, width: 160, length: 300, name: "Surface car park" }],
    sun: { bearing: 195, elevation: 52 }, caption: "San Siro, Milan — racecourse to the south, CityLife towers to the east",
  },

  // Maracanã, Rio. Pitch axis 31°. Pastel 3–12 storey blocks; Quinta da Boa Vista NNE; Tijuca WSW; Corcovado SSE; bay NE.
  maracana: {
    pitchBearing: 31, density: "dense-urban", storeys: [3, 12], street: "organic", gridBearing: 31, plaza: 60,
    buildingColors: ["#ece6d8", "#dcd2bd", "#f2eee4", "#e6c9a6", "#c98a5e", "#d8c1a0"],
    towers: [
      { bearing: 157, distance: [240, 270], count: 1, height: [24, 28], width: [100, 110], name: "Maracanãzinho", color: "#d7dbe0" },
      { bearing: 292, distance: [580, 620], count: 1, height: [42, 48], width: [60, 80], name: "UERJ campus", color: "#b7b2a8" },
    ],
    parks: [{ bearing: 22, distance: 900, radius: 300, name: "Quinta da Boa Vista" }],
    water: [
      { bearing: 180, distance: 260, width: 16, length: 1600, angle: 112, name: "Rio Maracanã canal" },
      { bearing: 45, distance: 4200, width: 3500, length: 8000, name: "Guanabara Bay" },
    ],
    hills: [
      { bearing: 247, distance: 6800, height: 1020, width: 12000, color: "#3c6236" }, // Tijuca massif
      { bearing: 157, distance: 4900, height: 700, width: 2400, color: "#41693a" },   // Corcovado
      { bearing: 0, distance: 1300, height: 150, width: 900, color: "#6a7d4c" },      // Mangueira hill
    ],
    sun: { bearing: 0, elevation: 60 }, caption: "Maracanã, Rio — Tijuca massif and Corcovado behind the city",
  },

  // Santa Úrsula, Mexico City. Pitch ~N–S. Low pastel concrete houses; huge car-park ring; Ajusco volcano SW.
  azteca: {
    pitchBearing: 7, density: "suburban", storeys: [2, 4], street: "organic", gridBearing: 7, plaza: 70,
    buildingColors: ["#d9b48a", "#c99a6e", "#e6d3b2", "#b5826a", "#9fb0a3", "#d7a3a0", "#a9a39a"],
    parking: [
      { bearing: 0, distance: 330, width: 140, length: 420, angle: 90 },
      { bearing: 180, distance: 330, width: 140, length: 420, angle: 90 },
      { bearing: 90, distance: 330, width: 120, length: 380, angle: 0, name: "Calzada de Tlalpan side" },
      { bearing: 270, distance: 330, width: 120, length: 380, angle: 0 },
    ],
    hills: [{ bearing: 225, distance: 12500, height: 1650, width: 20000, color: "#566a51" }], // Ajusco
    sun: { bearing: 180, elevation: 70 }, caption: "Santa Úrsula, Mexico City — car-park ring, Ajusco volcano to the south-west",
  },
};
