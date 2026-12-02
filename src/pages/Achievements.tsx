import { t } from "../i18n";
import { Trophy } from "lucide-react";
import type { AppCtx } from "../useAppState";

export function Achievements({ ctx }: { ctx: AppCtx }) {
  const { local, mediaNoun, reviewed, dailyCount, achievements } = ctx;
  return (
    <>
              <section className="panel">
                <h2>
                  {local.xp
                    ? "Level " +
                      (1 + Math.floor(reviewed / 10)) +
                      " · " +
                      reviewed * 10 +
                      " XP"
                    : "XP disabled"}
                </h2>
                <p>{t("Every review counts toward your progress.")}</p>
              </section>
              {local.daily && (
                <section className="panel">
                  <h2>{t("Daily challenge")}</h2>
                  <p>
                    Review five {mediaNoun} titles today. Any answer counts.
                  </p>
                  <progress max="5" value={Math.min(5, dailyCount)} />{" "}
                  {Math.min(5, dailyCount)} / 5
                </section>
              )}
              <div className="metrics">
                {achievements.map(([n, name, rarity]) => (
                  <div className="panel" key={n}>
                    <Trophy />
                    <h3>{name}</h3>
                    <p>
                      {rarity} · {Math.min(n, reviewed)} / {n}
                    </p>
                  </div>
                ))}
              </div>
            </>
  );
}
