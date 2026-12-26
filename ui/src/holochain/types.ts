export const ROLE = "covenant";
export const ZOME = "covenant";

export const STATUS_OPEN = 0;
export const STATUS_COMMITTED = 1;
export const STATUS_IN_PROGRESS = 2;
export const STATUS_FULFILLED = 3;
export const STATUS_CANCELLED = 4;
export const URGENCY_FLEXIBLE = 0;
export const URGENCY_THIS_WEEK = 1;
export const URGENCY_URGENT = 2;

export const KIND_OFFER = 0;
export const KIND_NEED = 1;

export type DemoPersona = "needhelp" | "helper";

export interface OfferOrNeed {
  kind: number;
  crisis_mode: boolean;
  urgency_level?: number;
  region_code: string;
  location_label?: string;
  location_lat?: number | null;
  location_lng?: number | null;
  title: string;
  body: string;
  contact_hint: string;
  tags: string;
  category_key: string;
  neighborhood_root_hash?: Uint8Array | null;
  recurring?: boolean;
  recurring_details?: string;
  scheduled_for_ts?: number | null;
  expires_ts: number;
  status: number;
  created_ts: number;
}

export interface OfferSummary {
  root_action_hash: Uint8Array;
  offer: OfferOrNeed;
  author?: Uint8Array;
  /** The neighbor who picked this up, once accepted. */
  acceptor?: Uint8Array | null;
  attestation_count?: number;
  response_count?: number;
  help_interest_count?: number;
  my_help_interest?: boolean;
  average_stars?: number | null;
  helpful_count?: number;
  showed_up_count?: number;
}

export interface OfferQueryInput {
  region_filter?: string | null;
  neighborhood_root_hash?: Uint8Array | null;
}

export interface Neighborhood {
  name: string;
  description: string;
  area: string;
  join_code: string;
  created_ts: number;
}

export interface NeighborhoodSummary {
  root_action_hash: Uint8Array;
  neighborhood: Neighborhood;
  organizer: Uint8Array;
  member_count: number;
  category_count: number;
}

export interface CategoryPreset {
  neighborhood_root_hash: Uint8Array;
  key: string;
  label: string;
  sort_order: number;
  hidden: boolean;
  created_ts: number;
}

export interface CategoryPresetSummary {
  root_action_hash: Uint8Array;
  category: CategoryPreset;
}

export interface AcceptanceSummary {
  created_ts: number;
  acceptor: Uint8Array;
}

export interface FulfillmentSummary {
  note: string;
  created_ts: number;
  author: Uint8Array;
}

export interface AttestationSummary {
  kind: number;
  note: string;
  stars: number;
  helpful: boolean;
  showed_up: boolean;
  created_ts: number;
  author: Uint8Array;
}

export interface ThreadReplySummary {
  body: string;
  created_ts: number;
  author: Uint8Array;
}

export interface CreatePostInput {
  kind: number;
  crisis_mode: boolean;
  urgency_level?: number;
  region_code: string;
  location_label?: string;
  location_lat?: number | null;
  location_lng?: number | null;
  title: string;
  body: string;
  contact_hint: string;
  tags: string;
  category_key: string;
  neighborhood_root_hash?: Uint8Array | null;
  recurring?: boolean;
  recurring_details?: string;
  scheduled_for_ts?: number | null;
  expires_ts: number;
}

export interface CreateResponseInput {
  offerRootHash: Uint8Array;
  message?: string;
  acceptIfOpen?: boolean;
}

export interface CreateNeighborhoodInput {
  name: string;
  description: string;
  area: string;
  join_code?: string;
}

export interface JoinNeighborhoodInput {
  join_code: string;
}

export interface CreateCategoryPresetInput {
  neighborhood_root_hash: Uint8Array;
  label: string;
  key?: string;
  sort_order?: number;
  hidden?: boolean;
}

export interface UpdateCategoryPresetInput {
  category_root_hash: Uint8Array;
  label: string;
  sort_order: number;
  hidden?: boolean;
}

export interface CreateAttestationInput {
  offer_root_hash: Uint8Array;
  kind: number;
  note: string;
  stars: number;
  helpful: boolean;
  showed_up: boolean;
}
