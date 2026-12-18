// Global image loading queue (2026-12-15, user: 进游戏越来越慢、
// 很多东西没有加载出来).
//
// Root cause of the slowdown: every preload path fired its images
// all at once with fetchPriority "high" — entering a battle could
// start 80+ sequence frames (a default deck is ~31 MB of frames)
// plus paintings, monster sprites and card faces in parallel. On a
// phone they starved each other: the background, elf, tower and
// monsters queued behind megabytes of effect frames, decodes
// stormed the main thread, and under memory pressure some images
// simply never landed.
//
// Every preload now goes through this queue: at most MAX_PARALLEL
// fetches/decodes run at once, ordered by priority so what the
// player sees first loads first:
//   0 = battle core (background, elf, tower, this level's monsters)
//   1 = normal-card art + non-sequence deck paintings
//   2 = deck sequence frames (interleaved by frame index, so every
//       card gets its early frames before any card gets its late ones)
//   3 = background warm-up (training roster, idle prefetch)
// A draw-time request for an image that was never preloaded jumps
// the queue (it is on screen NOW), and re-requesting a queued image
// at a higher priority promotes it.

export const LOAD_PRIORITY = {
  core: 0,
  deckArt: 1,
  deckSeq: 2,
  background: 3,
} as const;

const MAX_PARALLEL = 6;

interface Job {
  url: string;
  el: HTMLImageElement;
  priority: number;
  /** tie-breaker inside one priority (lower loads first) */
  order: number;
  started: boolean;
  settled: boolean;
  promise: Promise<HTMLImageElement>;
  resolve: (el: HTMLImageElement) => void;
}

const jobs = new Map<string, Job>();
const waiting: Job[] = [];
let running = 0;
let orderSeq = 0;

function pump(): void {
  while (running < MAX_PARALLEL && waiting.length > 0) {
    waiting.sort((a, b) => a.priority - b.priority || a.order - b.order);
    const job = waiting.shift()!;
    if (job.settled) continue;
    job.started = true;
    running += 1;
    if ("fetchPriority" in job.el) {
      job.el.fetchPriority = job.priority <= 1 ? "high" : "low";
    }
    job.el.src = job.url;
    const finish = () => {
      if (job.settled) return;
      job.settled = true;
      running -= 1;
      job.resolve(job.el);
      pump();
    };
    // decode() resolves once the pixels are ready to draw; it also
    // rejects on a failed load — either way the job is settled and
    // callers check naturalWidth for the verdict.
    job.el.decode().then(finish, finish);
  }
}

/**
 * Queue an image for fetch + decode. Resolves with the element once
 * settled (loaded or failed — check `el.naturalWidth`). Deduped by
 * URL: repeat calls return the same promise and promote the job if
 * the new priority is higher.
 */
export function loadImage(
  url: string,
  priority: number = LOAD_PRIORITY.deckArt,
  order?: number,
): Promise<HTMLImageElement> {
  const existing = jobs.get(url);
  if (existing) {
    if (!existing.started && priority < existing.priority) {
      existing.priority = priority;
      if (order !== undefined) existing.order = order;
    }
    return existing.promise;
  }
  let resolve!: (el: HTMLImageElement) => void;
  const promise = new Promise<HTMLImageElement>((res) => {
    resolve = res;
  });
  const job: Job = {
    url,
    el: new Image(),
    priority,
    order: order ?? orderSeq++,
    started: false,
    settled: false,
    promise,
    resolve,
  };
  jobs.set(url, job);
  waiting.push(job);
  pump();
  return promise;
}

/**
 * The cached element for a URL, for draw paths. If it was never
 * queued, start loading it immediately (draw-time = on screen now,
 * so it bypasses the queue cap rather than popping in late).
 */
export function cachedImage(url: string): HTMLImageElement {
  const existing = jobs.get(url);
  if (existing) {
    if (!existing.started) {
      existing.priority = -1;
      pump();
    }
    return existing.el;
  }
  const el = new Image();
  el.src = url;
  let resolve!: (el: HTMLImageElement) => void;
  const promise = new Promise<HTMLImageElement>((res) => {
    resolve = res;
  });
  const job: Job = {
    url,
    el,
    priority: -1,
    order: orderSeq++,
    started: true,
    settled: false,
    promise,
    resolve,
  };
  jobs.set(url, job);
  el.decode().then(
    () => {
      job.settled = true;
      resolve(el);
    },
    () => {
      job.settled = true;
      resolve(el);
    },
  );
  return el;
}

/** True once the image is fetched, decoded and drawable. */
export function imageReady(el: HTMLImageElement | undefined): boolean {
  return !!el && el.complete && el.naturalWidth > 0;
}

/**
 * Drop a queued (not yet started) load so it never fetches. Started
 * or settled loads are left alone — their bytes are already here.
 * Used when releasing sequence frames nobody will cast.
 */
export function cancelQueuedImage(url: string): void {
  const job = jobs.get(url);
  if (!job || job.started) return;
  jobs.delete(url);
  const i = waiting.indexOf(job);
  if (i >= 0) waiting.splice(i, 1);
  job.settled = true;
  job.resolve(job.el);
}

/** Forget a settled/failed load so a later request retries it. */
export function forgetImage(url: string): void {
  const job = jobs.get(url);
  if (!job || (job.started && !job.settled)) return;
  cancelQueuedImage(url);
  jobs.delete(url);
}
