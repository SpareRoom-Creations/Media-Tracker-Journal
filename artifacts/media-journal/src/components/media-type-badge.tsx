import { Tv, Film, Mic } from "lucide-react";

interface MediaTypeBadgeProps {
  type: "tv_show" | "movie" | "podcast";
  size?: "sm" | "md";
}

const config = {
  tv_show: { label: "TV Show", icon: Tv, color: "bg-blue-500/20 text-blue-300 border-blue-500/30" },
  movie: { label: "Movie", icon: Film, color: "bg-amber-500/20 text-amber-300 border-amber-500/30" },
  podcast: { label: "Podcast", icon: Mic, color: "bg-purple-500/20 text-purple-300 border-purple-500/30" },
};

export default function MediaTypeBadge({ type, size = "sm" }: MediaTypeBadgeProps) {
  const { label, icon: Icon, color } = config[type];
  const cls = size === "sm" ? "text-xs px-2 py-0.5 gap-1" : "text-sm px-2.5 py-1 gap-1.5";

  return (
    <span className={`inline-flex items-center rounded-full border font-medium ${color} ${cls}`}>
      <Icon className={size === "sm" ? "w-3 h-3" : "w-4 h-4"} />
      {label}
    </span>
  );
}
