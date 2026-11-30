import { expect, it } from "vitest";
import { importList, lookupAnime, browse, recommended, detail } from "./api";
import { candidates, fresh } from "./core";

it.skipIf(!import.meta.env.VITE_ANIRECALL_TEST_PROFILE)(
  "reads the public profile and verifies discovery queries without mutations",
  async () => {
    const start = performance.now();
    const snapshot = await importList(
      false,
      (count) => console.info("Imported:", count),
      undefined,
      import.meta.env.VITE_ANIRECALL_TEST_PROFILE,
    );
    console.info(
      `Complete import: ${Math.round(performance.now() - start)} ms`,
    );
    const entries = Object.values(snapshot.entries);
    const candidatesFound = candidates(snapshot, fresh.reviews, []);
    console.info(
      "Profile",
      snapshot.id,
      "statuses",
      Object.fromEntries(
        [...new Set(entries.map((e) => e.status))].map((status) => [
          status,
          entries.filter((e) => e.status === status).length,
        ]),
      ),
      "direct relations",
      candidatesFound.length,
    );
    expect(entries.length).toBeGreaterThan(0);
    expect(candidatesFound.every((c) => !snapshot.entries[c.media.id])).toBe(
      true,
    );
    const catalogue = await browse({ page: 1, year: 2020, season: "SPRING" });
    expect(catalogue.items.length).toBeGreaterThan(0);
    expect((await detail(catalogue.items[0].id)).id).toBe(
      catalogue.items[0].id,
    );
    const direct = await lookupAnime(
      "https://anilist.co/anime/1/Cowboy-Bebop/",
      1,
    );
    expect(direct.items[0]?.id).toBe(1);
    const tv = await browse({ page: 1, formats: ["TV"], excludeIds: [1] });
    expect(tv.items.length).toBeGreaterThan(0);
    expect(
      tv.items.every((item) => item.format === "TV" && item.id !== 1),
    ).toBe(true);
    const byYear = await browse({ page: 1, year: 2026 });
    expect(byYear.items.length).toBeGreaterThan(0);
    expect(byYear.items.every((item) => item.startDate?.year === 2026)).toBe(
      true,
    );
    const bySeason = await browse({ page: 1, year: 2026, season: "SPRING" });
    expect(bySeason.items.length).toBeGreaterThan(0);
    expect(
      bySeason.items.every(
        (item) => item.season === "SPRING" && item.seasonYear === 2026,
      ),
    ).toBe(true);
    await recommended(entries.slice(0, 2).map((e) => e.mediaId));
  },
  120_000,
);
