import { useState } from "react";
import { BookOpen, HelpCircle, Home, Menu, Users } from "lucide-react";
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetTrigger } from "./ui/sheet";
import { INSTALL_GUIDE_URL } from "../lib/downloads";
import { isDownloadSite, launcherConnectEligible } from "../holochain/HolochainContext";

const navLinks = [
  { href: "#/", label: "Home", icon: Home },
  { href: "#/board", label: "Board", icon: Users },
  { href: "#/help", label: "Help", icon: HelpCircle },
  { href: "#/organizers", label: "For Organizers", icon: BookOpen },
];

export function Navigation() {
  const [open, setOpen] = useState(false);
  const downloadSite = isDownloadSite();
  const isDesktopApp = launcherConnectEligible();

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <nav className="container mx-auto flex h-16 items-center justify-between px-4">
        <a href="#/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
            <Home className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-xl font-semibold tracking-tight">Doorstep</span>
        </a>

        <div className="hidden items-center gap-1 md:flex">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              {link.label}
            </a>
          ))}
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {downloadSite ? (
            <Button variant="outline" size="sm" asChild>
              <a href="#/download">Download</a>
            </Button>
          ) : (
            !isDesktopApp && (
              <Button variant="outline" size="sm" asChild>
                <a href="#/board">Try Demo</a>
              </Button>
            )
          )}
          {!isDesktopApp && (
            <Button size="sm" asChild>
              <a href={INSTALL_GUIDE_URL}>Install Guide</a>
            </Button>
          )}
        </div>

        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild className="md:hidden">
            <Button variant="ghost" size="icon">
              <Menu className="h-5 w-5" />
              <span className="sr-only">Toggle menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-72">
            <div className="flex flex-col gap-6 pt-6">
              <a
                href="#/"
                className="flex items-center gap-2"
                onClick={() => setOpen(false)}
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
                  <Home className="h-5 w-5 text-primary-foreground" />
                </div>
                <span className="text-xl font-semibold">Doorstep</span>
              </a>
              <nav className="flex flex-col gap-1">
                {navLinks.map((link) => {
                  const Icon = link.icon;
                  return (
                    <a
                      key={link.href}
                      href={link.href}
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <Icon className="h-4 w-4" />
                      {link.label}
                    </a>
                  );
                })}
              </nav>
              <div className="flex flex-col gap-2 pt-4">
                {downloadSite ? (
                  <Button variant="outline" asChild onClick={() => setOpen(false)}>
                    <a href="#/download">Download</a>
                  </Button>
                ) : (
                  !isDesktopApp && (
                    <Button variant="outline" asChild onClick={() => setOpen(false)}>
                      <a href="#/board">Try Demo</a>
                    </Button>
                  )
                )}
                {!isDesktopApp && (
                  <Button asChild>
                    <a href={INSTALL_GUIDE_URL}>Install Guide</a>
                  </Button>
                )}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
    </header>
  );
}
