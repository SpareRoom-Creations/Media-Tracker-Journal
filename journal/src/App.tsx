import { useSyncExternalStore } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { setChangeListener } from "@/lib/local-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Gallery from "@/pages/gallery";
import NewEntry from "@/pages/new-entry";
import EntryDetail from "@/pages/entry-detail";
import Discover from "@/pages/discover";
import Layout from "@/components/layout";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false },
  },
});

// Another device changed the journal: refresh what's on screen.
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
setChangeListener(() => {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => queryClient.invalidateQueries(), 150);
});

// The Claude page viewer only passes a plain "#name" through, so routes map
// to names: "/entry/12" <-> "#entry-12", "/discover" <-> "#discover".
const toHash = (path: string) => path.replace(/^\/+/, "").replace(/\//g, "-");
const toPath = (hash: string) => {
  const h = hash.replace(/^#\/?/, "");
  const m = h.match(/^entry-(new|\d+)$/);
  return m ? `/entry/${m[1]}` : "/" + h;
};
const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const navigate = (to: string) => {
  const name = toHash(to);
  if (name !== window.location.hash.replace(/^#/, "")) window.location.hash = name;
  window.scrollTo(0, 0);
};
const useHashLocation = (): [string, (to: string) => void] => [
  useSyncExternalStore(subscribe, () => toPath(window.location.hash), () => "/"),
  navigate,
];

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Gallery} />
        <Route path="/entry/new" component={NewEntry} />
        <Route path="/entry/:id" component={EntryDetail} />
        <Route path="/discover" component={Discover} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter hook={useHashLocation} hrefs={(href) => "#" + toHash(href)}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
