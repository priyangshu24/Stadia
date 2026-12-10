STADIA 3D stadiums

Open index.html in a modern desktop browser (Chrome, Edge, Firefox or Safari).
An internet connection is needed the first time: the page loads three.js r128 and OrbitControls from public CDNs.

Contents
- index.html : seat-level 3D viewer for 10 stadiums (Camp Nou, Wembley, Bernabeu, Old Trafford, Anfield, Allianz Arena, Signal Iduna Park, San Siro, Maracana, Azteca).

Notes
- Stadium dimensions are approximate, not surveyed. Seat counts are generated from the geometry and do not match official capacities.
- Prices and availability are demo data. Sightline figures are simulated, not officially verified.
- Booking hooks: window.STADIA.getSeat(id), setAvailability(id, status), select(id), load(stadiumKey).
- This package is an interactive viewer, not mesh files (.glb/.obj).