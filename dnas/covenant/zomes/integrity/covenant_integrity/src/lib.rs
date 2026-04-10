use hdi::prelude::*;

pub const OFFER_KIND_OFFER: u8 = 0;
pub const OFFER_KIND_NEED: u8 = 1;

pub const STATUS_OPEN: u8 = 0;
pub const STATUS_COMMITTED: u8 = 1;
pub const STATUS_IN_PROGRESS: u8 = 2;
pub const STATUS_FULFILLED: u8 = 3;
pub const STATUS_CANCELLED: u8 = 4;
pub const URGENCY_FLEXIBLE: u8 = 0;
pub const URGENCY_THIS_WEEK: u8 = 1;
pub const URGENCY_URGENT: u8 = 2;

pub const ATTEST_KIND_SHOWED_UP: u8 = 0;
pub const ATTEST_KIND_ACCURATE: u8 = 1;

pub const TITLE_MAX: usize = 120;
pub const BODY_MAX: usize = 4000;
pub const REGION_MAX: usize = 64;
pub const CONTACT_HINT_MAX: usize = 200;
pub const TAGS_MAX: usize = 128;
pub const CATEGORY_KEY_MAX: usize = 64;
pub const NEIGHBORHOOD_NAME_MAX: usize = 120;
pub const NEIGHBORHOOD_DESC_MAX: usize = 1000;
pub const JOIN_CODE_MAX: usize = 32;
pub const CATEGORY_LABEL_MAX: usize = 80;
pub const MEMBERSHIP_ROLE_MAX: usize = 24;
pub const NOTE_MAX: usize = 500;
pub const REASON_MAX: usize = 500;
pub const LOCATION_LABEL_MAX: usize = 160;
pub const RECURRING_DETAILS_MAX: usize = 240;

#[hdk_entry_helper]
#[derive(Clone)]
pub struct OfferOrNeed {
    pub kind: u8,
    pub crisis_mode: bool,
    #[serde(default)]
    pub urgency_level: u8,
    pub region_code: String,
    #[serde(default)]
    pub location_label: String,
    #[serde(default)]
    pub location_lat: Option<f64>,
    #[serde(default)]
    pub location_lng: Option<f64>,
    pub title: String,
    pub body: String,
    /// How others can reach the poster (handle, rough hours, etc.) — stored on the DHT with the post.
    #[serde(default)]
    pub contact_hint: String,
    #[serde(default)]
    pub tags: String,
    #[serde(default)]
    pub category_key: String,
    #[serde(default)]
    pub neighborhood_root_hash: Option<ActionHash>,
    #[serde(default)]
    pub recurring: bool,
    #[serde(default)]
    pub recurring_details: String,
    #[serde(default)]
    pub scheduled_for_ts: Option<i64>,
    pub expires_ts: i64,
    pub status: u8,
    pub created_ts: i64,
}

#[hdk_entry_helper]
#[derive(Clone)]
pub struct Neighborhood {
    pub name: String,
    #[serde(default)]
    pub description: String,
    pub area: String,
    pub join_code: String,
    pub created_ts: i64,
}

#[hdk_entry_helper]
#[derive(Clone)]
pub struct NeighborhoodMembership {
    pub neighborhood_root_hash: ActionHash,
    pub role: String,
    pub created_ts: i64,
}

#[hdk_entry_helper]
#[derive(Clone)]
pub struct CategoryPreset {
    pub neighborhood_root_hash: ActionHash,
    pub key: String,
    pub label: String,
    pub sort_order: i32,
    #[serde(default)]
    pub hidden: bool,
    pub created_ts: i64,
}

#[hdk_entry_helper]
#[derive(Clone)]
pub struct Acceptance {
    pub offer_create_hash: ActionHash,
    pub created_ts: i64,
}

#[hdk_entry_helper]
#[derive(Clone)]
pub struct FulfillmentNote {
    pub offer_create_hash: ActionHash,
    pub note: String,
    pub created_ts: i64,
}

#[hdk_entry_helper]
#[derive(Clone)]
pub struct Attestation {
    pub offer_create_hash: ActionHash,
    pub kind: u8,
    pub note: String,
    #[serde(default)]
    pub stars: u8,
    #[serde(default)]
    pub helpful: bool,
    #[serde(default)]
    pub showed_up: bool,
    pub created_ts: i64,
}

#[hdk_entry_helper]
#[derive(Clone)]
pub struct HelpInterest {
    pub offer_create_hash: ActionHash,
    pub created_ts: i64,
}

#[hdk_entry_helper]
#[derive(Clone)]
pub struct Report {
    pub offer_create_hash: ActionHash,
    pub reason: String,
    pub created_ts: i64,
}

/// Short coordination message on an offer thread (poster before accept; poster + acceptor after).
#[hdk_entry_helper]
#[derive(Clone)]
pub struct ThreadReply {
    pub offer_create_hash: ActionHash,
    pub body: String,
    pub created_ts: i64,
}

#[hdk_entry_types]
#[unit_enum(UnitEntryTypes)]
pub enum EntryTypes {
    #[entry_type(required_validations = 5)]
    OfferOrNeed(OfferOrNeed),
    #[entry_type(required_validations = 5)]
    Neighborhood(Neighborhood),
    #[entry_type(required_validations = 5)]
    NeighborhoodMembership(NeighborhoodMembership),
    #[entry_type(required_validations = 5)]
    CategoryPreset(CategoryPreset),
    #[entry_type(required_validations = 5)]
    Acceptance(Acceptance),
    #[entry_type(required_validations = 5)]
    FulfillmentNote(FulfillmentNote),
    #[entry_type(required_validations = 5)]
    Attestation(Attestation),
    #[entry_type(required_validations = 5)]
    HelpInterest(HelpInterest),
    #[entry_type(required_validations = 5)]
    Report(Report),
    #[entry_type(required_validations = 5)]
    ThreadReply(ThreadReply),
}

/// `PathParent` must be last-stable addition: used only for `Path::typed` segment links.
#[hdk_link_types]
pub enum LinkTypes {
    AnchorToOffer,
    AnchorToNeighborhood,
    NeighborhoodJoinCode,
    NeighborhoodToCategory,
    NeighborhoodToMembership,
    OfferToAcceptance,
    OfferToFulfillment,
    OfferToAttestation,
    OfferToHelpInterest,
    OfferToReport,
    OfferToThreadReply,
    PathParent,
}

fn validate_offer_fields(o: &OfferOrNeed) -> ExternResult<ValidateCallbackResult> {
    if o.title.is_empty() || o.title.len() > TITLE_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "title length out of bounds".into(),
        ));
    }
    if o.body.len() > BODY_MAX {
        return Ok(ValidateCallbackResult::Invalid("body too long".into()));
    }
    if o.region_code.len() > REGION_MAX {
        return Ok(ValidateCallbackResult::Invalid("region_code too long".into()));
    }
    if o.contact_hint.len() > CONTACT_HINT_MAX {
        return Ok(ValidateCallbackResult::Invalid("contact_hint too long".into()));
    }
    if o.urgency_level > URGENCY_URGENT {
        return Ok(ValidateCallbackResult::Invalid(
            "urgency_level invalid".into(),
        ));
    }
    if o.location_label.len() > LOCATION_LABEL_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "location_label too long".into(),
        ));
    }
    if o.recurring_details.len() > RECURRING_DETAILS_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "recurring_details too long".into(),
        ));
    }
    if o.tags.len() > TAGS_MAX {
        return Ok(ValidateCallbackResult::Invalid("tags too long".into()));
    }
    if o.category_key.len() > CATEGORY_KEY_MAX {
        return Ok(ValidateCallbackResult::Invalid("category_key too long".into()));
    }
    if o.kind != OFFER_KIND_OFFER && o.kind != OFFER_KIND_NEED {
        return Ok(ValidateCallbackResult::Invalid("invalid kind".into()));
    }
    match (o.location_lat, o.location_lng) {
        (Some(lat), Some(lng)) => {
            if !lat.is_finite()
                || !lng.is_finite()
                || lat < -90.0
                || lat > 90.0
                || lng < -180.0
                || lng > 180.0
            {
                return Ok(ValidateCallbackResult::Invalid(
                    "location coordinates out of bounds".into(),
                ));
            }
        }
        (None, None) => {}
        _ => {
            return Ok(ValidateCallbackResult::Invalid(
                "location_lat and location_lng must be provided together".into(),
            ));
        }
    }
    if let Some(scheduled) = o.scheduled_for_ts {
        if scheduled <= 0 {
            return Ok(ValidateCallbackResult::Invalid(
                "scheduled_for_ts invalid".into(),
            ));
        }
    }
    if o.expires_ts <= o.created_ts {
        return Ok(ValidateCallbackResult::Invalid(
            "expires_ts must be after created_ts".into(),
        ));
    }
    Ok(ValidateCallbackResult::Valid)
}

fn validate_neighborhood_fields(n: &Neighborhood) -> ExternResult<ValidateCallbackResult> {
    if n.name.is_empty() || n.name.len() > NEIGHBORHOOD_NAME_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "neighborhood name length out of bounds".into(),
        ));
    }
    if n.description.len() > NEIGHBORHOOD_DESC_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "neighborhood description too long".into(),
        ));
    }
    if n.area.is_empty() || n.area.len() > REGION_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "neighborhood area length out of bounds".into(),
        ));
    }
    if n.join_code.is_empty() || n.join_code.len() > JOIN_CODE_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "join code length out of bounds".into(),
        ));
    }
    Ok(ValidateCallbackResult::Valid)
}

fn validate_membership_fields(m: &NeighborhoodMembership) -> ExternResult<ValidateCallbackResult> {
    if m.role.is_empty() || m.role.len() > MEMBERSHIP_ROLE_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "membership role length out of bounds".into(),
        ));
    }
    if m.role != "organizer" && m.role != "member" {
        return Ok(ValidateCallbackResult::Invalid(
            "membership role invalid".into(),
        ));
    }
    Ok(ValidateCallbackResult::Valid)
}

fn validate_category_fields(c: &CategoryPreset) -> ExternResult<ValidateCallbackResult> {
    if c.key.is_empty() || c.key.len() > CATEGORY_KEY_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "category key length out of bounds".into(),
        ));
    }
    if c.label.is_empty() || c.label.len() > CATEGORY_LABEL_MAX {
        return Ok(ValidateCallbackResult::Invalid(
            "category label length out of bounds".into(),
        ));
    }
    Ok(ValidateCallbackResult::Valid)
}

fn allowed_transition(from: u8, to: u8) -> bool {
    matches!(
        (from, to),
        (STATUS_OPEN, STATUS_COMMITTED)
            | (STATUS_OPEN, STATUS_CANCELLED)
            | (STATUS_COMMITTED, STATUS_IN_PROGRESS)
            | (STATUS_COMMITTED, STATUS_FULFILLED)
            | (STATUS_IN_PROGRESS, STATUS_FULFILLED)
    )
}

// HDI does not expose `get_links` / `LinkQuery` in integrity zomes. Uniqueness of
// acceptance / fulfillment links is enforced in the coordinator zome when creating links.

fn offer_from_record_at(original_action_hash: ActionHash) -> ExternResult<OfferOrNeed> {
    let rec = must_get_valid_record(original_action_hash)?;
    let entry: &Entry = match rec.entry() {
        RecordEntry::Present(e) => e,
        _ => {
            return Err(wasm_error!(WasmErrorInner::Guest(
                "prior offer entry not present".into(),
            )));
        }
    };
    match EntryTypes::try_from((UnitEntryTypes::OfferOrNeed, entry)) {
        Ok(EntryTypes::OfferOrNeed(o)) => Ok(o),
        Ok(_) => Err(wasm_error!(WasmErrorInner::Guest(
            "prior entry must be OfferOrNeed".into(),
        ))),
        Err(err) => Err(err.into()),
    }
}

fn category_from_record_at(original_action_hash: ActionHash) -> ExternResult<CategoryPreset> {
    let rec = must_get_valid_record(original_action_hash)?;
    let entry: &Entry = match rec.entry() {
        RecordEntry::Present(e) => e,
        _ => {
            return Err(wasm_error!(WasmErrorInner::Guest(
                "prior category entry not present".into(),
            )));
        }
    };
    match EntryTypes::try_from((UnitEntryTypes::CategoryPreset, entry)) {
        Ok(EntryTypes::CategoryPreset(c)) => Ok(c),
        Ok(_) => Err(wasm_error!(WasmErrorInner::Guest(
            "prior entry must be CategoryPreset".into(),
        ))),
        Err(err) => Err(err.into()),
    }
}

fn validate_create(app_entry: EntryTypes) -> ExternResult<ValidateCallbackResult> {
    match app_entry {
        EntryTypes::OfferOrNeed(o) => {
            if o.status != STATUS_OPEN {
                return Ok(ValidateCallbackResult::Invalid(
                    "new offer must start Open".into(),
                ));
            }
            validate_offer_fields(&o)
        }
        EntryTypes::Neighborhood(n) => validate_neighborhood_fields(&n),
        EntryTypes::NeighborhoodMembership(m) => validate_membership_fields(&m),
        EntryTypes::CategoryPreset(c) => validate_category_fields(&c),
        EntryTypes::Acceptance(a) => {
            if a.created_ts <= 0 {
                return Ok(ValidateCallbackResult::Invalid(
                    "acceptance timestamp".into(),
                ));
            }
            Ok(ValidateCallbackResult::Valid)
        }
        EntryTypes::FulfillmentNote(f) => {
            if f.note.len() > NOTE_MAX {
                return Ok(ValidateCallbackResult::Invalid("note too long".into()));
            }
            Ok(ValidateCallbackResult::Valid)
        }
        EntryTypes::Attestation(a) => {
            if a.kind != ATTEST_KIND_SHOWED_UP && a.kind != ATTEST_KIND_ACCURATE {
                return Ok(ValidateCallbackResult::Invalid("attestation kind".into()));
            }
            if a.stars > 5 {
                return Ok(ValidateCallbackResult::Invalid("stars out of bounds".into()));
            }
            if a.note.len() > NOTE_MAX {
                return Ok(ValidateCallbackResult::Invalid("note too long".into()));
            }
            Ok(ValidateCallbackResult::Valid)
        }
        EntryTypes::HelpInterest(h) => {
            if h.created_ts <= 0 {
                return Ok(ValidateCallbackResult::Invalid(
                    "help interest timestamp".into(),
                ));
            }
            Ok(ValidateCallbackResult::Valid)
        }
        EntryTypes::Report(r) => {
            if r.reason.is_empty() || r.reason.len() > REASON_MAX {
                return Ok(ValidateCallbackResult::Invalid("report reason".into()));
            }
            Ok(ValidateCallbackResult::Valid)
        }
        EntryTypes::ThreadReply(t) => {
            if t.body.is_empty() || t.body.len() > NOTE_MAX {
                return Ok(ValidateCallbackResult::Invalid("thread reply length".into()));
            }
            Ok(ValidateCallbackResult::Valid)
        }
    }
}

fn validate_offer_update(
    new_o: OfferOrNeed,
    original_action_hash: ActionHash,
) -> ExternResult<ValidateCallbackResult> {
    let old = offer_from_record_at(original_action_hash)?;
    match validate_offer_fields(&new_o)? {
        ValidateCallbackResult::Valid => {}
        other => return Ok(other),
    }
    if old.kind != new_o.kind
        || old.crisis_mode != new_o.crisis_mode
        || old.urgency_level != new_o.urgency_level
        || old.region_code != new_o.region_code
        || old.location_label != new_o.location_label
        || old.location_lat != new_o.location_lat
        || old.location_lng != new_o.location_lng
        || old.title != new_o.title
        || old.body != new_o.body
        || old.category_key != new_o.category_key
        || old.neighborhood_root_hash != new_o.neighborhood_root_hash
        || old.recurring != new_o.recurring
        || old.recurring_details != new_o.recurring_details
        || old.scheduled_for_ts != new_o.scheduled_for_ts
        || old.expires_ts != new_o.expires_ts
        || old.created_ts != new_o.created_ts
    {
        return Ok(ValidateCallbackResult::Invalid(
            "immutable offer fields changed".into(),
        ));
    }
    if !allowed_transition(old.status, new_o.status) {
        return Ok(ValidateCallbackResult::Invalid(
            "invalid status transition".into(),
        ));
    }
    Ok(ValidateCallbackResult::Valid)
}

fn validate_category_update(
    new_c: CategoryPreset,
    original_action_hash: ActionHash,
) -> ExternResult<ValidateCallbackResult> {
    let old = category_from_record_at(original_action_hash)?;
    match validate_category_fields(&new_c)? {
        ValidateCallbackResult::Valid => {}
        other => return Ok(other),
    }
    if old.neighborhood_root_hash != new_c.neighborhood_root_hash
        || old.key != new_c.key
        || old.created_ts != new_c.created_ts
    {
        return Ok(ValidateCallbackResult::Invalid(
            "immutable category fields changed".into(),
        ));
    }
    Ok(ValidateCallbackResult::Valid)
}

fn validate_new_link(link_type: LinkTypes, tag: &LinkTag) -> ExternResult<ValidateCallbackResult> {
    match link_type {
        LinkTypes::PathParent
        | LinkTypes::AnchorToNeighborhood
        | LinkTypes::NeighborhoodJoinCode
        | LinkTypes::NeighborhoodToCategory
        | LinkTypes::NeighborhoodToMembership
        | LinkTypes::OfferToAcceptance
        | LinkTypes::OfferToFulfillment
        | LinkTypes::AnchorToOffer
        | LinkTypes::OfferToThreadReply
        | LinkTypes::OfferToHelpInterest => Ok(ValidateCallbackResult::Valid),
        LinkTypes::OfferToAttestation | LinkTypes::OfferToReport => {
            if tag.0.len() != 16 {
                return Ok(ValidateCallbackResult::Invalid(
                    "link tag must be 16-byte agent prefix".into(),
                ));
            }
            Ok(ValidateCallbackResult::Valid)
        }
    }
}

#[hdk_extern]
fn genesis_self_check(_data: GenesisSelfCheckData) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Valid)
}

#[hdk_extern]
fn validate(op: Op) -> ExternResult<ValidateCallbackResult> {
    let flat = match op.flattened() {
        Ok(f) => f,
        Err(_) => return Ok(ValidateCallbackResult::Valid),
    };

    match flat {
        FlatOp::StoreEntry(OpEntry::CreateEntry { app_entry, .. }) => validate_create(app_entry),
        FlatOp::StoreEntry(OpEntry::UpdateEntry {
            app_entry,
            original_action_hash,
            ..
        }) => match app_entry {
            EntryTypes::OfferOrNeed(new_o) => {
                validate_offer_update(new_o, original_action_hash)
            }
            EntryTypes::CategoryPreset(new_c) => {
                validate_category_update(new_c, original_action_hash)
            }
            _ => Ok(ValidateCallbackResult::Invalid(
                "only OfferOrNeed and CategoryPreset are updatable".into(),
            )),
        },
        FlatOp::RegisterCreateLink {
            link_type,
            ref tag,
            ..
        } => validate_new_link(link_type, tag),
        _ => Ok(ValidateCallbackResult::Valid),
    }
}
