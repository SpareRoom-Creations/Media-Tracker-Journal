// Voice notes through the Claude page's dictation: words appear as you speak.
// Replaces the old record-then-transcribe flow, which needed a server.
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type Dictation = {
  start(): Promise<void>;
  stop(): Promise<void>;
  onPartial(fn: (e: { text: string }) => void): void;
  onFinal(fn: (e: { text: string }) => void): void;
  onState(fn: (e: { state: string; reason?: string }) => void): void;
};

let dictationPromise: Promise<Dictation | null> | null = null;
function getDictation(): Promise<Dictation | null> {
  if (!dictationPromise) {
    const claude = (window as any).claude;
    dictationPromise = claude?.use ? claude.use("dictation").catch(() => null) : Promise.resolve(null);
  }
  return dictationPromise!;
}

export default function VoiceNote({ onAppend }: { onAppend: (text: string) => void }) {
  const { toast } = useToast();
  const [d, setD] = useState<Dictation | null>(null);
  const [ready, setReady] = useState(false);
  const [listening, setListening] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [partial, setPartial] = useState("");
  const appendRef = useRef(onAppend);
  appendRef.current = onAppend;

  useEffect(() => {
    let alive = true;
    getDictation().then((dict) => {
      if (!alive) return;
      setReady(true);
      if (!dict) return;
      dict.onPartial(({ text }) => setPartial(text));
      dict.onFinal(({ text }) => {
        setPartial("");
        if (text.trim()) appendRef.current(text.trim());
      });
      dict.onState(({ state }) => {
        setListening(state === "listening");
        if (state !== "listening") { setStopping(false); setPartial(""); }
      });
      setD(dict);
    });
    return () => { alive = false; };
  }, []);

  if (ready && !d) return null; // not available here (e.g. Safari): typing still works

  const toggle = () => {
    if (!d) return;
    if (listening) {
      setStopping(true);
      d.stop().catch(() => setStopping(false));
      return;
    }
    d.start().catch((e: any) => {
      if (e?.code === "not_granted") {
        toast({ title: "Microphone not allowed", description: "You can still type your thoughts." });
      } else if (e?.code !== "dismissed") {
        toast({ title: "Couldn't start dictation", variant: "destructive" });
      }
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        data-testid="button-record"
        onClick={toggle}
        disabled={!d || stopping}
        className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-all ${
          listening
            ? "bg-destructive/10 border-destructive text-destructive"
            : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-primary/50"
        }`}
      >
        {stopping ? (
          <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Finishing…</>
        ) : listening ? (
          <><MicOff className="w-3.5 h-3.5" /> Stop dictating</>
        ) : (
          <><Mic className="w-3.5 h-3.5" /> Dictate thoughts</>
        )}
      </button>
      {listening && partial && (
        <p className="text-xs text-muted-foreground italic max-w-xs text-right">{partial}</p>
      )}
    </div>
  );
}
