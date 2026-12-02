// Press "?" anywhere (outside a text field) to see every keyboard shortcut.
import { useEffect, useState } from "react";
import { Modal } from "./shared";
import { t } from "./i18n";

const groups: [string, [string, string][]][] = [
  [
    "While reviewing a title",
    [
      ["1", "Watched"],
      ["2", "Never watched"],
      ["3", "Watching"],
      ["4", "Plan to watch"],
      ["5", "Dropped"],
      ["↓", "Blacklist"],
      ["→", "Skip"],
      ["← / Backspace / Z", "Previous title"],
    ],
  ],
  [
    "Rating Review",
    [
      ["1 – 9, 0", "Score 1 to 10"],
      ["→", "Skip"],
      ["←", "Previous title"],
    ],
  ],
  [
    "Anywhere",
    [
      ["?", "Show keyboard shortcuts"],
      ["Esc", "Close a dialog"],
      ["Tab", "Move between buttons"],
    ],
  ],
];

export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input,select,textarea,[contenteditable]")) return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (!open) return null;
  return (
    <Modal onClose={() => setOpen(false)} className="shortcuts-dialog" labelledBy="shortcuts-title" cancelLabel="Close">
      <h2 id="shortcuts-title">{t("Keyboard shortcuts")}</h2>
      {groups.map(([title, keys]) => (
        <section key={title}>
          <h3>{t(title)}</h3>
          <dl>
            {keys.map(([key, label]) => (
              <div key={label}>
                <dt>
                  {key.split(" / ").map((k, i) => (
                    <span key={k}>
                      {i > 0 && " / "}
                      <kbd>{k}</kbd>
                    </span>
                  ))}
                </dt>
                <dd>{t(label)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Modal>
  );
}
