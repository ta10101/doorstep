import { ArrowRight, BookOpen, Download, Users } from "lucide-react";
import { Button } from "../ui/button";
import { INSTALL_GUIDE_URL } from "../../lib/downloads";
import { isDownloadSite } from "../../holochain/HolochainContext";

export function CtaSection() {
  const downloadSite = isDownloadSite();

  return (
    <section className="py-20">
      <div className="container mx-auto px-4">
        <div className="relative overflow-hidden rounded-2xl bg-primary p-8 md:p-12 lg:p-16">
          <div className="absolute inset-0 -z-10 opacity-10">
            <div className="absolute right-0 top-0 h-64 w-64 rounded-full bg-white blur-3xl" />
            <div className="absolute bottom-0 left-0 h-48 w-48 rounded-full bg-white blur-3xl" />
          </div>

          <div className="relative z-10 mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-primary-foreground sm:text-4xl">
              Ready to Connect With Your Neighbors?
            </h2>
            <p className="mt-4 text-lg text-primary-foreground/80">
              {downloadSite
                ? "Download the early test version for Windows, Mac or Linux and try it with a neighbor."
                : "Start building real community connections today. Try the demo or download the app to get started."}
            </p>

            <div className="mt-8 flex flex-wrap justify-center gap-4">
              {downloadSite ? (
                <Button size="lg" variant="secondary" asChild>
                  <a href="#/download">
                    <Download className="mr-2 h-4 w-4" />
                    Download the app
                  </a>
                </Button>
              ) : (
                <Button size="lg" variant="secondary" asChild>
                  <a href="#/board">
                    <Users className="mr-2 h-4 w-4" />
                    Try the Demo
                  </a>
                </Button>
              )}
              <Button
                size="lg"
                variant="outline"
                className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
                asChild
              >
                <a href={INSTALL_GUIDE_URL}>
                  <BookOpen className="mr-2 h-4 w-4" />
                  Install Guide
                </a>
              </Button>
            </div>

            <p className="mt-6 text-sm text-primary-foreground/60">
              Open source and community-owned. Always free, forever.
            </p>
          </div>
        </div>

        <div className="mt-16 text-center">
          <p className="text-muted-foreground">Want to start a board in your neighborhood?</p>
          <a
            href="#/organizers"
            className="mt-2 inline-flex items-center font-medium text-primary hover:underline"
          >
            Learn how to be an organizer
            <ArrowRight className="ml-1 h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
