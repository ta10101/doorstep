import { ExternalLink, Github, Home } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-border bg-muted/30">
      <div className="container mx-auto px-4 py-12">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-1">
            <a href="#/" className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
                <Home className="h-5 w-5 text-primary-foreground" />
              </div>
              <span className="text-xl font-semibold">Doorstep</span>
            </a>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              Neighbors helping neighbors. A privacy-first community help board built by the
              Doorstep project and powered by Holochain.
            </p>
          </div>

          <div>
            <h4 className="mb-3 font-semibold">Navigate</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <a href="#/" className="text-muted-foreground transition-colors hover:text-foreground">
                  Home
                </a>
              </li>
              <li>
                <a
                  href="#/board"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Board
                </a>
              </li>
              <li>
                <a
                  href="#/help"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Help
                </a>
              </li>
              <li>
                <a
                  href="#/organizers"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  For Organizers
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 font-semibold">Resources</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <a
                  href="#/help"
                  className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                >
                  Powered by Holochain
                </a>
              </li>
              <li>
                <a
                  href="#/organizers"
                  className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                >
                  Organizer Guide
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                <a href="#/help" className="text-muted-foreground transition-colors hover:text-foreground">
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 font-semibold">Community</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <a
                  href="#/help"
                  className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Github className="h-4 w-4" />
                  Project Docs
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 text-sm text-muted-foreground md:flex-row">
          <p>Built with care by the community. Open source under MIT license.</p>
          <p>Your data stays on your device. Always.</p>
        </div>
      </div>
    </footer>
  );
}
