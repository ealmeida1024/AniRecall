import { t } from "./i18n";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { MessageSquareText, CalendarHeart, Aperture, ArrowRight, Ban, BookmarkPlus, CircleMinus, Play, Square, UserCircle, Archive, BarChart3, Calendar, Check, Compass, Grid2X2, House, Layers, Heart, Settings2, Search, Sparkles, Trophy, Zap } from "lucide-react";
import { isTauri } from "@tauri-apps/api/core";
import { discoveryFormats, type DiscoveryFormat, type Media, type Status } from "./core";
import { getTitlePreference } from "./core";


export const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
export const donationUrl = "https://paypal.me/akamephuu";
export const desktopApp = () => isTauri() && !isMobile;

export const autoBrowseModes = ["smart", "taste", "grid", "memory", "speed", "deep"];

export const nav = [
  ["home", "Home", House],
  ["smart", "Smart Discovery", Compass],
  ["taste", "Based on Your Taste", Heart],
  ["franchise", "Franchise Recovery", Layers],
  ["grid", "Grid Discovery", Grid2X2],
  ["lookup", "Catalogue Search", Search],
  ["describe", "Describe It", MessageSquareText],
  ["season", "Season Explorer", Calendar],
  ["memory", "Memory Challenge", Sparkles],
  ["speed", "Speed Run", Zap],
  ["ratings", "Rating Review", Check],
  ["deep", "Deep Recovery", Aperture],
  ["sync", "Pending Sync", Archive],
  ["achieve", "Achievements", Trophy],
  ["stats", "Statistics", BarChart3],
  ["recap", "Year in Review", CalendarHeart],
  ["accounts", "Accounts", UserCircle],
  ["settings", "Settings", Settings2],
] as const;
export type Page = (typeof nav)[number][0];
export const modes: Page[] = [
  "smart",
  "taste",
  "franchise",
  "grid",
  "lookup",
  "season",
  "memory",
  "speed",
  "deep",
];
export const reviewActions = [
  {
    id: "watched",
    icon: Check,
    label: "Watched",
    key: "1",
    help: "Queue as completed with all known episodes watched.",
  },
  {
    id: "never",
    icon: CircleMinus,
    label: "Never watched",
    key: "2",
    help: "Hide this title and its known sequel chain from discovery.",
  },
  {
    id: "watching",
    icon: Play,
    label: "Watching",
    key: "3",
    help: "Queue as currently watching with zero episodes recorded.",
  },
  {
    id: "planning",
    icon: BookmarkPlus,
    label: "Plan to watch",
    key: "4",
    help: "Queue this title for your plan-to-watch list.",
  },
  {
    id: "dropped",
    icon: Square,
    label: "Dropped",
    key: "5",
    help: "Queue as dropped with zero episodes recorded.",
  },
  {
    id: "blacklist",
    icon: Ban,
    label: "Blacklist",
    key: "ArrowDown",
    help: "Open confirmation to hide this series and its known franchise entries.",
  },
  {
    id: "skip",
    icon: ArrowRight,
    label: "Skip",
    key: "ArrowRight",
    help: "Move to the next title without adding this one to your sync queue.",
  },
] as const;
export const seasonLabels: Record<string, string> = {
  WINTER: "Winter",
  SPRING: "Spring",
  SUMMER: "Summer",
  FALL: "Fall",
};
export const latestYear = new Date().getFullYear() + 1;
export const releaseYears = Array.from(
  { length: latestYear - 1916 },
  (_, index) => latestYear - index,
);
export const statusName: Record<Status, string> = {
  COMPLETED: "Completed",
  CURRENT: "Currently Watching",
  PLANNING: "Plan to Watch",
  DROPPED: "Dropped",
  PAUSED: "Paused",
  REPEATING: "Rewatching",
};
export const mangaFormats: DiscoveryFormat[] = ["MANGA", "NOVEL", "ONE_SHOT", "OTHER"];
export const animeFormats = (
  Object.keys(discoveryFormats) as DiscoveryFormat[]
).filter((format) => format === "OTHER" || !mangaFormats.includes(format));
export const allFormats: DiscoveryFormat[] = [];
export const tvOnly = animeFormats.filter((key) => key !== "TV");
export const noRecaps = new Set<number>();
export const ep = (n: number | null) => n ?? "—";
export function cleanSynopsis(description?: string | null) {
  return description
    ?.split(/~!|\[spoiler\]/i)[0]
    .replace(/<br\s*\/?\s*>|<\/p>/gi, "\n\n")
    .replace(/<[^>]*>/g, "")
    .replace(/\([^)]*Source:[^)]*\)/gi, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    ?.trim();
}

export function ReviewArtwork({
  src,
  className,
}: {
  src: string;
  className?: string;
}) {
  return (
    <img
      className={className}
      src={src}
      alt=""
      decoding="async"
      onError={(event) => {
        if (!event.currentTarget.src.endsWith("/brand/kanbara.jpg")) {
          event.currentTarget.src = "/brand/kanbara.jpg";
        }
      }}
    />
  );
}

export function Backdrop({ banner, cover }: { banner?: string; cover?: string }) {
  const sources = [
    ...new Set(
      [banner, cover, "/brand/kanbara.jpg"].filter(
        (source): source is string => !!source,
      ),
    ),
  ];
  const [sourceIndex, setSourceIndex] = useState(0);
  const src = sources[sourceIndex] ?? sources.at(-1);
  return (
    <img
      className={"banner " + (src === banner ? "" : "banner-fallback")}
      src={src}
      alt=""
      decoding="async"
      onError={() =>
        setSourceIndex((index) => Math.min(index + 1, sources.length - 1))
      }
    />
  );
}

export function reviewTitleVariants(media: Media) {
  const variants = [
    ...new Set(
      [media.title.english, media.title.romaji]
        .map((value) => value?.trim())
        .filter(
          (value): value is string =>
            !!value &&
            !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(
              value,
            ),
        ),
    ),
  ];
  const ordered = variants
    .map((value) => ({
      value,
      length: Array.from(value.replace(/\s/g, "")).length,
    }))
    .sort((a, b) => a.length - b.length);
  const pref = getTitlePreference();
  const preferred =
    pref === "english" ? media.title.english?.trim() : pref === "romaji" ? media.title.romaji?.trim() : undefined;
  const primary =
    (preferred && variants.includes(preferred) ? preferred : ordered[0]?.value) ?? "Untitled anime";
  return { primary, alternate: variants.find((value) => value !== primary) };
}

export function FittedTitle({ text }: { text: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const slot = frame.current;
    const label = heading.current;
    if (!slot || !label) return;
    let lastWidth = 0;
    let lastBudget = "";
    const fit = () => {
      const width = slot.clientWidth;
      const budget = getComputedStyle(slot).maxHeight;
      if (!width || (width === lastWidth && budget === lastBudget)) return;
      lastWidth = width;
      lastBudget = budget;
      label.style.removeProperty("font-size");
      if (label.scrollHeight <= slot.clientHeight + 1) return;
      let upper = parseFloat(getComputedStyle(label).fontSize);
      let lower = 1;
      for (let i = 0; i < 8; i++) {
        const size = (lower + upper) / 2;
        label.style.fontSize = size + "px";
        if (label.scrollHeight <= slot.clientHeight + 1) lower = size;
        else upper = size;
      }
      label.style.fontSize = Math.floor(lower * 10) / 10 + "px";
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(slot);
    return () => resize.disconnect();
  }, [text]);
  const length =
    text.length > 135
      ? "extra-long"
      : text.length > 76
        ? "long"
        : text.length > 48
          ? "medium"
          : "short";
  return (
    <div className="feature-title-slot" data-length={length} ref={frame}>
      <h2 ref={heading}>{text}</h2>
    </div>
  );
}

export function Modal({
  children,
  onClose,
  className = "",
  labelledBy,
  hideCancel = false,
  cancelLabel = "Cancel",
}: {
  children: React.ReactNode;
  onClose: () => void;
  className?: string;
  labelledBy?: string;
  hideCancel?: boolean;
  cancelLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className={`panel ${className}`}
      ref={ref}
      onCancel={onClose}
      aria-labelledby={labelledBy}
      onClick={(event) => {
        if (!hideCancel || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}
    >
      {children}
      {!hideCancel && <button type="button" onClick={onClose}>
        {t(cancelLabel)}
      </button>}
    </dialog>
  );
}
