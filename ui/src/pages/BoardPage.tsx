import { decodeHashFromBase64, encodeHashToBase64 } from "@holochain/client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../components/ui/accordion";
import {
  AlertTriangle,
  Apple,
  ArrowUpDown,
  Baby,
  CalendarDays,
  CarFront,
  CheckCircle2,
  Clock,
  Coffee,
  GraduationCap,
  HandHeart,
  Heart,
  House,
  MapPin,
  MessageCircle,
  Monitor,
  Package,
  PawPrint,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Star,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Footer } from "../components/footer";
import { Navigation } from "../components/navigation";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardTitle } from "../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Textarea } from "../components/ui/textarea";
import { useHolochain } from "../holochain/HolochainContext";
import { useAttestations } from "../holochain/useAttestations";
import { useAutoRefresh } from "../holochain/useAutoRefresh";
import { useNeighborhoods } from "../holochain/useNeighborhoods";
import { usePosts } from "../holochain/usePosts";
import { useNicknames } from "../holochain/useNicknames";
import { useResponses } from "../holochain/useResponses";
import {
  type AcceptanceSummary,
  type CreateAttestationInput,
  type CreatePostInput,
  type NeighborhoodSummary,
  type OfferSummary,
  type ThreadReplySummary,
  KIND_NEED,
  KIND_OFFER,
  STATUS_COMMITTED,
  STATUS_CANCELLED,
  STATUS_FULFILLED,
  STATUS_IN_PROGRESS,
  STATUS_OPEN,
  URGENCY_FLEXIBLE,
  URGENCY_THIS_WEEK,
  URGENCY_URGENT,
} from "../holochain/types";

const SELECTED_NEIGHBORHOOD_KEY = "covenant_selected_neighborhood";
const EDGE_AUTH_SESSION_KEY = "doorstep_edge_session";
const ALL_NEIGHBORHOODS_VALUE = "__all__";
const NEEDS_MORE_HELPERS_THRESHOLD = 2;

type BoardView = "overview" | "needs" | "offers" | "finished" | "calendar";
type SortMode = "newest" | "oldest" | "mostActive" | "endingSoon" | "closest";
type UrgencyFilter = "all" | "urgent" | "thisWeek" | "flexible";
type TypeFilter = "all" | "needs" | "offers";
type StatusFilter = "all" | "open" | "inProgress" | "fulfilled" | "moreHelpers";

interface PostTemplate {
  key: string;
  label: string;
  description: string;
  apply: Partial<CreatePostInput>;
}

const STARTER_TEMPLATES: PostTemplate[] = [
  {
    key: "need-once",
    label: "One-time request",
    description: "A simple ask for a one-off need this week.",
    apply: {
      kind: KIND_NEED,
      urgency_level: URGENCY_THIS_WEEK,
      title: "I need help with…",
      body: "Hi neighbors, I could use a hand with…",
    },
  },
  {
    key: "offer-once",
    label: "One-time offer",
    description: "A straightforward offer of time, skills, or a ride.",
    apply: {
      kind: KIND_OFFER,
      urgency_level: URGENCY_THIS_WEEK,
      title: "I can offer…",
      body: "Hi neighbors, I can help with…",
    },
  },
  {
    key: "need-recurring",
    label: "Recurring help",
    description: "A repeating need like weekly rides, pet care, or tutoring.",
    apply: {
      kind: KIND_NEED,
      recurring: true,
      urgency_level: URGENCY_FLEXIBLE,
      title: "Recurring help needed",
      body: "I’m looking for recurring help with…",
      recurring_details: "Weekly / every other week / ongoing",
    },
  },
  {
    key: "offer-recurring",
    label: "Recurring offer",
    description: "A standing offer like tool lending, tutoring, or shared meals.",
    apply: {
      kind: KIND_OFFER,
      recurring: true,
      urgency_level: URGENCY_FLEXIBLE,
      title: "I can help regularly with…",
      body: "I can offer this on a recurring basis…",
      recurring_details: "Available weekly / monthly / on request",
    },
  },
];

function rootKey(post: OfferSummary): string {
  return encodeHashToBase64(post.root_action_hash);
}

function statusLabel(status: number): string {
  switch (status) {
    case STATUS_OPEN:
      return "Open";
    case STATUS_COMMITTED:
      return "Accepted";
    case STATUS_IN_PROGRESS:
      return "In progress";
    case STATUS_FULFILLED:
      return "Finished / helped";
    case STATUS_CANCELLED:
      return "Cancelled";
    default:
      return "Unknown";
  }
}

function timeAgo(ts: number): string {
  const ms = ts * 1000;
  const diffHours = Math.max(0, Math.floor((Date.now() - ms) / 3_600_000));
  if (diffHours < 1) return "just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function averageStarsLabel(post: OfferSummary): string {
  if (typeof post.average_stars !== "number") return "No ratings yet";
  return `${post.average_stars.toFixed(1)} / 5`;
}

function categoryPresentation(categoryKey: string, kind: number): {
  icon: LucideIcon;
  label: string;
  accent: string;
} {
  const key = categoryKey.trim().toLowerCase();
  if (key.includes("transport")) return { icon: CarFront, label: "Transport", accent: "bg-sky-50 text-sky-700" };
  if (key.includes("food")) return { icon: Apple, label: "Food", accent: "bg-orange-50 text-orange-700" };
  if (key.includes("child")) return { icon: Baby, label: "Childcare", accent: "bg-pink-50 text-pink-700" };
  if (key.includes("elder")) return { icon: HandHeart, label: "Elder support", accent: "bg-amber-50 text-amber-700" };
  if (key.includes("health")) return { icon: Heart, label: "Health", accent: "bg-rose-50 text-rose-700" };
  if (key.includes("pet")) return { icon: PawPrint, label: "Pet care", accent: "bg-violet-50 text-violet-700" };
  if (key.includes("repair")) return { icon: Wrench, label: "Home repairs", accent: "bg-stone-100 text-stone-700" };
  if (key.includes("tech") || key.includes("digital")) return { icon: Monitor, label: "Tech help", accent: "bg-cyan-50 text-cyan-700" };
  if (key.includes("learn")) return { icon: GraduationCap, label: "Learning", accent: "bg-indigo-50 text-indigo-700" };
  if (key.includes("errand")) return { icon: Package, label: "Community errands", accent: "bg-lime-50 text-lime-700" };
  if (key.includes("space") || key.includes("home")) return { icon: House, label: "Home", accent: "bg-emerald-50 text-emerald-700" };
  if (key.includes("compan")) return { icon: Coffee, label: "Companionship", accent: "bg-fuchsia-50 text-fuchsia-700" };
  return {
    icon: kind === KIND_NEED ? HandHeart : Package,
    label: kind === KIND_NEED ? "Need" : "Offer",
    accent: kind === KIND_NEED ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700",
  };
}

function responseLabel(post: OfferSummary): string {
  const count = post.help_interest_count ?? 0;
  if (post.offer.kind === KIND_NEED) {
    return `${count} ${count === 1 ? "heart" : "hearts"} to help`;
  }
  return `${count} ${count === 1 ? "neighbor" : "neighbors"} interested`;
}

function locationDisplay(post: OfferSummary): string {
  return (
    post.offer.location_label?.trim() ||
    post.offer.region_code?.trim() ||
    "Location not shared"
  );
}

function mapHref(post: OfferSummary): string | null {
  const lat = post.offer.location_lat;
  const lng = post.offer.location_lng;
  if (typeof lat === "number" && typeof lng === "number") {
    return `https://www.google.com/maps?q=${lat},${lng}`;
  }
  const label = post.offer.location_label?.trim();
  if (label) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label)}`;
  }
  return null;
}

function urgencyLabel(level?: number, crisisMode?: boolean): string {
  if (crisisMode || level === URGENCY_URGENT) return "Urgent";
  if (level === URGENCY_THIS_WEEK) return "This week";
  return "Flexible";
}

function statusTone(post: OfferSummary): "default" | "secondary" | "outline" | "destructive" {
  if (post.offer.status === STATUS_FULFILLED) return "secondary";
  if (post.offer.status === STATUS_IN_PROGRESS || post.offer.status === STATUS_COMMITTED) {
    return "default";
  }
  if ((post.help_interest_count ?? 0) >= NEEDS_MORE_HELPERS_THRESHOLD && post.offer.kind === KIND_NEED) {
    return "outline";
  }
  return post.offer.crisis_mode || post.offer.urgency_level === URGENCY_URGENT
    ? "destructive"
    : "outline";
}

function coordinationStatusLabel(post: OfferSummary): string {
  if (post.offer.status === STATUS_FULFILLED) return "Fulfilled";
  if (post.offer.status === STATUS_IN_PROGRESS) return "In progress";
  if (post.offer.status === STATUS_COMMITTED) return "Accepted";
  if ((post.help_interest_count ?? 0) >= NEEDS_MORE_HELPERS_THRESHOLD && post.offer.kind === KIND_NEED) {
    return "Needs more helpers";
  }
  return "Open";
}

function formatScheduled(ts?: number | null): string | null {
  if (!ts) return null;
  const date = new Date(ts * 1000);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function toDateTimeInputValue(ts?: number | null): string {
  if (!ts) return "";
  const date = new Date(ts * 1000);
  if (Number.isNaN(date.getTime())) return "";
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function fromDateTimeInputValue(value: string): number | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.floor(date.getTime() / 1000);
}

function haversineDistanceKm(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function defaultCreateForm(): CreatePostInput {
  return {
    kind: KIND_NEED,
    crisis_mode: false,
    urgency_level: URGENCY_FLEXIBLE,
    region_code: "",
    location_label: "",
    location_lat: null,
    location_lng: null,
    title: "",
    body: "",
    contact_hint: "",
    tags: "",
    category_key: "",
    neighborhood_root_hash: null,
    recurring: false,
    recurring_details: "",
    scheduled_for_ts: null,
    expires_ts: Math.floor(Date.now() / 1000) + 86_400 * 7,
  };
}

function defaultAttestationForm(): CreateAttestationInput {
  return {
    offer_root_hash: new Uint8Array(),
    kind: 1,
    note: "",
    stars: 5,
    helpful: true,
    showed_up: true,
  };
}

export default function BoardPage() {
  const {
    appWsUrl,
    callZome,
    connectDemo,
    connectAsMe,
    connectError,
    isDesktopApp,
    disconnect,
    hasDualDemoCredentials,
    agentPubKeyB64,
    isConnected,
    isConnecting,
    isOwnPost,
    isPublicDemoOnly,
    nickname,
    persona,
    setDemoPersona,
    setNickname,
  } = useHolochain();

  const [selectedNeighborhoodKey, setSelectedNeighborhoodKey] = useState<string>(() => {
    if (typeof window === "undefined") return ALL_NEIGHBORHOODS_VALUE;
    return sessionStorage.getItem(SELECTED_NEIGHBORHOOD_KEY) ?? ALL_NEIGHBORHOODS_VALUE;
  });
  const edgeAuthBaseUrl = import.meta.env.VITE_EDGE_AUTH_URL?.trim() || "";
  const [edgeAuthEmail, setEdgeAuthEmail] = useState("");
  const [edgeAuthMessage, setEdgeAuthMessage] = useState("");
  const [edgeAuthBusy, setEdgeAuthBusy] = useState(false);
  const [hasEdgeSession, setHasEdgeSession] = useState(false);
  const selectedNeighborhoodRoot = useMemo(() => {
    if (
      !selectedNeighborhoodKey ||
      selectedNeighborhoodKey === ALL_NEIGHBORHOODS_VALUE
    ) {
      return null;
    }
    try {
      return decodeHashFromBase64(selectedNeighborhoodKey);
    } catch {
      return null;
    }
  }, [selectedNeighborhoodKey]);

  const {
    neighborhoods,
    categories,
    loading: neighborhoodsLoading,
    error: neighborhoodsError,
    createNeighborhood,
    joinNeighborhood,
  } = useNeighborhoods(selectedNeighborhoodRoot);
  const {
    posts,
    loading,
    error,
    createPost,
    refresh,
    toggleHelpInterest,
  } = usePosts(selectedNeighborhoodRoot);
  const { createResponse, getResponsesForPost } = useResponses();
  const { createAttestation, listAttestations } = useAttestations();

  const [view, setView] = useState<BoardView>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedTemplate, setSelectedTemplate] = useState<string>("custom");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCreateNeighborhoodOpen, setIsCreateNeighborhoodOpen] = useState(false);
  const [isJoinNeighborhoodOpen, setIsJoinNeighborhoodOpen] = useState(false);
  const [responseOpen, setResponseOpen] = useState(false);
  const [attestationOpen, setAttestationOpen] = useState(false);
  const [responseBody, setResponseBody] = useState("");
  const [responseError, setResponseError] = useState<string | null>(null);
  const [responseSubmitting, setResponseSubmitting] = useState(false);
  const [selectedPost, setSelectedPost] = useState<OfferSummary | null>(null);
  const [responseThread, setResponseThread] = useState<ThreadReplySummary[]>([]);
  const [responseAcceptance, setResponseAcceptance] =
    useState<AcceptanceSummary | null>(null);
  const personName = useNicknames([
    ...posts.flatMap((post) => [post.author, post.acceptor]),
    ...responseThread.map((reply) => reply.author),
    responseAcceptance?.acceptor,
  ]);
  const isMe = (agent?: Uint8Array | null) =>
    !!agent && encodeHashToBase64(agent) === agentPubKeyB64;
  const [attestationCount, setAttestationCount] = useState<number | null>(null);
  const [createForm, setCreateForm] = useState<CreatePostInput>(defaultCreateForm);
  const [neighborhoodForm, setNeighborhoodForm] = useState({
    name: "",
    description: "",
    area: "",
    join_code: "",
  });
  const [joinCode, setJoinCode] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);
  const [attestationForm, setAttestationForm] =
    useState<CreateAttestationInput>(defaultAttestationForm);
  const [locationLoading, setLocationLoading] = useState(false);
  const [boardLocationLoading, setBoardLocationLoading] = useState(false);
  const [viewerCoords, setViewerCoords] = useState<{ lat: number; lng: number } | null>(null);

  const selectedNeighborhood = useMemo<NeighborhoodSummary | null>(() => {
    if (!selectedNeighborhoodRoot) return null;
    return (
      neighborhoods.find(
        (item) =>
          encodeHashToBase64(item.root_action_hash) ===
          encodeHashToBase64(selectedNeighborhoodRoot),
      ) ?? null
    );
  }, [neighborhoods, selectedNeighborhoodRoot]);

  const categoryLabelByKey = useMemo(
    () => new Map(categories.map((item) => [item.category.key, item.category.label])),
    [categories],
  );

  const visibleCategoryOptions = useMemo(() => {
    const seeded = categories
      .filter((item) => !item.category.hidden)
      .map((item) => ({
        key: item.category.key,
        label: item.category.label,
      }));
    const fromPosts = posts
      .map((post) => ({
        key: post.offer.category_key,
        label: categoryLabelByKey.get(post.offer.category_key) ?? post.offer.category_key,
      }))
      .filter((item) => item.key);
    const merged = new Map<string, string>();
    [...seeded, ...fromPosts].forEach((item) => {
      if (item.key) merged.set(item.key, item.label);
    });
    return [...merged.entries()].map(([key, label]) => ({ key, label }));
  }, [categories, categoryLabelByKey, posts]);

  const neighborhoodCounts = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((post) => {
      const hash = post.offer.neighborhood_root_hash;
      if (!hash) return;
      const key = encodeHashToBase64(hash);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return counts;
  }, [posts]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    sessionStorage.setItem(SELECTED_NEIGHBORHOOD_KEY, selectedNeighborhoodKey);
  }, [selectedNeighborhoodKey]);

  useEffect(() => {
    if (!edgeAuthBaseUrl || typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      const session = url.searchParams.get("doorstep_edge_session")?.trim();
      if (session) {
        localStorage.setItem(EDGE_AUTH_SESSION_KEY, session);
        url.searchParams.delete("doorstep_edge_session");
        history.replaceState(null, "", url.pathname + url.search + url.hash);
        setHasEdgeSession(true);
        setEdgeAuthMessage("Email confirmed. Continue below to load a fresh board session.");
        toast.success("Email confirmed. You can continue into the board now.");
      } else {
        setHasEdgeSession(Boolean(localStorage.getItem(EDGE_AUTH_SESSION_KEY)?.trim()));
      }
    } catch {
      /* ignore browser storage quirks */
    }
  }, [edgeAuthBaseUrl]);

  useEffect(() => {
    setCreateForm((current) => ({
      ...current,
      region_code: selectedNeighborhood?.neighborhood.area ?? current.region_code,
      neighborhood_root_hash: selectedNeighborhoodRoot,
      category_key:
        current.category_key && categoryLabelByKey.has(current.category_key)
          ? current.category_key
          : "",
    }));
  }, [categoryLabelByKey, selectedNeighborhood, selectedNeighborhoodRoot]);

  useEffect(() => {
    if (selectedTemplate === "custom") return;
    const template = STARTER_TEMPLATES.find((item) => item.key === selectedTemplate);
    if (!template) return;
    setCreateForm((current) => ({
      ...current,
      ...template.apply,
      crisis_mode:
        (template.apply.urgency_level ?? current.urgency_level) === URGENCY_URGENT,
      region_code: current.region_code || selectedNeighborhood?.neighborhood.area || "",
      neighborhood_root_hash: selectedNeighborhoodRoot,
    }));
  }, [selectedNeighborhood, selectedNeighborhoodRoot, selectedTemplate]);

  const loadResponses = useCallback(async () => {
    if (!selectedPost) return;
    const { acceptance, replies } = await getResponsesForPost(selectedPost.root_action_hash);
    setResponseAcceptance(acceptance);
    setResponseThread(replies);
  }, [getResponsesForPost, selectedPost]);

  useEffect(() => {
    if (!selectedPost || !responseOpen) return;
    void loadResponses();
  }, [loadResponses, responseOpen, selectedPost]);
  useAutoRefresh(loadResponses, isConnected && responseOpen);

  useEffect(() => {
    if (!selectedPost || !attestationOpen) return;
    void listAttestations(selectedPost.root_action_hash).then((items) =>
      setAttestationCount(items.length),
    );
  }, [attestationOpen, listAttestations, selectedPost]);

  const edgeAuthRegister = async () => {
    if (!edgeAuthBaseUrl) return;
    if (!edgeAuthEmail.trim()) {
      setEdgeAuthMessage("Enter your email first.");
      return;
    }
    if (!nickname.trim()) {
      setEdgeAuthMessage("Choose the nickname neighbors will see first.");
      return;
    }
    setEdgeAuthBusy(true);
    setEdgeAuthMessage("Sending sign-in link…");
    try {
      const response = await fetch(`${edgeAuthBaseUrl.replace(/\/+$/, "")}/api/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: edgeAuthEmail.trim(),
          nickname: nickname.trim(),
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        devLink?: string;
      };
      if (!response.ok) {
        setEdgeAuthMessage(body.error ?? `Could not send link (${response.status}).`);
        return;
      }
      setEdgeAuthMessage(
        body.devLink
          ? `Link ready: ${body.devLink}`
          : "Check your email, open the link, then come back here and continue.",
      );
      toast.success("Sign-in link sent.");
    } catch (error) {
      setEdgeAuthMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setEdgeAuthBusy(false);
    }
  };

  const edgeAuthRecover = async () => {
    if (!edgeAuthBaseUrl) return;
    if (!edgeAuthEmail.trim()) {
      setEdgeAuthMessage("Enter your email first.");
      return;
    }
    setEdgeAuthBusy(true);
    setEdgeAuthMessage("Sending recovery link…");
    try {
      const response = await fetch(
        `${edgeAuthBaseUrl.replace(/\/+$/, "")}/api/recover/request`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: edgeAuthEmail.trim() }),
        },
      );
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        devLink?: string;
      };
      if (!response.ok) {
        setEdgeAuthMessage(body.error ?? `Could not send recovery link (${response.status}).`);
        return;
      }
      setEdgeAuthMessage(
        body.devLink
          ? `Recovery link ready: ${body.devLink}`
          : "Recovery link sent. Open it, then continue here.",
      );
      toast.success("Recovery link sent.");
    } catch (error) {
      setEdgeAuthMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setEdgeAuthBusy(false);
    }
  };

  const edgeAuthBootstrapAndConnect = async () => {
    if (!edgeAuthBaseUrl) return;
    if (!nickname.trim()) {
      setEdgeAuthMessage("Choose your nickname first.");
      return;
    }
    let session = "";
    try {
      session = localStorage.getItem(EDGE_AUTH_SESSION_KEY)?.trim() || "";
    } catch {
      /* ignore */
    }
    if (!session) {
      setEdgeAuthMessage("Open the link from your email first, then continue here.");
      return;
    }
    setEdgeAuthBusy(true);
    setEdgeAuthMessage("Loading a fresh board session…");
    try {
      const response = await fetch(
        `${edgeAuthBaseUrl.replace(/\/+$/, "")}/api/auth/bootstrap`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session}`,
          },
          body: "{}",
        },
      );
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        appWsUrl?: string | null;
        interfaceToken?: number[];
        zomeSigningCredentials?: string | null;
      };
      if (!response.ok) {
        setEdgeAuthMessage(body.error ?? `Bootstrap failed (${response.status}).`);
        return;
      }
      if (!Array.isArray(body.interfaceToken)) {
        setEdgeAuthMessage("Bootstrap did not return a usable board token.");
        return;
      }
      await connectAsMe({
        nick: nickname.trim(),
        appUrl: body.appWsUrl?.trim() || undefined,
        tokenJson: JSON.stringify(body.interfaceToken),
        zomeSigningJson: body.zomeSigningCredentials?.trim() || undefined,
      });
      setEdgeAuthMessage("Connected with a fresh server-issued session.");
    } catch (error) {
      setEdgeAuthMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setEdgeAuthBusy(false);
    }
  };

  const filteredPosts = useMemo(() => {
    const search = searchQuery.trim().toLowerCase();
    const next = posts.filter((post) => {
      if (post.offer.status === STATUS_CANCELLED) return false;
      const hay =
        `${post.offer.title} ${post.offer.body} ${post.offer.tags} ${post.offer.category_key} ${post.offer.location_label ?? ""}`.toLowerCase();
      if (search && !hay.includes(search)) return false;
      if (categoryFilter !== "all" && post.offer.category_key !== categoryFilter) return false;
      if (typeFilter === "needs" && post.offer.kind !== KIND_NEED) return false;
      if (typeFilter === "offers" && post.offer.kind !== KIND_OFFER) return false;
      if (urgencyFilter === "urgent" && urgencyLabel(post.offer.urgency_level, post.offer.crisis_mode) !== "Urgent") {
        return false;
      }
      if (urgencyFilter === "thisWeek" && urgencyLabel(post.offer.urgency_level, post.offer.crisis_mode) !== "This week") {
        return false;
      }
      if (urgencyFilter === "flexible" && urgencyLabel(post.offer.urgency_level, post.offer.crisis_mode) !== "Flexible") {
        return false;
      }
      if (statusFilter === "open" && post.offer.status !== STATUS_OPEN) return false;
      if (statusFilter === "inProgress" &&
        post.offer.status !== STATUS_COMMITTED &&
        post.offer.status !== STATUS_IN_PROGRESS) {
        return false;
      }
      if (statusFilter === "fulfilled" && post.offer.status !== STATUS_FULFILLED) return false;
      if (
        statusFilter === "moreHelpers" &&
        (post.offer.kind !== KIND_NEED ||
          (post.help_interest_count ?? 0) < NEEDS_MORE_HELPERS_THRESHOLD ||
          post.offer.status === STATUS_FULFILLED)
      ) {
        return false;
      }
      return true;
    });

    next.sort((a, b) => {
      if (sortMode === "oldest") return a.offer.created_ts - b.offer.created_ts;
      if (sortMode === "mostActive") {
        return (b.help_interest_count ?? 0) - (a.help_interest_count ?? 0);
      }
      if (sortMode === "endingSoon") {
        return a.offer.expires_ts - b.offer.expires_ts;
      }
      if (sortMode === "closest" && viewerCoords) {
        const aDistance =
          typeof a.offer.location_lat === "number" && typeof a.offer.location_lng === "number"
            ? haversineDistanceKm(
                viewerCoords.lat,
                viewerCoords.lng,
                a.offer.location_lat,
                a.offer.location_lng,
              )
            : Number.POSITIVE_INFINITY;
        const bDistance =
          typeof b.offer.location_lat === "number" && typeof b.offer.location_lng === "number"
            ? haversineDistanceKm(
                viewerCoords.lat,
                viewerCoords.lng,
                b.offer.location_lat,
                b.offer.location_lng,
              )
            : Number.POSITIVE_INFINITY;
        return aDistance - bDistance;
      }
      return b.offer.created_ts - a.offer.created_ts;
    });

    return next;
  }, [
    categoryFilter,
    posts,
    searchQuery,
    sortMode,
    statusFilter,
    typeFilter,
    urgencyFilter,
    viewerCoords,
  ]);

  const needPosts = useMemo(
    () =>
      filteredPosts.filter(
        (post) => post.offer.kind === KIND_NEED && post.offer.status !== STATUS_FULFILLED,
      ),
    [filteredPosts],
  );

  const offerPosts = useMemo(
    () =>
      filteredPosts.filter(
        (post) => post.offer.kind === KIND_OFFER && post.offer.status !== STATUS_FULFILLED,
      ),
    [filteredPosts],
  );

  const finishedPosts = useMemo(
    () => filteredPosts.filter((post) => post.offer.status === STATUS_FULFILLED),
    [filteredPosts],
  );

  const urgentPosts = useMemo(
    () =>
      filteredPosts.filter(
        (post) =>
          urgencyLabel(post.offer.urgency_level, post.offer.crisis_mode) === "Urgent" &&
          post.offer.status !== STATUS_FULFILLED,
      ),
    [filteredPosts],
  );

  const thisWeekPosts = useMemo(
    () =>
      filteredPosts.filter(
        (post) =>
          urgencyLabel(post.offer.urgency_level, post.offer.crisis_mode) === "This week" &&
          post.offer.status !== STATUS_FULFILLED,
      ),
    [filteredPosts],
  );

  const otherNeedPosts = useMemo(
    () =>
      needPosts.filter(
        (post) =>
          !urgentPosts.includes(post) && !thisWeekPosts.includes(post) && !post.offer.recurring,
      ),
    [needPosts, thisWeekPosts, urgentPosts],
  );

  const recurringPosts = useMemo(
    () =>
      filteredPosts.filter(
        (post) => Boolean(post.offer.recurring) && post.offer.status !== STATUS_FULFILLED,
      ),
    [filteredPosts],
  );

  const calendarPosts = useMemo(
    () =>
      filteredPosts
        .filter((post) => post.offer.scheduled_for_ts && post.offer.status !== STATUS_FULFILLED)
        .sort(
          (a, b) =>
            (a.offer.scheduled_for_ts ?? Number.MAX_SAFE_INTEGER) -
            (b.offer.scheduled_for_ts ?? Number.MAX_SAFE_INTEGER),
        ),
    [filteredPosts],
  );

  /** Runs a dialog's action once at a time and shows why it failed instead of doing nothing. */
  const submitDialog = async (action: () => Promise<void>) => {
    if (dialogBusy) return;
    setDialogBusy(true);
    try {
      await action();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(
        message.includes("join code not found")
          ? "No neighborhood with that code yet. Check the code. If you just connected, wait a minute and try again."
          : message.includes("join code already exists")
            ? "That join code is already in use. Choose another one."
            : message,
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const submitCreate = async () => {
    await createPost({
      ...createForm,
      crisis_mode:
        createForm.crisis_mode || createForm.urgency_level === URGENCY_URGENT,
      neighborhood_root_hash: selectedNeighborhoodRoot,
      expires_ts: Math.floor(Date.now() / 1000) + 86_400 * 7,
    });
    setCreateForm((current) => ({
      ...defaultCreateForm(),
      region_code: current.region_code,
      neighborhood_root_hash: selectedNeighborhoodRoot,
    }));
    setSelectedTemplate("custom");
    setIsCreateOpen(false);
    toast.success("Posted to the board.");
  };

  const submitCreateNeighborhood = async () => {
    const created = await createNeighborhood(neighborhoodForm);
    setSelectedNeighborhoodKey(encodeHashToBase64(created));
    setNeighborhoodForm({ name: "", description: "", area: "", join_code: "" });
    setIsCreateNeighborhoodOpen(false);
    toast.success("Neighborhood created.");
  };

  const submitJoinNeighborhood = async () => {
    const joined = await joinNeighborhood(joinCode);
    setSelectedNeighborhoodKey(encodeHashToBase64(joined));
    setJoinCode("");
    setIsJoinNeighborhoodOpen(false);
    toast.success("Joined neighborhood.");
  };

  const useCurrentLocation = async () => {
    if (!("geolocation" in navigator)) {
      toast.error("This browser does not support location sharing.");
      return;
    }
    setLocationLoading(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 10_000,
          maximumAge: 300_000,
        });
      });
      const lat = position.coords.latitude.toFixed(4);
      const lng = position.coords.longitude.toFixed(4);
      setCreateForm((current) => ({
        ...current,
        location_label: `Near my current location (${lat}, ${lng})`,
        location_lat: Number(lat),
        location_lng: Number(lng),
        region_code:
          current.region_code || selectedNeighborhood?.neighborhood.area || "",
      }));
      toast.success("Location added to this post.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Location permission was denied or timed out.";
      toast.error(message);
    } finally {
      setLocationLoading(false);
    }
  };

  const enableClosestSort = async () => {
    if (!("geolocation" in navigator)) {
      toast.error("This browser does not support location sharing.");
      return;
    }
    setBoardLocationLoading(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 10_000,
          maximumAge: 300_000,
        });
      });
      setViewerCoords({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      });
      setSortMode("closest");
      toast.success("Sorting by the nearest shared post locations.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Location permission was denied or timed out.";
      toast.error(message);
    } finally {
      setBoardLocationLoading(false);
    }
  };

  const openRespondDialog = (post: OfferSummary) => {
    setSelectedPost(post);
    setResponseBody("");
    setResponseError(null);
    setResponseThread([]);
    setResponseAcceptance(null);
    setResponseOpen(true);
  };

  const sendHeart = async (post: OfferSummary) => {
    try {
      const summary = await toggleHelpInterest(post.root_action_hash);
      toast.success(
        summary.mine ? "Heart added to this post." : "Interest updated.",
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(message);
    }
  };

  const openAttestationDialog = (post: OfferSummary) => {
    setSelectedPost(post);
    setAttestationCount(null);
    setAttestationForm({
      ...defaultAttestationForm(),
      offer_root_hash: post.root_action_hash,
    });
    setAttestationOpen(true);
  };

  const submitResponse = async () => {
    if (!selectedPost) return;
    const message = responseBody.trim();
    if (!message) {
      setResponseError("Type a short reply first.");
      return;
    }
    setResponseSubmitting(true);
    setResponseError(null);
    try {
      await createResponse({
        offerRootHash: selectedPost.root_action_hash,
        message,
        acceptIfOpen:
          selectedPost.offer.status === STATUS_OPEN && !isOwnPost(selectedPost),
      });
      const { acceptance, replies } = await getResponsesForPost(
        selectedPost.root_action_hash,
      );
      setResponseAcceptance(acceptance);
      setResponseThread(replies);
      setResponseBody("");
      await refresh();
      toast.success("Response posted.");
    } catch (err) {
      const messageText = err instanceof Error ? err.message : String(err);
      setResponseError(messageText);
      toast.error(messageText);
    } finally {
      setResponseSubmitting(false);
    }
  };

  const runOfferAction = async (
    fnName: "mark_in_progress" | "mark_fulfilled",
    post: OfferSummary,
  ) => {
    try {
      if (fnName === "mark_fulfilled") {
        await callZome("mark_fulfilled", {
          offer_root_hash: post.root_action_hash,
          note: "Completed through the board",
        });
      } else {
        await callZome("mark_in_progress", post.root_action_hash);
      }
      await refresh();
      toast.success(
        fnName === "mark_fulfilled" ? "Marked completed." : "Marked in progress.",
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(message);
    }
  };

  const submitAttestation = async () => {
    if (!selectedPost) return;
    try {
      await createAttestation({
        ...attestationForm,
        offer_root_hash: selectedPost.root_action_hash,
      });
      await refresh();
      setAttestationOpen(false);
      toast.success("Thanks recorded.");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(message);
    }
  };

  const renderPostsList = (items: OfferSummary[]) => (
    <Accordion type="single" collapsible className="space-y-5">
      {items.map((post) => {
        const mine = isOwnPost(post);
        const helping =
          !mine && !!post.acceptor && encodeHashToBase64(post.acceptor) === agentPubKeyB64;
        const categoryLabel = categoryLabelByKey.get(post.offer.category_key);
        const category = categoryPresentation(
          categoryLabel ?? post.offer.category_key,
          post.offer.kind,
        );
        const CategoryIcon = category.icon;
        return (
          <AccordionItem
            key={rootKey(post)}
            value={rootKey(post)}
            className="overflow-hidden rounded-[2rem] border border-border/60 bg-card shadow-[0_18px_50px_-28px_rgba(32,24,8,0.35)]"
          >
            <div className="px-6 py-6 sm:px-8 sm:py-8">
              <div className="flex flex-col gap-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-5">
                    <div className={`mt-1 flex h-16 w-16 shrink-0 items-center justify-center rounded-full ${category.accent}`}>
                      <CategoryIcon className="h-7 w-7" />
                    </div>
                    <div className="min-w-0">
                      <CardTitle className="truncate text-2xl font-semibold tracking-tight">
                        {post.offer.title}
                      </CardTitle>
                      <p className="mt-1 text-lg text-muted-foreground">
                        {categoryLabel ?? category.label}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge variant={statusTone(post)} className="rounded-full px-4 py-1 text-sm">
                      {coordinationStatusLabel(post)}
                    </Badge>
                    <Badge variant="outline" className="rounded-full px-4 py-1 text-sm">
                      {urgencyLabel(post.offer.urgency_level, post.offer.crisis_mode)}
                    </Badge>
                  </div>
                </div>

                <p className="text-xl leading-relaxed text-foreground/80">
                  {post.offer.body || "No extra details yet."}
                </p>

                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-2xl text-muted-foreground">
                    <MapPin className="h-6 w-6" />
                    <span>{locationDisplay(post)}</span>
                    {mapHref(post) && (
                      <a
                        href={mapHref(post) ?? "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:underline"
                        onClick={(event) => event.stopPropagation()}
                      >
                        Open map
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xl text-muted-foreground">
                    <Heart
                      className={`h-6 w-6 ${
                        post.my_help_interest ? "fill-current text-rose-500" : ""
                      }`}
                    />
                    <span>{responseLabel(post)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {post.offer.recurring && (
                    <Badge variant="secondary">
                      <Repeat className="mr-1 h-3.5 w-3.5" />
                      Recurring
                    </Badge>
                  )}
                  {post.offer.scheduled_for_ts && (
                    <Badge variant="outline">
                      <CalendarDays className="mr-1 h-3.5 w-3.5" />
                      {formatScheduled(post.offer.scheduled_for_ts)}
                    </Badge>
                  )}
                  {post.offer.tags && <Badge variant="outline">{post.offer.tags}</Badge>}
                </div>

                <AccordionTrigger className="w-full rounded-2xl border bg-muted/20 px-4 py-3 text-left text-sm text-muted-foreground hover:no-underline">
                  <div className="flex w-full items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className="font-medium text-foreground"
                        title={post.author ? encodeHashToBase64(post.author) : undefined}
                      >
                        {mine ? `${nickname} (you)` : personName(post.author)}
                      </span>
                      <span>{timeAgo(post.offer.created_ts)}</span>
                      <span>{averageStarsLabel(post)}</span>
                    </div>
                    <span>Open actions</span>
                  </div>
                </AccordionTrigger>
              </div>
            </div>
            <AccordionContent className="border-t bg-muted/15 px-6 pb-6 pt-5 sm:px-8">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusTone(post)}>{coordinationStatusLabel(post)}</Badge>
                    {post.offer.neighborhood_root_hash && (
                      <Badge variant="secondary">
                        {selectedNeighborhood?.neighborhood.name ?? "Neighborhood"}
                      </Badge>
                    )}
                    {post.offer.recurring && (
                      <Badge variant="outline">
                        {post.offer.recurring_details?.trim() || "Recurring"}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                    <span>{post.helpful_count ?? 0} helpful</span>
                    <span>{post.showed_up_count ?? 0} showed up</span>
                    <span>{post.attestation_count ?? 0} thanks</span>
                    {post.offer.scheduled_for_ts && (
                      <span>Scheduled: {formatScheduled(post.offer.scheduled_for_ts)}</span>
                    )}
                  </div>
                  {post.offer.contact_hint && (
                    <p className="text-sm text-muted-foreground">
                      Contact: {post.offer.contact_hint}
                    </p>
                  )}
                </div>
                <div className="flex min-w-[220px] flex-col gap-2">
                  {!mine && post.offer.status !== STATUS_FULFILLED && (
                    <Button
                      variant={post.my_help_interest ? "default" : "outline"}
                      size="sm"
                      onClick={() => void sendHeart(post)}
                    >
                      <Heart
                        className={`mr-2 h-4 w-4 ${
                          post.my_help_interest ? "fill-current" : ""
                        }`}
                      />
                      {post.my_help_interest ? "Heart sent" : "Send heart"}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openRespondDialog(post)}
                  >
                    <MessageCircle className="mr-2 h-4 w-4" />
                    {mine
                      ? "Open messages"
                      : post.offer.status === STATUS_OPEN
                        ? "Help / message"
                        : "Open messages"}
                  </Button>
                  {mine &&
                    (post.offer.status === STATUS_COMMITTED ||
                      post.offer.status === STATUS_IN_PROGRESS) && (
                      <Button
                        size="sm"
                        onClick={() => void runOfferAction("mark_fulfilled", post)}
                      >
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Mark done / helped
                      </Button>
                    )}
                  {helping && post.offer.status === STATUS_COMMITTED && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void runOfferAction("mark_in_progress", post)}
                    >
                      <Sparkles className="mr-2 h-4 w-4" />
                      Mark in progress
                    </Button>
                  )}
                  {helping &&
                    (post.offer.status === STATUS_COMMITTED ||
                      post.offer.status === STATUS_IN_PROGRESS) && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void runOfferAction("mark_fulfilled", post)}
                      >
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Mark completed
                      </Button>
                    )}
                  {post.offer.status === STATUS_FULFILLED && (mine || helping) && (
                    <Button size="sm" onClick={() => openAttestationDialog(post)}>
                      <Star className="mr-2 h-4 w-4" />
                      Leave thanks
                    </Button>
                  )}
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );

  const renderSection = (
    title: string,
    description: string,
    items: OfferSummary[],
  ) => (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <span className="text-sm text-muted-foreground">{items.length} posts</span>
      </div>
      {items.length > 0 ? (
        renderPostsList(items)
      ) : (
        <p className="text-sm text-muted-foreground">Nothing here yet.</p>
      )}
    </section>
  );

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <Navigation />
      <main className="flex-1">
        <div className="container mx-auto px-4 py-8">
          <div className="mb-8 space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-3xl font-bold tracking-tight">Neighborhood Board</h1>
                <p className="mt-1 text-muted-foreground">
                  One board where neighbors can ask for help, offer help, and thank
                  the people who show up.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Dialog
                  open={isCreateNeighborhoodOpen}
                  onOpenChange={setIsCreateNeighborhoodOpen}
                >
                  <DialogTrigger asChild>
                    <Button variant="outline" disabled={!isConnected}>
                      <Users className="mr-2 h-4 w-4" />
                      New neighborhood
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                      <DialogTitle>Create a neighborhood</DialogTitle>
                      <DialogDescription>
                        Start a new local board with its own join code and organizer
                        defaults.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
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
                          dialogBusy ||
                          !neighborhoodForm.name.trim() ||
                          !neighborhoodForm.area.trim()
                        }
                        onClick={() => void submitDialog(submitCreateNeighborhood)}
                      >
                        Create neighborhood
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>

                <Dialog open={isJoinNeighborhoodOpen} onOpenChange={setIsJoinNeighborhoodOpen}>
                  <DialogTrigger asChild>
                    <Button variant="outline" disabled={!isConnected}>
                      Join by code
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Join a neighborhood</DialogTitle>
                      <DialogDescription>
                        Paste the organizer’s join code to join their board.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
                      <div className="space-y-2">
                        <Label>Join code</Label>
                        <Input value={joinCode} onChange={(e) => setJoinCode(e.target.value)} />
                      </div>
                      <Button
                        className="w-full"
                        disabled={dialogBusy || !joinCode.trim()}
                        onClick={() => void submitDialog(submitJoinNeighborhood)}
                      >
                        {dialogBusy ? "Looking for the neighborhood…" : "Join neighborhood"}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>

                <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                  <DialogTrigger asChild>
                    <Button disabled={!isConnected}>
                      <Plus className="mr-2 h-4 w-4" />
                      New Post
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="flex max-h-[88vh] flex-col overflow-hidden sm:max-w-2xl">
                    <DialogHeader>
                      <DialogTitle>Create a Post</DialogTitle>
                      <DialogDescription>
                        Share what you need or what you can offer to neighbors.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 overflow-y-auto pr-2 pt-4">
                      <div className="space-y-2">
                        <Label>Neighborhood</Label>
                        <div className="rounded-lg border bg-muted/30 px-3 py-2 text-sm">
                          {selectedNeighborhood?.neighborhood.name ??
                            "General board (legacy / unscoped)"}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Starter template</Label>
                        <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="custom">Custom post</SelectItem>
                            {STARTER_TEMPLATES.map((template) => (
                              <SelectItem key={template.key} value={template.key}>
                                {template.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {selectedTemplate !== "custom" && (
                          <p className="text-xs text-muted-foreground">
                            {
                              STARTER_TEMPLATES.find((template) => template.key === selectedTemplate)
                                ?.description
                            }
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label>Type</Label>
                        <Select
                          value={String(createForm.kind)}
                          onValueChange={(value) =>
                            setCreateForm((current) => ({
                              ...current,
                              kind: value === "0" ? KIND_OFFER : KIND_NEED,
                            }))
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">I need help with…</SelectItem>
                            <SelectItem value="0">I can offer…</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Area</Label>
                        <Input
                          value={createForm.region_code}
                          onChange={(e) =>
                            setCreateForm((current) => ({
                              ...current,
                              region_code: e.target.value,
                            }))
                          }
                        />
                        <p className="text-xs text-muted-foreground">
                          Neighborhood, street, or nearby landmark.
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label>Location label</Label>
                        <Input
                          placeholder="Maple Street, clinic entrance, community hall"
                          value={createForm.location_label ?? ""}
                          onChange={(e) =>
                            setCreateForm((current) => ({
                              ...current,
                              location_label: e.target.value,
                            }))
                          }
                        />
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-auto px-0 text-xs text-muted-foreground"
                            onClick={() => void useCurrentLocation()}
                            disabled={locationLoading}
                          >
                            <MapPin className="mr-1 h-3.5 w-3.5" />
                            {locationLoading ? "Sharing location…" : "Use current location"}
                          </Button>
                        </div>
                      </div>
                      {categories.length > 0 && (
                        <div className="space-y-2">
                          <Label>Category</Label>
                          <Select
                            value={createForm.category_key || "__none__"}
                            onValueChange={(value) =>
                              setCreateForm((current) => ({
                                ...current,
                                category_key: value === "__none__" ? "" : value,
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">No category yet</SelectItem>
                              {categories
                                .filter((item) => !item.category.hidden)
                                .map((item) => (
                                  <SelectItem
                                    key={encodeHashToBase64(item.root_action_hash)}
                                    value={item.category.key}
                                  >
                                    {item.category.label}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Urgency</Label>
                          <Select
                            value={String(createForm.urgency_level ?? URGENCY_FLEXIBLE)}
                            onValueChange={(value) =>
                              setCreateForm((current) => ({
                                ...current,
                                urgency_level: Number(value),
                                crisis_mode: Number(value) === URGENCY_URGENT,
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={String(URGENCY_FLEXIBLE)}>Flexible</SelectItem>
                              <SelectItem value={String(URGENCY_THIS_WEEK)}>This week</SelectItem>
                              <SelectItem value={String(URGENCY_URGENT)}>Urgent</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Scheduled for</Label>
                          <Input
                            type="datetime-local"
                            value={toDateTimeInputValue(createForm.scheduled_for_ts)}
                            onChange={(e) =>
                              setCreateForm((current) => ({
                                ...current,
                                scheduled_for_ts: fromDateTimeInputValue(e.target.value),
                              }))
                            }
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Title</Label>
                        <Input
                          value={createForm.title}
                          onChange={(e) =>
                            setCreateForm((current) => ({
                              ...current,
                              title: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Details</Label>
                        <Textarea
                          className="min-h-24"
                          value={createForm.body}
                          onChange={(e) =>
                            setCreateForm((current) => ({
                              ...current,
                              body: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Contact hint</Label>
                        <Input
                          placeholder="Signal how neighbors can reach you"
                          value={createForm.contact_hint}
                          onChange={(e) =>
                            setCreateForm((current) => ({
                              ...current,
                              contact_hint: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Tags</Label>
                        <Input
                          placeholder="food, transport, tools"
                          value={createForm.tags}
                          onChange={(e) =>
                            setCreateForm((current) => ({
                              ...current,
                              tags: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={Boolean(createForm.recurring)}
                          onChange={(e) =>
                            setCreateForm((current) => ({
                              ...current,
                              recurring: e.target.checked,
                            }))
                          }
                        />
                        Recurring post
                      </label>
                      {createForm.recurring && (
                        <div className="space-y-2">
                          <Label>Recurring details</Label>
                          <Input
                            placeholder="Every Tuesday, once a month, on request…"
                            value={createForm.recurring_details ?? ""}
                            onChange={(e) =>
                              setCreateForm((current) => ({
                                ...current,
                                recurring_details: e.target.value,
                              }))
                            }
                          />
                        </div>
                      )}
                      <div className="flex gap-2 pt-2">
                        <Button
                          variant="outline"
                          className="flex-1"
                          onClick={() => setIsCreateOpen(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          className="flex-1"
                          onClick={() => void submitDialog(submitCreate)}
                          disabled={dialogBusy || !createForm.title.trim()}
                        >
                          Post
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            <Card className="mt-6">
              <CardContent className="grid gap-4 p-6 lg:grid-cols-[1.4fr_1fr_1fr_auto_auto]">
                <div className="space-y-2">
                  <Label htmlFor="nickname">Nickname</Label>
                  <Input
                    id="nickname"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Name neighbors see"
                    maxLength={40}
                  />
                  <p className="text-xs text-muted-foreground">
                    Everyone on the network can see this name.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Neighborhood</Label>
                  <Select
                    value={selectedNeighborhoodKey}
                    onValueChange={setSelectedNeighborhoodKey}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_NEIGHBORHOODS_VALUE}>
                        All neighborhoods
                      </SelectItem>
                      {neighborhoods.map((item) => (
                        <SelectItem
                          key={encodeHashToBase64(item.root_action_hash)}
                          value={encodeHashToBase64(item.root_action_hash)}
                        >
                          {item.neighborhood.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {hasDualDemoCredentials && (
                  <div className="space-y-2">
                    <Label>Demo neighbor</Label>
                    <Select
                      value={persona}
                      onValueChange={(value) =>
                        setDemoPersona(value as "needhelp" | "helper")
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="needhelp">Needs help</SelectItem>
                        <SelectItem value="helper">Can help</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {!isDesktopApp && (
                  <div className="flex items-end">
                    <Button onClick={() => void connectDemo()} disabled={isConnecting}>
                      {isConnecting
                        ? "Connecting…"
                        : isConnected
                          ? "Already connected"
                          : "Try demo"}
                    </Button>
                  </div>
                )}
                {!isPublicDemoOnly && (
                  <div className="flex items-end">
                    <Button
                      variant={isDesktopApp ? "default" : "outline"}
                      onClick={() =>
                        void connectAsMe().catch((error: unknown) =>
                          toast.error(error instanceof Error ? error.message : String(error)),
                        )
                      }
                      disabled={isConnecting}
                    >
                      {isConnected ? "Already connected" : "Connect as me"}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {edgeAuthBaseUrl && !isPublicDemoOnly && (
              <Card className="mt-4 border-primary/20 bg-primary/5">
                <CardContent className="space-y-4 p-5">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">Email bootstrap</div>
                    <p className="text-sm text-muted-foreground">
                      Use email once, then this page fetches a fresh token and signing bundle
                      from the server each time you continue. That keeps browser sessions from
                      depending on a baked static token.
                    </p>
                  </div>
                  <div className="grid gap-4 md:grid-cols-[1.4fr_auto_auto_auto]">
                    <div className="space-y-2">
                      <Label htmlFor="edge-auth-email">Email</Label>
                      <Input
                        id="edge-auth-email"
                        type="email"
                        value={edgeAuthEmail}
                        onChange={(e) => setEdgeAuthEmail(e.target.value)}
                        placeholder="you@example.org"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button
                        variant="outline"
                        onClick={() => void edgeAuthRegister()}
                        disabled={edgeAuthBusy}
                      >
                        Email me a link
                      </Button>
                    </div>
                    <div className="flex items-end">
                      <Button
                        variant="outline"
                        onClick={() => void edgeAuthRecover()}
                        disabled={edgeAuthBusy}
                      >
                        Recover access
                      </Button>
                    </div>
                    <div className="flex items-end">
                      <Button
                        onClick={() => void edgeAuthBootstrapAndConnect()}
                        disabled={edgeAuthBusy}
                      >
                        {hasEdgeSession ? "Continue with email" : "Load email session"}
                      </Button>
                    </div>
                  </div>
                  <div className="rounded-lg border bg-background/80 px-4 py-3 text-sm text-muted-foreground">
                    {edgeAuthMessage ||
                      (hasEdgeSession
                        ? "Session saved in this browser. Continue when you are ready."
                        : "No email session saved yet. Open the sign-in link first.")}
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="mt-4 border-border/70 bg-background/90">
              <CardContent className="grid gap-4 p-5 md:grid-cols-3">
                <div className="space-y-1">
                  <div className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                    Connection
                  </div>
                  <div className="text-sm">
                    {isConnected ? "Connected" : isConnecting ? "Connecting…" : "Not connected"}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                    Your ID
                  </div>
                  <div className="break-all font-mono text-sm text-foreground/80">
                    {agentPubKeyB64 ?? "Fills in after you connect"}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                    Board address
                  </div>
                  <div className="break-all font-mono text-sm text-foreground/80">
                    {isConnected ? appWsUrl || "Connected" : "Connect to fill this in"}
                  </div>
                </div>
                <div className="flex items-end md:justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void disconnect()}
                    disabled={!isConnected}
                  >
                    Disconnect
                  </Button>
                </div>
              </CardContent>
            </Card>

            {selectedNeighborhood && (
              <Card className="mt-4 border-primary/20 bg-primary/5">
                <CardContent className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{selectedNeighborhood.neighborhood.area}</Badge>
                      <Badge variant="outline">
                        {selectedNeighborhood.member_count} members
                      </Badge>
                      <Badge variant="outline">
                        {selectedNeighborhood.category_count} categories
                      </Badge>
                    </div>
                    <h2 className="text-xl font-semibold">
                      {selectedNeighborhood.neighborhood.name}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {selectedNeighborhood.neighborhood.description ||
                        "A local board for this neighborhood."}
                    </p>
                  </div>
                  <div className="rounded-xl border bg-background px-4 py-3 text-sm">
                    <div className="font-medium">Join code</div>
                    <div className="mt-1 font-mono text-muted-foreground">
                      {selectedNeighborhood.neighborhood.join_code}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {(connectError || neighborhoodsError) && (
              <Alert className="mt-4 border-destructive/50">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Board issue</AlertTitle>
                <AlertDescription>{connectError ?? neighborhoodsError}</AlertDescription>
              </Alert>
            )}

            <Card className="mt-6 border-border/70 bg-background/90">
              <CardContent className="space-y-4 p-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                  <div className="relative max-w-sm flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search posts..."
                      className="pl-9"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                    <div className="space-y-2">
                      <Label>Category</Label>
                      <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All categories</SelectItem>
                          {visibleCategoryOptions.map((item) => (
                            <SelectItem key={item.key} value={item.key}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Urgency</Label>
                      <Select
                        value={urgencyFilter}
                        onValueChange={(value) => setUrgencyFilter(value as UrgencyFilter)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All urgency</SelectItem>
                          <SelectItem value="urgent">Urgent</SelectItem>
                          <SelectItem value="thisWeek">This week</SelectItem>
                          <SelectItem value="flexible">Flexible</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Type</Label>
                      <Select
                        value={typeFilter}
                        onValueChange={(value) => setTypeFilter(value as TypeFilter)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Need + offer</SelectItem>
                          <SelectItem value="needs">Need help</SelectItem>
                          <SelectItem value="offers">Offer help</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Status</Label>
                      <Select
                        value={statusFilter}
                        onValueChange={(value) => setStatusFilter(value as StatusFilter)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All statuses</SelectItem>
                          <SelectItem value="open">Open</SelectItem>
                          <SelectItem value="inProgress">In progress</SelectItem>
                          <SelectItem value="fulfilled">Fulfilled</SelectItem>
                          <SelectItem value="moreHelpers">Needs more helpers</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Sort</Label>
                      <Select
                        value={sortMode}
                        onValueChange={(value) => setSortMode(value as SortMode)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="newest">Newest</SelectItem>
                          <SelectItem value="oldest">Oldest</SelectItem>
                          <SelectItem value="mostActive">Most active</SelectItem>
                          <SelectItem value="endingSoon">Ending soon</SelectItem>
                          <SelectItem value="closest">Closest</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <Tabs value={view} onValueChange={(value) => setView(value as BoardView)}>
                    <TabsList className="flex flex-wrap">
                      <TabsTrigger value="overview">Overview</TabsTrigger>
                      <TabsTrigger value="needs">Need help</TabsTrigger>
                      <TabsTrigger value="offers">Offer help</TabsTrigger>
                      <TabsTrigger value="finished">Finished</TabsTrigger>
                      <TabsTrigger value="calendar">Calendar</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void enableClosestSort()}
                      disabled={boardLocationLoading}
                    >
                      <MapPin className="mr-2 h-4 w-4" />
                      {boardLocationLoading ? "Finding you…" : "Use my location"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setCategoryFilter("all");
                        setUrgencyFilter("all");
                        setTypeFilter("all");
                        setStatusFilter("all");
                        setSortMode("newest");
                      }}
                    >
                      <ArrowUpDown className="mr-2 h-4 w-4" />
                      Reset filters
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="mt-4 border-border/60 bg-muted/10">
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold">Micro-boards</h2>
                    <p className="text-sm text-muted-foreground">
                      Switch between neighborhood sub-boards so the main board does not become a firehose.
                    </p>
                  </div>
                  <Badge variant="outline">{neighborhoods.length} neighborhoods</Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={selectedNeighborhoodKey === ALL_NEIGHBORHOODS_VALUE ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedNeighborhoodKey(ALL_NEIGHBORHOODS_VALUE)}
                  >
                    All neighborhoods
                  </Button>
                  {neighborhoods.map((item) => {
                    const key = encodeHashToBase64(item.root_action_hash);
                    return (
                      <Button
                        key={key}
                        variant={selectedNeighborhoodKey === key ? "default" : "outline"}
                        size="sm"
                        onClick={() => setSelectedNeighborhoodKey(key)}
                      >
                        {item.neighborhood.name} ({neighborhoodCounts.get(key) ?? 0})
                      </Button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {(loading || neighborhoodsLoading) && (
            <p className="text-sm text-muted-foreground">Loading live posts…</p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}

          {view === "overview" && (
            <div className="space-y-10">
              {renderSection("Urgent needs", "Posts that need quick attention right now.", urgentPosts)}
              {renderSection("This week", "Time-bound asks and offers to handle soon.", thisWeekPosts)}
              {renderSection("Need help", "Neighbors asking for a hand, with no rush.", otherNeedPosts)}
              {renderSection("Recurring", "Weekly rides, shared tools, tutoring, and other ongoing coordination.", recurringPosts)}
              {renderSection("Offer help", "Neighbors offering tools, rides, time, or skills.", offerPosts)}
              {renderSection("Finished / helped", "Completed posts and visible follow-through.", finishedPosts)}
            </div>
          )}

          {view === "needs" && renderPostsList(needPosts)}
          {view === "offers" && renderPostsList(offerPosts)}
          {view === "finished" && renderPostsList(finishedPosts)}
          {view === "calendar" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight">Neighborhood calendar</h2>
                <p className="text-sm text-muted-foreground">
                  Upcoming scheduled help, community swaps, and posts with a set time.
                </p>
              </div>
              {calendarPosts.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {calendarPosts.map((post) => (
                    <Card key={`${rootKey(post)}-calendar`} className="border-border/70">
                      <CardContent className="space-y-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-sm text-muted-foreground">
                              {formatScheduled(post.offer.scheduled_for_ts)}
                            </div>
                            <h3 className="text-lg font-semibold">{post.offer.title}</h3>
                          </div>
                          <Badge variant={statusTone(post)}>{coordinationStatusLabel(post)}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{post.offer.body}</p>
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="secondary">
                            {(categoryLabelByKey.get(post.offer.category_key) ||
                              post.offer.category_key ||
                              (post.offer.kind === KIND_NEED ? "Need" : "Offer"))}
                          </Badge>
                          {post.offer.recurring && <Badge variant="outline">Recurring</Badge>}
                          <Badge variant="outline">{locationDisplay(post)}</Badge>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => openRespondDialog(post)}>
                            Open thread
                          </Button>
                          {!isOwnPost(post) && post.offer.status !== STATUS_FULFILLED && (
                            <Button size="sm" onClick={() => void sendHeart(post)}>
                              <Heart className={`mr-2 h-4 w-4 ${post.my_help_interest ? "fill-current" : ""}`} />
                              {post.my_help_interest ? "Heart sent" : "Offer to help"}
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No scheduled posts yet. Add a time when creating a post to show it here.
                </p>
              )}
            </div>
          )}

          {!loading &&
            ((view === "needs" && needPosts.length === 0) ||
              (view === "offers" && offerPosts.length === 0) ||
              (view === "finished" && finishedPosts.length === 0) ||
              (view === "calendar" && calendarPosts.length === 0)) && (
            <div className="py-12 text-center">
              <p className="text-muted-foreground">
                {isConnected
                  ? selectedNeighborhood
                    ? "No posts in this section yet. Seed the first post or mark one done."
                    : "No posts match this filter yet."
                  : "Connect first to load live posts from the board."}
              </p>
            </div>
          )}
        </div>
      </main>

      <Dialog open={responseOpen} onOpenChange={setResponseOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedPost?.offer.title ?? "Messages for this post"}</DialogTitle>
            <DialogDescription>
              Use this simple message thread to coordinate help, ask follow-up
              questions, or confirm what happens next.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="rounded-lg border bg-muted/30 p-4">
              <p className="text-sm text-muted-foreground">
                {selectedPost?.offer.body ?? "No details yet."}
              </p>
            </div>
            <div className="rounded-lg border bg-primary/5 p-4 text-sm text-muted-foreground">
              {selectedPost
                ? isOwnPost(selectedPost)
                  ? "This is your post. You can answer questions here and coordinate with the neighbor who picks it up."
                  : selectedPost.offer.status === STATUS_OPEN
                    ? "Sending a message on an open post also offers to help and opens the shared thread."
                    : "This thread is the simple peer message space for this post."
                : "Open the thread to message about a specific post."}
              {responseAcceptance && (
                <div className="mt-2 text-xs">
                  {isMe(responseAcceptance.acceptor)
                    ? "You have picked this up."
                    : `${personName(responseAcceptance.acceptor)} has already picked this up.`}{" "}
                  Keep the conversation here so the help stays attached to the post.
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label>Your message</Label>
              <Textarea
                className="min-h-24"
                value={responseBody}
                onChange={(e) => setResponseBody(e.target.value)}
                placeholder="I can help this afternoon, or can you share a few more details?"
              />
            </div>
            {responseError && <p className="text-sm text-destructive">{responseError}</p>}
            <div className="space-y-2">
              <Label>Messages</Label>
              <div className="max-h-52 space-y-2 overflow-auto rounded-lg border bg-muted/20 p-3">
                {responseThread.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No messages yet. Your first message can get this thread moving.
                  </p>
                ) : (
                  responseThread.map((reply, index) => (
                    <div
                      key={`${reply.created_ts}-${index}`}
                      className="rounded-md border bg-background p-3"
                    >
                      <p className="text-sm">{reply.body}</p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {isMe(reply.author) ? "You" : personName(reply.author)} ·{" "}
                        {timeAgo(reply.created_ts)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setResponseOpen(false)}
              >
                Close
              </Button>
              <Button
                className="flex-1"
                onClick={() => void submitResponse()}
                disabled={responseSubmitting}
              >
                {responseSubmitting ? "Sending…" : "Send message"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={attestationOpen} onOpenChange={setAttestationOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Thank this neighbor</DialogTitle>
            <DialogDescription>
              A simple star rating and a short note helps future neighbors trust the board.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>Stars</Label>
              <Select
                value={String(attestationForm.stars)}
                onValueChange={(value) =>
                  setAttestationForm((current) => ({
                    ...current,
                    stars: Number(value),
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[5, 4, 3, 2, 1].map((stars) => (
                    <SelectItem key={stars} value={String(stars)}>
                      {stars} star{stars === 1 ? "" : "s"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={attestationForm.helpful}
                onChange={(e) =>
                  setAttestationForm((current) => ({
                    ...current,
                    helpful: e.target.checked,
                  }))
                }
              />
              Helpful
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={attestationForm.showed_up}
                onChange={(e) =>
                  setAttestationForm((current) => ({
                    ...current,
                    showed_up: e.target.checked,
                  }))
                }
              />
              Showed up
            </label>
            <div className="space-y-2">
              <Label>Thank-you note</Label>
              <Textarea
                value={attestationForm.note}
                onChange={(e) =>
                  setAttestationForm((current) => ({
                    ...current,
                    note: e.target.value,
                  }))
                }
                placeholder="Quick, kind, and specific works best."
              />
            </div>
            {typeof attestationCount === "number" && (
              <p className="text-xs text-muted-foreground">
                This post already has {attestationCount} thank-you note
                {attestationCount === 1 ? "" : "s"}.
              </p>
            )}
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setAttestationOpen(false)}
              >
                Cancel
              </Button>
              <Button className="flex-1" onClick={() => void submitAttestation()}>
                Save thanks
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}
