import { useState, useRef } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateEntry,
  useTmdbSearch,
  useTranscribeAudio,
  usePolishThoughts,
  getListEntriesQueryKey,
  getGetEntryStatsQueryKey,
  getTmdbSearchQueryKey,
} from "@workspace/api-client-react";
import {
  Mic, MicOff, Search, Check, Film, Loader2, Tv, Globe, ArrowLeft, Bookmark, BookmarkCheck, Sparkles, Play
} from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import StarRating from "@/components/star-rating";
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

interface TmdbResult {
  tmdbId: number;
  title: string;
  overview: string;
  posterUrl: string | null;
  releaseYear: string | null;
  type: string;
}

export default function NewEntry() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [type, setType] = useState<"tv_show" | "movie" | "podcast">("movie");
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("");
  const [rating, setRating] = useState(3);
  const [thoughts, setThoughts] = useState("");
  const [seasonNumber, setSeasonNumber] = useState("");
  const [episodeNumber, setEpisodeNumber] = useState("");
  const [timestamp, setTimestamp] = useState("");
  const [tmdbId, setTmdbId] = useState<number | undefined>(undefined);
  const [posterUrl, setPosterUrl] = useState<string | undefined>(undefined);
  const [serviceChoice, setServiceChoice] = useState("");
  const [customService, setCustomService] = useState("");
  const [status, setStatus] = useState<"watched" | "wishlist" | "watching">("watched");
  const [watchedDate, setWatchedDate] = useState("");
  const [tmdbSeasonCount, setTmdbSeasonCount] = useState(0);

  const [tmdbSearch, setTmdbSearch] = useState("");
  const [showTmdb, setShowTmdb] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isPolishing, setIsPolishing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>("");
  const selectedMicIdRef = useRef<string>("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number>(0);

  const { data: tmdbResults, isLoading: tmdbLoading } = useTmdbSearch(
    { query: tmdbSearch, type: type === "tv_show" ? "tv" : "movie" },
    {
      query: {
        enabled: showTmdb && tmdbSearch.length >= 2,
        queryKey: getTmdbSearchQueryKey({ query: tmdbSearch, type: type === "tv_show" ? "tv" : "movie" }),
      },
    }
  );

  const transcribeAudio = useTranscribeAudio();
  const polishThoughts = usePolishThoughts();
  const createEntry = useCreateEntry({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListEntriesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEntryStatsQueryKey() });
        toast({ title: "Entry added!", description: title });
        setLocation("/");
      },
    },
  });

  const loadMicDevices = async (): Promise<string> => {
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter((d) => d.kind === "audioinput");
      setMicDevices(mics);
      const firstId = mics[0]?.deviceId ?? "";
      setSelectedMicId(firstId);
      selectedMicIdRef.current = firstId;
      return firstId;
    } catch {
      toast({ title: "Microphone access denied", variant: "destructive" });
      return "";
    }
  };

  const handleRecord = async () => {
    if (isRecording) {
      cancelAnimationFrame(animFrameRef.current);
      setAudioLevel(0);
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    let deviceId = selectedMicIdRef.current;
    if (micDevices.length === 0) {
      deviceId = await loadMicDevices();
    }
    try {
      const constraints: MediaStreamConstraints = {
        audio: deviceId ? { deviceId: { exact: deviceId } } : true,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((s, v) => s + v, 0) / dataArray.length;
        setAudioLevel(Math.min(100, avg * 2));
        animFrameRef.current = requestAnimationFrame(tick);
      };
      animFrameRef.current = requestAnimationFrame(tick);

      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const mr = new MediaRecorder(stream, { mimeType });
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType });

        if (blob.size < 500) {
          toast({
            title: "Recording too short",
            description: "Please record at least a second of audio.",
            variant: "destructive",
          });
          return;
        }

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = reader.result as string;
              resolve(result.split(",")[1]);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });

          const result = await transcribeAudio.mutateAsync({
            data: { audioBase64: base64, mimeType: mr.mimeType },
          });

          const transcribed = (result?.text ?? "").trim();
          if (transcribed) setThoughts(transcribed);

          if (transcribed) {
            toast({ title: "Transcribed!", description: "Voice note added to your thoughts." });
          } else {
            toast({
              title: "No speech detected",
              description: "Try speaking louder or closer to the microphone.",
              variant: "destructive",
            });
          }
        } catch {
          toast({
            title: "Transcription failed",
            description: "Could not process the audio.",
            variant: "destructive",
          });
        } finally {
          setIsTranscribing(false);
        }
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setIsRecording(true);
    } catch {
      toast({ title: "Microphone access denied", variant: "destructive" });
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
        data: { thoughts, title: title || undefined, mediaType: type },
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

  const handlePickTmdb = async (result: TmdbResult) => {
    setTitle(result.title);
    setTmdbId(result.tmdbId);
    setPosterUrl(result.posterUrl || undefined);
    setShowTmdb(false);
    setTmdbSearch("");

    if (result.type === "tv" && type !== "tv_show") setType("tv_show");
    if (result.type === "movie" && type !== "movie") setType("movie");

    if (result.tmdbId) {
      try {
        const tmdbType = result.type === "tv" ? "tv" : "movie";
        const resp = await fetch(`/api/tmdb/details?tmdbId=${result.tmdbId}&type=${tmdbType}`);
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
          if (type === "tv_show" && details.numberOfSeasons) {
            setTmdbSeasonCount(details.numberOfSeasons);
          }
        }
      } catch {
        // silently fail — user can still select genre manually
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !genre) {
      toast({ title: "Please fill in title and genre", variant: "destructive" });
      return;
    }
    createEntry.mutate({
      data: {
        type,
        title,
        genre,
        rating: status === "watched" ? rating : 0,
        thoughts: thoughts || undefined,
        seasonNumber: seasonNumber ? Number(seasonNumber) : undefined,
        episodeNumber: episodeNumber ? Number(episodeNumber) : undefined,
        timestamp: timestamp || undefined,
        tmdbId,
        posterUrl,
        streamingService: (serviceChoice === "Other" ? customService : serviceChoice) || undefined,
        status,
        watchedDate: status === "watched" && watchedDate ? watchedDate : undefined,
      },
    });
  };

  return (
    <div className="max-w-xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <Link href="/">
          <button className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors text-sm">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
        </Link>
      </div>

      <div className="animate-fade-in-up max-w-lg mx-auto">
        <h1 className="text-2xl font-bold text-foreground mb-1">Add to Journal</h1>
        <p className="text-muted-foreground text-sm mb-6">Track what you're watching or listening to</p>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Type selector */}
          <div className="grid grid-cols-3 gap-2">
            {([["movie", "Movie", Film], ["tv_show", "TV Show", Tv], ["podcast", "Podcast", Mic]] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                data-testid={`button-type-${value}`}
                onClick={() => { setType(value); setTmdbSeasonCount(0); setSeasonNumber(""); }}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                  type === value
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-primary/50"
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>

          {/* Status toggle */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStatus("watched")}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border text-sm font-medium transition-all ${
                status === "watched"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card border-border text-muted-foreground hover:text-foreground"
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
                  : "bg-card border-border text-muted-foreground hover:text-foreground"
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
                  : "bg-card border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <Bookmark className="w-4 h-4" /> Queue
            </button>
          </div>

          {/* Title + TMDB search */}
          <div className="space-y-2">
            <Label htmlFor="title" className="text-foreground">Title *</Label>
            <div className="flex gap-2">
              <Input
                id="title"
                data-testid="input-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What did you watch?"
                className="bg-card border-border flex-1"
                required
              />
              <Button
                type="button"
                data-testid="button-tmdb-search"
                variant="outline"
                size="sm"
                className="border-border flex-shrink-0 px-3"
                onClick={() => {
                  setTmdbSearch(title);
                  setShowTmdb(!showTmdb);
                }}
              >
                <Globe className="w-4 h-4" />
              </Button>
            </div>

            {/* TMDB search panel */}
            {showTmdb && (
              <div className="mt-2 space-y-2 animate-fade-in-up">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    data-testid="input-tmdb-search"
                    value={tmdbSearch}
                    onChange={(e) => setTmdbSearch(e.target.value)}
                    placeholder="Search TMDB..."
                    className="pl-9 bg-background border-border"
                  />
                </div>
                {tmdbLoading && <div className="text-center py-4"><Loader2 className="w-5 h-5 animate-spin mx-auto text-primary" /></div>}
                {tmdbResults && tmdbResults.length > 0 && (
                  <div className="bg-card border border-border rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                    {tmdbResults.map((r) => (
                      <button
                        key={r.tmdbId}
                        type="button"
                        data-testid={`tmdb-result-${r.tmdbId}`}
                        onClick={() => handlePickTmdb(r as TmdbResult)}
                        className="flex items-center gap-3 w-full p-3 hover:bg-secondary transition-colors border-b border-border last:border-0 text-left"
                      >
                        {r.posterUrl ? (
                          <img src={r.posterUrl} alt={r.title} className="w-10 rounded object-cover aspect-[2/3] flex-shrink-0" />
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
          </div>

          {/* Genre */}
          <div className="space-y-2">
            <Label className="text-foreground">Genre *</Label>
            <Select value={genre} onValueChange={setGenre}>
              <SelectTrigger data-testid="select-genre" className="bg-card border-border">
                <SelectValue placeholder="Select genre" />
              </SelectTrigger>
              <SelectContent>
                {GENRES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Extra fields */}
          {type === "tv_show" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-foreground">Season</Label>
                {tmdbSeasonCount > 0 ? (
                  <Select value={seasonNumber} onValueChange={setSeasonNumber}>
                    <SelectTrigger data-testid="input-season" className="bg-card border-border">
                      <SelectValue placeholder="Select season" />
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
                    data-testid="input-season"
                    value={seasonNumber}
                    onChange={(e) => setSeasonNumber(e.target.value)}
                    placeholder="1"
                    min={1}
                    className="bg-card border-border"
                  />
                )}
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Episode <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input
                  type="number"
                  data-testid="input-episode"
                  value={episodeNumber}
                  onChange={(e) => setEpisodeNumber(e.target.value)}
                  placeholder="e.g. 5"
                  min={1}
                  className="bg-card border-border"
                />
              </div>
            </div>
          )}
          {type === "podcast" && (
            <div className="space-y-2">
              <Label className="text-foreground">Timestamp</Label>
              <Input
                data-testid="input-timestamp"
                value={timestamp}
                onChange={(e) => setTimestamp(e.target.value)}
                placeholder="e.g. 45:30"
                className="bg-card border-border"
              />
            </div>
          )}

          {/* Rating — only for watched */}
          {status === "watched" && (
            <div className="space-y-2">
              <Label className="text-foreground">Rating</Label>
              <StarRating value={rating} onChange={setRating} size="lg" />
            </div>
          )}

          {/* Watched date — only for watched */}
          {status === "watched" && (
            <div className="space-y-2">
              <Label className="text-foreground">When did you watch?</Label>
              <Input
                value={watchedDate}
                onChange={(e) => setWatchedDate(e.target.value)}
                placeholder="e.g. Jan 2024, Summer 2023, 2022"
                className="bg-card border-border"
              />
            </div>
          )}

          {/* Platform */}
          <div className="space-y-2">
            <Label className="text-foreground">Platform</Label>
            <Select value={serviceChoice} onValueChange={setServiceChoice}>
              <SelectTrigger className="bg-card border-border">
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
                className="bg-card border-border"
                autoFocus
              />
            )}
          </div>

          {/* Thoughts + voice + polish */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <Label htmlFor="thoughts" className="text-foreground">Thoughts</Label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePolish}
                  disabled={isPolishing || isTranscribing}
                  className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-all ${
                    isPolishing
                      ? "bg-card border-border text-muted-foreground cursor-wait"
                      : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-accent/50"
                  }`}
                >
                  {isPolishing ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Polishing...</>
                  ) : (
                    <><Sparkles className="w-3.5 h-3.5" /> Polish with AI</>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="button-record"
                  onClick={handleRecord}
                  disabled={isTranscribing}
                  className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-all ${
                    isRecording
                      ? "bg-destructive/10 border-destructive text-destructive"
                      : isTranscribing
                      ? "bg-card border-border text-muted-foreground cursor-wait"
                      : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-primary/50"
                  }`}
                >
                  {isRecording ? (
                    <><MicOff className="w-3.5 h-3.5" /> Stop Recording</>
                  ) : isTranscribing ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Transcribing...</>
                  ) : (
                    <><Mic className="w-3.5 h-3.5" /> Voice Note</>
                  )}
                </button>
              </div>
            </div>

            {/* Mic selector + level meter */}
            {(micDevices.length > 0 || isRecording) && (
              <div className="flex items-center gap-2">
                {micDevices.length > 1 && (
                  <select
                    value={selectedMicId}
                    onChange={(e) => { setSelectedMicId(e.target.value); selectedMicIdRef.current = e.target.value; }}
                    disabled={isRecording}
                    className="flex-1 text-xs bg-card border border-border rounded-lg px-2 py-1.5 text-muted-foreground"
                  >
                    {micDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Microphone ${d.deviceId.slice(0, 6)}`}
                      </option>
                    ))}
                  </select>
                )}
                {isRecording && (
                  <div className="flex items-center gap-1.5 flex-1">
                    <Mic className="w-3.5 h-3.5 text-destructive flex-shrink-0" />
                    <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-destructive rounded-full transition-all duration-75"
                        style={{ width: `${audioLevel}%` }}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground w-6 text-right">{Math.round(audioLevel)}%</span>
                  </div>
                )}
              </div>
            )}

            <Textarea
              id="thoughts"
              data-testid="input-thoughts"
              value={thoughts}
              onChange={(e) => setThoughts(e.target.value)}
              placeholder="What did you think? (or record a voice note above)"
              rows={4}
              className="bg-card border-border resize-none"
            />
          </div>

          {/* Poster preview */}
          {posterUrl && (
            <div className="flex items-center gap-3 p-3 bg-card border border-border rounded-xl">
              <img src={posterUrl} alt={title} className="w-16 rounded-lg object-cover aspect-[2/3]" />
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">TMDB poster</p>
                <p className="font-medium text-foreground text-sm">{title}</p>
                <button
                  type="button"
                  onClick={() => { setPosterUrl(undefined); setTmdbId(undefined); setTmdbSeasonCount(0); }}
                  className="text-xs text-muted-foreground hover:text-destructive transition-colors mt-1"
                >
                  Remove
                </button>
              </div>
            </div>
          )}

          <Button
            type="submit"
            data-testid="button-submit"
            disabled={createEntry.isPending}
            className="w-full bg-primary text-primary-foreground"
          >
            {createEntry.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...</> : "Save to Journal"}
          </Button>
        </form>
      </div>
    </div>
  );
}
