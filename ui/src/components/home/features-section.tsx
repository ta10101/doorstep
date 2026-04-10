import { Card, CardContent } from "../../components/ui/card"
import {
  Car,
  Wrench,
  Apple,
  Baby,
  Package,
  Home,
  Monitor,
  Coffee,
} from "lucide-react"

const categories = [
  { icon: Car, label: "Transport", description: "Rides, errands, moving help" },
  { icon: Wrench, label: "Skills", description: "Repairs, tech help, tutoring" },
  { icon: Apple, label: "Food", description: "Meals, groceries, garden share" },
  { icon: Baby, label: "Childcare", description: "Babysitting, school pickups" },
  { icon: Package, label: "Stuff", description: "Tools, books, furniture loans" },
  { icon: Home, label: "Space", description: "Parking, storage, guest rooms" },
  { icon: Monitor, label: "Digital", description: "WiFi, printing, tech support" },
  { icon: Coffee, label: "Companionship", description: "Visits, walks, pet care" },
]

export function FeaturesSection() {
  return (
    <section className="py-20">
      <div className="container mx-auto px-4">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Share What Matters
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Neighbors help each other in countless ways. Here are some categories to get you started.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category) => {
            const Icon = category.icon
            return (
              <Card key={category.label} className="group hover:border-primary/50 transition-colors">
                <CardContent className="p-5">
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent group-hover:bg-primary/10 transition-colors">
                      <Icon className="h-5 w-5 text-accent-foreground group-hover:text-primary transition-colors" />
                    </div>
                    <div>
                      <h3 className="font-semibold">{category.label}</h3>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {category.description}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>

        <div className="mt-16 grid gap-8 md:grid-cols-3">
          <div className="text-center">
            <div className="text-4xl font-bold text-primary">100%</div>
            <p className="mt-2 text-muted-foreground">Privacy-first. Your data stays on your device.</p>
          </div>
          <div className="text-center">
            <div className="text-4xl font-bold text-primary">0</div>
            <p className="mt-2 text-muted-foreground">Corporations involved. Community-owned code.</p>
          </div>
          <div className="text-center">
            <div className="text-4xl font-bold text-primary">Free</div>
            <p className="mt-2 text-muted-foreground">Always. No premium tiers or hidden fees.</p>
          </div>
        </div>
      </div>
    </section>
  )
}


