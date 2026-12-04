import Poster from "@/components/poster";
import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListEntries,
  useGetEntryStats,
  useGetLatestSeason,
  useUpdateEntry,
  getListEntriesQueryKey,
  getGetLatestSeasonQueryKey,
  getGetEntryStatsQueryKey,
} from "@workspace/api-client-react";
import { Search, Plus, Film, Tv, Mic, Star, BookmarkCheck, Bookmark, ChevronUp, X, Play, Clock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import StarRating from "@/components/star-rating";
import MediaTypeBadge from "@/components/media-type-badge";

const GENRES = ["Action", "Comedy", "Drama", "Horror", "Sci-Fi", "Thriller", "Romance", "Documentary", "Animation", "Crime", "Fantasy", "True Crime", "Technology", "History", "Sports", "News", "Business"];

function NewSeasonBadge({ entry }: { entry: { id: number; title: string; seasonNumber?: number | null; tmdbId: number } }) {
  const { data: seasonInfo } = useGetLatestSeason(
    { tmdbId: entry.tmdbId },
    {
      query: {
        enabled: true,
        queryKey: getGetLatestSeasonQueryKey({ tmdbId: entry.tmdbId }),
        staleTime: 1000 * 60 * 30,
      },
    }
  );

  if (!seasonInfo) return null;
  const watchedSeason = entry.seasonNumber || 0;
  if (seasonInfo.latestSeason <= watchedSeason) return null;

  return (
    <Link href={`/entry/${entry.id}`}>
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-primary/10 border border-primary/20 text-primary rounded-full text-xs font-medium hover:bg-primary/20 transition-colors cursor-pointer whitespace-nowrap">
        <ChevronUp className="w-3 h-3" />
        {entry.title} — S{seasonInfo.latestSeason} available
      </span>
    </Link>
  );
}

function NewSeasonsAlert() {
  const [dismissed, setDismissed] = useState(false);
  const { data: tvEntries } = useListEntries(
    { type: "tv_show" },
    { query: { queryKey: getListEntriesQueryKey({ type: "tv_show" }) } }
  );

  if (dismissed) return null;
  const eligible = (tvEntries || []).filter((e) => e.tmdbId && e.seasonNumber);
  if (eligible.length === 0) return null;

  return (
    <div className="relative bg-primary/5 border border-primary/20 rounded-xl p-3 animate-fade-in-up">
      <button
        onClick={() => setDismissed(true)}
        className="absolute top-2 right-2 text-muted-foreground hover:text-foreground transition-colors"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <p className="text-xs font-medium text-primary mb-2 flex items-center gap-1.5">
        <Tv className="w-3.5 h-3.5" /> Checking for new seasons…
      </p>
      <div className="flex flex-wrap gap-2">
        {eligible.map((e) => (
          <NewSeasonBadge
            key={e.id}
            entry={{ id: e.id, title: e.title, seasonNumber: e.seasonNumber, tmdbId: e.tmdbId! }}
          />
        ))}
      </div>
    </div>
  );
}

function CaughtUpBadge({ entry, onMarkedWatched }: {
  entry: { id: number; title: string; seasonNumber?: number | null; tmdbId: number };
  onMarkedWatched: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: seasonInfo } = useGetLatestSeason(
    { tmdbId: entry.tmdbId },
    {
      query: {
        enabled: true,
        queryKey: getGetLatestSeasonQueryKey({ tmdbId: entry.tmdbId }),
        staleTime: 1000 * 60 * 30,
      },
    }
  );
  const updateEntry = useUpdateEntry({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListEntriesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEntryStatsQueryKey() });
        onMarkedWatched();
      },
    },
  });

  if (!seasonInfo) return null;
  const watchingSeason = entry.seasonNumber || 1;
  if (seasonInfo.latestSeason > watchingSeason) return null;

  return (
    <div className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-primary/8 border border-primary/20 rounded-xl text-xs font-medium whitespace-nowrap">
      <BookmarkCheck className="w-3 h-3 text-primary flex-shrink-0" />
      <span className="text-foreground">{entry.title} — all caught up!</span>
      <button
        onClick={() => updateEntry.mutate({ id: entry.id, data: { status: "watched" } })}
        disabled={updateEntry.isPending}
        className="ml-1 px-2 py-0.5 bg-primary text-primary-foreground rounded-full text-[10px] font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
      >
        {updateEntry.isPending ? "Saving…" : "Mark Watched"}
      </button>
    </div>
  );
}

function CaughtUpAlert() {
  const [dismissed, setDismissed] = useState(false);
  const [markedIds, setMarkedIds] = useState<number[]>([]);
  const { data: watchingEntries } = useListEntries(
    { status: "watching", type: "tv_show" },
    { query: { queryKey: getListEntriesQueryKey({ status: "watching", type: "tv_show" }) } }
  );

  if (dismissed) return null;

  const eligible = (watchingEntries || []).filter(
    (e) => e.tmdbId && !markedIds.includes(e.id)
  );
  if (eligible.length === 0) return null;

  return (
    <div className="relative bg-primary/5 border border-primary/20 rounded-xl p-3 animate-fade-in-up">
      <button
        onClick={() => setDismissed(true)}
        className="absolute top-2 right-2 text-muted-foreground hover:text-foreground transition-colors"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <p className="text-xs font-medium text-primary mb-2 flex items-center gap-1.5">
        <BookmarkCheck className="w-3.5 h-3.5" /> Finished watching?
      </p>
      <div className="flex flex-wrap gap-2">
        {eligible.map((e) => (
          <CaughtUpBadge
            key={e.id}
            entry={{ id: e.id, title: e.title, seasonNumber: e.seasonNumber, tmdbId: e.tmdbId! }}
            onMarkedWatched={() => setMarkedIds((prev) => [...prev, e.id])}
          />
        ))}
      </div>
    </div>
  );
}

function StaleWatchingAlert() {
  const [dismissed, setDismissed] = useState(false);
  const { data: watchingEntries } = useListEntries(
    { status: "watching" },
    { query: { queryKey: getListEntriesQueryKey({ status: "watching" }) } }
  );

  if (dismissed) return null;

  const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const stale = (watchingEntries || []).filter((e) => new Date(e.updatedAt).getTime() < twoWeeksAgo);
  if (stale.length === 0) return null;

  return (
    <div className="relative bg-accent/8 border border-accent/25 rounded-xl p-3 animate-fade-in-up">
      <button
        onClick={() => setDismissed(true)}
        className="absolute top-2 right-2 text-muted-foreground hover:text-foreground transition-colors"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <p className="text-xs font-medium text-accent mb-2 flex items-center gap-1.5">
        <Clock className="w-3.5 h-3.5" /> Still watching? Time for an update
      </p>
      <div className="flex flex-wrap gap-2">
        {stale.map((e) => (
          <Link key={e.id} href={`/entry/${e.id}`}>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-accent/12 border border-accent/25 text-accent rounded-full text-xs font-medium hover:bg-accent/20 transition-colors cursor-pointer whitespace-nowrap">
              <Play className="w-3 h-3" />
              {e.title} — update progress?
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function Gallery() {
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [ratingFilter, setRatingFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "watched" | "wishlist" | "watching">("all");

  const params = {
    search: search || undefined,
    genre: genre !== "all" ? genre : undefined,
    type: typeFilter !== "all" ? (typeFilter as "tv_show" | "movie" | "podcast") : undefined,
    rating: ratingFilter !== "all" ? Number(ratingFilter) : undefined,
    status: statusFilter !== "all" ? (statusFilter as "watched" | "wishlist" | "watching") : undefined,
  };

  const { data: entries, isLoading } = useListEntries(params, {
    query: { queryKey: getListEntriesQueryKey(params) },
  });
  const { data: stats } = useGetEntryStats();

  return (
    <div className="space-y-6">
      {/* New seasons alert strip */}
      <NewSeasonsAlert />
      {/* Caught-up prompt */}
      <CaughtUpAlert />
      {/* Stale watching alert */}
      <StaleWatchingAlert />

      {/* Stats bar */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-fade-in-up">
          {[
            { label: "Total", value: stats.totalEntries, icon: Star },
            { label: "TV Shows", value: stats.tvShowCount, icon: Tv },
            { label: "Movies", value: stats.movieCount, icon: Film },
            { label: "Podcasts", value: stats.podcastCount, icon: Mic },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="bg-card border border-border rounded-xl p-3 flex items-center gap-2 sm:gap-3 shadow-sm">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Icon className="w-4 h-4 text-primary" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-bold text-foreground">{value}</div>
                <div className="text-xs text-muted-foreground truncate">{label}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Status tabs */}
      <div className="flex gap-1 p-1 bg-card border border-border rounded-xl w-fit shadow-sm flex-wrap">
        {([
          ["all", "All", Star, ""],
          ["watched", "Watched", BookmarkCheck, ""],
          ["watching", "Watching", Play, "text-accent"],
          ["wishlist", "Queue", Bookmark, ""],
        ] as const).map(([val, label, Icon, _]) => (
          <button
            key={val}
            onClick={() => setStatusFilter(val)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
              statusFilter === val
                ? val === "watching"
                  ? "bg-accent text-accent-foreground shadow-sm"
                  : "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            data-testid="input-search"
            placeholder="Search titles..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-card border-border"
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger data-testid="select-type" className="w-full sm:w-36 bg-card border-border">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="tv_show">TV Shows</SelectItem>
            <SelectItem value="movie">Movies</SelectItem>
            <SelectItem value="podcast">Podcasts</SelectItem>
          </SelectContent>
        </Select>
        <Select value={genre} onValueChange={setGenre}>
          <SelectTrigger data-testid="select-genre" className="w-full sm:w-36 bg-card border-border">
            <SelectValue placeholder="Genre" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Genres</SelectItem>
            {GENRES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={ratingFilter} onValueChange={setRatingFilter}>
          <SelectTrigger data-testid="select-rating" className="w-full sm:w-36 bg-card border-border">
            <SelectValue placeholder="Rating" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any Rating</SelectItem>
            <SelectItem value="5">5 Stars</SelectItem>
            <SelectItem value="4">4+ Stars</SelectItem>
            <SelectItem value="3">3+ Stars</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="rounded-xl overflow-hidden bg-card border border-border">
              <Skeleton className="aspect-[2/3] w-full" />
              <div className="p-3 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : !entries || entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Film className="w-16 h-16 text-muted-foreground/30 mb-4" />
          <p className="text-xl font-medium text-foreground mb-2">Nothing here yet</p>
          <p className="text-muted-foreground mb-6">Start tracking what you watch and listen to</p>
          <Link href="/entry/new" data-testid="link-add-first-entry">
            <button className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:opacity-90 transition-opacity">
              <Plus className="w-4 h-4" /> Add your first entry
            </button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {entries.map((entry, i) => (
            <Link key={entry.id} href={`/entry/${entry.id}`}>
              <div
                data-testid={`card-entry-${entry.id}`}
                className={`poster-card rounded-xl overflow-hidden bg-card border border-border cursor-pointer animate-fade-in-up stagger-${Math.min(i + 1, 5)} shadow-sm`}
              >
                <div className="aspect-[2/3] relative bg-muted overflow-hidden">
                  {entry.posterUrl ? (
                    <Poster
                      src={entry.posterUrl}
                      alt={entry.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-muted to-secondary">
                      <Film className="w-12 h-12 text-muted-foreground/40" />
                    </div>
                  )}
                  <div className="absolute top-2 left-2">
                    <MediaTypeBadge type={entry.type} />
                  </div>
                  {entry.status === "wishlist" && (
                    <div className="absolute top-2 right-2 bg-accent/90 rounded-full p-1">
                      <Bookmark className="w-3 h-3 text-white fill-white" />
                    </div>
                  )}
                  {entry.status === "watching" && (
                    <div className="absolute top-2 right-2 bg-accent/90 rounded-full p-1">
                      <Play className="w-3 h-3 text-white fill-white" />
                    </div>
                  )}
                </div>
                <div className="p-3 space-y-1">
                  <p className="font-semibold text-foreground text-sm leading-tight truncate">{entry.title}</p>
                  <p className="text-xs text-muted-foreground">{entry.genre}</p>
                  {entry.streamingService && (
                    <p className="text-xs text-primary/80 font-medium truncate">{entry.streamingService}</p>
                  )}
                  {entry.status === "wishlist" ? (
                    <p className="text-xs text-accent font-medium">Queued</p>
                  ) : entry.status === "watching" ? (
                    <p className="text-xs text-accent font-medium flex items-center gap-1"><Play className="w-3 h-3" /> Watching</p>
                  ) : (
                    <>
                      {entry.watchedDate && <p className="text-xs text-muted-foreground">{entry.watchedDate}</p>}
                      <StarRating value={entry.rating} readonly size="sm" />
                    </>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
