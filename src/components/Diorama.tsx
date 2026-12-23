import type { ReactNode } from "react";
import { hash, lightAt, moonPath, pines, range, rng, treeline } from "../lib/scenery";
import type { Pt, Range, Stand } from "../lib/scenery";
import { ColumbineBloom } from "./Specimens";

/* ---------- DIORAMAS ----------
   Cut-paper sets, stacked in layers like a pop-up book. Every layer lifts off
   the one behind it (a soft offset copy, no filters), pops up when the scene
   opens and drifts a little on scroll where the browser can do that in CSS.
   Colors come from the custom properties in scenery.css, so one drawing can be
   lit as dawn, day, dusk or night. All decoration: hidden from screen readers. */

const W = 1400, C = W / 2;

function Layer({ i, lift, depth = 0, children }: { i: number; lift?: string; depth?: number; children: ReactNode }) {
  return (
    <g className="ly" style={{ ["--i" as string]: i, ["--z" as string]: depth }}>
      {lift && <path d={lift} className="ly-lift" transform="translate(0 -3.5)" />}
      {children}
    </g>
  );
}
const Ridge = ({ r, cls }: { r: Range; cls: string }) => (<>
  <path d={r.sky} className={cls} />
  {r.snow && <path d={r.snow} className="snow" />}
  <path d={r.shade} className={cls + "-shade"} />
</>);
const Trees = ({ s, cls, snowy }: { s: Stand; cls: string; snowy?: boolean }) => (<>
  <path d={s.lit} className={cls} />
  <path d={s.shade} className={cls + "-shade"} />
  {snowy && <path d={s.snow} className="snow" />}
</>);

const stars = (id: string, n: number, h: number, w = W) => {
  const r = rng(hash(id));
  const sets = ["", "", ""];
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = 0.6 + r() * r() * 1.5;
    sets[i % 3] += `M${(x - s).toFixed(1)},${y.toFixed(1)}a${s.toFixed(1)},${s.toFixed(1)} 0 1 0 ${(2 * s).toFixed(1)},0a${s.toFixed(1)},${s.toFixed(1)} 0 1 0 ${(-2 * s).toFixed(1)},0`;
  }
  return sets;
};
const Stars = ({ sets }: { sets: string[] }) => <>{sets.map((d, i) => <path key={i} d={d} className={"star-field s" + i} />)}</>;

const Cloud = ({ x, y, s, k }: { x: number; y: number; s: number; k: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><path className={"cloud c" + k} d="M0,0C2,-9 13,-12 20,-7C25,-19 44,-20 50,-8C58,-14 70,-10 71,0Z" /></g>
);

/* ================= HOME ================= */
const HOME = (() => {
  const far = range("far", [[0, 132], [70, 112], [150, 134], [240, 104], [330, 130], [430, 98], [520, 126], [610, 108], [700, 128], [790, 106], [880, 126], [980, 96], [1070, 130], [1160, 106], [1250, 134], [1330, 110], [1400, 130]], 190, { rough: 0.6 });
  const main = range("main", [[0, 172], [80, 130], [180, 170], [290, 112], [390, 160], [492, 112], [572, 146], [700, 58], [828, 146], [908, 108], [1010, 160], [1110, 114], [1220, 170], [1320, 128], [1400, 172]], 200, { snow: 34 });
  const hill = (x: number) => 166 + Math.cos((x - C) / 118) * -7 + Math.cos((x - C) / 47) * 2.5;
  const hillPts: Pt[] = Array.from({ length: 57 }, (_, i) => [i * 25, hill(i * 25)]);
  const hills = "M0,200L" + hillPts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L") + "L1400,200Z";
  const mid = treeline("mid", -5, 1405, (x) => hill(x) + 9, 17, 10);
  const shore = "M0,196C120,186 260,192 380,200C450,196 520,190 600,192C660,193 700,201 780,204C880,206 960,196 1040,194C1180,188 1300,192 1400,196L1400,320L0,320Z";
  const near = treeline("near", 0, 470, (x) => 214 + Math.sin(x / 40) * 4, 40, 27);
  const near2 = treeline("near2", 945, 1410, (x) => 214 + Math.sin(x / 40) * 4, 40, 27);
  const fore = pines("fore", [[416, 318, 150], [456, 322, 104], [388, 324, 118], [338, 320, 172], [292, 324, 122], [232, 320, 148], [170, 322, 110], [110, 320, 160], [48, 322, 124], [4, 320, 150],
    [984, 318, 150], [944, 322, 104], [1012, 324, 118], [1062, 320, 172], [1108, 324, 122], [1168, 320, 148], [1230, 322, 110], [1290, 320, 160], [1352, 322, 124], [1396, 320, 150]]);
  return { far, main, hills, mid, shore, near, near2, fore, stars: stars("home", 170, 170) };
})();

export function HomeScene({ date, lat, lon }: { date: Date; lat: number; lon: number }) {
  const { light, sun, phase } = lightAt(date, lat, lon);
  const m = date.getMonth() + 1, winter = m >= 11 || m <= 4;
  const S = HOME, discY = 116 - sun * 46;
  return (
    <svg className="dio dio-home" data-light={light} data-winter={winter || undefined} viewBox="0 0 1400 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="dh-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="g-sky0" /><stop offset=".34" className="g-sky1" /><stop offset=".58" className="g-sky2" /></linearGradient>
        <linearGradient id="dh-lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="g-lake0" /><stop offset="1" className="g-lake1" /></linearGradient>
        <linearGradient id="dh-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="g-haze" stopOpacity="0" /><stop offset="1" className="g-haze" stopOpacity=".75" /></linearGradient>
        <radialGradient id="dh-fire"><stop offset="0" stopColor="#FFC766" stopOpacity=".85" /><stop offset=".35" stopColor="#F0953C" stopOpacity=".38" /><stop offset="1" stopColor="#E0762A" stopOpacity="0" /></radialGradient>
        <clipPath id="dh-water"><rect x="0" y="174" width="1400" height="34" /></clipPath>
      </defs>
      <rect width="1400" height="320" fill="url(#dh-sky)" />
      {light === "night" && <Stars sets={S.stars} />}
      <g className="disc-rise">
        {light === "night"
          ? <g transform="translate(700 62)"><circle r="33" className="moon-ring" /><circle r="27" className="moon-dark" /><path d={moonPath(phase, 27)} className="moon" /></g>
          : <g transform={`translate(700 ${discY.toFixed(1)})`}><circle r="47" className="sun-ring" /><circle r="39" className="sun-ring2" /><circle r="31" className="sun" /></g>}
      </g>
      {light !== "night" && <g className="clouds"><Cloud x={452} y={64} s={1} k={0} /><Cloud x={868} y={52} s={1.2} k={1} /><Cloud x={210} y={48} s={1.3} k={1} /><Cloud x={1130} y={70} s={1} k={0} /></g>}
      {light !== "night" && <g className="birds"><path d="M0,0q4,-5 8,0q4,-5 8,0M20,8q3,-4 6,0q3,-4 6,0M-12,11q3,-4 6,0q3,-4 6,0" /></g>}
      <Layer i={0} depth={1}><Ridge r={S.far} cls="far" /></Layer>
      <Layer i={1} depth={2} lift={S.main.sky}>
        <Ridge r={S.main} cls="rock" />
        <g transform="translate(700 58)"><path d="M0,3V-17" className="pole" /><path d="M0,-17L15,-12.5L0,-8Z" className="flag" /></g>
        <rect x="0" y="120" width="1400" height="80" fill="url(#dh-haze)" />
      </Layer>
      <Layer i={2} depth={3} lift={S.hills}><path d={S.hills} className="hill" /><Trees s={S.mid} cls="tmid" snowy={winter} /></Layer>
      <Layer i={3} depth={3}>
        <rect x="0" y="174" width="1400" height="40" fill="url(#dh-lake)" />
        <g clipPath="url(#dh-water)"><path d={S.main.sky} className="mirror" transform="translate(0 209) scale(1 -.18)" /><path d={S.main.shade} className="mirror" transform="translate(0 209) scale(1 -.18)" /></g>
        <path className="glint" d="M640,181h34M716,186h52M846,180h30M560,185h24M900,188h26M660,191h22M470,181h26M1010,184h40M330,183h30M120,182h44M1200,183h38" />
        <g className="canoe" transform="translate(806 190)"><path d="M-23,-6C-19,1 19,1 23,-6C14,-3.5 -14,-3.5 -23,-6Z" className="canoe-hull" /><path d="M-5,-4L-3,-14L2,-14L4,-4Z" className="canoe-man" /><circle cx="-.5" cy="-17" r="3" className="canoe-man" /><path d="M-7,-15L8,-1" className="pole" /><path d="M-20,3h40" className="canoe-wake" /></g>
      </Layer>
      <Layer i={4} depth={4} lift={S.shore}>
        <path d={S.shore} className="shore" />
        <Trees s={S.near} cls="tnear" snowy={winter} /><Trees s={S.near2} cls="tnear" snowy={winter} />
        <g transform="translate(590 199)">
          <ellipse cx="8" cy="-8" rx="66" ry="30" fill="url(#dh-fire)" className="fireglow" />
          <path d="M-25,0L0,-27L25,0Z" className="tent" /><path d="M0,-27L25,0H8Z" className="tent-shade" /><path d="M-7,0L0,-20L7,0Z" className="tent-door" /><path d="M0,-27V-31M-25,0l-7,3M25,0l7,3" className="pole" />
          <g transform="translate(43 1)"><path d="M-7,0L7,-3M-7,-3L7,0" className="logs" /><path d="M0,-15C5,-9 6,-3 0,-2C-6,-3 -5,-8 0,-15Z" className="flame" /><path d="M0,-9C2,-6 3,-3 0,-2.5C-3,-3 -2,-6 0,-9Z" className="flame2" />
            <g className="smoke"><circle cy="-18" r="3" /><circle cy="-18" r="4" /><circle cy="-18" r="5" /></g></g>
        </g>
      </Layer>
      <Layer i={5} depth={6}>
        <path d="M0,276C160,262 300,280 440,292C560,300 840,300 960,292C1100,280 1240,262 1400,276V320H0Z" className="ground" />
        <Trees s={S.fore} cls="tfore" snowy={winter} />
      </Layer>
    </svg>
  );
}

/* ================= TAB SETS ================= */
const MARSH = (() => {
  const hills = range("marsh", [[0, 92], [120, 70], [260, 94], [390, 62], [520, 92], [610, 78], [700, 90], [790, 78], [880, 92], [1010, 62], [1140, 94], [1280, 70], [1400, 92]], 130, { rough: 0.5 });
  const trees = treeline("marsh", 0, 1400, (x) => 124 + Math.sin(x / 60) * 2, 24, 13);
  const r = rng(hash("reeds"));
  let blades = "", stalks = "", heads = "", blades2 = "";
  const clump = (cx: number, n: number, foot: number, h: number) => {
    for (let i = 0; i < n; i++) {
      const x = cx + (r() - 0.5) * 92, hh = h * (0.55 + r() * 0.5), bend = (r() - 0.5) * 46;
      const d = `M${(x - 2).toFixed(1)},${foot}Q${x.toFixed(1)},${(foot - hh * 0.6).toFixed(1)} ${(x + bend).toFixed(1)},${(foot - hh).toFixed(1)}Q${(x + 3).toFixed(1)},${(foot - hh * 0.55).toFixed(1)} ${(x + 2.5).toFixed(1)},${foot}Z`;
      if (i % 2) blades += d; else blades2 += d;
    }
    for (let i = 0; i < Math.round(n / 5); i++) {
      const x = cx + (i - n / 10 + 0.5) * 17 + (r() - 0.5) * 6, hh = h * (0.95 + r() * 0.3), y = foot - hh;
      stalks += `M${x.toFixed(1)},${foot}L${x.toFixed(1)},${(y - 12).toFixed(1)}`;
      heads += `M${(x - 3.3).toFixed(1)},${(y + 3).toFixed(1)}a3.300,3.3 0 0 1 6.6,0v18a3.300,3.3 0 0 1 -6.6,0Z`;
    }
  };
  [0, 110, 230, 340, 452, 948, 1060, 1170, 1290, 1400].forEach((x) => clump(x, 24, 204, 104));
  return { hills, trees, blades, blades2, stalks, heads };
})();
const Marsh = () => (<>
  <rect width="1400" height="200" className="m-sky" />
  <g className="disc-rise"><circle cx="700" cy="70" r="58" className="sun-ring" /><circle cx="700" cy="70" r="48" className="m-sun" /></g>
  <g className="clouds"><Cloud x={500} y={48} s={1} k={0} /><Cloud x={840} y={38} s={1.1} k={1} /><Cloud x={180} y={44} s={1.2} k={1} /><Cloud x={1160} y={48} s={1.2} k={0} /></g>
  <Layer i={0} depth={2} lift={MARSH.hills.sky}><Ridge r={MARSH.hills} cls="m-hill" /></Layer>
  <Layer i={1} depth={3}><Trees s={MARSH.trees} cls="m-tree" /><rect y="123" width="1400" height="80" className="m-water" />
    <path className="glint" d="M560,136h60M640,150h26M760,142h70M600,164h40M720,170h60M380,140h40M1000,144h44M860,160h30M200,142h50M1180,140h60" /><ellipse cx="712" cy="153" rx="46" ry="5" className="m-ripple" /><ellipse cx="712" cy="153" rx="72" ry="9" className="m-ripple" /></Layer>
  <Layer i={2} depth={4}>
    <g transform="translate(692 154) scale(1.18)" className="heron">
      <path d="M14,-34L13,0M22,-32L24,-15L20,0" className="h-leg" />
      <path d="M-1,-47C8,-60 32,-58 58,-28C44,-27 34,-22 20,-25C6,-28 -3,-36 -1,-47Z" className="h-body" />
      <path d="M12,-50C28,-52 42,-42 58,-28C44,-29 24,-32 12,-50Z" className="h-wing" />
      <path d="M22,-45C32,-42 42,-35 50,-29M17,-46C26,-38 34,-33 42,-30" className="h-feather" />
      <path d="M4,-42C-14,-50 14,-66 2,-80C0,-83 -3,-84 -6,-84" className="h-neck" />
      <path d="M-9,-89C-3,-91 3,-88 4,-83C0,-79 -7,-80 -10,-82L-34,-80Z" className="h-head" />
      <path d="M-9,-87C-2,-91 6,-88 20,-79C10,-81 2,-84 -9,-87Z" className="h-crest" /><circle cx="-5" cy="-85.5" r="1.1" className="h-crest" />
    </g>
    <g className="dragonfly" transform="translate(806 66)"><path d="M0,0C-10,-12 -20,-12 -22,-8C-20,-4 -8,-1 0,0C-10,2 -16,6 -15,9C-12,11 -4,6 0,0C10,-12 20,-12 22,-8C20,-4 8,-1 0,0C10,2 16,6 15,9C12,11 4,6 0,0Z" className="df-wing" /><path d="M0,-4V20" className="df-body" /></g>
  </Layer>
  <Layer i={3} depth={6}><path d={MARSH.blades2} className="reed2" /><path d={MARSH.stalks} className="reed-stalk" /><path d={MARSH.heads} className="cattail" /><path d={MARSH.blades} className="reed" /></Layer>
</>);

/* a pressed-plant sheet: fronds and sprigs fanned either side of a columbine, held with paper tape */
const frond = (len: number, n: number, w: number, taper = 1) => {
  let d = "";
  for (let i = 1; i <= n; i++) {
    const f = i / (n + 1), y = -len * f, l = w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + (1 - f) * 0.88)), taper) , up = l * 0.55;
    for (const s of [-1, 1]) d += `M0,${y.toFixed(1)}C${(s * l * 0.3).toFixed(1)},${(y - up * 0.9 - 4).toFixed(1)} ${(s * l * 0.8).toFixed(1)},${(y - up - 2).toFixed(1)} ${(s * l).toFixed(1)},${(y - up).toFixed(1)}C${(s * l * 0.8).toFixed(1)},${(y - up * 0.3 + 1).toFixed(1)} ${(s * l * 0.4).toFixed(1)},${(y + 1).toFixed(1)} 0,${y.toFixed(1)}Z`;
  }
  return d + `M-1.2,0L0,${-len}L1.200,0Z`;
};
const FERN = frond(150, 17, 30), SPRIG = frond(128, 6, 34, 0.5), GRASS = frond(140, 26, 8, 0.4);
const Pressed = ({ x, rot, d, cls, s = 1 }: { x: number; rot: number; d: string; cls: string; s?: number }) => (
  <g transform={`translate(${x} 196) rotate(${rot}) scale(${s})`}>
    <path d={d} className="ly-lift" transform="translate(2 3)" /><path d={d} className={cls} />
    <rect x="-13" y="-52" width="26" height="7" className="tape" transform="rotate(-6 0 -48)" />
  </g>
);
const Herbarium = () => (<>
  <rect width="1400" height="200" className="b-sheet" />
  <path d="M0,10H1400M0,14H1400" className="b-rule" />
  {[-1, 1].map((s) => (
    <Layer key={s} i={s < 0 ? 0 : 1} depth={2}>
      <Pressed x={C + s * 92} rot={s * 13} d={FERN} cls="b-fern" />
      <Pressed x={C + s * 156} rot={s * 6} d={GRASS} cls="b-grass" s={1.05} />
      <Pressed x={C + s * 216} rot={s * 10} d={SPRIG} cls="b-sprig" s={1.08} />
      <Pressed x={C + s * 292} rot={s * -5} d={FERN} cls="b-fern2" s={1.05} />
      <Pressed x={C + s * 372} rot={s * 12} d={GRASS} cls="b-grass" s={1.1} />
      <Pressed x={C + s * 440} rot={s * 4} d={SPRIG} cls="b-sprig2" s={1.05} />
      <Pressed x={C + s * 520} rot={s * -8} d={FERN} cls="b-fern" s={1.1} />
      <Pressed x={C + s * 610} rot={s * 7} d={SPRIG} cls="b-sprig" />
      <Pressed x={C + s * 675} rot={s * -3} d={GRASS} cls="b-grass" s={1.15} />
    </Layer>
  ))}
  <Layer i={2} depth={4}>
    <path d="M700,200V96" className="b-stem" /><path d="M700,168C680,166 664,154 658,140C676,138 692,150 700,168ZM700,158C720,156 736,144 742,130C724,128 708,140 700,158Z" className="b-fern" />
    <g transform="translate(700 78) scale(1.36)"><g className="lift-bloom" transform="translate(1.5 2.5)"><circle r="33" /></g><ColumbineBloom /></g>
  </Layer>
</>);

const GOLD = (() => {
  const a = range("gold-a", [[0, 104], [110, 66], [230, 108], [350, 62], [470, 104], [560, 74], [640, 98], [760, 98], [840, 74], [930, 104], [1050, 62], [1170, 108], [1290, 66], [1400, 104]], 170);
  const b = range("gold-b", [[0, 150], [140, 112], [280, 148], [420, 108], [530, 138], [700, 84], [870, 138], [980, 108], [1120, 148], [1260, 112], [1400, 150]], 204, { rough: 0.8 });
  const t = pines("gold", [[424, 206, 116], [454, 210, 78], [386, 208, 88], [330, 206, 124], [270, 208, 92], [200, 206, 112], [130, 208, 84], [60, 206, 118], [976, 206, 116], [946, 210, 78], [1014, 208, 88], [1070, 206, 124], [1130, 208, 92], [1200, 206, 112], [1270, 208, 84], [1340, 206, 118]]);
  return { a, b, t };
})();
const Summit = () => (<>
  <rect width="1400" height="200" className="q-sky" />
  <g className="disc-rise"><path className="q-rays" d={Array.from({ length: 36 }, (_, i) => { const t = (i * Math.PI) / 18; const p = (r: number, o: number) => `${(700 + Math.cos(t + o) * r).toFixed(1)},${(84 + Math.sin(t + o) * r).toFixed(1)}`; return `M${p(66, 0)}L${p(1100, -0.035)}L${p(1100, 0.035)}Z`; }).join("")} /><circle cx="700" cy="84" r="60" className="q-sun" /></g>
  <Layer i={0} depth={2}><Ridge r={GOLD.a} cls="q-far" /></Layer>
  <Layer i={1} depth={3} lift={GOLD.b.sky}><Ridge r={GOLD.b} cls="q-near" />
    <path d="M668,204C730,190 716,176 690,170C664,163 700,152 716,144C730,137 706,130 698,122C692,114 702,106 700,96" className="q-trail" />
    <g transform="translate(700 88)"><path d="M0,0V-58" className="q-pole" /><path d="M0,-58C14,-64 22,-52 38,-56L30,-46L38,-36C24,-32 14,-42 0,-37Z" className="flag q-flag" />
      <path d="M-20,4C-20,-3 -8,-5 1,-4C12,-4 20,-1 19,5Z" className="cairn" /><path d="M-13,-4C-14,-11 -3,-13 5,-12C13,-11 15,-7 12,-4Z" className="cairn2" /><path d="M-8,-12C-8,-17 0,-19 5,-18C9,-17 9,-13 7,-12Z" className="cairn" /></g>
  </Layer>
  <Layer i={2} depth={6}><Trees s={GOLD.t} cls="q-tree" /></Layer>
</>);

const NIGHT = (() => ({
  far: range("lk-a", [[0, 116], [140, 84], [300, 118], [430, 80], [560, 116], [700, 98], [840, 116], [970, 80], [1100, 118], [1260, 84], [1400, 116]], 204),
  rock: range("lk-b", [[0, 176], [260, 158], [480, 178], [640, 132], [664, 130], [736, 130], [760, 132], [920, 178], [1140, 158], [1400, 176]], 204, { rough: 0.7 }),
  t: pines("lk", [[412, 206, 108], [446, 210, 76], [366, 208, 122], [300, 208, 90], [230, 206, 112], [150, 208, 84], [70, 206, 116], [988, 206, 108], [954, 210, 76], [1034, 208, 122], [1100, 208, 90], [1170, 206, 112], [1250, 208, 84], [1330, 206, 116]]),
  stars: stars("lookout", 130, 130),
}))();
/* a fire lookout with its lamp lit: ink and paper only, the red is kept for calling for help */
const Lookout = () => (<>
  <defs><radialGradient id="lk-glow"><stop offset="0" stopColor="#F6E9BE" stopOpacity=".62" /><stop offset=".4" stopColor="#F0DDA2" stopOpacity=".2" /><stop offset="1" stopColor="#F0DDA2" stopOpacity="0" /></radialGradient></defs>
  <rect width="1400" height="200" className="k-sky" /><Stars sets={NIGHT.stars} />
  <Layer i={0} depth={2}><Ridge r={NIGHT.far} cls="k-far" /></Layer>
  <Layer i={1} depth={3}>
    <ellipse cx="700" cy="66" rx="230" ry="110" fill="url(#lk-glow)" className="fireglow" />
    <Ridge r={NIGHT.rock} cls="k-rock" />
    <path d="M676,132L684,82M724,132L716,82M678,120L720,100M722,120L680,100M682,96L718,84M718,96L682,84M676,132H724" className="k-frame" />
    <path d="M668,82H732V78H668Z" className="k-cab" /><path d="M668,78V70M676,78V70M724,78V70M732,78V70M668,71H732" className="k-rail" />
    <path d="M680,78V54H720V78Z" className="k-cab" /><path d="M684,73V58H693V73ZM695.500,73V58H704.500V73ZM707,73V58H716V73Z" className="k-lamp" />
    <path d="M672,55L700,38L728,55Z" className="k-roof" /><path d="M700,38V26" className="k-frame" />
  </Layer>
  <Layer i={2} depth={6}><Trees s={NIGHT.t} cls="k-tree" /></Layer>
</>);

/* ---- place sheets: a sky over a dark site, a stand of aspens for a color spot ---- */
const DARK = (() => ({
  far: range("dk-a", [[0, 150], [160, 122], [330, 154], [480, 118], [600, 150], [720, 128], [860, 152], [1000, 116], [1160, 154], [1290, 124], [1400, 150]], 204),
  t: treeline("dk", 0, 1400, (x) => 204 + Math.sin(x / 70) * 4, 40, 24), stars: stars("dark", 420, 190), way: (() => {
    const r = rng(hash("way")); let d = "";
    for (let i = 0; i < 360; i++) { const f = r(), off = (r() + r() + r() - 1.5) * 62, s = 0.35 + r() * 0.8; d += `M${(380 + f * 700 + off * 0.4).toFixed(1)},${(188 - f * 210 + off).toFixed(1)}a${s.toFixed(2)},${s.toFixed(2)} 0 1 0 ${(2 * s).toFixed(2)},0a${s.toFixed(2)},${s.toFixed(2)} 0 1 0 ${(-2 * s).toFixed(2)},0`; }
    return d;
  })(),
}))();
const DarkSky = () => (<>
  <defs><linearGradient id="dk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#131B31" /><stop offset=".75" stopColor="#2C3C62" /><stop offset="1" stopColor="#56688E" /></linearGradient>
    <linearGradient id="dk-way" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#B7CEDC" stopOpacity="0" /><stop offset=".5" stopColor="#D5E0EA" stopOpacity=".34" /><stop offset="1" stopColor="#B7CEDC" stopOpacity="0" /></linearGradient></defs>
  <rect width="1400" height="200" fill="url(#dk-sky)" />
  <rect x="280" y="40" width="900" height="110" fill="url(#dk-way)" transform="rotate(-16.7 730 95)" /><path d={DARK.way} className="way" />
  <Stars sets={DARK.stars} />
  <Layer i={0} depth={2}><Ridge r={DARK.far} cls="dk-far" /></Layer><Layer i={1} depth={5}><Trees s={DARK.t} cls="dk-tree" /></Layer>
</>);

const GROVE = (() => {
  const r = rng(hash("grove"));
  const row = (n: number, w: number, y: number) => {
    let trunk = "", marks = "", shade = "";
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.15 + r() * 0.7) / n) * W, ww = w * (0.75 + r() * 0.5), lean = (r() - 0.5) * 16;
      trunk += `M${(x - ww).toFixed(1)},${y}L${(x - ww * 0.75 + lean).toFixed(1)},0H${(x + ww * 0.75 + lean).toFixed(1)}L${(x + ww).toFixed(1)},${y}Z`;
      shade += `M${(x + ww * 0.2).toFixed(1)},${y}L${(x + ww * 0.2 + lean).toFixed(1)},0H${(x + ww * 0.75 + lean).toFixed(1)}L${(x + ww).toFixed(1)},${y}Z`;
      for (let k = 0; k < 5; k++) { const my = y * (0.12 + r() * 0.82), mx = x + lean * (1 - my / y), s = r() > 0.5 ? 1 : -1; marks += `M${(mx + s * ww * 0.8).toFixed(1)},${(my - 1.5).toFixed(1)}q${(-s * ww * 0.9).toFixed(1)},0.5 ${(-s * ww * 1.1).toFixed(1)},2.5q${(s * ww * 0.5).toFixed(1)},1.5 ${(s * ww * 1.1).toFixed(1)},0.5Z`; }
    }
    return { trunk, marks, shade };
  };
  let canopy = "", canopy2 = "";
  for (let i = 0; i < 190; i++) { const x = r() * W, y = r() * 44 - 12, s = 9 + r() * 15; const d = `M${(x - s).toFixed(1)},${y.toFixed(1)}a${s.toFixed(1)},${(s * 0.8).toFixed(1)} 0 1 0 ${(2 * s).toFixed(1)},0a${s.toFixed(1)},${(s * 0.8).toFixed(1)} 0 1 0 ${(-2 * s).toFixed(1)},0`; if (i % 2) canopy += d; else canopy2 += d; }
  return { back: row(34, 4, 168), front: row(15, 9, 204), canopy, canopy2, hill: range("grove", [[0, 92], [200, 60], [430, 96], [700, 52], [970, 96], [1200, 60], [1400, 92]], 180) };
})();
const Grove = () => (<>
  <rect width="1400" height="200" className="g-sky" />
  <Layer i={0} depth={1}><Ridge r={GROVE.hill} cls="g-hill" /></Layer>
  <Layer i={1} depth={2}><path d={GROVE.back.trunk} className="g-back" /><path d={GROVE.canopy2} className="g-leaf2" /></Layer>
  <Layer i={2} depth={4}><path d="M0,170C300,158 500,172 700,166C900,160 1150,172 1400,164V204H0Z" className="g-floor" /><path d={GROVE.front.trunk} className="g-trunk" /><path d={GROVE.front.shade} className="g-trunk-shade" /><path d={GROVE.front.marks} className="g-mark" /><path d={GROVE.canopy} className="g-leaf" /></Layer>
</>);

const SETS = { identify: Marsh, atlas: Herbarium, quests: Summit, safety: Lookout, sky: DarkSky, color: Grove };

export function Scene({ set }: { set: keyof typeof SETS }) {
  const Set = SETS[set];
  return (
    <svg className={"dio dio-" + set} viewBox="0 0 1400 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false"><Set /></svg>
  );
}

/** The head of a tab: its set, full width, with the title card standing in front of it. */
export function SceneHead({ set, eyebrow, eyebrowHidden, title }: { set: keyof typeof SETS; eyebrow: string; eyebrowHidden?: boolean; title: ReactNode }) {
  return (
    <div className="scene-head">
      <div className="scene-art"><Scene set={set} /></div>
      <div className="scene-card">
        <p className="screen-eyebrow" aria-hidden={eyebrowHidden || undefined}><span>{eyebrow}</span></p>
        <h2 className="screen-title">{title}</h2>
      </div>
    </div>
  );
}

/* the empty journal: a book open to a pressed leaf and a page still to fill */
export function OpenJournal() {
  return (
    <svg className="open-journal" viewBox="0 0 220 128" aria-hidden="true" focusable="false">
      <ellipse cx="110" cy="116" rx="98" ry="9" className="oj-floor" />
      <path d="M8,22L110,30L212,22V112L110,120L8,112Z" className="oj-cover" />
      <path d="M14,17C46,8 86,10 110,24V114C86,102 46,100 14,108Z" className="oj-page" /><path d="M206,17C174,8 134,10 110,24V114C134,102 174,100 206,108Z" className="oj-page" />
      <path d="M110,24V114C102,109 95,106 88,104V16C97,18 104,20 110,24Z" className="oj-gutter" /><path d="M110,24V114C115,111 120,109 124,107V18C119,20 114,21 110,24Z" className="oj-gutter2" />
      <g transform="translate(54 100) rotate(9) scale(.6)"><path d={SPRIG} className="ly-lift" transform="translate(2 3)" /><path d={SPRIG} className="b-fern" /></g>
      <rect x="40" y="76" width="26" height="6" className="tape" transform="rotate(-8 53 79)" />
      <path d="M130,34C152,24 176,23 196,27M130,48C152,38 176,37 196,41M130,62C152,52 176,51 196,55M130,76C152,66 176,65 196,69M130,90C146,82 160,80 172,80" className="oj-rule" />
      <g transform="translate(150 98) rotate(-24)"><path d="M0,0H58V7H0Z" className="oj-pencil" /><path d="M0,0H58V3H0Z" className="oj-pencil-lit" /><path d="M0,0L-11,3.5L0,7Z" className="oj-wood" /><path d="M-7,2.3L-11,3.5L-7,4.7Z" className="oj-lead" /></g>
    </svg>
  );
}
