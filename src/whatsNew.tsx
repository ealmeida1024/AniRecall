// After an update, show once what the new version added (from CHANGELOG.md, bundled at build time).
import { useEffect, useState } from "react";
import changelog from "../CHANGELOG.md?raw";
import { Modal } from "./shared";
import { t } from "./i18n";

const SEEN = "anirecall:seen-version";

/** The bullet points under "## <version>" in the changelog. */
export function notesFor(text: string, version: string) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith(`## ${version} `) || l.trim() === `## ${version}`);
  if (start < 0) return [];
  const notes: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    if (line.startsWith("- ")) notes.push(line.slice(2).trim());
    else if (line.trim() && notes.length) notes[notes.length - 1] += " " + line.trim();
  }
  return notes;
}

/** "**Bold.** rest" → bold lead and plain text, the only markdown the changelog uses. */
function Note({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/);
  return <>{parts.map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : p))}</>;
}

export function WhatsNew({ starting, hasLibrary }: { starting: boolean; hasLibrary: boolean }) {
  const [open, setOpen] = useState(false);
  const notes = notesFor(changelog, __APP_VERSION__);
  useEffect(() => {
    if (starting) return;
    const seen = localStorage.getItem(SEEN);
    if (seen === __APP_VERSION__) return;
    // A fresh install has nothing to compare with: remember the version without showing anything.
    if ((!seen && !hasLibrary) || !notes.length) localStorage.setItem(SEEN, __APP_VERSION__);
    else setOpen(true);
  }, [starting, hasLibrary, notes.length]);
  if (!open) return null;
  const close = () => {
    localStorage.setItem(SEEN, __APP_VERSION__);
    setOpen(false);
  };
  return (
    <Modal onClose={close} className="whats-new-dialog" labelledBy="whats-new-title" cancelLabel="Got it">
      <h2 id="whats-new-title">
        {t("What's new in AniRecall")} {__APP_VERSION__}
      </h2>
      <ul>
        {notes.map((n) => (
          <li key={n}>
            <Note text={n} />
          </li>
        ))}
      </ul>
    </Modal>
  );
}
