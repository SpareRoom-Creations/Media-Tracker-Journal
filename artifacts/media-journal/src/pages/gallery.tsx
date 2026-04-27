import { useState } from "react";
import { Link } from "wouter";
import { useListEntries, useGetEntryStats, getListEntriesQueryKey } from "@workspace/api-client-react";
import { Search, Plus, Film, Tv, Mic, Star, BookmarkCheck, Bookmark } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import StarRating from "@/components/star-rating";
import MediaTypeBadge from "@/components/media-type-badge";

const GENRES = ["Action", "Comedy", "Drama", "Horror", "Sci-Fi", "Thriller", "Romance", "Documentary", "Animation", "Crime", "Fantasy", "True Crime", "Technology", "History", "Sports", "News", "Business"];

export default function Gallery() {
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [ratingFilter, setRatingFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "watched" | "wishlist">("all");

  const params = {
    search: search || undefined,
    genre: genre !== "all" ? genre : undefined,
    type: typeFilter !== "all" ? (typeFilter as "tv_show" | "movie" | "podcast") : undefined,
    rating: ratingFilter !== "all" ? Number(ratingFilter) : undefined,
    status: statusFilter !== "all" ? (statusFilter as "watched" | "wishlist") : undefined,
  };

  const { data: entries, isLoading } = useListEntries(params, {
    query: { queryKey: getListEntriesQueryKey(params) },
  });
  const { data: stats } = useGetEntryStats();

  return (
    <div className="space-y-6">
      {/* Stats bar */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-fade-in-up">
          {[
            { label: "Total", value: stats.totalEntries, icon: Star },
            { label: "TV Shows", value: stats.tvShowCount, icon: Tv },
            { label: "Movies", value: stats.movieCount, icon: Film },
            { label: "Podcasts", value: stats.podcastCount, icon: Mic },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="bg-card border border-border rounded-xl p-3 flex items-center gap-2 sm:gap-3">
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
      <div className="flex gap-1 p-1 bg-card border border-border rounded-xl w-fit">
        {([["all", "All", Star], ["watched", "Watched", BookmarkCheck], ["wishlist", "Wishlist", Bookmark]] as const).map(([val, label, Icon]) => (
          <button
            key={val}
            onClick={() => setStatusFilter(val)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
              statusFilter === val
                ? "bg-primary text-primary-foreground shadow-sm"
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
                className={`poster-card rounded-xl overflow-hidden bg-card border border-border cursor-pointer animate-fade-in-up stagger-${Math.min(i + 1, 5)}`}
              >
                <div className="aspect-[2/3] relative bg-muted overflow-hidden">
                  {entry.posterUrl ? (
                    <img
                      src={entry.posterUrl}
                      alt={entry.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-muted to-card">
                      <Film className="w-12 h-12 text-muted-foreground/40" />
                    </div>
                  )}
                  <div className="absolute top-2 left-2">
                    <MediaTypeBadge type={entry.type} />
                  </div>
                  {entry.status === "wishlist" && (
                    <div className="absolute top-2 right-2 bg-amber-500/90 rounded-full p-1">
                      <Bookmark className="w-3 h-3 text-white fill-white" />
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
                    <p className="text-xs text-amber-500 font-medium">Want to watch</p>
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
