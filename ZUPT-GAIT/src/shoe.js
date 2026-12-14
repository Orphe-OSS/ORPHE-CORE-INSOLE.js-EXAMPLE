// A right running shoe in its flat-foot pose. The last is drawn in millimetres, like a
// shoe pattern. The exported points are metres relative to the CORE, +X towards the toe.
const PATTERN = Object.freeze({
  sensorHeight: 60,
  // heel → toe: x, lateral and medial half-width, bottom, foam rim, crown, collar opening.
  // The hollow on the medial side follows the arch; the ball and big toe stay broad.
  stations: [
    [-120, 12, 10, 9, 24, 40, 0], [-115, 24, 23, 3, 23, 63, 0],
    [-104, 32, 31, 0, 22, 84, 0], [-89, 37, 35, 0, 22, 87, 15],
    [-68, 39, 36, 0, 21, 77, 23], [-48, 40, 32, 1, 19, 69, 20],
    [-32, 40, 31, 2, 17, 68, 12], [-23, 41, 32, 3, 15, 76, 0],
    [-13, 43, 34, 4, 14, 67, 0], [0, 45, 36, 3, 14, 55, 0],
    [21, 49, 41, 1, 14, 47, 0], [44, 52, 46, 0, 14, 41, 0],
    [71, 53, 50, 0, 14, 35, 0], [98, 51, 51, 0, 15, 32, 0],
    [121, 44, 48, 2, 16, 30, 0], [138, 31, 40, 6, 18, 29, 0],
    [147, 15, 26, 10, 20, 27, 0], [150, 5, 13, 13, 21, 25, 0],
  ],
  // A bonded side panel descends from the heel counter, then narrows into the eyestay.
  // These are its bottom and top edges as fractions of the upper's local height.
  sidePanel: [
    [0.37, 0.58], [0.37, 0.59], [0.38, 0.60], [0.38, 0.57], [0.33, 0.47],
    [0.24, 0.38], [0.17, 0.31], [0.17, 0.31], [0.24, 0.38], [0.41, 0.55],
    [0.62, 0.77], [0.78, 0.83], [0.46, 0.67], [0.43, 0.68], [0.40, 0.66],
    [0.35, 0.61], [0.31, 0.58], [0.30, 0.57],
  ],
  // Each lace runs from an eyelet to a crossing over the centre of the tongue.
  laceEdges: { eyelet: [0, 0.10, 0.27, 0.73, 0.90, 1], centre: [0, 0.34, 0.49, 0.51, 0.66, 1] },
  // A folded webbing tab sits behind the padded collar.
  heelTab: [[-115, 60], [-119, 81], [-116, 90], [-111, 92], [-104, 81]],
  heelTabHalfWidth: 7,
  core: { halfLength: 20, halfWidth: 14, radius: 6, top: 65, slope: -0.59 },
});

function buildShoe() {
  const vertices = [], faces = [];
  const outline = [], seams = new Map();
  // Adjacent panels share a seam. Project each of its vertices just once per frame.
  function point([x, y, z]) {
    const key = [x, y, z].map(v => v.toFixed(6)).join(',');
    if (!seams.has(key)) seams.set(key, vertices.push([x / 1000, y / 1000, (z - PATTERN.sensorHeight) / 1000]) - 1);
    return seams.get(key);
  }

  /** Newell's normal averages the slope of the four corners of a curved leather panel. */
  function face(indices, material) {
    const normal = [0, 0, 0], center = [0, 0, 0];
    for (let i = 0; i < indices.length; i++) {
      const a = vertices[indices[i]], b = vertices[indices[(i + 1) % indices.length]];
      normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
      normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
      normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
      for (let k = 0; k < 3; k++) center[k] += a[k] / indices.length;
    }
    const length = Math.hypot(...normal);
    if (length > 1e-12) faces.push({ indices, material, center, normal: normal.map(v => v / length) });
  }

  // Pattern pieces follow the same curved surface as their neighbours. Tiling the
  // panel around each opening also keeps the stitches visible in a steeply pitched pose.
  function panelPoint(corners, u, v) {
    return point(corners[0].map((_, k) =>
      (1 - v) * ((1 - u) * corners[0][k] + u * corners[1][k])
      + v * ((1 - u) * corners[3][k] + u * corners[2][k])));
  }

  /** A short slot in the knitted forefoot, or a compression groove moulded into the foam. */
  function slot(corners, u0, u1, v0, v1, halfLength, halfWidth, lean, fabric, interior) {
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
    const outside = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const inside = [
      [u - halfLength - lean, v - halfWidth], [u + halfLength - lean, v - halfWidth],
      [u + halfLength + lean, v + halfWidth], [u - halfLength + lean, v + halfWidth],
    ];
    const rim = outside.map(([x, y]) => panelPoint(corners, x, y));
    const opening = inside.map(([x, y]) => panelPoint(corners, x, y));
    for (let k = 0; k < 4; k++) {
      const next = (k + 1) % 4;
      face([rim[k], rim[next], opening[next], opening[k]], fabric);
    }
    face(opening, interior);
  }

  function laceBed(corners, medial) {
    const { eyelet, centre } = PATTERN.laceEdges;
    const onStrip = (i, v) => {
      const inward = medial ? 1 - v : v;
      return panelPoint(corners, eyelet[i] * (1 - inward) + centre[i] * inward, v);
    };
    // A narrow grey border holds the ends. The dark eyelet itself is only visible
    // beyond the ribbon, so the lacing remains legible when the shoe is drawn small.
    const rows = medial ? [0, 0.82, 0.91, 1] : [0, 0.09, 0.18, 1];
    for (let r = 1; r < rows.length; r++) {
      const v = rows[r - 1], end = rows[r], region = medial ? 4 - r : r;
      for (let i = 1; i < eyelet.length; i++) {
        const lace = i % 2 === 0 && region > 1;
        face([onStrip(i - 1, v), onStrip(i, v), onStrip(i, end), onStrip(i - 1, end)],
          lace ? (region === 2 ? 'shoeRubber' : 'shoeLace') : 'shoePanel');
      }
    }
  }

  // A cross section runs up the outside, in and out of the padded collar, then down
  // the inside. The arch and rocker are features of the mesh, including the underside.
  const sections = PATTERN.stations.map(([x, lateral, medial, bottom, rim, crown, opening], i) => {
    function side(sign, width) {
      const height = crown - rim;
      const [welt, saddle] = PATTERN.sidePanel[i];
      const sideWidth = h => width * (1 - 0.28 * h * h);
      return [
        [x, sign * width * 0.86, bottom],
        [x, sign * width, bottom + 4],
        [x, sign * width, Math.min(bottom + 7.5, rim - 2)],
        [x, sign * width * 0.95, rim],
        [x, sign * sideWidth(welt), rim + height * welt],
        [x, sign * sideWidth(saddle), rim + height * saddle],
        [x, sign * Math.max(opening + 4, width * 0.50), crown - Math.min(3, height * 0.10)],
        [x, sign * opening, crown],
        [x, sign * opening * 0.85, crown - opening * 1.6],
      ];
    }
    return [...side(-1, lateral), ...side(1, medial).reverse()];
  });
  const rings = sections.map(section => section.map(point));
  let previous;
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    const x = PATTERN.stations[i][0];
    outline.push([x / 1000, -PATTERN.stations[i][1] / 1000]);
    if (previous) {
      const collar = x > -104 && x <= -23;
      for (let j = 0; j < ring.length; j++) {
        const next = (j + 1) % ring.length;
        const band = Math.min(j, 16 - j);
        let material = 'shoeUpper';
        if (band <= 1) material = 'shoeRubber';
        else if (band === 2) material = 'shoeFoam';
        else if (band >= 7 && collar) material = 'shoeRubber';
        else if ((band === 6 && (collar || (x > -23 && x <= 44))) || (band === 3 && x <= -68)
          || (band === 4 && x <= 44)) material = 'shoePanel';
        const corners = [sections[i - 1][j], sections[i][j], sections[i][next], sections[i - 1][next]];
        if (band === 6 && x > -23 && x <= 71) {
          laceBed(corners, j > 8);
        } else if ((band === 5 || band === 6) && x >= 98 && x <= 121) {
          // Stagger the tiny woven vents along the curve of the toe box.
          const rows = band === 6 ? 2 : 1;
          for (let row = 0; row < rows; row++) {
            for (let col = 0; col < 2; col++) {
              slot(corners, col / 2, (col + 1) / 2, row / rows, (row + 1) / rows,
                0.088, 0.095 / rows, 0.045, 'shoeUpper', 'shoePanel');
            }
          }
        } else if (band === 2 && x >= -104 && x <= -48) {
          slot(corners, 0, 1, 0, 1, 0.32, 0.095, 0.06, 'shoeFoam', 'shoePanel');
        } else if (band === 1 && x >= 44 && x <= 138) {
          // Flex cuts separate the rubber pads under the ball of the foot.
          const edges = [0, 0.45, 0.66, 1];
          for (let k = 1; k < edges.length; k++) {
            const top = u => u === 0 || u === 1 ? u : u + 0.12;
            const lo = edges[k - 1], hi = edges[k];
            face([panelPoint(corners, lo, 0), panelPoint(corners, hi, 0),
              panelPoint(corners, top(hi), 1), panelPoint(corners, top(lo), 1)],
              k === 2 ? 'shoeFoam' : 'shoeRubber');
          }
        } else {
          // The toe guard wraps up from both sides, leaving the breathable knit exposed.
          if ((band === 3 && x >= 98) || (band === 4 && x >= 121)
            || (band >= 5 && x >= 147)) material = 'shoeFoam';
          face([previous[j], ring[j], ring[next], previous[next]], material);
        }
      }
    }
    previous = ring;
  }
  for (const [x, , medial] of [...PATTERN.stations].reverse()) outline.push([x / 1000, medial / 1000]);
  face(rings[0], 'shoePanel');
  face([...rings.at(-1)].reverse(), 'shoeFoam');

  // The double-sided webbing has a real gap beneath it, visible above the heel
  // during toe-off. Give both edges a thickness for the side view.
  const tab = PATTERN.heelTab.map(([x, z]) => [
    point([x, -PATTERN.heelTabHalfWidth, z]), point([x, PATTERN.heelTabHalfWidth, z]),
    point([x + 1.8, PATTERN.heelTabHalfWidth, z - 1.5]), point([x + 1.8, -PATTERN.heelTabHalfWidth, z - 1.5]),
  ]);
  for (let i = 1; i < tab.length; i++) {
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      face([tab[i - 1][j], tab[i][j], tab[i][k], tab[i - 1][k]], j === 0 ? 'shoePanel' : 'shoeRubber');
    }
  }

  // The CORE follows the slope of the tongue. A small bevel around the top catches
  // the light even when the entire device is only a few pixels across.
  const c = PATTERN.core;
  const puckPoint = (x, y, z) => point([x, y, c.top + c.slope * x + z]);
  function puckRing(inset, z) {
    const result = [];
    for (let corner = 0; corner < 4; corner++) {
      const a = (corner + 0.5) * Math.PI / 2;
      const cx = Math.sign(Math.cos(a)) * (c.halfLength - c.radius);
      const cy = Math.sign(Math.sin(a)) * (c.halfWidth - c.radius);
      for (let k = 0; k <= 3; k++) {
        const theta = (corner + k / 3) * Math.PI / 2;
        result.push(puckPoint(cx + (c.radius - inset) * Math.cos(theta),
          cy + (c.radius - inset) * Math.sin(theta), z));
      }
    }
    return result;
  }
  const puck = [puckRing(0, -8), puckRing(0, -2), puckRing(1.8, 0)];
  for (let row = 1; row < puck.length; row++) {
    const a = puck[row - 1], b = puck[row];
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      face([a[i], a[j], b[j], b[i]], row === 1 ? 'shoeRubber' : 'shoeCore');
    }
  }
  // Cut the two identifying brackets into the lid. Adjacent tiles share a plane;
  // a decal hovering over a larger face could vanish at oblique viewing angles.
  const lid = puck[2], cornerSize = lid.length / 4;
  face(lid.slice(0, cornerSize * 2), 'shoeCore');
  face(lid.slice(cornerSize * 2), 'shoeCore');
  const end = c.halfLength - 1.8, side = c.halfWidth - c.radius;
  const lidTile = (x0, x1, y0, y1, material) => face([
    puckPoint(x0, y0, 0), puckPoint(x1, y0, 0), puckPoint(x1, y1, 0), puckPoint(x0, y1, 0),
  ], material);
  const lanes = [-side, -7, -5.2, -2.1, 2.1, 5.2, 7, side];
  for (let j = 1; j < lanes.length; j++) {
    const y0 = lanes[j - 1], y1 = lanes[j], at = Math.abs((y0 + y1) / 2);
    if (at > 7 || at < 2.1) {
      lidTile(-end, end, y0, y1, 'shoeCore');
      continue;
    }
    lidTile(-end, -3.8, y0, y1, 'shoeCore');
    lidTile(3.8, end, y0, y1, 'shoeCore');
    if (at > 5.2) lidTile(-3.8, 3.8, y0, y1, 'shoeRubber');
    else {
      lidTile(-3.8, -2.2, y0, y1, 'shoeRubber');
      lidTile(-2.2, 2.2, y0, y1, 'shoeCore');
      lidTile(2.2, 3.8, y0, y1, 'shoeRubber');
    }
  }
  return Object.freeze({ vertices, faces, outline });
}

export const SHOE = buildShoe();
