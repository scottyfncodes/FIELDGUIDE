import { clockLon } from "../lib/scenery";
import { HomeScene } from "./Diorama";

/* The opening card of the home screen: a pop-up diorama with the month's
   expedition on a plaque. The set is lit by the real Sun and Moon over the
   search point (or, before there is one, over this phone's time zone at
   Colorado's latitude). Every number on it is counted from the data. */

const MONTH_NAME = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function TitleCard({ month, date, counts, place, at, radiusMi }: {
  month: number;
  date: Date;
  /** trails: how many the current search found; null before there is one */
  counts: { trails: number | null; color: number; sky: number };
  place: string | null;
  /** where the light falls: the search point */
  at: { lat: number; lon: number } | null;
  /** the search radius the trail count is for */
  radiusMi: number;
}) {
  const lat = at?.lat ?? 39, lon = at?.lon ?? clockLon(date);
  return (
    <header className={"title-card" + (place ? " tc-set" : "")}>
      <HomeScene date={date} lat={lat} lon={lon} />
      <div className="tc-plaque">
        <p className="tc-eyebrow"><span>{place ?? "Colorado and beyond"} · {date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</span></p>
        <p className="tc-title">The {MONTH_NAME[month - 1]} Expedition</p>
        <p className="tc-counts">
          {/* each count stays whole; on a narrow phone the line breaks at a diamond */}
          <span className="tc-c">{counts.trails != null ? `${counts.trails} trails in ${radiusMi} mi` : "Trails anywhere"}</span> <i aria-hidden="true">◆</i>{" "}
          <span className="tc-c">{counts.color} color spots</span> <i aria-hidden="true">◆</i> <span className="tc-c">{counts.sky} dark skies</span>
        </p>
      </div>
    </header>
  );
}
