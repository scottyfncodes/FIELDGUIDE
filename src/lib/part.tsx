import { createElement, forwardRef, useEffect, useReducer, useState } from "react";
import type { ComponentType, ForwardRefExoticComponent, ReactNode } from "react";

/* ---------- PARTS: code that downloads after the first screen ----------
   React.lazy remembers a failed download for good, so one dropped request
   would break a tab until the app is reloaded. A part asks again each time it
   is shown, draws at once when its code is already here, and reports a
   download that failed as MissingPart, which the error boundaries turn into a
   card with a retry and the call button. */

export class MissingPart extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "MissingPart";
  }
}

interface Options<P> {
  /** shown while the code is on its way */
  waiting: (props: P) => ReactNode;
  /** shown in place when the download failed; without it the nearest error boundary takes over */
  missing?: (retry: () => void) => ReactNode;
}

export type Part<P> = ForwardRefExoticComponent<P> & { preload: () => Promise<void> };

export function part<P extends object>(load: () => Promise<ComponentType<P>>, { waiting, missing }: Options<P>): Part<P> {
  let code: ComponentType<P> | null = null;
  let asking: Promise<void> | null = null;
  const preload = () => {
    asking ??= load().then((c) => { code = c; }, (e) => { asking = null; throw new MissingPart(e); });
    return asking;
  };

  const PartView = forwardRef<unknown, P>(function PartView(props, ref) {
    const [failed, setFailed] = useState<Error | null>(null);
    const [, redraw] = useReducer((n: number) => n + 1, 0);
    useEffect(() => {
      if (code || failed) return;
      let live = true;
      preload().then(() => { if (live) redraw(); }, (e: Error) => { if (live) setFailed(e); });
      return () => { live = false; };
    }, [failed]);
    if (code) return createElement(code, (ref ? { ...props, ref } : props) as P);
    if (!failed) return <>{waiting(props as P)}</>;
    if (missing) return <>{missing(() => setFailed(null))}</>;
    throw failed;
  });
  return Object.assign(PartView, { preload }) as unknown as Part<P>;
}
