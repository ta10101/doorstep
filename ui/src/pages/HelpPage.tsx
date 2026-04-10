import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../components/ui/accordion";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Footer } from "../components/footer";
import { Navigation } from "../components/navigation";
import {
  Download,
  ExternalLink,
  FileText,
  Network,
  Search,
  Shield,
  Users,
} from "lucide-react";

const steps = [
  {
    icon: Download,
    title: "1. Connect",
    description:
      "Open the board, choose a nickname, and connect to your neighborhood board or the demo.",
  },
  {
    icon: FileText,
    title: "2. Post",
    description:
      "Share what you need or what you can offer. Keep it short and practical so neighbors can respond quickly.",
  },
  {
    icon: Search,
    title: "3. Respond",
    description:
      "Browse nearby posts, open the message thread on a post, and reply when you can help or need more details.",
  },
  {
    icon: Users,
    title: "4. Finish",
    description:
      "Keep coordination in the post thread, mark help as done, and leave a thank-you note when the real-world help happened.",
  },
];

const faqs = [
  {
    question: "Do I need an account?",
    answer:
      "For the demo, no. For a real neighborhood board, your organizer or desktop app provides the connection details.",
  },
  {
    question: "Where is my data stored?",
    answer:
      "Doorstep is built around device-first and peer-to-peer sharing. Posts and post threads go to your neighborhood group instead of a central social feed.",
  },
  {
    question: "Does Doorstep have messaging?",
    answer:
      "Yes. Each post has a simple message thread so the poster and the neighbor helping can coordinate in context. It is lightweight on purpose, so the conversation stays attached to the need or offer.",
  },
  {
    question: "Can I post both needs and offers?",
    answer:
      "Yes. One board supports both asking for help and offering help. That is the core model of the app.",
  },
  {
    question: "What if the board looks empty?",
    answer:
      "On a quiet demo or pilot board, post the first need or offer yourself. Refresh after a few seconds if you are waiting on new activity.",
  },
];

export default function HelpPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navigation />
      <main className="flex-1">
        <section className="bg-muted/30 py-16">
          <div className="container mx-auto px-4 text-center">
            <h1 className="text-4xl font-bold tracking-tight">Help &amp; Getting Started</h1>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
              Everything you need to know to connect with neighbors and use Doorstep well.
            </p>
          </div>
        </section>

        <section className="py-16">
          <div className="container mx-auto px-4">
            <h2 className="mb-12 text-center text-2xl font-bold">Getting Started</h2>
            <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-2 lg:grid-cols-4">
              {steps.map((step) => {
                const Icon = step.icon;
                return (
                  <Card key={step.title}>
                    <CardContent className="p-6 text-center">
                      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                        <Icon className="h-6 w-6 text-primary" />
                      </div>
                      <h3 className="font-semibold">{step.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {step.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
            <div className="mt-8 text-center">
              <Button size="lg" asChild>
                <a href="#/board">Open the Board</a>
              </Button>
            </div>
          </div>
        </section>

        <section className="bg-muted/30 py-16" id="faq">
          <div className="container mx-auto px-4">
            <h2 className="mb-12 text-center text-2xl font-bold">Frequently Asked Questions</h2>
            <div className="mx-auto max-w-3xl">
              <Accordion type="single" collapsible className="space-y-2">
                {faqs.map((faq, index) => (
                  <AccordionItem
                    key={faq.question}
                    value={`faq-${index}`}
                    className="rounded-lg border bg-card px-4"
                  >
                    <AccordionTrigger className="text-left hover:no-underline">
                      {faq.question}
                    </AccordionTrigger>
                    <AccordionContent className="leading-relaxed text-muted-foreground">
                      {faq.answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          </div>
        </section>

        <section className="py-16">
          <div className="container mx-auto grid max-w-4xl gap-4 px-4 md:grid-cols-3">
            <Card>
              <CardContent className="p-6">
                <Shield className="mb-3 h-8 w-8 text-primary" />
                <h3 className="font-semibold">Privacy Guide</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Learn how device-first and peer-to-peer sharing differs from a central social feed.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-6">
                <Users className="mb-3 h-8 w-8 text-primary" />
                <h3 className="font-semibold">For Organizers</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Want to start a real neighborhood board? The organizer page walks through the basics.
                </p>
                <a
                  href="#/organizers"
                  className="mt-3 inline-flex items-center text-sm text-primary hover:underline"
                >
                  Organizer guide
                  <ExternalLink className="ml-1 h-3 w-3" />
                </a>
              </CardContent>
            </Card>
              <Card>
                <CardContent className="p-6">
                  <Download className="mb-3 h-8 w-8 text-primary" />
                  <h3 className="font-semibold">Desktop App</h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    The desktop path is still the preferred way to join a real group with keys on your device.
                  </p>
                  <a
                    href="#/organizers"
                    className="mt-3 inline-flex items-center text-sm text-primary hover:underline"
                  >
                    Installation guide
                    <ExternalLink className="ml-1 h-3 w-3" />
                  </a>
                </CardContent>
              </Card>
          </div>
        </section>

        <section className="py-16">
          <div className="container mx-auto max-w-4xl px-4">
            <Card className="overflow-hidden border-2">
              <CardContent className="p-8">
                <div>
                  <h2 className="text-2xl font-bold">Support &amp; Setup</h2>
                  <p className="mt-3 text-muted-foreground leading-relaxed">
                    Need help connecting, testing a pilot, or figuring out the launcher path?
                    Start with the organizer and installation guide, then adapt the host-specific
                    details for your own deployment.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Button asChild>
                      <a href="#/organizers">
                        Open Organizer Guide
                        <ExternalLink className="ml-2 h-4 w-4" />
                      </a>
                    </Button>
                    <Button variant="outline" asChild>
                      <a href="#/board">Open the board</a>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="bg-muted/30 py-16">
          <div className="container mx-auto max-w-3xl px-4">
            <Card>
              <CardContent className="p-8">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                    <Network className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold">Powered by Holochain</h2>
                    <p className="mt-3 text-muted-foreground leading-relaxed">
                      Doorstep is its own project. Holochain is the peer-to-peer technology underneath it,
                      which helps us avoid a single company owning the neighborhood board or everyone’s data.
                    </p>
                    <p className="mt-3 text-muted-foreground leading-relaxed">
                      In practice, that means the app is built around local groups, direct sharing, and
                      community-run infrastructure rather than a central social platform.
                    </p>
                    <a
                      href="https://www.holochain.org/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center text-sm font-medium text-primary hover:underline"
                    >
                      Read more about the technology
                      <ExternalLink className="ml-1 h-3 w-3" />
                    </a>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
