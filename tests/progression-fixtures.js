export async function seedGeography(page, xp = 300) {
  await page.evaluate(async (xp) => {
    const { load, persist } = await import("/src/store.ts");
    const { Place } = await import("/src/model.ts");
    const d = await load();
    const p = Place.parse({
      id: "fictitious-progress",
      name: "Points géographiques fictifs",
      kind: "city",
      discoveredAt: 100,
      geoXP: xp,
    });
    await persist(d, {
      ...d,
      places: [...d.places, p],
      geoEvents: [
        ...d.geoEvents,
        {
          id: "fictitious-progress-event",
          place: p.id,
          at: 100,
          delta: xp,
          action: "discovery",
        },
      ],
    });
  }, xp);
  await page.reload();
}
