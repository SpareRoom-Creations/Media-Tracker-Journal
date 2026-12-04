import Poster from "@/components/poster";
import { useState } from "react";
import { useParams, useLocation } from "wouter";
import {
  useGetEntry,
  useDeleteEntry,
  useGetTmdbDetails,
  getGetEntryQueryKey,
  getGetTmdbDetailsQueryKey,
  getListEntriesQueryKey,
  getGetEntryStatsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Edit, Trash2, Info, Tv, Mic, Calendar, Star, ExternalLink, MonitorPlay, Bookmark, BookmarkCheck } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import StarRating from "@/components/star-rating";
import MediaTypeBadge from "@/components/media-type-badge";
import EditEntryDialog from "@/components/edit-entry-dialog";
import { useToast } from "@/hooks/use-toast";

export default function EntryDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [showTmdb, setShowTmdb] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showEdit, setShowEdit] = useState(false);

  const entryId = Number(id);
  const { data: entry, isLoading } = useGetEntry(entryId, {
    query: { queryKey: getGetEntryQueryKey(entryId) },
  });

  const tmdbType = entry?.type === "tv_show" ? "tv" : "movie";
  const { data: tmdbData, isLoading: tmdbLoading } = useGetTmdbDetails(
    { tmdbId: entry?.tmdbId ?? 0, type: tmdbType },
    {
      query: {
        enabled: showTmdb && !!entry?.tmdbId,
        queryKey: getGetTmdbDetailsQueryKey({ tmdbId: entry?.tmdbId ?? 0, type: tmdbType }),
      },
    }
  );

  const deleteEntry = useDeleteEntry({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListEntriesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEntryStatsQueryKey() });
        toast({ title: "Entry deleted" });
        setLocation("/");
      },
    },
  });

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <Skeleton className="h-6 w-32" />
        <div className="flex gap-6">
          <Skeleton className="w-48 aspect-[2/3] rounded-xl flex-shrink-0" />
          <div className="flex-1 space-y-3">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Entry not found</p>
        <Link href="/" className="text-primary hover:underline mt-2 inline-block">Back to journal</Link>
      </div>
    );
  }

  const watchedLabel = () => {
    if (entry.type === "tv_show") {
      if (entry.seasonNumber && entry.episodeNumber)
        return `Season ${entry.seasonNumber}, Episode ${entry.episodeNumber}`;
      if (entry.seasonNumber) return `Season ${entry.seasonNumber}`;
    }
    if (entry.type === "podcast" && entry.timestamp) return `At ${entry.timestamp}`;
    return null;
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <Link href="/" data-testid="link-back">
          <button className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors text-sm">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-5 sm:gap-6 animate-fade-in-up">
        {/* Poster */}
        <div className="flex-shrink-0 w-full sm:w-52">
          <div className="aspect-[2/3] sm:aspect-[2/3] rounded-xl overflow-hidden bg-muted shadow-lg max-w-[180px] sm:max-w-none mx-auto sm:mx-0">
            {entry.posterUrl ? (
              <Poster src={entry.posterUrl} alt={entry.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-muted to-card">
                <Star className="w-16 h-16 text-muted-foreground/30" />
              </div>
            )}
          </div>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0 space-y-4">
          <div>
            <MediaTypeBadge type={entry.type} size="md" />
            <h1 className="text-2xl font-bold text-foreground mt-2 leading-tight">{entry.title}</h1>
            <p className="text-muted-foreground mt-1">{entry.genre}</p>
          </div>

          <StarRating value={entry.rating} readonly size="lg" />

          {watchedLabel() && (
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {entry.type === "tv_show" ? <Tv className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{watchedLabel()}</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            {entry.status === "wishlist" ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-accent/15 text-accent border border-accent/30">
                <Bookmark className="w-3 h-3" /> Queued
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
                <BookmarkCheck className="w-3 h-3" /> Watched
              </span>
            )}
            {entry.watchedDate && entry.status !== "wishlist" && (
              <span className="text-sm text-muted-foreground">{entry.watchedDate}</span>
            )}
          </div>

          {entry.streamingService && (
            <div className="flex items-center gap-1.5 text-sm">
              <MonitorPlay className="w-4 h-4 text-primary" />
              <span className="text-foreground font-medium">{entry.streamingService}</span>
            </div>
          )}

          {entry.thoughts && (
            <div className="bg-card border border-border rounded-xl p-4">
              <p className="text-sm font-medium text-muted-foreground mb-2">My Thoughts</p>
              <p className="text-foreground text-sm leading-relaxed">{entry.thoughts}</p>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Calendar className="w-3.5 h-3.5" />
            <span>Added {new Date(entry.createdAt).toLocaleDateString()}</span>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2 pt-2">
            <Button
              data-testid="button-edit"
              variant="secondary"
              size="sm"
              onClick={() => setShowEdit(true)}
            >
              <Edit className="w-4 h-4 mr-1.5" /> Edit
            </Button>
            {entry.tmdbId && (
              <Button
                data-testid="button-whats-this-about"
                variant="outline"
                size="sm"
                onClick={() => setShowTmdb(true)}
              >
                <Info className="w-4 h-4 mr-1.5" /> What's this about?
              </Button>
            )}
            {entry.tmdbId && entry.type !== "podcast" && (
              <a
                href={`https://www.themoviedb.org/${entry.type === "tv_show" ? "tv" : "movie"}/${entry.tmdbId}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button variant="outline" size="sm">
                  <ExternalLink className="w-4 h-4 mr-1.5" /> View on TMDB
                </Button>
              </a>
            )}
            <Button
              data-testid="button-delete"
              variant="destructive"
              size="sm"
              onClick={() => setShowDelete(true)}
            >
              <Trash2 className="w-4 h-4 mr-1.5" /> Delete
            </Button>
          </div>
        </div>
      </div>

      {/* TMDB Info Dialog */}
      <Dialog open={showTmdb} onOpenChange={setShowTmdb}>
        <DialogContent className="bg-card border-border max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-foreground">About this title</DialogTitle>
          </DialogHeader>
          {tmdbLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ) : tmdbData ? (
            <div className="flex gap-4">
              {tmdbData.posterUrl && (
                <Poster
                  src={tmdbData.posterUrl}
                  alt={tmdbData.title}
                  className="w-28 rounded-lg flex-shrink-0 object-cover"
                />
              )}
              <div className="space-y-2 min-w-0">
                <p className="font-semibold text-foreground">{tmdbData.title}</p>
                {tmdbData.releaseYear && (
                  <p className="text-xs text-muted-foreground">{tmdbData.releaseYear}</p>
                )}
                {tmdbData.genres.length > 0 && (
                  <p className="text-xs text-muted-foreground">{tmdbData.genres.join(", ")}</p>
                )}
                {tmdbData.numberOfSeasons && (
                  <p className="text-xs text-muted-foreground">{tmdbData.numberOfSeasons} seasons</p>
                )}
                <p className="text-sm text-foreground/80 leading-relaxed">{tmdbData.overview}</p>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">Could not load TMDB info.</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog open={showDelete} onOpenChange={setShowDelete}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">Delete this entry?</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              This will permanently remove "{entry.title}" from your journal.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete" className="bg-secondary text-foreground">Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="button-confirm-delete"
              className="bg-destructive text-destructive-foreground"
              onClick={() => deleteEntry.mutate({ id: entryId })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit dialog */}
      {showEdit && (
        <EditEntryDialog
          entry={entry}
          open={showEdit}
          onClose={() => setShowEdit(false)}
        />
      )}
    </div>
  );
}
