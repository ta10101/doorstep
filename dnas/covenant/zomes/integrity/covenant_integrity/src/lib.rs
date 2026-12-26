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

/// Discovery anchors. Validation only accepts board links from these exact bases.
pub const OFFERS_PATH: &str = "covenant.offers";
pub const NEIGHBORHOODS_PATH: &str = "covenant.neighborhoods";

pub fn join_code_path(join_code: &str) -> Path {
    Path::from(format!("covenant.neighborhood.join.{}", join_code.to_lowercase()))
}

/// Attestation / report links carry the first 16 bytes of the author's key as their tag.
pub fn agent_link_tag(agent: &AgentPubKey) -> LinkTag {
    LinkTag::new(agent.get_raw_39()[..16].to_vec())
}

#[hdk_entry_helper]
#[derive(Clone, PartialEq)]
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
    /// Only the poster edits this entry, and only to cancel it, so the stored value is
    /// `STATUS_OPEN` or `STATUS_CANCELLED`. The coordinator derives the other statuses from
    /// `Acceptance`, `ProgressMark` and `FulfillmentNote` records.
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
    /// The acceptance being completed; proves the author is the poster or that acceptor.
    pub acceptance_hash: ActionHash,
    pub note: String,
    pub created_ts: i64,
}

#[hdk_entry_helper]
#[derive(Clone)]
pub struct Attestation {
    pub offer_create_hash: ActionHash,
    /// Proves the offer was fulfilled and who took part.
    pub fulfillment_hash: ActionHash,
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
    /// Required unless the author is the poster: the author's own acceptance.
    pub acceptance_hash: Option<ActionHash>,
    pub body: String,
    pub created_ts: i64,
}

/// Written by the acceptor when work starts.
#[hdk_entry_helper]
#[derive(Clone)]
pub struct ProgressMark {
    pub offer_create_hash: ActionHash,
    pub acceptance_hash: ActionHash,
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
    #[entry_type(required_validations = 5)]
    ProgressMark(ProgressMark),
}

/// `PathParent` is used only for `Path::typed` segment links. Append new types at the end.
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
    OfferToProgress,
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

fn valid() -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Valid)
}

fn invalid(reason: &str) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(reason.into()))
}

/// Return early with "Invalid" unless the condition holds.
macro_rules! require {
    ($cond:expr, $reason:expr) => {
        if !$cond {
            return invalid($reason);
        }
    };
}

/// Unwrap an `Option`, or return early with "Invalid".
macro_rules! require_some {
    ($opt:expr, $reason:expr) => {
        match $opt {
            Some(v) => v,
            None => return invalid($reason),
        }
    };
}

/// Decode by the action's declared entry type. Several entries share the same fields, so
/// decoding by shape alone would let a `HelpInterest` pass as an `Acceptance`.
fn decode_entry(entry_type: &EntryType, entry: &Entry) -> ExternResult<Option<EntryTypes>> {
    let EntryType::App(def) = entry_type else {
        return Ok(None);
    };
    match EntryTypes::deserialize_from_type(def.zome_index, def.entry_index, entry) {
        Ok(decoded) => Ok(decoded),
        Err(err) if is_host_error(&err) => Err(err),
        Err(_) => Ok(None),
    }
}

/// Host errors are not the author's fault (e.g. a dependency is still being fetched), so they
/// must propagate and be retried instead of condemning the op.
fn is_host_error(err: &WasmError) -> bool {
    matches!(
        err.error,
        WasmErrorInner::Host(_) | WasmErrorInner::HostShortCircuit(_)
    )
}

struct Referenced {
    author: AgentPubKey,
    is_create: bool,
    entry: EntryTypes,
}

/// Fetch a valid record this op depends on. `None` means it is not one of our entries.
fn referenced(hash: &ActionHash) -> ExternResult<Option<Referenced>> {
    let record = must_get_valid_record(hash.clone())?;
    let (Some(entry_type), RecordEntry::Present(entry)) =
        (record.action().entry_type(), record.entry())
    else {
        return Ok(None);
    };
    Ok(decode_entry(entry_type, entry)?.map(|entry| Referenced {
        author: record.action().author().clone(),
        is_create: matches!(record.action().data, ActionData::Create(_)),
        entry,
    }))
}

/// Author of the offer whose **create** action is `hash`.
fn offer_author(hash: &ActionHash) -> ExternResult<Option<AgentPubKey>> {
    Ok(match referenced(hash)? {
        Some(Referenced {
            author,
            is_create: true,
            entry: EntryTypes::OfferOrNeed(_),
        }) => Some(author),
        _ => None,
    })
}

fn neighborhood_author(hash: &ActionHash) -> ExternResult<Option<AgentPubKey>> {
    Ok(match referenced(hash)? {
        Some(Referenced {
            author,
            entry: EntryTypes::Neighborhood(_),
            ..
        }) => Some(author),
        _ => None,
    })
}

/// Author of the acceptance at `hash`, if it is for this offer.
fn acceptor_of(hash: &ActionHash, offer: &ActionHash) -> ExternResult<Option<AgentPubKey>> {
    Ok(match referenced(hash)? {
        Some(Referenced {
            author,
            entry: EntryTypes::Acceptance(a),
            ..
        }) if &a.offer_create_hash == offer => Some(author),
        _ => None,
    })
}

/// Has this author already created an entry of the same type that matches? Walks the author's
/// chain back from this action, so every validator reaches the same answer.
fn already_created(
    action: &TypedAction<CreateData>,
    matches: impl Fn(&EntryTypes) -> bool,
) -> ExternResult<bool> {
    // Only the genesis action has no predecessor, and then there is nothing earlier to find.
    let Some(prev_action) = action.prev_action() else {
        return Ok(false);
    };
    let activity = must_get_agent_activity(
        action.author().clone(),
        ChainFilter::new(prev_action.clone()),
    )?;
    for item in activity {
        let ActionData::Create(earlier) = &item.action.action().data else {
            continue;
        };
        if earlier.entry_type != action.entry_type {
            continue;
        }
        let entry = must_get_entry(earlier.entry_hash.clone())?;
        if let Some(decoded) = decode_entry(&earlier.entry_type, entry.as_content())? {
            if matches(&decoded) {
                return Ok(true);
            }
        }
    }
    Ok(false)
}

fn validate_create(
    app_entry: EntryTypes,
    action: &TypedAction<CreateData>,
) -> ExternResult<ValidateCallbackResult> {
    let author = action.author();
    match app_entry {
        EntryTypes::OfferOrNeed(o) => {
            require!(o.status == STATUS_OPEN, "new offer must start Open");
            validate_offer_fields(&o)
        }
        EntryTypes::Neighborhood(n) => validate_neighborhood_fields(&n),
        EntryTypes::NeighborhoodMembership(m) => {
            let organizer = require_some!(
                neighborhood_author(&m.neighborhood_root_hash)?,
                "membership must reference a neighborhood"
            );
            require!(
                m.role != "organizer" || author == &organizer,
                "only the neighborhood creator can be its organizer"
            );
            validate_membership_fields(&m)
        }
        EntryTypes::CategoryPreset(c) => {
            let organizer = require_some!(
                neighborhood_author(&c.neighborhood_root_hash)?,
                "category must reference a neighborhood"
            );
            require!(author == &organizer, "only the organizer can manage categories");
            validate_category_fields(&c)
        }
        EntryTypes::Acceptance(a) => {
            require!(a.created_ts > 0, "acceptance timestamp");
            let poster = require_some!(
                offer_author(&a.offer_create_hash)?,
                "acceptance must reference an offer"
            );
            require!(author != &poster, "cannot accept your own offer");
            valid()
        }
        EntryTypes::ProgressMark(p) => {
            require!(
                acceptor_of(&p.acceptance_hash, &p.offer_create_hash)?.as_ref() == Some(author),
                "only the acceptor can mark progress"
            );
            valid()
        }
        EntryTypes::FulfillmentNote(f) => {
            require!(f.note.len() <= NOTE_MAX, "note too long");
            let acceptor = require_some!(
                acceptor_of(&f.acceptance_hash, &f.offer_create_hash)?,
                "fulfillment must reference an acceptance of this offer"
            );
            require!(
                author == &acceptor || offer_author(&f.offer_create_hash)?.as_ref() == Some(author),
                "only the poster or acceptor can fulfill"
            );
            valid()
        }
        EntryTypes::Attestation(a) => {
            require!(
                a.kind == ATTEST_KIND_SHOWED_UP || a.kind == ATTEST_KIND_ACCURATE,
                "attestation kind"
            );
            require!(a.stars <= 5, "stars out of bounds");
            require!(a.note.len() <= NOTE_MAX, "note too long");
            let fulfillment = match referenced(&a.fulfillment_hash)? {
                Some(Referenced {
                    entry: EntryTypes::FulfillmentNote(f),
                    ..
                }) if f.offer_create_hash == a.offer_create_hash => f,
                _ => return invalid("attestation must reference a fulfillment of this offer"),
            };
            require!(
                acceptor_of(&fulfillment.acceptance_hash, &a.offer_create_hash)?.as_ref()
                    == Some(author)
                    || offer_author(&a.offer_create_hash)?.as_ref() == Some(author),
                "only the poster or acceptor can attest"
            );
            require!(
                !already_created(action, |e| matches!(
                    e, EntryTypes::Attestation(x) if x.offer_create_hash == a.offer_create_hash
                ))?,
                "already attested to this offer"
            );
            valid()
        }
        EntryTypes::HelpInterest(h) => {
            require!(h.created_ts > 0, "help interest timestamp");
            require!(
                offer_author(&h.offer_create_hash)?.is_some(),
                "help interest must reference an offer"
            );
            valid()
        }
        EntryTypes::Report(r) => {
            require!(
                !r.reason.is_empty() && r.reason.len() <= REASON_MAX,
                "report reason"
            );
            require!(
                offer_author(&r.offer_create_hash)?.is_some(),
                "report must reference an offer"
            );
            require!(
                !already_created(action, |e| matches!(
                    e, EntryTypes::Report(x) if x.offer_create_hash == r.offer_create_hash
                ))?,
                "already reported this offer"
            );
            valid()
        }
        EntryTypes::ThreadReply(t) => {
            require!(
                !t.body.is_empty() && t.body.len() <= NOTE_MAX,
                "thread reply length"
            );
            let poster = require_some!(
                offer_author(&t.offer_create_hash)?,
                "reply must reference an offer"
            );
            if author != &poster {
                let acceptance = require_some!(
                    t.acceptance_hash,
                    "only the poster can reply without an acceptance"
                );
                require!(
                    acceptor_of(&acceptance, &t.offer_create_hash)?.as_ref() == Some(author),
                    "only the poster or acceptor can reply"
                );
            }
            valid()
        }
    }
}

fn validate_update(
    app_entry: EntryTypes,
    action: &TypedAction<UpdateData>,
) -> ExternResult<ValidateCallbackResult> {
    let original = require_some!(
        referenced(&action.original_action_address)?,
        "updated record is not a known entry"
    );
    require!(
        &original.author == action.author(),
        "only the original author can update an entry"
    );
    match (original.entry, app_entry) {
        (EntryTypes::OfferOrNeed(old), EntryTypes::OfferOrNeed(new)) => {
            require!(
                old.status == STATUS_OPEN && new.status == STATUS_CANCELLED,
                "invalid status transition"
            );
            // Compare the whole entry, so a field added later is locked by default.
            let expected = OfferOrNeed {
                status: STATUS_CANCELLED,
                ..old
            };
            require!(new == expected, "immutable offer fields changed");
            valid()
        }
        (EntryTypes::CategoryPreset(old), EntryTypes::CategoryPreset(new)) => {
            require!(
                old.neighborhood_root_hash == new.neighborhood_root_hash
                    && old.key == new.key
                    && old.created_ts == new.created_ts,
                "immutable category fields changed"
            );
            validate_category_fields(&new)
        }
        _ => invalid("only OfferOrNeed and CategoryPreset are updatable"),
    }
}

fn validate_create_link(
    link_type: LinkTypes,
    action: &TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    let author = action.author();
    // Path segments join two path hashes; there is no record behind them to check.
    if link_type == LinkTypes::PathParent {
        return valid();
    }
    let target_hash = require_some!(
        action.target_address.clone().into_action_hash(),
        "link target must be an action hash"
    );
    let target = require_some!(referenced(&target_hash)?, "link target is not a known entry");
    require!(target.is_create, "link target must be a create action");
    require!(
        &target.author == author,
        "only the author of an entry can link to it"
    );

    let (expected_base, needs_agent_tag): (AnyLinkableHash, bool) = match (link_type, target.entry)
    {
        (LinkTypes::AnchorToOffer, EntryTypes::OfferOrNeed(_)) => {
            (Path::from(OFFERS_PATH).path_entry_hash()?.into(), false)
        }
        (LinkTypes::AnchorToNeighborhood, EntryTypes::Neighborhood(_)) => {
            (Path::from(NEIGHBORHOODS_PATH).path_entry_hash()?.into(), false)
        }
        (LinkTypes::NeighborhoodJoinCode, EntryTypes::Neighborhood(n)) => {
            (join_code_path(&n.join_code).path_entry_hash()?.into(), false)
        }
        (LinkTypes::NeighborhoodToCategory, EntryTypes::CategoryPreset(c)) => {
            (c.neighborhood_root_hash.into(), false)
        }
        (LinkTypes::NeighborhoodToMembership, EntryTypes::NeighborhoodMembership(m)) => {
            (m.neighborhood_root_hash.into(), false)
        }
        (LinkTypes::OfferToAcceptance, EntryTypes::Acceptance(a)) => {
            (a.offer_create_hash.into(), false)
        }
        (LinkTypes::OfferToProgress, EntryTypes::ProgressMark(p)) => {
            (p.offer_create_hash.into(), false)
        }
        (LinkTypes::OfferToFulfillment, EntryTypes::FulfillmentNote(f)) => {
            (f.offer_create_hash.into(), false)
        }
        (LinkTypes::OfferToAttestation, EntryTypes::Attestation(a)) => {
            (a.offer_create_hash.into(), true)
        }
        (LinkTypes::OfferToHelpInterest, EntryTypes::HelpInterest(h)) => {
            (h.offer_create_hash.into(), false)
        }
        (LinkTypes::OfferToReport, EntryTypes::Report(r)) => (r.offer_create_hash.into(), true),
        (LinkTypes::OfferToThreadReply, EntryTypes::ThreadReply(t)) => {
            (t.offer_create_hash.into(), false)
        }
        _ => return invalid("link type does not match its target entry"),
    };
    require!(action.base_address == expected_base, "link base does not match its target");
    require!(
        !needs_agent_tag || action.tag == agent_link_tag(author),
        "link tag must be the author's 16-byte key prefix"
    );
    valid()
}

/// Links and entries can only be removed by whoever created them.
fn validate_removal(removed: &ActionHash, author: &AgentPubKey) -> ExternResult<ValidateCallbackResult> {
    require!(
        must_get_action(removed.clone())?.action().author() == author,
        "only the original author can delete"
    );
    valid()
}

#[hdk_extern]
fn genesis_self_check(_data: GenesisSelfCheckData) -> ExternResult<ValidateCallbackResult> {
    valid()
}

/// Each action reaches several authorities as different ops. The same rule runs for each of
/// them, so no authority serves a record that another one would reject.
#[hdk_extern]
fn validate(op: Op) -> ExternResult<ValidateCallbackResult> {
    let flat = match op.flattened::<EntryTypes, LinkTypes>() {
        Ok(f) => f,
        Err(err) if is_host_error(&err) => return Err(err),
        Err(err) => return invalid(&format!("malformed op: {err}")),
    };

    match flat {
        FlatOp::CreateEntry(OpEntry::CreateEntry { app_entry, action })
        | FlatOp::CreateRecord(OpRecord::CreateEntry { app_entry, action }) => {
            validate_create(app_entry, &action)
        }
        FlatOp::CreateEntry(OpEntry::UpdateEntry { app_entry, action })
        | FlatOp::CreateRecord(OpRecord::UpdateEntry { app_entry, action })
        | FlatOp::Update(OpUpdate::Entry { app_entry, action }) => {
            validate_update(app_entry, &action)
        }
        FlatOp::Link(OpLink::CreateLink { link_type, action })
        | FlatOp::CreateRecord(OpRecord::CreateLink { link_type, action }) => {
            validate_create_link(link_type, &action)
        }
        FlatOp::Link(OpLink::DeleteLink { action, .. })
        | FlatOp::CreateRecord(OpRecord::DeleteLink { action }) => {
            validate_removal(&action.link_add_address, action.author())
        }
        FlatOp::Delete(OpDelete { action })
        | FlatOp::CreateRecord(OpRecord::DeleteEntry { action }) => {
            validate_removal(&action.deletes_address, action.author())
        }
        _ => valid(),
    }
}
