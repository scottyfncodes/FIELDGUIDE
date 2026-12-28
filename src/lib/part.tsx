import { createElement, forwardRef, useEffect, useReducer, useState } from "react";
import type { ComponentType, ForwardRefExoticComponent, ReactNode } from "react";

/* ---------- PARTS: code that downloads after the first screen ----------
   React.lazy remembers a failed download for good, so one dropped request
   would break a tab until the app is reloaded. A part asks again each time it
   is shown, draws at once when its code is already here, and reports a
   download that failed as MissingPart, which the error boundaries turn into a
   card with a retry and the call button.

   Some browsers (Chrome 141, for one) also remember a failed import() until the
   page is reloaded. So when a person tries again and it still fails although the
   site answers, the page is reloaded; the address keeps their place. */

/** The outside world, in one place so tests can stand in for it. */
export const site = {
  answers: () => fetch("/manifest.json", { cache: "no-store" }).then((r) => r.ok, () => false),
  reload: () => window.location.reload(),
};

export class MissingPart extends Error {
  constructor(cause: unknown, private readonly ask: () => Promise<void>) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "MissingPart";
  }

  /** Downloads it again. True once it's here; false if there's still no connection. */
  async again(): Promise<boolean> {
    try {
      await this.ask();
      return true;
    } catch {
      if (await site.answers()) site.reload();
      return false;
    }
  }
}

interface Options<P> {
  /** shown while the code is on its way */
  waiting: (props: P) => ReactNode;
  /** shown in place when the download failed; without it the nearest error boundary takes over */
  missing?: (retry: () => void, trying: boolean) => ReactNode;
}

export type Part<P> = ForwardRefExoticComponent<P> & { preload: () => Promise<void> };

export function part<P extends object>(load: () => Promise<ComponentType<P>>, { waiting, missing }: Options<P>): Part<P> {
  let code: ComponentType<P> | null = null;
  let asking: Promise<void> | null = null;
  const preload = (): Promise<void> => {
    asking ??= load().then((c) => { code = c; }, (e) => { asking = null; throw new MissingPart(e, preload); });
    return asking;
  };

  const PartView = forwardRef<unknown, P>(function PartView(props, ref) {
    const [failed, setFailed] = useState<MissingPart | null>(null);
    const [trying, setTrying] = useState(false);
    const [, redraw] = useReducer((n: number) => n + 1, 0);
    useEffect(() => {
      if (code || failed) return;
      let live = true;
      preload().then(() => { if (live) redraw(); }, (e: MissingPart) => { if (live) setFailed(e); });
      return () => { live = false; };
    }, [failed]);
    if (code) return createElement(code, (ref ? { ...props, ref } : props) as P);
    if (!failed) return <>{waiting(props as P)}</>;
    if (missing) return <>{missing(() => { setTrying(true); failed.again().then((here) => { setTrying(false); if (here) setFailed(null); }); }, trying)}</>;
    throw failed;
  });
  return Object.assign(PartView, { preload }) as unknown as Part<P>;
}
