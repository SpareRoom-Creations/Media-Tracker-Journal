import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const mediaEntriesTable = pgTable("media_entries", {
  id: serial("id").primaryKey(),
  type: text("type", { enum: ["tv_show", "movie", "podcast"] }).notNull(),
  title: text("title").notNull(),
  genre: text("genre").notNull(),
  seasonNumber: integer("season_number"),
  episodeNumber: integer("episode_number"),
  timestamp: text("timestamp"),
  rating: integer("rating").notNull(),
  thoughts: text("thoughts"),
  tmdbId: integer("tmdb_id"),
  posterUrl: text("poster_url"),
  streamingService: text("streaming_service"),
  status: text("status", { enum: ["watched", "wishlist", "watching"] }).notNull().default("watched"),
  watchedDate: text("watched_date"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertMediaEntrySchema = createInsertSchema(mediaEntriesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertMediaEntry = z.infer<typeof insertMediaEntrySchema>;
export type MediaEntry = typeof mediaEntriesTable.$inferSelect;
