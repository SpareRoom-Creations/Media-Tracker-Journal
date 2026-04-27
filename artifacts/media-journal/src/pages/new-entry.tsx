import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateEntry,
  useTmdbSearch,
  useTranscribeAudio,
  getListEntriesQueryKey,
  getGetEntryStatsQueryKey,
  getTmdbSearchQueryKey,
} from "@workspace/api-client-react";
import {
  Mic, MicOff, Search, Check, Film, Loader2, Tv, Globe, ArrowLeft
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

  const [form, setForm] = useState({
    type: "movie" as "tv_show" | "movie" | "podcast",
    title: "",
    genre: "",
    rating: 3,
    thoughts: "",
    seasonNumber: "",
    episodeNumber: "",
    timestamp: "",
    tmdbId: undefined as number | undefined,
    posterUrl: undefined as string | undefined,
  });

  const [tmdbSearch, setTmdbSearch] = useState("");
  const [showTmdb, setShowTmdb] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const { data: tmdbResults, isLoading: tmdbLoading } = useTmdbSearch(
    { query: tmdbSearch, type: form.type === "tv_show" ? "tv" : "movie" },
    {
      query: {
        enabled: showTmdb && tmdbSearch.length >= 2,
        queryKey: getTmdbSearchQueryKey({ query: tmdbSearch, type: form.type === "tv_show" ? "tv" : "movie" }),
      },
    }
  );

  const transcribeAudio = useTranscribeAudio();

  useEffect(() => {
    if (transcribeAudio.isSuccess && transcribeAudio.data) {
      const text = transcribeAudio.data.text ?? "";
      setForm((f) => ({ ...f, thoughts: text }));
      if (text) {
        toast({ title: "Transcribed!", description: "Voice note added to thoughts." });
      } else {
        toast({ title: "No speech detected", description: "Try speaking louder or closer to the mic.", variant: "destructive" });
      }
    }
    if (transcribeAudio.isError) {
      toast({ title: "Transcription failed", description: "Could not process the audio.", variant: "destructive" });
    }
  }, [transcribeAudio.isSuccess, transcribeAudio.isError, transcribeAudio.data]);

  const createEntry = useCreateEntry({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListEntriesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEntryStatsQueryKey() });
        toast({ title: "Entry added!", description: form.title });
        setLocation("/");
      },
    },
  });

  const set = (key: string, value: unknown) => setForm((f) => ({ ...f, [key]: value }));

  const handleRecord = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mr = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm" });
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType });
        setAudioBlob(blob);
        stream.getTracks().forEach((t) => t.stop());
        if (blob.size < 1000) {
          toast({ title: "Recording too short", description: "Please record at least a second of audio.", variant: "destructive" });
          return;
        }
        handleTranscribe(blob, mr.mimeType);
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setIsRecording(true);
    } catch {
      toast({ title: "Microphone access denied", variant: "destructive" });
    }
  };

  const handleTranscribe = (blob: Blob, mimeType: string) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = (reader.result as string).split(",")[1];
      transcribeAudio.mutate({ data: { audioBase64: base64, mimeType } });
    };
    reader.readAsDataURL(blob);
  };

  const handlePickTmdb = (result: TmdbResult) => {
    setForm((f) => ({
      ...f,
      title: result.title,
      tmdbId: result.tmdbId,
      posterUrl: result.posterUrl || undefined,
    }));
    setShowTmdb(false);
    setTmdbSearch("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.genre) {
      toast({ title: "Please fill in title and genre", variant: "destructive" });
      return;
    }
    createEntry.mutate({
      data: {
        type: form.type,
        title: form.title,
        genre: form.genre,
        rating: form.rating,
        thoughts: form.thoughts || undefined,
        seasonNumber: form.seasonNumber ? Number(form.seasonNumber) : undefined,
        episodeNumber: form.episodeNumber ? Number(form.episodeNumber) : undefined,
        timestamp: form.timestamp || undefined,
        tmdbId: form.tmdbId,
        posterUrl: form.posterUrl,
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

      <div className="animate-fade-in-up">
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
                onClick={() => set("type", value)}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                  form.type === value
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-primary/50"
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>

          {/* Title + TMDB search */}
          <div className="space-y-2">
            <Label htmlFor="title" className="text-foreground">Title *</Label>
            <div className="flex gap-2">
              <Input
                id="title"
                data-testid="input-title"
                value={form.title}
                onChange={(e) => set("title", e.target.value)}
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
                  setTmdbSearch(form.title);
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
                        <div className="min-w-0">
                          <p className="font-medium text-foreground text-sm truncate">{r.title}</p>
                          <p className="text-xs text-muted-foreground">{r.releaseYear}</p>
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
            <Select value={form.genre} onValueChange={(v) => set("genre", v)}>
              <SelectTrigger data-testid="select-genre" className="bg-card border-border">
                <SelectValue placeholder="Select genre" />
              </SelectTrigger>
              <SelectContent>
                {GENRES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Extra fields */}
          {form.type === "tv_show" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-foreground">Season</Label>
                <Input
                  type="number"
                  data-testid="input-season"
                  value={form.seasonNumber}
                  onChange={(e) => set("seasonNumber", e.target.value)}
                  placeholder="1"
                  min={1}
                  className="bg-card border-border"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Episode</Label>
                <Input
                  type="number"
                  data-testid="input-episode"
                  value={form.episodeNumber}
                  onChange={(e) => set("episodeNumber", e.target.value)}
                  placeholder="1"
                  min={1}
                  className="bg-card border-border"
                />
              </div>
            </div>
          )}
          {form.type === "podcast" && (
            <div className="space-y-2">
              <Label className="text-foreground">Timestamp</Label>
              <Input
                data-testid="input-timestamp"
                value={form.timestamp}
                onChange={(e) => set("timestamp", e.target.value)}
                placeholder="e.g. 45:30"
                className="bg-card border-border"
              />
            </div>
          )}

          {/* Rating */}
          <div className="space-y-2">
            <Label className="text-foreground">Rating</Label>
            <StarRating value={form.rating} onChange={(v) => set("rating", v)} size="lg" />
          </div>

          {/* Thoughts + voice */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="thoughts" className="text-foreground">Thoughts</Label>
              <button
                type="button"
                data-testid="button-record"
                onClick={handleRecord}
                className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-all ${
                  isRecording
                    ? "bg-destructive/10 border-destructive text-destructive recording-pulse"
                    : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-primary/50"
                }`}
              >
                {isRecording ? (
                  <><MicOff className="w-3.5 h-3.5" /> Stop Recording</>
                ) : (
                  <><Mic className="w-3.5 h-3.5" /> Record Voice Note</>
                )}
              </button>
            </div>
            {transcribeAudio.isPending && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Transcribing...
              </div>
            )}
            <Textarea
              id="thoughts"
              data-testid="input-thoughts"
              value={form.thoughts}
              onChange={(e) => set("thoughts", e.target.value)}
              placeholder="What did you think? (or record a voice note above)"
              rows={4}
              className="bg-card border-border resize-none"
            />
          </div>

          {/* Poster preview */}
          {form.posterUrl && (
            <div className="flex items-center gap-3 p-3 bg-card border border-border rounded-xl">
              <img src={form.posterUrl} alt={form.title} className="w-16 rounded-lg object-cover aspect-[2/3]" />
              <div>
                <p className="font-medium text-foreground text-sm">{form.title}</p>
                <p className="text-xs text-muted-foreground">TMDB poster selected</p>
              </div>
            </div>
          )}

          <Button
            type="submit"
            data-testid="button-submit"
            disabled={createEntry.isPending}
            className="w-full bg-primary text-primary-foreground hover:opacity-90"
          >
            {createEntry.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...</>
            ) : (
              "Save to Journal"
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
