import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CrashCard, ErrorBoundary } from "../../src/components/ErrorBoundary";
import { part } from "../../src/lib/part";

const Hello = ({ who }: { who: string }) => <p>Hello {who}</p>;
const waiting = () => <p>Loading</p>;

describe("parts that download after the first screen", () => {
  beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });

  it("waits, then draws; a preloaded one draws at once and downloads once", async () => {
    const load = vi.fn(async () => Hello);
    const P = part(load, { waiting });
    const first = render(<P who="there" />);
    expect(screen.getByText("Loading")).toBeTruthy();
    expect(await screen.findByText("Hello there")).toBeTruthy();
    first.unmount();
    render(<P who="again" />);
    expect(screen.getByText("Hello again")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("a failed download reaches the boundary, and trying again downloads again", async () => {
    let up = false;
    const load = vi.fn(async () => { if (!up) throw new TypeError("Failed to fetch"); return Hello; });
    const P = part(load, { waiting });
    render(<ErrorBoundary fallback={(e, retry) => <CrashCard what="screen" error={e} onRetry={retry} onSafety={() => {}} />}><P who="you" /></ErrorBoundary>);
    expect(await screen.findByRole("heading", { name: /hasn't downloaded yet/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Call 911" }).getAttribute("href")).toBe("tel:911");
    up = true;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Hello you")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("tries again by itself when the connection returns", async () => {
    let up = false;
    const P = part(async () => { if (!up) throw new TypeError("Failed to fetch"); return Hello; }, { waiting });
    render(<ErrorBoundary fallback={(e, retry) => <CrashCard what="screen" error={e} onRetry={retry} />}><P who="back" /></ErrorBoundary>);
    await screen.findByRole("heading", { name: /hasn't downloaded yet/i });
    up = true;
    act(() => { window.dispatchEvent(new Event("online")); });
    expect(await screen.findByText("Hello back")).toBeTruthy();
  });

  it("an inline part shows its own message instead", async () => {
    let up = false;
    const P = part(async () => { if (!up) throw new Error("x"); return Hello; }, { waiting, missing: (retry) => <button type="button" onClick={retry}>Again</button> });
    render(<P who="map" />);
    const again = await screen.findByRole("button", { name: "Again" });
    up = true;
    fireEvent.click(again);
    expect(await screen.findByText("Hello map")).toBeTruthy();
  });
});
