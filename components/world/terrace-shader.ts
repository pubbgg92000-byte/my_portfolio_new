import { NORTH_ROWS } from "./north-row";
import { HOUSE, TERRACES, WALK_TOP } from "./terrace";

const f = (n: number) => n.toFixed(3);
/** Where a run of houses ends and its last side wall is seen, measured along the row. */
const GABLES = (() => {
  const lots = [...TERRACES, ...NORTH_ROWS], half = HOUSE.width * HOUSE.perLot / 2;
  return [...new Set(lots.flatMap((t) => [-1, 1].filter((s) => !lots.some((o) => o.x === t.x && o.z === t.z + s * half * 2)).map((s) => t.z + s * half)))];
})();
/**
 * The wall of a town house (terrace.ts), drawn on one plain box: three bays of sash windows set back in the wall, stone sills and
 * lintels, a panelled door under a fanlight, a shop on the ground floor of some, ivy on others. `vEdge` gives the metres to the ends of
 * the house and to its top, and the seed the style (whole part) and everything else (fraction). Uses the helpers of the city's facade.
 */
export const TERRACE = /* glsl */ `
float sharp(float d, float w){ return 1. - smoothstep(-w, w, d); }
void townHouse(out vec3 albedo, out float glass, out vec3 emis, vec3 base, float seed){
  // The row north of the ring road faces along z: x and z change places for it (north-row.ts).
  bool turned = abs(vWPos.x) < 125.; vec3 P = turned ? vWPos.zyx : vWPos, N = normalize(turned ? vWN.zyx : vWN), V = normalize(uCam - vWPos); if (turned) V = V.zyx;
  glass = 0.; emis = vec3(0.);
  float style = floor(seed), own = fract(seed), y = vWPos.y - ${f(WALK_TOP)}, along = abs(N.x) > .5 ? P.z : P.x, away = length(uCam - vWPos);
  float grime = eFbm(vec2(along * .4, vWPos.y * .22)), fine = eNoise(vec2(along, vWPos.y) * 14.), near = 1. - smoothstep(8., 42., away);
  if (N.y > .5) { albedo = vec3(.115, .115, .12) * (.75 + .5 * eFbm(vWPos.xz * .5)); return; }
  bool brick = style < .5 || style > 2.5; vec2 px = max(vec2(fwidth(along), fwidth(vWPos.y)), vec2(.0015)); float w = max(px.x, px.y) * .7;
  // The wall itself: courses of brick, each a little different, or smooth stone in large blocks.
  albedo = base * (.8 + .34 * grime);
  if (brick) {
    vec2 q = vec2(along / .235, vWPos.y / .078); q.x += .5 * step(.5, fract(q.y * .5)); vec2 e = fract(q); float tone = eHash(floor(q));
    float joint = max(step(e.x, .05), step(e.y, .15));
    // Farther off the courses run together into patches of lighter and darker brick.
    albedo *= .86 + .28 * eNoise(vec2(along * 1.1, vWPos.y * 2.3)) + .1 * (fine - .5) * (1. - smoothstep(30., 90., away));
    albedo *= 1. + near * ((tone - .5) * .42 - .25 * step(.93, tone)); albedo = mix(albedo, vec3(.34, .3, .26), joint * near * .55);
  } else {
    vec2 q = vec2(along / 1.3, y / .62); q.x += .5 * step(.5, fract(q.y * .5)); vec2 e = min(fract(q), 1. - fract(q)) * vec2(1.3, .62);
    albedo *= 1. + ((eHash(floor(q)) - .5) * .1 - .22 * (1. - smoothstep(.0, .012 + w, min(e.x, e.y))) * step(y, 4.2)) * (1. - smoothstep(20., 80., away));
    albedo *= .95 + .1 * fine * near;
  }
  albedo *= mix(.6, 1., smoothstep(0., 1.4, vEdge.z)) * mix(.72, 1., smoothstep(-.1, 1.1, y + grime * .5));
  albedo *= 1. - .22 * smoothstep(.55, .9, eNoise(vec2(along * 2.6, vWPos.y * .14)));
  bool gable = abs(N.x) < .5 && (${GABLES.map((z) => `abs(P.z - ${z.toFixed(1)}) < .2`).join(" || ")});
  if (abs(N.x) < .5 && !gable) { albedo *= .92; return; } // the blind wall towards a neighbour

  float bay = vEdge.x / ${f(HOUSE.width / 3)}, column = clamp(floor(bay), 0., 2.), x = (bay - column - .5) * ${f(HOUSE.width / 3)};
  if (gable) { column = floor(vEdge.x / 5.6); x = mod(vEdge.x, 5.6) - 2.8; } // three windows to a floor at the end of the row
  bool street = !gable && P.x * N.x < 0.; float doorway = own < .5 ? 0. : 2.;
  float storey = (y - ${f(HOUSE.base)}) / ${f(HOUSE.storey)}, level = floor(storey), up = (storey - level) * ${f(HOUSE.storey)};
  float key = eHash(vec2(column + seed * 13., level + seed * 5.));
  vec3 trim = brick ? vec3(.46, .42, .35) : style < 1.5 ? base * 1.3 : vec3(.68, .62, .52); trim *= .85 + .2 * grime;
  vec3 T = vec3(0., 0., 1.); vec2 tilt = -vec2(V.z, V.y) / max(.14, dot(N, V));
  vec3 mirror = reflect(-V, N); vec3 sky = skyColor(turned ? mirror.zyx : mirror) * (.16 + .84 * pow(1. - max(dot(N, V), 0.), 3.));
  vec3 lampLight = vec3(1., .74, .44);
  if (y < ${f(HOUSE.base)} && !(street && style > 2.5)) {
    // The basement: rough stone, and a band where the house begins.
    albedo = mix(trim * .72 * (.8 + .4 * eHash(floor(vec2(along / .7, y / .32)))), trim, sharp(abs(y - ${f(HOUSE.base - .08)}) - .08, w));
    if (street && column == doorway) albedo = trim * .5;
    return;
  }
  if (street && style > 2.5 && y < 4.) {
    // A shop: panes between slim posts over a panelled base, a door at one end, a painted board above.
    float side = own < .5 ? vEdge.x : vEdge.y, pane = (vEdge.x - .35) / 1.45, posts = abs(fract(pane) - .5) * 1.45, end = min(vEdge.x, vEdge.y);
    vec3 paint = own < .25 ? vec3(.02, .06, .045) : own < .5 ? vec3(.11, .02, .02) : own < .75 ? vec3(.02, .035, .07) : vec3(.05, .045, .04);
    float door = step(side, 1.8) * step(.35, side), low = mix(.55, .12, door);
    float open_ = sharp(max(max(posts - .665, .35 - end), max(low - y, y - 3.)), w);
    albedo = paint * (.85 + .3 * fine) * (1. + .5 * sharp(abs(y - low) - .03, w));
    vec3 into = V * min(1.9 / max(.2, dot(N, V)), 4.5); float sx = along - into.z, sy = y - into.y, crisp = 1. - smoothstep(.04, .25, px.x);
    vec2 item = vec2(sx / .24, sy / .52); float it = eHash(floor(item) + seed * 7.);
    float shelf = step(fract(item.y), .09), goods = step(.09, fract(item.x)) * step(fract(item.y), .42 + .42 * fract(it * 9.)) * step(.07, it) * step(.52, sy) * step(sy, 2.6);
    vec3 room = mix(vec3(.3, .22, .15), mix(vec3(.4, .29, .18) + vec3(.34, .24, .15) * cos(6.2831 * (it * 3. + vec3(0., .09, .16))), vec3(.13, .08, .05), shelf), max(goods, shelf) * crisp + .4 * (1. - crisp)) * (.5 + .7 * exp(-abs(sy - 2.3))) * step(-.05, sy);
    glass = open_; albedo = mix(albedo, vec3(.03, .035, .04), open_);
    emis += open_ * (room * vec3(1., .82, .58) * (.3 + uNight * .85) + sky * .45);
    // Gold letters too far off to read, on the board.
    float board = sharp(abs(y - 3.5) - .34, w), line = sharp(abs(abs(y - 3.5) - .27) - .012, w);
    float mid = abs(vEdge.x - ${f(HOUSE.width / 2)}), stroke = step(.35, eHash(floor(vec2(vEdge.x / .11, own * 50.)))) * step(.12, fract(vEdge.x / .33)) * step(mid, 1.2 + own * .7) * sharp(abs(y - 3.5) - .11, w);
    vec3 face = mix(paint * 1.5, vec3(.6, .43, .16), max(line, stroke * (1. - smoothstep(.02, .08, px.x))));
    albedo = mix(albedo, face, board); emis += face * lampLight * board * uNight * 1.6 * exp(-2. * abs(y - 3.85));
    return;
  }
  bool top = y + vEdge.z < ${f(HOUSE.base)} + (level + 1.) * ${f(HOUSE.storey)} + .2; // no room for another storey under the cornice
  if (top) return;
  if (street && level < .5 && column == doorway) {
    // The front door: stone posts and a hood, a fanlight, panels, a brass knob, a lamp that comes on at night.
    float frame = max(abs(x) - .86, up - 3.02), leaf = max(abs(x) - .5, up - 2.16), fan = max(abs(x) - .5, abs(up - 2.45) - .2);
    albedo = mix(albedo, trim * (1. + .25 * sharp(abs(abs(x) - .7) - .05, w)), sharp(frame, w));
    albedo = mix(albedo, trim * 1.15, sharp(max(abs(x) - .98, abs(up - 2.9) - .12), w));
    vec3 paint = own < .2 ? vec3(.12, .015, .015) : own < .4 ? vec3(.015, .05, .04) : own < .6 ? vec3(.02, .03, .07) : own < .8 ? vec3(.1, .055, .025) : vec3(.016);
    float panel = min(abs(abs(x) - .24) - .15, 1.) , rows = abs(fract(up / .72) - .5) * .72 - .27, inset = max(panel, rows);
    paint *= 1. + .8 * sharp(abs(inset) - .012, w) - .25 * sharp(inset, w);
    paint = mix(paint, vec3(.5, .36, .13), sharp(length(vec2(x - .4, up - 1.02)) - .035, w));
    albedo = mix(albedo, paint, sharp(leaf, w)); float light = sharp(fan, w) * (1. - sharp(abs(x) - .015, w));
    albedo = mix(albedo, vec3(.05), light); glass = light; emis += light * (sky * .5 + lampLight * uNight * .9);
    emis += lampLight * uNight * trim * 1.1 * exp(-3. * length(vec2(abs(x) - .78, up - 2.2))) * sharp(frame, w);
    return;
  }
  // A sash window. Its head is flat in a brick house, a low arch in brownstone, and round on the first floor of limestone.
  float half_ = .52, sill = level < .5 ? .62 : .72, arch = brick ? 0. : style < 1.5 ? .16 : level > .5 && level < 1.5 ? .5 : .06;
  float curve = arch * (1. - sqrt(max(0., 1. - (x / half_) * (x / half_)))), head = (level < .5 ? 2.72 : level < 1.5 ? 2.62 : 2.45) - curve;
  float hole = max(abs(x) - half_, max(sill - up, up - head));
  // Stone round it: a sill with its shadow, a lintel or a moulded surround.
  float outer = max(abs(x) - half_ - .13, max(sill - up, up - head - .2));
  albedo = mix(albedo, trim, brick ? sharp(max(abs(x) - .68, abs(up - (head + .13)) - .13), w) : sharp(outer, w));
  if (brick && arch < .01) albedo = mix(albedo, trim * 1.12, sharp(max(abs(x) - .1, abs(up - (head + .15)) - .17), w) * step(.5, fract(own * 17.)));
  albedo = mix(albedo, albedo * .55, sharp(max(abs(x) - .62, abs(up - sill + .19) - .05), w));
  albedo = mix(albedo, trim * 1.1, sharp(max(abs(x) - .68, abs(up - sill + .07) - .07), w));
  float open_ = sharp(hole, w);
  if (open_ > .001) {
    vec2 g = vec2(x, up) + tilt * .17; // the sash stands .17 m back in the wall
    float gh = max(abs(g.x) - half_, max(sill - g.y, g.y - head)), pane = sharp(gh + .055, w);
    vec3 wood = own < .55 || style > 1.5 ? vec3(.58, .56, .5) : vec3(.045, .04, .035);
    float middle = mix(sill, head, .5), bars = sharp(abs(g.y - middle) - .028, w);
    float grid = min(abs(g.x), own > .6 ? abs(abs(g.y - middle) - .48) : 9.); bars = max(bars, sharp(grid - .011, w) * .9);
    albedo = mix(albedo, albedo * mix(.45, .8, smoothstep(head, sill, up)), open_);          // the side of the opening
    albedo = mix(albedo, wood, open_ * sharp(gh, w));
    // Behind the glass a blind, drawn to its own height, or curtains to the sides, and a dim room.
    vec3 room = vec3(.03, .028, .026); float drop = mix(head, sill, fract(key * 7.) * .75), cloth = 0.;
    if (key < .5) cloth = smoothstep(-.02, .02, g.y - drop); else if (key < .8) cloth = smoothstep(.0, .03, abs(g.x) - .22 - .1 * sin(g.y * 1.3 + key * 9.));
    vec3 fabric = mix(vec3(.5, .46, .38), vec3(.4, .3, .22), step(.75, fract(key * 23.))) * (.8 + .2 * sin((key < .5 ? g.y * 70. : g.x * 60.)) * (1. - smoothstep(.01, .04, w)));
    room = mix(room, fabric * .55, cloth);
    float seen = open_ * pane * (1. - bars), lit = step(.52, fract(key * 41.));
    albedo = mix(albedo, room, open_ * pane); albedo = mix(albedo, wood, open_ * pane * bars);
    glass = seen * (1. - .4 * cloth);
    emis += seen * sky * (1. - .35 * cloth) * .75;
    emis += seen * lampLight * lit * uNight * mix(.55, .38, cloth) * (.5 + .7 * smoothstep(sill, head, g.y));
    emis += seen * lampLight * .015;
  }
  if (uSnow > .02) {
    // Snow on the sill, a little deeper in one place than in another.
    float deep = uSnow * (.03 + .05 * eNoise(vec2(along * 4., level))), heap = sharp(max(abs(x) - .66, abs(up - sill - deep * .5) - deep * .5), w);
    albedo = mix(albedo, snowWhite(), heap); glass *= 1. - heap; emis *= 1. - heap;
  }
  // Ivy climbs some of the fronts from one side, and turns red in autumn.
  if (gable || fract(own * 11.) > .72) {
    float side = own < .5 ? vEdge.y : vEdge.x, reach = 2.6 * (1. - y / 13.) + eFbm(vec2(along, vWPos.y) * .8) * 2.2 - .9, leaves = eNoise(vec2(along, vWPos.y) * 9.) * .5 + eNoise(vec2(along, vWPos.y) * 23.) * .5;
    float cover = smoothstep(-.12, .12, reach - side + (leaves - .5) * .9) * (1. - .75 * open_ * step(.2, hole * -1.));
    vec3 green = mix(vec3(.05, .1, .03), vec3(.13, .2, .06), leaves), red = mix(vec3(.2, .03, .015), vec3(.5, .13, .03), leaves);
    albedo = mix(albedo, mix(green, red, uLeaves) * (.55 + .7 * leaves), cover); emis *= 1. - cover; glass *= 1. - cover;
  }
}`;
