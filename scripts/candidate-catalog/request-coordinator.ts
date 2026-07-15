const MIN_HOST_INTERVAL_MS = 1_500;

// Coordination is intentionally process-local. Multiple Node processes need an
// external/shared rate limiter to preserve the same host pacing guarantee.
const lastRequestByHost = new Map<string, number>();
const hostTails = new Map<string, Promise<void>>();

export type RequestTiming = {
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
};

const defaultSleep = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export async function coordinateHostRequest<T>(
  url: string,
  timing: RequestTiming,
  request: () => Promise<T>,
): Promise<T> {
  const host = new URL(url).host;
  const previousTail = hostTails.get(host) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const currentTail = new Promise<void>((resolve) => { release = resolve; });
  hostTails.set(host, currentTail);

  await previousTail;
  const now = timing.now ?? Date.now;
  const sleep = timing.sleep ?? defaultSleep;
  try {
    const previousStart = lastRequestByHost.get(host);
    if (previousStart !== undefined) {
      const wait = MIN_HOST_INTERVAL_MS - (now() - previousStart);
      if (wait > 0) await sleep(wait);
    }
    lastRequestByHost.set(host, now());
    return await request();
  } finally {
    release();
    if (hostTails.get(host) === currentTail) hostTails.delete(host);
  }
}
