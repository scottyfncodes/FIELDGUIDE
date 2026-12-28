import { clockLon } from "../lib/scenery";
import { HomeScene } from "./Diorama";

/* The opening card of the home screen: a pop-up diorama with the month's
   expedition on a plaque. The set is lit by the real Sun and Moon over the
   search point (or, before there is one, over the middle of this phone's time
   zone at 40 degrees north). The trail count is the live search's own. */

const MONTH_NAME = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function TitleCard({ month, date, trails, place, at, radiusMi }: {
  month: number;
  date: Date;
  /** how many the current search found; null before there is one */
  trails: number | null;
  place: string | null;
  /** where the light falls: the search point */
  at: { lat: number; lon: number } | null;
  /** the search radius the trail count is for */
  radiusMi: number;
}) {
  const lat = at?.lat ?? 40, lon = at?.lon ?? clockLon(date);
  return (
    <header className={"title-card" + (place ? " tc-set" : "")}>
      <HomeScene date={date} lat={lat} lon={lon} />
      <div className="tc-plaque">
        <p className="tc-eyebrow"><span>{place && `${place} · `}{date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</span></p>
        <p className="tc-title">The {MONTH_NAME[month - 1]} Expedition</p>
        <p className="tc-counts">
          {trails != null ? `${trails} trails in ${radiusMi} mi` : "Trails, leaves and dark skies around you"}
        </p>
      </div>
    </header>
  );
}
