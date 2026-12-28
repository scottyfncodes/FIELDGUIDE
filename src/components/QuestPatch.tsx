/* ---------- QUEST PATCHES ----------
   Every quest is an embroidered patch. The stitched ring is the progress: one
   length of thread per thing the quest asks for. An unstarted patch is chalked
   out in outline, a started one is on mustard, a finished one is on burgundy. */
const LEAF = "M0,-19C10,-11 12,3 0,15C-12,3 -10,-11 0,-19Z";
const PINE = "M0,-20L9,-6H5L13,6H7L15,16H-15L-7,6H-13L-5,-6H-9Z";

const EMBLEM: Record<string, JSX.Element> = {
  "wild-trio": (<>
    <g transform="translate(-15 -8) rotate(-24)"><path d="M0,-17C8,-10 9,4 2,14H-2C-9,4 -8,-10 0,-17Z" className="e1" /><path d="M0,-11V22M0,-2L5,-7M0,4L6,-1M0,-2L-5,-7M0,4L-6,-1" className="el" /></g>
    <g transform="translate(17 -9)"><path d="M-10,-6L-5,-3M-11,2H-6M-9,10L-5,7M10,-6L5,-3M11,2H6M9,10L5,7M-2,-10L-5,-15M2,-10L5,-15" className="el" /><ellipse cy="3" rx="6.5" ry="9" className="e2" /><circle cy="-8" r="3.6" className="e1" /><path d="M0,-5V12" className="el" /></g>
    <g transform="translate(1 19)"><path d="M0,-3C5,-3 9,2 7,6C5,9 2,6.500 0,6.500C-2,6.500 -5,9 -7,6C-9,2 -5,-3 0,-3Z" className="e1" />{[[-9.5, -3], [-3.6, -8], [3.6, -8], [9.5, -3]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="2.5" ry="3.4" className="e1" />)}</g>
  </>),
  "five-plants": (<><path d="M0,27C-1,10 1,-6 0,-16M0,16L-14,7M0,16L14,7M0,3L-13,-8M0,3L13,-8" className="el" />
    {[[0, -14, 0, 0.78], [-13, 8, -62, 0.6], [13, 8, 62, 0.6], [-12, -7, -48, 0.66], [12, -7, 48, 0.66]].map(([x, y, a, k], i) => <path key={i} d={LEAF} transform={`translate(${x} ${y}) rotate(${a}) scale(${k}) translate(0 -13)`} className={i ? "e2" : "e1"} />)}</>),
  "leaf-shapes": (<>{[-60, -30, 0, 30, 60].map((a) => <g key={a} transform={`translate(0 20) rotate(${a})`}><path d={LEAF} transform="translate(0 -26) scale(.72)" className="e1" /><path d="M0,-2V-34" className="el" /></g>)}</>),
  "three-trees-one-outing": (<><path d={PINE} transform="translate(-17 5) scale(.8)" className="e2" /><path d={PINE} transform="translate(17 5) scale(.8)" className="e2" /><path d={PINE} transform="translate(0 0) scale(1.15)" className="e1" /><path d="M-28,20H28" className="el" /></>),
  "count-the-needles": (<>{[[-19, 2], [0, 3], [19, 5]].map(([x, n]) => <g key={x} transform={`translate(${x} 20)`}>{Array.from({ length: n }, (_, i) => { const a = (i - (n - 1) / 2) * (n === 5 ? 7 : 11); return <path key={i} d="M-1.1,0L0,-40L1.1,0Z" transform={`rotate(${a})`} className="e1 en" />; })}<rect x="-3.5" y="-4" width="7" height="9" rx="1.5" className="e2" /></g>)}</>),
  "summer-wildflowers": (<><path d="M0,2V28M0,24C-8,22 -13,17 -15,11M0,20C8,18 13,13 15,7" className="el" />{Array.from({ length: 8 }, (_, i) => <path key={i} d="M0,-5C6,-10 5,-19 0,-23C-5,-19 -6,-10 0,-5Z" transform={`translate(0 -4) rotate(${i * 45})`} className="e1" />)}<circle cy="-4" r="6" className="e2" /></>),
  "above-treeline": (<><path d="M-33,20L-11,-15L-2,-3L8,-21L33,20Z" className="e2" /><path d="M-11,-15L-2,-3L8,-21L18,-5L12,-8L8,-3L3,-8L-2,-1L-7,-7L-12,-3L-17,-6Z" className="e1" /><path d="M-33,20H33" className="el" /></>),
  "new-ground": (<><path d="M-24,22C-8,20 18,19 14,9C10,0 -14,4 -13,-5C-12,-12 2,-12 1,-18" className="el ew" /><path d="M1,-18V-30L14,-25.5L1,-21" className="e1" /><path d="M-28,12L-20,-2L-12,12Z" className="e2" /><path d="M16,2L23,-10L30,2Z" className="e2" /></>),
  "leaf-peeper": (<><path d="M0,24V-16M0,6L-12,-6M0,6L12,-6" className="el" /><path d="M0,-25C8,-20 22,-16 23,-2C24,9 11,15 0,14C-11,15 -24,9 -23,-2C-22,-16 -8,-20 0,-25Z" className="e1" /><path d="M0,24V-15M0,6L-11,-5M0,6L11,-5M0,-3L-8,-11M0,-3L8,-11" className="el" /></>),
  "dark-sky": (<><path d="M-6,-24A19,19 0 1 0 15,2A16,16 0 0 1 -6,-24Z" className="e1" />{[[12, -20, 1], [22, -6, 0.6], [-22, -14, 0.55], [3, -9, 0.5]].map(([x, y, s]) => <path key={x} d="M0,-7L1.7,-1.7L7,0L1.7,1.7L0,7L-1.7,1.7L-7,0L-1.7,-1.7Z" transform={`translate(${x} ${y}) scale(${s})`} className="e2" />)}<path d="M-30,24L-18,14L-6,22L8,12L30,24Z" className="e2" /></>),
  "every-tree": (<>{[-23, 23].map((x) => <path key={x} d={PINE} transform={`translate(${x} 9) scale(.55)`} className="e2" />)}{[-12, 12].map((x) => <path key={x} d={PINE} transform={`translate(${x} 6) scale(.75)`} className="e2" />)}<path d="M0,-24C12,-24 17,-14 14,-7C20,0 14,10 3,9V21H-3V9C-14,10 -20,0 -14,-7C-17,-14 -12,-24 0,-24Z" className="e1" /><path d="M-30,21H30" className="el" /></>),
};

export function QuestPatch({ id, count, target }: { id: string; count: number; target: number }) {
  const R = 43, circ = 2 * Math.PI * R, seg = circ / target, gap = target > 1 ? Math.min(4, seg * 0.25) : 0;
  const state = count >= target ? "done" : count > 0 ? "on" : "off";
  return (
    <svg className={"patch patch-" + state} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle cx="51" cy="52.5" r="48" className="p-shadow" />
      <circle cx="50" cy="50" r="48" className="p-rim" />
      <circle cx="50" cy="50" r={R} className="p-track" strokeDasharray={`${seg - gap} ${gap}`} transform="rotate(-90 50 50)" />
      {count > 0 && <circle cx="50" cy="50" r={R} className="p-thread" transform="rotate(-90 50 50)"
        strokeDasharray={Array.from({ length: count }, (_, i) => (i === count - 1 ? `${seg - gap} ${circ}` : `${seg - gap} ${gap}`)).join(" ")} />}
      <circle cx="50" cy="50" r="37.5" className="p-field" />
      <circle cx="50" cy="50" r="34.5" className="p-stitch" />
      <g transform="translate(50 50) scale(.98)" className="p-art">{EMBLEM[id]}</g>
    </svg>
  );
}
