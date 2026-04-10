import { Users, FileText, Search, CheckCircle } from "lucide-react"

const steps = [
  {
    icon: Users,
    title: "Connect",
    description: "Join your local neighborhood board. You only need a nickname to get started.",
  },
  {
    icon: FileText,
    title: "Post",
    description: "Share what you need or what you can offer. Pick a category that fits.",
  },
  {
    icon: Search,
    title: "Browse",
    description: "See what neighbors nearby need help with or are offering to share.",
  },
  {
    icon: CheckCircle,
    title: "Finish",
    description: "Use the post’s message thread to coordinate help, then leave a thank-you note when done.",
  },
]

export function HowItWorksSection() {
  return (
    <section className="py-20 bg-muted/30">
      <div className="container mx-auto px-4">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            How Doorstep Works
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Four simple steps to connect with your neighbors
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => {
            const Icon = step.icon
            return (
              <div key={step.title} className="relative">
                {/* Connector line */}
                {index < steps.length - 1 && (
                  <div className="hidden lg:block absolute top-8 left-1/2 w-full h-0.5 bg-border" />
                )}
                
                <div className="relative flex flex-col items-center text-center">
                  <div className="relative z-10 mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Icon className="h-7 w-7" />
                  </div>
                  <span className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                    {index + 1}
                  </span>
                  <h3 className="text-xl font-semibold">{step.title}</h3>
                  <p className="mt-2 text-muted-foreground leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}


