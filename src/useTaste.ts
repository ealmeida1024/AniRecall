import { useEffect, useMemo, useRef, useState } from "react";
import {
  tasteMatches,
  type Candidate,
  type Local,
  type Media,
  type Snapshot,
} from "./core";
import type { TasteJob, TasteReply } from "./taste.worker";

function compact(media: Media): Media {
  const { id, title, genres, tags, studios, seasonYear, format } = media;
  return {
    id,
    title,
    genres,
    tags,
    studios,
    seasonYear,
    format,
    type: media.type,
    status: media.status,
    episodes: media.episodes,
    season: media.season,
    popularity: media.popularity,
    isAdult: media.isAdult,
  };
}
const noResults: ReturnType<typeof tasteMatches> = [];

export function useTaste(
  enabled: boolean,
  available: Candidate[],
  snapshot: Snapshot | undefined,
  reviews: Local["reviews"],
) {
  const worker = useRef<Worker | null>(null);
  const generation = useRef(0);
  const [finished, setFinished] = useState<{
    items: Candidate[];
    snapshot: Snapshot;
    reviews: Local["reviews"];
    results: typeof noResults;
  }>();
  useEffect(() => () => worker.current?.terminate(), []);
  useEffect(() => {
    if (!enabled || !snapshot || !available.length) return;
    const request = ++generation.current;
    let cancelled = false;
    const complete = (results: typeof noResults) => {
      if (!cancelled)
        setFinished({ items: available, snapshot, reviews, results });
    };
    let instance: Worker;
    try {
      instance =
        worker.current ??
        new Worker(new URL("./taste.worker.ts", import.meta.url), {
          type: "module",
        });
      worker.current = instance;
    } catch {
      complete(tasteMatches(available, snapshot, reviews));
      return;
    }
    const onMessage = (event: MessageEvent<TasteReply>) => {
      if (event.data.request !== request) return;
      const real = new Map(
        available.map((candidate) => [candidate.media.id, candidate]),
      );
      complete(
        event.data.results.map((result) => ({
          ...result,
          candidate: real.get(result.candidate.media.id) ?? result.candidate,
        })),
      );
    };
    const onError = () => {
      instance.terminate();
      if (worker.current === instance) worker.current = null;
      complete(tasteMatches(available, snapshot, reviews));
    };
    instance.addEventListener("message", onMessage);
    instance.addEventListener("error", onError, { once: true });
    const job: TasteJob = {
      request,
      candidates: available.map((candidate) => ({
        media: compact(candidate.media),
        links: [],
        suggested: candidate.suggested,
      })),
      snapshot: {
        id: snapshot.id,
        at: snapshot.at,
        entries: Object.fromEntries(
          Object.values(snapshot.entries)
            .filter(
              (entry) =>
                entry.status === "COMPLETED" || entry.status === "REPEATING",
            )
            .map((entry) => [
              entry.mediaId,
              {
                ...entry,
                providerData: undefined,
                media: compact(entry.media),
              },
            ]),
        ),
      },
      reviews: Object.fromEntries(
        Object.values(reviews)
          .filter((review) => review.decision === "watched")
          .map((review) => [
            review.media.id,
            { ...review, media: compact(review.media) },
          ]),
      ),
    };
    instance.postMessage(job);
    return () => {
      cancelled = true;
      instance.removeEventListener("message", onMessage);
      instance.removeEventListener("error", onError);
    };
  }, [enabled, available, snapshot, reviews]);
  const current =
    finished?.items === available &&
    finished?.snapshot === snapshot &&
    finished?.reviews === reviews;
  const retained = useMemo(() => {
    if (!enabled || !snapshot || finished?.snapshot !== snapshot)
      return noResults;
    const ids = new Set(available.map((candidate) => candidate.media.id));
    return finished.results.filter((result) =>
      ids.has(result.candidate.media.id),
    );
  }, [enabled, snapshot, finished, available]);
  return {
    matches: current ? finished.results : retained,
    pending: enabled && !!snapshot && available.length > 0 && !current,
  };
}
