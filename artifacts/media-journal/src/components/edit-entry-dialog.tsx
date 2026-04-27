import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useUpdateEntry,
  getListEntriesQueryKey,
  getGetEntryQueryKey,
  getGetEntryStatsQueryKey,
} from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import StarRating from "@/components/star-rating";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const GENRES = ["Action", "Comedy", "Drama", "Horror", "Sci-Fi", "Thriller", "Romance", "Documentary", "Animation", "Crime", "Fantasy", "True Crime", "Technology", "History", "Sports", "News", "Business"];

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
}

interface EditEntryDialogProps {
  entry: Entry;
  open: boolean;
  onClose: () => void;
}

export default function EditEntryDialog({ entry, open, onClose }: EditEntryDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    title: entry.title,
    genre: entry.genre,
    rating: entry.rating,
    thoughts: entry.thoughts || "",
    seasonNumber: entry.seasonNumber?.toString() || "",
    episodeNumber: entry.episodeNumber?.toString() || "",
    timestamp: entry.timestamp || "",
  });

  const set = (key: string, value: unknown) => setForm((f) => ({ ...f, [key]: value }));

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateEntry.mutate({
      id: entry.id,
      data: {
        title: form.title,
        genre: form.genre,
        rating: form.rating,
        thoughts: form.thoughts || undefined,
        seasonNumber: form.seasonNumber ? Number(form.seasonNumber) : undefined,
        episodeNumber: form.episodeNumber ? Number(form.episodeNumber) : undefined,
        timestamp: form.timestamp || undefined,
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-card border-border max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-foreground">Edit Entry</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-foreground">Title</Label>
            <Input
              data-testid="edit-input-title"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              className="bg-background border-border"
              required
            />
          </div>
          <div className="space-y-2">
            <Label className="text-foreground">Genre</Label>
            <Select value={form.genre} onValueChange={(v) => set("genre", v)}>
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
                <Input
                  type="number"
                  data-testid="edit-input-season"
                  value={form.seasonNumber}
                  onChange={(e) => set("seasonNumber", e.target.value)}
                  className="bg-background border-border"
                  min={1}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Episode</Label>
                <Input
                  type="number"
                  data-testid="edit-input-episode"
                  value={form.episodeNumber}
                  onChange={(e) => set("episodeNumber", e.target.value)}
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
                value={form.timestamp}
                onChange={(e) => set("timestamp", e.target.value)}
                className="bg-background border-border"
              />
            </div>
          )}
          <div className="space-y-2">
            <Label className="text-foreground">Rating</Label>
            <StarRating value={form.rating} onChange={(v) => set("rating", v)} size="md" />
          </div>
          <div className="space-y-2">
            <Label className="text-foreground">Thoughts</Label>
            <Textarea
              data-testid="edit-input-thoughts"
              value={form.thoughts}
              onChange={(e) => set("thoughts", e.target.value)}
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
