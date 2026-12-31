import { ArrowRight, Car, Heart, MapPin } from "lucide-react";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { isDownloadSite } from "../../holochain/HolochainContext";

export function HeroSection() {
  const downloadSite = isDownloadSite();

  return (
    <section className="relative overflow-hidden py-20 md:py-28">
      <div className="absolute inset-0 -z-10">
        <div className="absolute left-10 top-20 h-72 w-72 rounded-full bg-primary/5 blur-3xl" />
        <div className="absolute bottom-20 right-10 h-96 w-96 rounded-full bg-accent/30 blur-3xl" />
      </div>

      <div className="container mx-auto px-4">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="max-w-xl">
            <Badge variant="secondary" className="mb-4">
              Privacy-first community
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl text-balance">
              Your street has <span className="text-primary">your back</span>
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-muted-foreground">
              Doorstep is a neighborhood help board where neighbors post what they need
              or what they can offer. Neighbors&apos; computers share the board directly,
              with no company in the middle.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              {downloadSite ? (
                <Button size="lg" asChild>
                  <a href="#/download">
                    Download the app
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </a>
                </Button>
              ) : (
                <Button size="lg" asChild>
                  <a href="#/board">
                    Try the Demo
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </a>
                </Button>
              )}
              <Button size="lg" variant="outline" asChild>
                <a href="#/help">Learn More</a>
              </Button>
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              {downloadSite
                ? "Early test version for Windows, Mac and Linux. What you post is not private yet."
                : "No sign-up required for demo. Your real data never leaves your device."}
            </p>
          </div>

          <div className="relative">
            <Card className="border-2 shadow-lg">
              <CardContent className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                      <Car className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-semibold">Need a ride to the clinic</p>
                      <p className="text-sm text-muted-foreground">Transport</p>
                    </div>
                  </div>
                  <Badge variant="destructive" className="shrink-0">
                    Urgent
                  </Badge>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  Hi neighbors! I need a ride to my doctor&apos;s appointment this
                  Thursday at 2pm. The clinic is about 15 minutes away. Happy to chip in
                  for gas!
                </p>
                <div className="mt-4 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" />
                    Maple Street
                  </div>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <Heart className="h-3.5 w-3.5" />
                    2 offers to help
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}
