STADIA 3D stadiums, with city surroundings

Open index.html in a modern desktop browser (Chrome, Edge, Firefox or Safari).
An internet connection is needed: the page loads three.js r128 and OrbitControls from public CDNs.

Contents
- index.html : seat-level 3D viewer for 10 stadiums (Camp Nou, Wembley, Bernabeu, Old Trafford, Anfield, Allianz Arena, Signal Iduna Park, San Siro, Maracana, Azteca) with a surrounding city: street grid, buildings, a taller downtown cluster, parks, car parks with cars, window lights at night.

Notes
- The city is generic and the same for every stadium. It is not the real neighbourhood of any venue.
- Stadium dimensions are approximate, not surveyed. Seat counts are generated from the geometry and do not match official capacities.
- Prices and availability are demo data. Sightline figures are simulated, not officially verified.
- Booking hooks: window.STADIA.getSeat(id), setAvailability(id, status), select(id), load(stadiumKey), showCity(true/false).
- This package is an interactive viewer, not mesh files (.glb/.obj).