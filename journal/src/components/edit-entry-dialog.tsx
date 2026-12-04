import Poster from "@/components/poster";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useUpdateEntry,
  useTmdbSearch,
  usePolishThoughts,
  getListEntriesQueryKey,
  getGetEntryQueryKey,
  getGetEntryStatsQueryKey,
  getTmdbSearchQueryKey,
} from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import StarRating from "@/components/star-rating";
import { Loader2, Globe, Search, Film, Check, Bookmark, BookmarkCheck, Sparkles, Play } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const GENRES = ["Action", "Comedy", "Drama", "Horror", "Sci-Fi", "Thriller", "Romance", "Documentary", "Animation", "Crime", "Fantasy", "True Crime", "Technology", "History", "Sports", "News", "Business"];

const TMDB_GENRE_MAP: Record<string, string> = {
  "Science Fiction": "Sci-Fi",
  "Mystery": "Thriller",
  "War": "Action",
  "Family": "Animation",
  "Music": "Documentary",
  "Western": "Action",
  "Biography": "Documentary",
  "Talk": "News",
  "Reality": "News",
};

const STREAMING_SERVICES = [
  "Netflix", "Disney+", "HBO Max", "Amazon Prime Video", "Apple TV+",
  "Hulu", "Peacock", "Paramount+", "AMC+", "Crunchyroll", "Discovery+",
  "Showtime", "Starz", "Tubi", "YouTube",
  "Spotify", "Apple Podcasts", "Amazon Music", "iHeartRadio", "Pocket Casts",
  "Cinema / Theatre", "DVD / Blu-ray",
];

interface Entry {
  id: number;
  type: "tv_show" | "movie" | "podcast";
  title: string;
  genre: string;
  rating: number;
  thoughts?: string | null;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  timestamp?: string | null;
  tmdbId?: number | null;
  posterUrl?: string | null;
  streamingService?: string | null;
  status: "watched" | "wishlist" | "watching";
  watchedDate?: string | null;
}

interface TmdbResult {
  tmdbId: number;
  title: string;
  overview: string;
  posterUrl: string | null;
  releaseYear: string | null;
  type: string;
}

interface EditEntryDialogProps {
  entry: Entry;
  open: boolean;
  onClose: () => void;
}

export default function EditEntryDialog({ entry, open, onClose }: EditEntryDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState(entry.title);
  const [genre, setGenre] = useState(entry.genre);
  const [rating, setRating] = useState(entry.rating);
  const [thoughts, setThoughts] = useState(entry.thoughts || "");
  const [seasonNumber, setSeasonNumber] = useState(entry.seasonNumber?.toString() || "");
  const [episodeNumber, setEpisodeNumber] = useState(entry.episodeNumber?.toString() || "");
  const [timestamp, setTimestamp] = useState(entry.timestamp || "");
  const [tmdbId, setTmdbId] = useState<number | null>(entry.tmdbId ?? null);
  const [posterUrl, setPosterUrl] = useState<string | null>(entry.posterUrl ?? null);
  const isPreset = STREAMING_SERVICES.includes(entry.streamingService ?? "");
  const [serviceChoice, setServiceChoice] = useState(
    entry.streamingService ? (isPreset ? entry.streamingService : "Other") : ""
  );
  const [customService, setCustomService] = useState(
    entry.streamingService && !isPreset ? entry.streamingService : ""
  );
  const [status, setStatus] = useState<"watched" | "wishlist" | "watching">(entry.status as "watched" | "wishlist" | "watching" || "watched");
  const [watchedDate, setWatchedDate] = useState(entry.watchedDate || "");
  const [tmdbSeasonCount, setTmdbSeasonCount] = useState(0);
  const [isPolishing, setIsPolishing] = useState(false);

  const [tmdbSearch, setTmdbSearch] = useState("");
  const [showTmdb, setShowTmdb] = useState(false);

  const tmdbType = entry.type === "tv_show" ? "tv" : "movie";
  const { data: tmdbResults, isLoading: tmdbLoading } = useTmdbSearch(
    { query: tmdbSearch, type: tmdbType },
    {
      query: {
        enabled: showTmdb && tmdbSearch.length >= 2,
        queryKey: getTmdbSearchQueryKey({ query: tmdbSearch, type: tmdbType }),
      },
    }
  );

  const polishThoughts = usePolishThoughts();
  const updateEntry = useUpdateEntry({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListEntriesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEntryQueryKey(entry.id) });
        queryClient.invalidateQueries({ queryKey: getGetEntryStatsQueryKey() });
        toast({ title: "Entry updated" });
        onClose();
      },
    },
  });

  const handlePickTmdb = async (result: TmdbResult) => {
    setTitle(result.title);
    setTmdbId(result.tmdbId);
    setPosterUrl(result.posterUrl ?? null);
    setShowTmdb(false);
    setTmdbSearch("");

    if (result.tmdbId) {
      try {
        const resp = await fetch(`/api/tmdb/details?tmdbId=${result.tmdbId}&type=${result.type === "tv" ? "tv" : "movie"}`);
        if (resp.ok) {
          const details = await resp.json() as { genres: string[]; numberOfSeasons?: number | null };
          if (details.genres && details.genres.length > 0) {
            for (const g of details.genres) {
              const mapped = TMDB_GENRE_MAP[g] ?? g;
              if (GENRES.includes(mapped)) {
                setGenre(mapped);
                break;
              }
            }
          }
          if (entry.type === "tv_show" && details.numberOfSeasons) {
            setTmdbSeasonCount(details.numberOfSeasons);
          }
        }
      } catch {
        // silently fail
      }
    }
  };

  const handlePolish = async () => {
    if (!thoughts.trim()) {
      toast({ title: "Add some thoughts first", variant: "destructive" });
      return;
    }
    setIsPolishing(true);
    try {
      const result = await polishThoughts.mutateAsync({
        data: { thoughts, title: title || undefined, mediaType: entry.type },
      });
      if (result.polishedText) {
        setThoughts(result.polishedText);
        toast({ title: "Polished!", description: "Your thoughts have been refined." });
      }
    } catch {
      toast({ title: "Polish failed", description: "Could not refine your thoughts.", variant: "destructive" });
    } finally {
      setIsPolishing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateEntry.mutate({
      id: entry.id,
      data: {
        title,
        genre,
        rating: status === "watched" ? rating : 0,
        thoughts: thoughts || undefined,
        seasonNumber: seasonNumber ? Number(seasonNumber) : undefined,
        episodeNumber: episodeNumber ? Number(episodeNumber) : undefined,
        timestamp: timestamp || undefined,
        tmdbId: tmdbId ?? undefined,
        posterUrl: posterUrl,
        streamingService: (serviceChoice === "Other" ? customService : serviceChoice) || undefined,
        status,
        watchedDate: status === "watched" && watchedDate ? watchedDate : undefined,
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-card border-border w-[calc(100vw-2rem)] sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-foreground">Edit Entry</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Title + TMDB */}
          <div className="space-y-2">
            <Label className="text-foreground">Title</Label>
            <div className="flex gap-2">
              <Input
                data-testid="edit-input-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bg-background border-border flex-1"
                required
              />
              {entry.type !== "podcast" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-border flex-shrink-0 px-3"
                  onClick={() => {
                    setTmdbSearch(title);
                    setShowTmdb(!showTmdb);
                  }}
                  title="Search TMDB for poster"
                >
                  <Globe className="w-4 h-4" />
                </Button>
              )}
            </div>

            {/* TMDB search panel */}
            {showTmdb && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    value={tmdbSearch}
                    onChange={(e) => setTmdbSearch(e.target.value)}
                    placeholder="Search TMDB..."
                    className="pl-9 bg-background border-border"
                  />
                </div>
                {tmdbLoading && (
                  <div className="text-center py-3">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-primary" />
                  </div>
                )}
                {tmdbResults && tmdbResults.length > 0 && (
                  <div className="bg-background border border-border rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    {tmdbResults.map((r) => (
                      <button
                        key={r.tmdbId}
                        type="button"
                        onClick={() => handlePickTmdb(r as TmdbResult)}
                        className="flex items-center gap-3 w-full p-3 hover:bg-secondary transition-colors border-b border-border last:border-0 text-left"
                      >
                        {r.posterUrl ? (
                          <Poster src={r.posterUrl} alt={r.title} className="w-10 rounded object-cover aspect-[2/3] flex-shrink-0" />
                        ) : (
                          <div className="w-10 aspect-[2/3] rounded bg-muted flex items-center justify-center flex-shrink-0">
                            <Film className="w-5 h-5 text-muted-foreground/40" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-foreground text-sm truncate">{r.title}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${r.type === "tv" ? "bg-accent/15 text-accent" : "bg-primary/15 text-primary"}`}>
                              {r.type === "tv" ? "TV" : "Movie"}
                            </span>
                            {r.releaseYear && <span className="text-xs text-muted-foreground">{r.releaseYear}</span>}
                          </div>
                        </div>
                        <Check className="w-4 h-4 text-primary ml-auto flex-shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Poster preview */}
            {posterUrl && (
              <div className="flex items-center gap-3 p-2 bg-background border border-border rounded-xl">
                <Poster src={posterUrl} alt={title} className="w-12 rounded object-cover aspect-[2/3]" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-muted-foreground">TMDB poster</p>
                  <p className="text-sm font-medium text-foreground truncate">{title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setPosterUrl(null); setTmdbId(null); setTmdbSeasonCount(0); }}
                  className="text-xs text-muted-foreground hover:text-destructive transition-colors px-2"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          {/* Genre */}
          <div className="space-y-2">
            <Label className="text-foreground">Genre</Label>
            <Select value={genre} onValueChange={setGenre}>
              <SelectTrigger data-testid="edit-select-genre" className="bg-background border-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GENRES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {entry.type === "tv_show" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-foreground">Season</Label>
                {tmdbSeasonCount > 0 ? (
                  <Select value={seasonNumber} onValueChange={setSeasonNumber}>
                    <SelectTrigger data-testid="edit-input-season" className="bg-background border-border">
                      <SelectValue placeholder="Season" />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: tmdbSeasonCount }, (_, i) => i + 1).map((n) => (
                        <SelectItem key={n} value={String(n)}>Season {n}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    type="number"
                    data-testid="edit-input-season"
                    value={seasonNumber}
                    onChange={(e) => setSeasonNumber(e.target.value)}
                    className="bg-background border-border"
                    min={1}
                  />
                )}
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Episode <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input
                  type="number"
                  data-testid="edit-input-episode"
                  value={episodeNumber}
                  onChange={(e) => setEpisodeNumber(e.target.value)}
                  className="bg-background border-border"
                  min={1}
                />
              </div>
            </div>
          )}

          {entry.type === "podcast" && (
            <div className="space-y-2">
              <Label className="text-foreground">Timestamp</Label>
              <Input
                data-testid="edit-input-timestamp"
                value={timestamp}
                onChange={(e) => setTimestamp(e.target.value)}
                className="bg-background border-border"
              />
            </div>
          )}

          {/* Status toggle */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStatus("watched")}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border text-sm font-medium transition-all ${
                status === "watched"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <BookmarkCheck className="w-4 h-4" /> Watched
            </button>
            <button
              type="button"
              onClick={() => setStatus("watching")}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border text-sm font-medium transition-all ${
                status === "watching"
                  ? "bg-accent text-accent-foreground border-accent"
                  : "bg-background border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <Play className="w-4 h-4" /> Watching
            </button>
            <button
              type="button"
              onClick={() => setStatus("wishlist")}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border text-sm font-medium transition-all ${
                status === "wishlist"
                  ? "bg-accent text-accent-foreground border-accent"
                  : "bg-background border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <Bookmark className="w-4 h-4" /> Queue
            </button>
          </div>

          {status === "watched" && (
            <div className="space-y-2">
              <Label className="text-foreground">Rating</Label>
              <StarRating value={rating} onChange={setRating} size="md" />
            </div>
          )}

          {status === "watched" && (
            <div className="space-y-2">
              <Label className="text-foreground">When did you watch?</Label>
              <Input
                value={watchedDate}
                onChange={(e) => setWatchedDate(e.target.value)}
                placeholder="e.g. Jan 2024, Summer 2023, 2022"
                className="bg-background border-border"
              />
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-foreground">Platform</Label>
            <Select value={serviceChoice} onValueChange={setServiceChoice}>
              <SelectTrigger className="bg-background border-border">
                <SelectValue placeholder="Where did you watch / listen?" />
              </SelectTrigger>
              <SelectContent position="popper" className="max-h-[40vh] overflow-y-auto">
                <SelectItem value="Other">Other (enter below)</SelectItem>
                {STREAMING_SERVICES.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {serviceChoice === "Other" && (
              <Input
                value={customService}
                onChange={(e) => setCustomService(e.target.value)}
                placeholder="e.g. BBC One, free to air, Channel 4…"
                className="bg-background border-border"
                autoFocus
              />
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-foreground">Thoughts</Label>
              <button
                type="button"
                onClick={handlePolish}
                disabled={isPolishing}
                className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-all ${
                  isPolishing
                    ? "bg-background border-border text-muted-foreground cursor-wait"
                    : "bg-background border-border text-muted-foreground hover:text-foreground hover:border-accent/50"
                }`}
              >
                {isPolishing ? (
                  <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Polishing...</>
                ) : (
                  <><Sparkles className="w-3.5 h-3.5" /> Polish with AI</>
                )}
              </button>
            </div>
            <Textarea
              data-testid="edit-input-thoughts"
              value={thoughts}
              onChange={(e) => setThoughts(e.target.value)}
              rows={3}
              className="bg-background border-border resize-none"
            />
          </div>

          <div className="flex gap-2 justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button
              type="submit"
              data-testid="edit-button-submit"
              disabled={updateEntry.isPending}
              className="bg-primary text-primary-foreground"
            >
              {updateEntry.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...</> : "Save Changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
