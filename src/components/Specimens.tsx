/* ---------- SPECIMENS ----------
   Cut-paper portraits for the Nature ID drawer, all face-on and symmetrical:
   a columbine, a great horned owl, a swallowtail and a bull elk. Each stands
   for its group; none is offered as an identification. */
import type { WildGroup } from "../lib/vision";

const Mirror = ({ children }: { children: JSX.Element }) => (<>{children}<g transform="translate(120 0) scale(-1 1)">{children}</g></>);
const five = (d: string, cls: string, off = 0) => [0, 1, 2, 3, 4].map((i) => <path key={cls + i} d={d} className={cls} transform={`rotate(${off + i * 72})`} />);

export function ColumbineBloom() {
  return (
    <>
      {five("M0,-5C15,-15 13,-35 0,-47C-13,-35 -15,-15 0,-5Z", "sp-blue")}
      {five("M0,-9L0,-40", "sp-vein")}
      {five("M0,-3C13,-7 16,-23 5,-28L0,-26L-5,-28C-16,-23 -13,-7 0,-3Z", "sp-white", 36)}
      {Array.from({ length: 10 }, (_, i) => <g key={i} transform={`rotate(${i * 36 + 9})`}><path d="M0,0L0,-11" className="sp-stamen" /><circle cy={i % 2 ? -11 : -8} r="2" className="sp-gold" /></g>)}
      <circle r="4" className="sp-gold" />
    </>
  );
}

const PLANT = (
  <>
    <Mirror><g>
      <path d="M60,96C46,92 38,82 34,72" className="sp-stem" />
      <path d="M36,78C24,82 12,78 8,68C14,66 18,66 21,68C17,62 18,56 23,52C30,56 34,64 36,78Z" className="sp-leaf" />
      <path d="M35,76L16,70M32,68L24,57" className="sp-leafvein" />
    </g></Mirror>
    <path d="M60,104V50" className="sp-stem" />
    <g transform="translate(60 46) scale(.92)"><ColumbineBloom /></g>
  </>
);

const BIRD = (
  <>
    <path d="M8,88C30,83 88,92 112,84L112,91C88,99 30,90 8,95Z" className="sp-bark" />
    <path d="M60,16C84,16 91,38 89,58C87,78 75,92 60,96C45,92 33,78 31,58C29,38 36,16 60,16Z" className="sp-owl" />
    <Mirror><g>
      <path d="M33,46C26,60 30,80 44,90C46,74 42,58 33,46Z" className="sp-owl-wing" />
      <path d="M36,58l6,6M36,66l7,6M39,74l5,6" className="sp-ink" />
      <path d="M34,8C38,14 46,18 54,20L38,32C34,26 32,16 34,8Z" className="sp-owl-wing" />
    </g></Mirror>
    <path d="M60,52C74,52 78,64 74,78C71,88 65,93 60,95C55,93 49,88 46,78C42,64 46,52 60,52Z" className="sp-buff" />
    <path d="M50,66q5,4 10,0q5,4 10,0M49,74q5,4 11,0q6,4 11,0M52,82q4,4 8,0q4,4 8,0" className="sp-ink" />
    <Mirror><g>
      <circle cx="47" cy="36" r="13.5" className="sp-buff" />
      <circle cx="48" cy="36" r="8" className="sp-gold sp-edge" />
      <circle cx="48.6" cy="36" r="4.2" className="sp-pupil" /><circle cx="47" cy="34" r="1.3" className="sp-glint" />
      <path d="M36,26C44,22 54,25 60,34" className="sp-brow" />
      <path d="M50,92l-2,6M54,93l-1,6M46,90l-4,5" className="sp-claw" />
    </g></Mirror>
    <path d="M60,38l4.5,7L60,53l-4.5,-8Z" className="sp-beak" />
  </>
);

const INSECT = (
  <>
    <Mirror><g>
      <path d="M58,48C46,52 30,60 28,74C27,82 32,86 36,85C36,91 34,96 37,98C41,97 41,90 43,86C51,82 57,68 59,58Z" className="sp-yellow" />
      <path d="M28,74C27,82 32,86 36,85C36,91 34,96 37,98C41,97 41,90 43,86C47,84 50,80 53,75C46,78 34,79 28,74Z" className="sp-dark" />
      <circle cx="37" cy="80.5" r="2" className="sp-blue-dot" /><circle cx="44" cy="80" r="2" className="sp-blue-dot" /><circle cx="50" cy="75" r="1.8" className="sp-rust-dot" />
      <path d="M58,46C48,30 26,14 6,12C5,28 18,50 34,55C44,56 54,52 59,50Z" className="sp-yellow" />
      <path d="M6,12C5,28 18,50 34,55C36,54 37,53 37,52C24,46 13,30 11,13Z" className="sp-dark" />
      <path d="M21,17C24,28 29,40 36,50M33,24C36,33 40,42 45,49M44,31C46,38 49,44 52,49" className="sp-stripe" />
      <circle cx="12" cy="25" r="1.5" className="sp-gold" /><circle cx="16" cy="34" r="1.5" className="sp-gold" /><circle cx="22" cy="43" r="1.5" className="sp-gold" />
      <path d="M59,33C56,24 51,18 45,16" className="sp-ink" /><circle cx="45" cy="16" r="1.8" className="sp-dark" />
    </g></Mirror>
    <path d="M60,32C64,34 64.5,42 63.5,50C63,64 62,74 60,80C58,74 57,64 56.5,50C55.500,42 56,34 60,32Z" className="sp-dark" />
  </>
);

const MAMMAL = (
  <>
    <Mirror><g>
      <path d="M52,40C44,32 30,30 24,14M39,30C34,24 34,14 37,6M31,25C24,24 17,20 13,12M24,14C23,9 24,5 26,2M47,36C46,28 47,20 51,14" className="sp-antler-u" />
      <path d="M52,40C44,32 30,30 24,14M39,30C34,24 34,14 37,6M31,25C24,24 17,20 13,12M24,14C23,9 24,5 26,2M47,36C46,28 47,20 51,14" className="sp-antler" />
      <path d="M50,46C40,40 30,42 25,48C32,56 42,56 51,54Z" className="sp-elk" /><path d="M46,49C40,46 34,46 31,48.5C36,52 41,52 47,51.5Z" className="sp-pink" />
    </g></Mirror>
    <path d="M44,66C36,78 30,92 26,104H94C90,92 84,78 76,66Z" className="sp-mane" />
    <path d="M40,82l3,10M50,80l2,13M70,80l-2,13M80,82l-3,10M60,88v12" className="sp-mane-ink" />
    <path d="M60,38C70,38 74,46 73,56C72,66 69,74 68,82C67,89 64,92 60,92C56,92 53,89 52,82C51,74 48,66 47,56C46,46 50,38 60,38Z" className="sp-elk" />
    <path d="M60,38C70,38 74,46 73,56C72,66 69,74 68,82C67,89 64,92 60,92Z" className="sp-elk-shade" />
    <Mirror><g><ellipse cx="51.5" cy="58" rx="2.4" ry="3" className="sp-pupil" /><circle cx="51" cy="57" r=".8" className="sp-glint" /></g></Mirror>
    <path d="M54,82C56,79 64,79 66,82C66,87 63,89 60,89C57,89 54,87 54,82Z" className="sp-dark" />
  </>
);

export function Specimen({ kind }: { kind: "plant" | WildGroup }) {
  return (
    <svg className="specimen" viewBox="0 0 120 104" aria-hidden="true" focusable="false">
      {kind === "plant" ? PLANT : kind === "bird" ? BIRD : kind === "insect" ? INSECT : MAMMAL}
    </svg>
  );
}
