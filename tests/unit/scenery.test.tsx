import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ReliefModel, ringsFor } from "../../src/components/TopoPlate";
import { QuestPatch } from "../../src/components/QuestPatch";
import { QUESTS } from "../../src/lib/quests";
import { clockLon, lightAt, moonPath, range } from "../../src/lib/scenery";

/* The scenery is decoration, but the parts of it that say something true have to be true. */
const DENVER = [39.74, -104.99] as const;
const at = (iso: string) => lightAt(new Date(iso), ...DENVER);

describe("scene light", () => {
  it("follows the Sun over the place", () => {
    expect(at("2026-07-14T19:00:00Z").light).toBe("day");   // 1 pm
    expect(at("2026-07-14T11:45:00Z").light).toBe("dawn");  // 5:45 am, sunrise 5:43
    expect(at("2026-07-15T02:30:00Z").light).toBe("dusk");  // 8:30 pm, sunset 8:27
    expect(at("2026-07-14T07:00:00Z").light).toBe("night"); // 1 am
  });
  it("stands the Sun lower at a winter noon than a summer one", () => {
    expect(at("2026-12-21T19:00:00Z").sun).toBeLessThan(at("2026-06-21T19:00:00Z").sun);
  });
  it("is lit for the place, not the phone's clock: one moment, day in Denver and night in Delhi", () => {
    const d = new Date("2026-07-14T19:00:00Z");
    expect(lightAt(d, ...DENVER).light).toBe("day");
    expect(lightAt(d, 28.6, 77.2).light).toBe("night");
  });
  it("knows the Moon: full on 2026-08-28, new on 2026-08-12", () => {
    expect(Math.abs(at("2026-08-28T04:18:00Z").phase - 180)).toBeLessThan(3);
    const n = at("2026-08-12T17:37:00Z").phase;
    expect(Math.min(n, 360 - n)).toBeLessThan(3);
  });
});

describe("light before there is a search point", () => {
  const tz = process.env.TZ;
  afterEach(() => { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; });
  it("uses the time zone's meridian in summer and winter alike, so dusk isn't an hour early", () => {
    process.env.TZ = "America/Denver";
    expect(clockLon(new Date("2026-07-14T12:00:00Z"))).toBe(-105);
    expect(clockLon(new Date("2026-12-14T12:00:00Z"))).toBe(-105);
  });
});

describe("moon drawing", () => {
  /* sweep flags: the limb on the right (1) when waxing, left (0) when waning; the
     terminator bulges the same way round for a gibbous Moon and back for a crescent */
  const flags = (deg: number) => [...moonPath(deg, 10).matchAll(/ 0 0 (\d) /g)].map((m) => Number(m[1]));
  it("lights the right side waxing and the left side waning", () => {
    expect(flags(45)).toEqual([1, 0]);
    expect(flags(135)).toEqual([1, 1]);
    expect(flags(225)).toEqual([0, 0]);
    expect(flags(315)).toEqual([0, 1]);
  });
});

describe("relief model and patches", () => {
  it("stacks one layer per ring of listed climbing, plus the flag", () => {
    for (const gain of [100, 1000, 2850, 3600]) {
      const { container, unmount } = render(<ReliefModel id="t" gain={gain} />);
      expect(container.querySelectorAll(".rl-top").length).toBe(ringsFor(gain));
      unmount();
    }
  });
  it("draws an emblem for every quest and threads only what's been earned", () => {
    QUESTS.forEach((q) => {
      const { container, unmount } = render(<QuestPatch id={q.id} count={0} target={3} />);
      expect(container.querySelector(".p-art")!.childElementCount, q.id).toBeGreaterThan(0);
      expect(container.querySelector(".p-thread")).toBeNull();
      unmount();
    });
    const { container } = render(<QuestPatch id="leaf-shapes" count={2} target={5} />);
    /* two lengths of thread: stitch, gap, stitch, then bare to the end */
    expect(container.querySelector(".p-thread")!.getAttribute("stroke-dasharray")!.split(" ")).toHaveLength(4);
  });
  it("draws the same range every time", () => {
    const bones: [number, number][] = [[0, 50], [40, 10], [80, 50]];
    expect(range("a", bones, 60)).toEqual(range("a", bones, 60));
  });
});
