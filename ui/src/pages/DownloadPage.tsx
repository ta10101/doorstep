import { Download } from "lucide-react";
import { Footer } from "../components/footer";
import { Navigation } from "../components/navigation";
import { Button } from "../components/ui/button";
import { APP_VERSION, downloads, INSTALL_GUIDE_URL, RELEASE_URL } from "../lib/downloads";

export default function DownloadPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navigation />
      <main className="flex-1">
        <div className="container mx-auto max-w-3xl px-4 py-16">
          <h1 className="text-4xl font-bold tracking-tight">Download Doorstep</h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Boards run in the Doorstep app on your own computer, not on this website. Version{" "}
            {APP_VERSION} is an early test version for Mac and Linux. There is no Windows version yet.
          </p>

          <ul className="mt-8 divide-y rounded-lg border">
            {downloads.map((item) => (
              <li
                key={item.url}
                className="flex items-center justify-between gap-4 p-4"
              >
                <div>
                  <p className="font-semibold">{item.system}</p>
                  <p className="text-sm text-muted-foreground">{item.detail}</p>
                </div>
                <Button asChild>
                  <a href={item.url} aria-label={`Download for ${item.system}`}>
                    <Download className="mr-2 h-4 w-4" />
                    Download
                  </a>
                </Button>
              </li>
            ))}
          </ul>

          <h2 className="mt-12 text-2xl font-bold">Before you start</h2>
          <ul className="mt-4 list-disc space-y-3 pl-5 leading-relaxed text-muted-foreground">
            <li>
              <strong className="text-foreground">What you post is not private.</strong> Anyone who
              has the app can read posts, messages and nicknames, and copies stay on other
              people&apos;s computers. Do not share addresses, phone numbers or anything sensitive.
            </li>
            <li>
              <strong className="text-foreground">Your posts may not last.</strong> A later version
              may start with a new, empty board.
            </li>
            <li>
              <strong className="text-foreground">Your Mac refuses to open it the first time.</strong>{" "}
              The app has no Apple certificate. The install guide shows how to allow it.
            </li>
          </ul>

          <div className="mt-8 flex flex-wrap gap-4">
            <Button variant="outline" asChild>
              <a href={INSTALL_GUIDE_URL}>Install guide</a>
            </Button>
            <Button variant="outline" asChild>
              <a href={RELEASE_URL}>Release notes and checksums</a>
            </Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
