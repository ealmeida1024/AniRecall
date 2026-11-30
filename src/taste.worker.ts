import {
  tasteMatches,
  type Candidate,
  type Local,
  type Snapshot,
} from "./core";

export type TasteJob = {
  request: number;
  candidates: Candidate[];
  snapshot: Snapshot;
  reviews: Local["reviews"];
};
export type TasteReply = {
  request: number;
  results: ReturnType<typeof tasteMatches>;
};

self.onmessage = (event: MessageEvent<TasteJob>) => {
  const job = event.data;
  const reply: TasteReply = {
    request: job.request,
    results: tasteMatches(job.candidates, job.snapshot, job.reviews),
  };
  self.postMessage(reply);
};
