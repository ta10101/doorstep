import { encodeHashToBase64 } from "@holochain/client";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle, Plus, Settings2, Users } from "lucide-react";
import { toast } from "sonner";
import { Footer } from "../components/footer";
import { Navigation } from "../components/navigation";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Switch } from "../components/ui/switch";
import { Textarea } from "../components/ui/textarea";
import { useHolochain } from "../holochain/HolochainContext";
import { useNeighborhoods } from "../holochain/useNeighborhoods";

const checklist = [
  "Create a neighborhood with a clear local area name.",
  "Invite a few neighbors first with the join code.",
  "Keep the first categories practical and local.",
  "Seed one need and one offer so the board feels alive.",
  "Use thank-you notes and stars to reinforce real help.",
];

export default function OrganizersPage() {
  const { isConnected } = useHolochain();
  const [selectedNeighborhoodKey, setSelectedNeighborhoodKey] = useState("");
  const [selectedNeighborhoodRoot, setSelectedNeighborhoodRoot] =
    useState<Uint8Array | null>(null);
  const {
    neighborhoods,
    categories,
    loading,
    error,
    createNeighborhood,
    createCategoryPreset,
    updateCategoryPreset,
  } = useNeighborhoods(selectedNeighborhoodRoot);

  const [neighborhoodForm, setNeighborhoodForm] = useState({
    name: "",
    description: "",
    area: "",
    join_code: "",
  });
  const [categoryForm, setCategoryForm] = useState({
    label: "",
    key: "",
    sort_order: "100",
    hidden: false,
  });

  const selectedNeighborhood = useMemo(
    () =>
      neighborhoods.find(
        (item) => encodeHashToBase64(item.root_action_hash) === selectedNeighborhoodKey,
      ) ?? null,
    [neighborhoods, selectedNeighborhoodKey],
  );
  const visibleCategories = categories;

  useEffect(() => {
    setSelectedNeighborhoodRoot(selectedNeighborhood?.root_action_hash ?? null);
  }, [selectedNeighborhood]);

  const submitNeighborhood = async () => {
    try {
      const created = await createNeighborhood(neighborhoodForm);
      setSelectedNeighborhoodKey(encodeHashToBase64(created));
      setNeighborhoodForm({ name: "", description: "", area: "", join_code: "" });
      toast.success("Neighborhood created.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const submitCategory = async () => {
    if (!selectedNeighborhood) return;
    try {
      await createCategoryPreset({
        neighborhood_root_hash: selectedNeighborhood.root_action_hash,
        label: categoryForm.label,
        key: categoryForm.key,
        sort_order: Number(categoryForm.sort_order || "0"),
        hidden: categoryForm.hidden,
      });
      setCategoryForm({ label: "", key: "", sort_order: "100", hidden: false });
      toast.success("Category added.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const toggleCategoryHidden = async (
    categoryRootHash: Uint8Array,
    label: string,
    sortOrder: number,
    hidden: boolean,
  ) => {
    try {
      await updateCategoryPreset({
        category_root_hash: categoryRootHash,
        label,
        sort_order: sortOrder,
        hidden,
      });
      toast.success(hidden ? "Category hidden." : "Category shown.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navigation />
      <main className="flex-1">
        <section className="bg-muted/30 py-16">
          <div className="container mx-auto px-4 text-center">
            <Badge className="mb-4">Community Building</Badge>
            <h1 className="text-4xl font-bold tracking-tight">For Neighborhood Organizers</h1>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
              Create a neighborhood, customize categories, and give local help a shape
              people can trust.
            </p>
          </div>
        </section>

        <section className="py-16">
          <div className="container mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-[1.05fr_0.95fr]">
            <Card className="border-2">
              <CardContent className="space-y-6 p-6">
                <div>
                  <h2 className="text-2xl font-bold">Start a neighborhood</h2>
                  <p className="mt-2 text-muted-foreground">
                    Every neighborhood gets its own join code, organizer membership, and
                    seeded category list.
                  </p>
                </div>
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label>Name</Label>
                    <Input
                      value={neighborhoodForm.name}
                      onChange={(e) =>
                        setNeighborhoodForm((current) => ({
                          ...current,
                          name: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Area</Label>
                    <Input
                      value={neighborhoodForm.area}
                      onChange={(e) =>
                        setNeighborhoodForm((current) => ({
                          ...current,
                          area: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Description</Label>
                    <Textarea
                      value={neighborhoodForm.description}
                      onChange={(e) =>
                        setNeighborhoodForm((current) => ({
                          ...current,
                          description: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Join code</Label>
                    <Input
                      placeholder="Optional custom code"
                      value={neighborhoodForm.join_code}
                      onChange={(e) =>
                        setNeighborhoodForm((current) => ({
                          ...current,
                          join_code: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <Button
                    className="w-full"
                    disabled={
                      !isConnected ||
                      !neighborhoodForm.name.trim() ||
                      !neighborhoodForm.area.trim()
                    }
                    onClick={() => void submitNeighborhood()}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Create neighborhood
                  </Button>
                </div>
                <ul className="space-y-3">
                  {checklist.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <CheckCircle className="mt-0.5 h-5 w-5 text-primary" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-6 p-6">
                <div>
                  <h2 className="text-2xl font-bold">Manage categories</h2>
                  <p className="mt-2 text-muted-foreground">
                    Start with the ten seeded defaults, then add or hide categories to fit
                    your local board.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Neighborhood</Label>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedNeighborhoodKey}
                    onChange={(e) => setSelectedNeighborhoodKey(e.target.value)}
                  >
                    <option value="">Choose a neighborhood</option>
                    {neighborhoods.map((item) => (
                      <option
                        key={encodeHashToBase64(item.root_action_hash)}
                        value={encodeHashToBase64(item.root_action_hash)}
                      >
                        {item.neighborhood.name}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedNeighborhood && (
                  <>
                    <div className="rounded-xl border bg-muted/20 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{selectedNeighborhood.neighborhood.area}</Badge>
                        <Badge variant="outline">
                          <Users className="mr-1 h-3 w-3" />
                          {selectedNeighborhood.member_count} members
                        </Badge>
                      </div>
                      <div className="mt-3 text-sm text-muted-foreground">
                        Join code:
                        <span className="ml-2 font-mono">
                          {selectedNeighborhood.neighborhood.join_code}
                        </span>
                      </div>
                    </div>

                    <div className="grid gap-3 rounded-xl border bg-background p-4">
                      <div className="space-y-2">
                        <Label>New category label</Label>
                        <Input
                          value={categoryForm.label}
                          onChange={(e) =>
                            setCategoryForm((current) => ({
                              ...current,
                              label: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Key</Label>
                          <Input
                            placeholder="optional-key"
                            value={categoryForm.key}
                            onChange={(e) =>
                              setCategoryForm((current) => ({
                                ...current,
                                key: e.target.value,
                              }))
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Sort order</Label>
                          <Input
                            value={categoryForm.sort_order}
                            onChange={(e) =>
                              setCategoryForm((current) => ({
                                ...current,
                                sort_order: e.target.value,
                              }))
                            }
                          />
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={categoryForm.hidden}
                          onChange={(e) =>
                            setCategoryForm((current) => ({
                              ...current,
                              hidden: e.target.checked,
                            }))
                          }
                        />
                        Start hidden
                      </label>
                      <Button
                        disabled={!categoryForm.label.trim()}
                        onClick={() => void submitCategory()}
                      >
                        <Settings2 className="mr-2 h-4 w-4" />
                        Add category
                      </Button>
                    </div>

                    <div className="space-y-3">
                      {visibleCategories.map((item) => (
                        <div
                          key={encodeHashToBase64(item.root_action_hash)}
                          className="flex items-center justify-between rounded-xl border bg-muted/20 p-4"
                        >
                          <div>
                            <div className="font-medium">{item.category.label}</div>
                            <div className="text-sm text-muted-foreground">
                              key: {item.category.key} · order: {item.category.sort_order}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm text-muted-foreground">
                              {item.category.hidden ? "Hidden" : "Visible"}
                            </span>
                            <Switch
                              checked={!item.category.hidden}
                              onCheckedChange={(checked) =>
                                void toggleCategoryHidden(
                                  item.root_action_hash,
                                  item.category.label,
                                  item.category.sort_order,
                                  !checked,
                                )
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {error && <p className="text-sm text-destructive">{error}</p>}
                {loading && <p className="text-sm text-muted-foreground">Loading organizer tools…</p>}
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="py-16">
          <div className="container mx-auto px-4">
            <Card className="mx-auto max-w-2xl bg-primary text-primary-foreground">
              <CardContent className="p-8 text-center">
                <h2 className="text-2xl font-bold">Ready to launch your area?</h2>
                <p className="mt-3 text-primary-foreground/80">
                  Create a neighborhood, share the join code, and send people straight to
                  the board so they can ask or help in one place.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Button variant="secondary" asChild>
                    <a href="#/board">
                      Open the board
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </a>
                  </Button>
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
