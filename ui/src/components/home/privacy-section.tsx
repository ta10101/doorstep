import { Card, CardContent } from "../../components/ui/card"
import { Shield, Database, Eye, Lock } from "lucide-react"

const privacyFeatures = [
  {
    icon: Database,
    title: "Your Data, Your Device",
    description: "Doorstep avoids the normal central-platform model. Your board activity is shared peer-to-peer instead of being collected into one company database.",
  },
  {
    icon: Shield,
    title: "Powered by Holochain",
    description: "Built on peer-to-peer technology so Doorstep does not depend on a single company owning the community network.",
  },
  {
    icon: Eye,
    title: "Neighborhood Only",
    description: "Posts and message threads stay tied to your neighborhood board instead of being broadcast on a public social feed.",
  },
  {
    icon: Lock,
    title: "Simple Post Messaging",
    description: "Each post has a lightweight message thread so neighbors can coordinate help in context without needing a separate inbox.",
  },
]

export function PrivacySection() {
  return (
    <section className="py-20 bg-muted/30">
      <div className="container mx-auto px-4">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-16 items-center">
          <div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Privacy That Actually Means Something
            </h2>
            <p className="mt-4 text-lg text-muted-foreground leading-relaxed">
              Unlike social media platforms that harvest your data, Doorstep is built different. 
              Your community conversations belong to your community, not to advertisers or corporations.
            </p>
            <p className="mt-4 text-muted-foreground leading-relaxed">
              Doorstep uses Holochain as the underlying peer-to-peer technology. That helps keep the
              project community-run and avoids the usual central-platform data model.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {privacyFeatures.map((feature) => {
              const Icon = feature.icon
              return (
                <Card key={feature.title}>
                  <CardContent className="p-5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 mb-3">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <h3 className="font-semibold">{feature.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                      {feature.description}
                    </p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}


