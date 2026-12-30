import { Footer } from "../components/footer";
import { Navigation } from "../components/navigation";
import { Button } from "../components/ui/button";

export default function BoardComingSoonPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navigation />
      <main className="flex flex-1 items-center">
        <div className="container mx-auto max-w-2xl px-4 py-20 text-center">
          <h1 className="text-4xl font-bold tracking-tight">Desktop app coming soon</h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Boards run in the Doorstep desktop app, not on this website. The app isn&apos;t
            ready to download yet.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Button asChild>
              <a href="#/help">How Doorstep works</a>
            </Button>
            <Button variant="outline" asChild>
              <a href="#/organizers">For organizers</a>
            </Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
