import { Router } from "express";
import { db } from "@workspace/db";
import { mediaEntriesTable } from "@workspace/db";
import { eq, ilike, and, gte, sql } from "drizzle-orm";
import {
  ListEntriesQueryParams,
  CreateEntryBody,
  GetEntryParams,
  UpdateEntryBody,
  UpdateEntryParams,
  DeleteEntryParams,
} from "@workspace/api-zod";

const router = Router();

router.get("/entries", async (req, res) => {
  try {
    const parsed = ListEntriesQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid query params" });
      return;
    }
    const { search, genre, type, rating, status } = parsed.data;

    const conditions = [];
    if (search) conditions.push(ilike(mediaEntriesTable.title, `%${search}%`));
    if (genre) conditions.push(eq(mediaEntriesTable.genre, genre));
    if (type) conditions.push(eq(mediaEntriesTable.type, type));
    if (rating !== undefined) conditions.push(gte(mediaEntriesTable.rating, rating));
    if (status) conditions.push(eq(mediaEntriesTable.status, status));

    const entries = await db
      .select()
      .from(mediaEntriesTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(sql`${mediaEntriesTable.updatedAt} DESC`);

    res.json(entries);
  } catch (err) {
    req.log.error({ err }, "Error listing entries");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/entries/stats", async (req, res) => {
  try {
    const all = await db.select().from(mediaEntriesTable);
    const tvShows = all.filter((e) => e.type === "tv_show");
    const movies = all.filter((e) => e.type === "movie");
    const podcasts = all.filter((e) => e.type === "podcast");
    const avgRating =
      all.length > 0
        ? all.reduce((sum, e) => sum + e.rating, 0) / all.length
        : 0;

    const genreCounts: Record<string, number> = {};
    for (const entry of all) {
      genreCounts[entry.genre] = (genreCounts[entry.genre] || 0) + 1;
    }
    const topGenres = Object.entries(genreCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([genre, count]) => ({ genre, count }));

    const recentEntries = all
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 5);

    res.json({
      totalEntries: all.length,
      tvShowCount: tvShows.length,
      movieCount: movies.length,
      podcastCount: podcasts.length,
      averageRating: Math.round(avgRating * 10) / 10,
      topGenres,
      recentEntries,
    });
  } catch (err) {
    req.log.error({ err }, "Error getting stats");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/entries/:id", async (req, res) => {
  try {
    const parsed = GetEntryParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const [entry] = await db
      .select()
      .from(mediaEntriesTable)
      .where(eq(mediaEntriesTable.id, parsed.data.id));
    if (!entry) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json(entry);
  } catch (err) {
    req.log.error({ err }, "Error getting entry");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/entries", async (req, res) => {
  try {
    const parsed = CreateEntryBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid body", details: parsed.error.issues });
      return;
    }
    const [entry] = await db
      .insert(mediaEntriesTable)
      .values({ ...parsed.data })
      .returning();
    res.status(201).json(entry);
  } catch (err) {
    req.log.error({ err }, "Error creating entry");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/entries/:id", async (req, res) => {
  try {
    const params = UpdateEntryParams.safeParse({ id: Number(req.params.id) });
    if (!params.success) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const parsed = UpdateEntryBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid body", details: parsed.error.issues });
      return;
    }
    const [entry] = await db
      .update(mediaEntriesTable)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(mediaEntriesTable.id, params.data.id))
      .returning();
    if (!entry) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json(entry);
  } catch (err) {
    req.log.error({ err }, "Error updating entry");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/entries/:id", async (req, res) => {
  try {
    const parsed = DeleteEntryParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    await db.delete(mediaEntriesTable).where(eq(mediaEntriesTable.id, parsed.data.id));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Error deleting entry");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
