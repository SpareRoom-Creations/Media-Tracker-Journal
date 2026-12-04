import Poster from "@/components/poster";
import { useState } from "react";
import {
  useListEntries,
  useGetLatestSeason,
  useMoodMatch,
  useWishlistRecommend,
  getListEntriesQueryKey,
  getGetLatestSeasonQueryKey,
} from "@workspace/api-client-react";
import { Tv, Sparkles, ChevronUp, Film, AlertCircle, Bookmark, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import StarRating from "@/components/star-rating";
import MediaTypeBadge from "@/components/media-type-badge";
import { Link } from "wouter";

const GENRES = ["Action", "Comedy", "Drama", "Horror", "Sci-Fi", "Thriller", "Romance", "Documentary", "Animation", "Crime", "Fantasy", "True Crime", "Technology", "History", "Sports"];
const MOODS = [
  { value: "relaxed", label: "Relaxed" },
  { value: "excited", label: "Excited" },
  { value: "bored", label: "Bored" },
  { value: "sad", label: "Sad" },
  { value: "focused", label: "Focused" },
  { value: "adventurous", label: "Adventurous" },
];

function LatestSeasonChecker({ entry }: { entry: { id: number; title: string; type: string; seasonNumber?: number | null; tmdbId?: number | null } }) {
  const { data: seasonInfo, isLoading } = useGetLatestSeason(
    { tmdbId: entry.tmdbId! },
    {
      query: {
        enabled: !!entry.tmdbId,
        queryKey: getGetLatestSeasonQueryKey({ tmdbId: entry.tmdbId! }),
      },
    }
  );

  if (isLoading) return <Skeleton className="h-16 w-full rounded-xl" />;
  if (!seasonInfo) return null;

  const watchedSeason = entry.seasonNumber || 0;
  const latestSeason = seasonInfo.latestSeason;
  const hasNewSeason = latestSeason > watchedSeason;

  if (!hasNewSeason) return null;

  return (
    <div className="flex items-start gap-4 p-4 bg-card border border-primary/30 rounded-xl animate-fade-in-up">
      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
        <ChevronUp className="w-5 h-5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Link href={`/entry/${entry.id}`}>
            <span className="font-semibold text-foreground hover:text-primary transition-colors cursor-pointer">{entry.title}</span>
          </Link>
          <span className="text-xs bg-primary/20 text-primary px-2 py-0.5 rounded-full font-medium">New Season</span>
        </div>
        <p className="text-sm text-muted-foreground mt-0.5">
          You watched through Season {watchedSeason || "—"}.
          {" "}<span className="text-foreground font-medium">Season {latestSeason}</span> is now available on TMDB
          {seasonInfo.latestSeasonAirDate ? ` (aired ${new Date(seasonInfo.latestSeasonAirDate).toLocaleDateString()})` : ""}.
        </p>
      </div>
    </div>
  );
}

export default function Discover() {
  const [mood, setMood] = useState("");
  const [genre, setGenre] = useState("");
  const [moodType, setMoodType] = useState("any");
  const [suggestions, setSuggestions] = useState<Array<{ title: string; type: string; description: string; matchReason: string; tmdbId?: number | null; posterUrl?: string | null }> | null>(null);
  const [reasoning, setReasoning] = useState("");

  const [wishlistMood, setWishlistMood] = useState("any");
  const [wishlistRec, setWishlistRec] = useState<{ recommendedTitle: string; reason: string; runnerUp?: string | null; runnerUpReason?: string | null } | null>(null);

  const moodMatch = useMoodMatch();
  const wishlistRecommend = useWishlistRecommend();

  const { data: tvEntries, isLoading: tvLoading } = useListEntries(
    { type: "tv_show" },
    { query: { queryKey: getListEntriesQueryKey({ type: "tv_show" }) } }
  );
  const { data: wishlistEntries, isLoading: wishlistLoading } = useListEntries(
    { status: "wishlist" },
    { query: { queryKey: getListEntriesQueryKey({ status: "wishlist" }) } }
  );

  const tvWithTmdb = (tvEntries || []).filter((e) => e.tmdbId);

  const handleWishlistRecommend = () => {
    if (!wishlistEntries || wishlistEntries.length === 0) return;
    wishlistRecommend.mutate(
      {
        data: {
          mood: wishlistMood as "relaxed" | "excited" | "bored" | "sad" | "focused" | "adventurous" | "any",
          wishlistItems: wishlistEntries.map((e) => ({ title: e.title, type: e.type, genre: e.genre })),
        },
      },
      { onSuccess: (data) => setWishlistRec(data) }
    );
  };

  const handleMoodMatch = () => {
    if (!mood || !genre) return;
    moodMatch.mutate(
      {
        data: {
          mood: mood as "relaxed" | "excited" | "bored" | "sad" | "focused" | "adventurous",
          genre,
          type: moodType as "tv_show" | "movie" | "any",
        },
      },
      {
        onSuccess: (data) => {
          setSuggestions(data.suggestions);
          setReasoning(data.reasoning);
        },
      }
    );
  };

  return (
    <div className="space-y-10">
      {/* What to Watch Next */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Tv className="w-5 h-5 text-primary" />
          <h2 className="text-xl font-bold text-foreground">What to Watch Next</h2>
        </div>
        <p className="text-sm text-muted-foreground">TV shows in your journal where newer seasons are available</p>

        {tvLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
          </div>
        ) : tvWithTmdb.length === 0 ? (
          <div className="text-center py-10 bg-card border border-border rounded-xl">
            <Tv className="w-10 h-10 text-muted-foreground/30 mx-auto mb-2" />
            <p className="text-muted-foreground text-sm">Add TV shows with TMDB IDs to see updates here</p>
          </div>
        ) : (
          <div className="space-y-3">
            {tvWithTmdb.map((entry) => (
              <LatestSeasonChecker key={entry.id} entry={entry} />
            ))}
            <p className="text-xs text-muted-foreground text-center pt-1">Showing only shows with newer seasons available</p>
          </div>
        )}
      </section>

      {/* Wishlist — What to Watch Next */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Bookmark className="w-5 h-5 text-amber-400" />
          <h2 className="text-xl font-bold text-foreground">What to Watch Next</h2>
        </div>
        <p className="text-sm text-muted-foreground">AI picks the best item from your wishlist based on your mood</p>

        {wishlistLoading ? (
          <Skeleton className="h-32 w-full rounded-xl" />
        ) : !wishlistEntries || wishlistEntries.length === 0 ? (
          <div className="text-center py-10 bg-card border border-border rounded-xl">
            <Bookmark className="w-10 h-10 text-muted-foreground/30 mx-auto mb-2" />
            <p className="text-muted-foreground text-sm">Add items to your wishlist to get AI recommendations</p>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <Select value={wishlistMood} onValueChange={setWishlistMood}>
                <SelectTrigger className="bg-background border-border flex-1">
                  <SelectValue placeholder="I'm in the mood for..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any mood</SelectItem>
                  {MOODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                onClick={handleWishlistRecommend}
                disabled={wishlistRecommend.isPending}
                className="bg-amber-500 hover:bg-amber-600 text-white sm:w-auto w-full"
              >
                {wishlistRecommend.isPending ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Thinking...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Trophy className="w-4 h-4" /> Pick for Me
                  </span>
                )}
              </Button>
            </div>

            <div className="text-xs text-muted-foreground">
              {wishlistEntries.length} item{wishlistEntries.length !== 1 ? "s" : ""} in wishlist:{" "}
              {wishlistEntries.slice(0, 3).map((e) => e.title).join(", ")}
              {wishlistEntries.length > 3 ? ` +${wishlistEntries.length - 3} more` : ""}
            </div>

            {wishlistRecommend.isError && (
              <div className="flex items-center gap-2 text-destructive text-sm p-3 bg-destructive/10 rounded-lg">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>Could not get recommendation. Please try again.</span>
              </div>
            )}

            {wishlistRec && (
              <div className="space-y-3 animate-fade-in-up">
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Trophy className="w-4 h-4 text-amber-400" />
                    </div>
                    <div>
                      <p className="text-xs text-amber-400 font-medium mb-1">Top Pick</p>
                      <p className="font-bold text-foreground text-lg">{wishlistRec.recommendedTitle}</p>
                      <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{wishlistRec.reason}</p>
                    </div>
                  </div>
                </div>
                {wishlistRec.runnerUp && (
                  <div className="bg-card border border-border rounded-xl p-3 flex items-start gap-3">
                    <div className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-bold text-muted-foreground">2</span>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground font-medium mb-0.5">Runner-up</p>
                      <p className="font-semibold text-foreground">{wishlistRec.runnerUp}</p>
                      {wishlistRec.runnerUpReason && (
                        <p className="text-xs text-muted-foreground mt-0.5">{wishlistRec.runnerUpReason}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Mood Matcher */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" />
          <h2 className="text-xl font-bold text-foreground">Mood Matcher</h2>
        </div>
        <p className="text-sm text-muted-foreground">Tell us how you're feeling and we'll find the perfect watch</p>

        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select value={mood} onValueChange={setMood}>
              <SelectTrigger data-testid="select-mood" className="bg-background border-border">
                <SelectValue placeholder="I'm feeling..." />
              </SelectTrigger>
              <SelectContent>
                {MOODS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={genre} onValueChange={setGenre}>
              <SelectTrigger data-testid="select-mood-genre" className="bg-background border-border">
                <SelectValue placeholder="In the mood for..." />
              </SelectTrigger>
              <SelectContent>
                {GENRES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={moodType} onValueChange={setMoodType}>
              <SelectTrigger data-testid="select-mood-type" className="bg-background border-border">
                <SelectValue placeholder="Format" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any Format</SelectItem>
                <SelectItem value="tv_show">TV Show</SelectItem>
                <SelectItem value="movie">Movie</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            data-testid="button-mood-match"
            onClick={handleMoodMatch}
            disabled={!mood || !genre || moodMatch.isPending}
            className="w-full bg-primary text-primary-foreground hover:opacity-90"
          >
            {moodMatch.isPending ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                Finding matches...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" /> Match Me
              </span>
            )}
          </Button>
        </div>

        {moodMatch.isError && (
          <div className="flex items-center gap-2 text-destructive text-sm p-3 bg-destructive/10 rounded-lg">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>Could not get suggestions. Please try again.</span>
          </div>
        )}

        {suggestions && suggestions.length > 0 && (
          <div className="space-y-3 animate-fade-in-up" data-testid="mood-suggestions">
            {reasoning && (
              <p className="text-sm text-muted-foreground italic">{reasoning}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {suggestions.map((s, i) => (
                <div
                  key={i}
                  data-testid={`suggestion-${i}`}
                  className={`bg-card border border-border rounded-xl overflow-hidden animate-fade-in-up stagger-${i + 1}`}
                >
                  {s.posterUrl ? (
                    <Poster src={s.posterUrl} alt={s.title} className="w-full aspect-[2/3] object-cover" />
                  ) : (
                    <div className="w-full aspect-[2/3] bg-muted flex items-center justify-center">
                      <Film className="w-12 h-12 text-muted-foreground/30" />
                    </div>
                  )}
                  <div className="p-3 space-y-2">
                    <MediaTypeBadge type={s.type as "tv_show" | "movie" | "podcast"} />
                    <p className="font-semibold text-foreground text-sm leading-tight">{s.title}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{s.description}</p>
                    <p className="text-xs text-primary/80 italic">{s.matchReason}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
