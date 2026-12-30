use covenant_integrity::*;
use hdk::prelude::*;
use std::collections::{HashMap, HashSet};

/// Decode a record by its declared entry type. `None` for anything that is not one of our
/// entries, so one unexpected record can never abort a whole listing.
fn decode_record(record: &Record) -> Option<EntryTypes> {
    let RecordEntry::Present(entry) = record.entry() else {
        return None;
    };
    let Some(EntryType::App(def)) = record.action().entry_type() else {
        return None;
    };
    EntryTypes::deserialize_from_type(def.zome_index, def.entry_index, entry)
        .ok()
        .flatten()
}

fn neighborhood_from_record(record: &Record) -> Option<Neighborhood> {
    match decode_record(record) {
        Some(EntryTypes::Neighborhood(n)) => Some(n),
        _ => None,
    }
}

fn category_from_record(record: &Record) -> Option<CategoryPreset> {
    match decode_record(record) {
        Some(EntryTypes::CategoryPreset(c)) => Some(c),
        _ => None,
    }
}

fn guest_error(message: &str) -> WasmError {
    wasm_error!(WasmErrorInner::Guest(message.into()))
}

#[derive(Serialize, Deserialize, Debug)]
pub struct OfferOrNeedInput {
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
}

#[derive(Serialize, Deserialize, Debug)]
pub struct OfferSummary {
    /// Create (root) action hash for this offer; pass this to accept/fulfill/attest APIs.
    pub root_action_hash: ActionHash,
    pub offer: OfferOrNeed,
    /// Agent who created the root offer (for UI: hide “accept” on own posts).
    pub author: AgentPubKey,
    /// The neighbor who picked this up, once accepted.
    #[serde(default)]
    pub acceptor: Option<AgentPubKey>,
    pub attestation_count: usize,
    #[serde(default)]
    pub response_count: usize,
    #[serde(default)]
    pub help_interest_count: usize,
    #[serde(default)]
    pub my_help_interest: bool,
    #[serde(default)]
    pub average_stars: Option<f64>,
    #[serde(default)]
    pub helpful_count: usize,
    #[serde(default)]
    pub showed_up_count: usize,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct OfferQueryInput {
    #[serde(default)]
    pub region_filter: Option<String>,
    #[serde(default)]
    pub neighborhood_root_hash: Option<ActionHash>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct NeighborhoodInput {
    pub name: String,
    #[serde(default)]
    pub description: String,
    pub area: String,
    #[serde(default)]
    pub join_code: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct NeighborhoodSummary {
    pub root_action_hash: ActionHash,
    pub neighborhood: Neighborhood,
    pub organizer: AgentPubKey,
    pub member_count: usize,
    pub category_count: usize,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct JoinNeighborhoodInput {
    pub join_code: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct CategoryPresetInput {
    pub neighborhood_root_hash: ActionHash,
    pub label: String,
    #[serde(default)]
    pub key: String,
    #[serde(default)]
    pub sort_order: i32,
    #[serde(default)]
    pub hidden: bool,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct CategoryPresetUpdateInput {
    pub category_root_hash: ActionHash,
    pub label: String,
    pub sort_order: i32,
    #[serde(default)]
    pub hidden: bool,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct CategoryPresetSummary {
    pub root_action_hash: ActionHash,
    pub category: CategoryPreset,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct AttestationInput {
    pub offer_root_hash: ActionHash,
    pub kind: u8,
    pub note: String,
    #[serde(default)]
    pub stars: u8,
    #[serde(default)]
    pub helpful: bool,
    #[serde(default)]
    pub showed_up: bool,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ReportInput {
    pub offer_root_hash: ActionHash,
    pub reason: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct MarkFulfilledInput {
    pub offer_root_hash: ActionHash,
    pub note: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct AcceptanceSummary {
    pub created_ts: i64,
    pub acceptor: AgentPubKey,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct FulfillmentSummary {
    pub note: String,
    pub created_ts: i64,
    pub author: AgentPubKey,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct AttestationSummary {
    pub kind: u8,
    pub note: String,
    pub stars: u8,
    pub helpful: bool,
    pub showed_up: bool,
    pub created_ts: i64,
    pub author: AgentPubKey,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct AttestorRank {
    pub author: AgentPubKey,
    pub count: usize,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ThreadReplyInput {
    pub offer_root_hash: ActionHash,
    pub body: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ThreadReplySummary {
    pub body: String,
    pub created_ts: i64,
    pub author: AgentPubKey,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct HelpInterestSummary {
    pub count: usize,
    pub mine: bool,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct CoordinatorStats {
    pub open_total: usize,
    pub open_offers: usize,
    pub open_needs: usize,
    pub open_crisis: usize,
    pub accepted_in_flight: usize,
    pub fulfilled: usize,
    pub cancelled: usize,
    pub attestation_entries_total: usize,
    /// Index 0 = oldest week in 12-week window, 11 = current week.
    #[serde(default)]
    pub attestation_weeks_12: Vec<usize>,
    #[serde(default)]
    pub attestor_leaderboard: Vec<AttestorRank>,
    #[serde(default)]
    pub avg_accept_hours: Option<f64>,
    #[serde(default)]
    pub hours_since_last_post: Option<u64>,
    #[serde(default)]
    pub hours_oldest_open_need: Option<u64>,
}

// Every device keeps a full copy of the board, and gossip brings in what others write. So reads
// use the local copy: asking the network instead makes the whole board wait for a neighbor whose
// computer happens to be off. Only a join code that is unknown here is looked up on the network.
//
// The local copy also returns data that this device has rejected or not checked yet. Everything
// from others therefore goes through `checked_record` and `checked_links`.

/// A record from the local copy, if it passed validation or is this agent's own.
fn checked_record(hash: ActionHash) -> ExternResult<Option<RecordDetails>> {
    let Some(Details::Record(mut details)) = get_details(hash, GetOptions::local())? else {
        return Ok(None);
    };
    let author = details.record.action().author().clone();
    if details.validation_status != ValidationStatus::Valid
        && author != agent_info()?.agent_initial_pubkey
    {
        return Ok(None);
    }
    // Only the author can change or delete a record, so attempts by others do not count.
    details.deletes.retain(|d| d.action().author() == &author);
    details.updates.retain(|u| u.action().author() == &author);
    Ok(Some(details))
}

/// Links from the local copy that passed validation and that their author has not removed.
fn checked_links(query: LinkQuery) -> ExternResult<Vec<Link>> {
    let mut links = Vec::new();
    for (create, deletes) in get_links_details(query, GetStrategy::Local)?.into_inner() {
        let action = create.action();
        let author = action.author();
        if deletes.iter().any(|d| d.action().author() == author)
            || checked_record(create.as_hash().clone())?.is_none()
        {
            continue;
        }
        let ActionData::CreateLink(link) = &action.data else {
            continue;
        };
        links.push(Link {
            author: author.clone(),
            base: link.base_address.clone(),
            target: link.target_address.clone(),
            timestamp: action.timestamp(),
            zome_index: link.zome_index,
            link_type: link.link_type,
            tag: link.tag.clone(),
            create_link_hash: create.as_hash().clone(),
        });
    }
    Ok(links)
}

fn local_path(path: Path) -> ExternResult<TypedPath> {
    Ok(path
        .typed(LinkTypes::PathParent)?
        .with_strategy(GetStrategy::Local))
}

/// An unreachable network counts as "not found", so it can neither block creating a neighborhood
/// nor show a technical error to someone joining one.
fn join_code_links(base: EntryHash) -> ExternResult<Vec<Link>> {
    let query = LinkQuery::try_new(base, LinkTypes::NeighborhoodJoinCode)?;
    let local = checked_links(query.clone())?;
    if !local.is_empty() {
        return Ok(local);
    }
    Ok(get_links(query, GetStrategy::Network).unwrap_or_default())
}

fn offers_path() -> ExternResult<TypedPath> {
    local_path(Path::from(OFFERS_PATH))
}

fn neighborhoods_path() -> ExternResult<TypedPath> {
    local_path(Path::from(NEIGHBORHOODS_PATH))
}

fn neighborhood_join_code_path(join_code: &str) -> ExternResult<TypedPath> {
    local_path(join_code_path(join_code))
}

fn my_link_tag() -> ExternResult<LinkTag> {
    Ok(agent_link_tag(&agent_info()?.agent_initial_pubkey))
}

/// A nickname is a link from an agent's key to itself, with the name in the tag. `PathParent` is the
/// only link type validation allows there, and adding one would change the DNA hash and split the
/// network. Validation does not check the tag, so everything is checked when it is read.
const NICKNAME_TAG: &[u8] = b"nickname:";
const NICKNAME_MAX_CHARS: usize = 40;

/// Characters that are invisible or change the reading direction can make one name look like another.
fn is_invisible(c: char) -> bool {
    c.is_control()
        || matches!(c,
            '\u{ad}' | '\u{61c}' | '\u{115f}' | '\u{1160}' | '\u{180e}' | '\u{200b}'..='\u{200f}'
            | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{206f}' | '\u{3164}' | '\u{feff}'
            | '\u{ffa0}' | '\u{fff9}'..='\u{fffb}' | '\u{e0000}'..='\u{e007f}')
}

fn clean_nickname(raw: &str) -> String {
    let visible: String = raw
        .chars()
        .filter(|c| c.is_whitespace() || !is_invisible(*c))
        .collect();
    let words = visible.split_whitespace().collect::<Vec<_>>().join(" ");
    let short: String = words.chars().take(NICKNAME_MAX_CHARS).collect();
    short.trim_end().to_string()
}

/// The names an agent gave itself, newest last. Anyone can link to someone else's key, so links by
/// others are left out.
fn nickname_links(agent: &AgentPubKey) -> ExternResult<Vec<Link>> {
    let query = LinkQuery::try_new(agent.clone(), LinkTypes::PathParent)?
        .tag_prefix(LinkTag::new(NICKNAME_TAG));
    let mut links = checked_links(query)?;
    links.retain(|l| &l.author == agent);
    links.sort_by(|a, b| {
        (a.timestamp, &a.create_link_hash).cmp(&(b.timestamp, &b.create_link_hash))
    });
    Ok(links)
}

fn nickname_from_links(links: &[Link]) -> Option<String> {
    let name = links.last()?.tag.0.strip_prefix(NICKNAME_TAG)?;
    let name = clean_nickname(std::str::from_utf8(name).ok()?);
    (!name.is_empty()).then_some(name)
}

fn now_secs() -> ExternResult<i64> {
    Ok(sys_time()?.as_seconds_and_nanos().0)
}

const DEFAULT_CATEGORY_LABELS: [&str; 10] = [
    "Food",
    "Transport",
    "Childcare",
    "Elder support",
    "Health",
    "Pet care",
    "Home repairs",
    "Tech help",
    "Learning",
    "Community errands",
];

fn slugify_key(label: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for ch in label.chars() {
        let next = if ch.is_ascii_alphanumeric() {
            prev_dash = false;
            ch.to_ascii_lowercase()
        } else {
            if prev_dash {
                continue;
            }
            prev_dash = true;
            '-'
        };
        out.push(next);
    }
    out.trim_matches('-').to_string()
}

fn normalize_join_code(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .map(|c| c.to_ascii_lowercase())
        .collect()
}

/// An accepted offer's acceptance record.
#[derive(Clone)]
struct AcceptedBy {
    hash: ActionHash,
    agent: AgentPubKey,
    created_ts: i64,
}

struct Fulfilled {
    hash: ActionHash,
    author: AgentPubKey,
    note: FulfillmentNote,
}

/// An offer plus everything other neighbors have recorded about it.
///
/// `offer.status` is derived here. The poster's own entry only ever says Open or Cancelled.
struct OfferState {
    root: Record,
    offer: OfferOrNeed,
    author: AgentPubKey,
    acceptance: Option<AcceptedBy>,
    fulfillment: Option<Fulfilled>,
}

impl OfferState {
    fn is_participant(&self, agent: &AgentPubKey) -> bool {
        &self.author == agent || self.acceptance.as_ref().is_some_and(|a| &a.agent == agent)
    }

    fn accepted(&self) -> ExternResult<&AcceptedBy> {
        self.acceptance
            .as_ref()
            .ok_or_else(|| guest_error("no acceptance"))
    }
}

/// Records linked from `base`, oldest first with the hash as tie-break, so every peer that holds
/// the same data sees the same order.
fn linked_records(base: ActionHash, link_type: LinkTypes) -> ExternResult<Vec<Record>> {
    let links = checked_links(LinkQuery::try_new(base, link_type)?)?;
    let hashes: HashSet<ActionHash> = links
        .into_iter()
        .filter_map(|l| l.target.into_action_hash())
        .collect();
    let mut records = Vec::new();
    for hash in hashes {
        if let Some(details) = checked_record(hash)? {
            records.push(details.record);
        }
    }
    records.sort_by(|a, b| {
        (a.action().timestamp(), a.action_address()).cmp(&(b.action().timestamp(), b.action_address()))
    });
    Ok(records)
}

/// The offer's own record and whether the poster cancelled it.
fn get_offer_root(root: ActionHash) -> ExternResult<(Record, OfferOrNeed, bool)> {
    let Some(details) = checked_record(root)? else {
        return Err(guest_error("offer not found"));
    };
    if !details.deletes.is_empty() {
        return Err(guest_error("offer was deleted"));
    }
    let Some(EntryTypes::OfferOrNeed(offer)) = decode_record(&details.record) else {
        return Err(guest_error("not an offer"));
    };
    // The only valid update is the poster cancelling.
    let cancelled = !details.updates.is_empty();
    Ok((details.record, offer, cancelled))
}

fn get_offer_state(root_hash: ActionHash) -> ExternResult<OfferState> {
    let (root, mut offer, cancelled) = get_offer_root(root_hash.clone())?;
    let author = root.action().author().clone();

    let acceptances: Vec<AcceptedBy> = linked_records(root_hash.clone(), LinkTypes::OfferToAcceptance)?
        .iter()
        .filter_map(|record| match decode_record(record) {
            Some(EntryTypes::Acceptance(a)) => Some(AcceptedBy {
                hash: record.action_address().clone(),
                agent: record.action().author().clone(),
                created_ts: a.created_ts,
            }),
            _ => None,
        })
        .collect();
    let fulfillments: Vec<Fulfilled> = if acceptances.is_empty() {
        vec![]
    } else {
        linked_records(root_hash.clone(), LinkTypes::OfferToFulfillment)?
            .iter()
            .filter_map(|record| match decode_record(record) {
                Some(EntryTypes::FulfillmentNote(note)) => Some(Fulfilled {
                    hash: record.action_address().clone(),
                    author: record.action().author().clone(),
                    note,
                }),
                _ => None,
            })
            .collect()
    };

    // Two neighbors can accept while out of touch with each other. Every peer settles on the same
    // one: the acceptance the poster signed off on if there is one, otherwise the earliest.
    let acceptance = fulfillments
        .iter()
        .find(|f| f.author == author)
        .and_then(|f| acceptances.iter().find(|a| a.hash == f.note.acceptance_hash))
        .or_else(|| acceptances.first())
        .cloned();
    let fulfillment = acceptance.as_ref().and_then(|a| {
        fulfillments
            .into_iter()
            .find(|f| f.note.acceptance_hash == a.hash)
    });

    offer.status = if cancelled {
        STATUS_CANCELLED
    } else if fulfillment.is_some() {
        STATUS_FULFILLED
    } else if let Some(accepted) = &acceptance {
        let started = linked_records(root_hash, LinkTypes::OfferToProgress)?
            .iter()
            .any(|record| {
                matches!(
                    decode_record(record),
                    Some(EntryTypes::ProgressMark(p)) if p.acceptance_hash == accepted.hash
                )
            });
        if started {
            STATUS_IN_PROGRESS
        } else {
            STATUS_COMMITTED
        }
    } else {
        STATUS_OPEN
    };

    Ok(OfferState {
        root,
        offer,
        author,
        acceptance,
        fulfillment,
    })
}

fn get_latest_category_record(root: ActionHash) -> ExternResult<Record> {
    let mut current_ah = root;
    loop {
        let Some(rd) = checked_record(current_ah.clone())? else {
            return Err(wasm_error!(WasmErrorInner::Guest("category not found".into())));
        };
        if rd.updates.is_empty() {
            return Ok(rd.record);
        }
        let mut pick: Option<(Timestamp, ActionHash)> = None;
        for sa in rd.updates.iter() {
            let ah = ActionHash::from(sa.as_hash().clone());
            let Some(rec) = checked_record(ah.clone())?.map(|d| d.record) else {
                continue;
            };
            if category_from_record(&rec).is_none() {
                continue;
            }
            let ts = rec.action().timestamp();
            let better = match &pick {
                None => true,
                Some((t0, _)) => ts >= *t0,
            };
            if better {
                pick = Some((ts, ah));
            }
        }
        let Some((_, next_ah)) = pick else {
            return Ok(rd.record);
        };
        current_ah = next_ah;
    }
}

fn neighborhood_member_count(neighborhood_root_hash: ActionHash) -> ExternResult<usize> {
    let q = LinkQuery::try_new(neighborhood_root_hash, LinkTypes::NeighborhoodToMembership)?;
    Ok(checked_links(q)?.len())
}

fn gather_help_interest_authors(offer_root_hash: ActionHash) -> ExternResult<Vec<AgentPubKey>> {
    let mut authors = Vec::new();
    for record in linked_records(offer_root_hash, LinkTypes::OfferToHelpInterest)? {
        let author = record.action().author().clone();
        if !authors.contains(&author) {
            authors.push(author);
        }
    }
    Ok(authors)
}

fn help_interest_summary(offer_root_hash: ActionHash) -> ExternResult<HelpInterestSummary> {
    let me = agent_info()?.agent_initial_pubkey;
    let authors = gather_help_interest_authors(offer_root_hash)?;
    Ok(HelpInterestSummary {
        count: authors.len(),
        mine: authors.iter().any(|author| author == &me),
    })
}

fn neighborhood_category_count(neighborhood_root_hash: ActionHash) -> ExternResult<usize> {
    let q = LinkQuery::try_new(neighborhood_root_hash, LinkTypes::NeighborhoodToCategory)?;
    Ok(checked_links(q)?.len())
}

fn neighborhood_organizer_agent(root: ActionHash) -> ExternResult<AgentPubKey> {
    let record = must_get_valid_record(root)?;
    Ok(record.action().author().clone())
}

fn assert_neighborhood_organizer(neighborhood_root_hash: ActionHash) -> ExternResult<()> {
    let me = agent_info()?.agent_initial_pubkey;
    let organizer = neighborhood_organizer_agent(neighborhood_root_hash)?;
    if organizer != me {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "only organizer can manage categories".into(),
        )));
    }
    Ok(())
}

fn gather_category_presets(
    neighborhood_root_hash: ActionHash,
) -> ExternResult<Vec<CategoryPresetSummary>> {
    let q = LinkQuery::try_new(
        neighborhood_root_hash.clone(),
        LinkTypes::NeighborhoodToCategory,
    )?;
    let links = checked_links(q)?;
    let mut out = Vec::new();
    for l in links {
        let Some(ah) = l.target.into_action_hash() else {
            continue;
        };
        let rec = match get_latest_category_record(ah.clone()) {
            Ok(r) => r,
            Err(_) => continue,
        };
        let Some(category) = category_from_record(&rec) else {
            continue;
        };
        out.push(CategoryPresetSummary {
            root_action_hash: ah,
            category,
        });
    }
    out.sort_by(|a, b| {
        a.category
            .sort_order
            .cmp(&b.category.sort_order)
            .then(a.category.label.cmp(&b.category.label))
    });
    Ok(out)
}

fn upsert_membership(neighborhood_root_hash: ActionHash, role: &str) -> ExternResult<ActionHash> {
    let membership = NeighborhoodMembership {
        neighborhood_root_hash: neighborhood_root_hash.clone(),
        role: role.to_string(),
        created_ts: now_secs()?,
    };
    let ah = create_entry(&EntryTypes::NeighborhoodMembership(membership))?;
    create_link(
        neighborhood_root_hash,
        ah.clone(),
        LinkTypes::NeighborhoodToMembership,
        (),
    )?;
    Ok(ah)
}

fn offer_reputation_stats(atts: &[AttestationSummary]) -> (usize, Option<f64>, usize, usize) {
    let total = atts.len();
    let mut star_sum = 0u64;
    let mut star_count = 0usize;
    let mut helpful_count = 0usize;
    let mut showed_up_count = 0usize;
    for a in atts {
        if a.stars > 0 {
            star_sum += a.stars as u64;
            star_count += 1;
        }
        if a.helpful {
            helpful_count += 1;
        }
        if a.showed_up {
            showed_up_count += 1;
        }
    }
    let average_stars = if star_count > 0 {
        Some(star_sum as f64 / star_count as f64)
    } else {
        None
    };
    (total, average_stars, helpful_count, showed_up_count)
}

fn summarize_offer(state: OfferState) -> ExternResult<OfferSummary> {
    let root_action_hash = state.root.action_address().clone();
    let atts = gather_attestation_summaries(&state)?;
    let (attestation_count, average_stars, helpful_count, showed_up_count) =
        offer_reputation_stats(&atts);
    let response_count =
        usize::from(state.acceptance.is_some()) + gather_thread_replies(&state)?.len();
    let help_interest = help_interest_summary(root_action_hash.clone())?;
    Ok(OfferSummary {
        root_action_hash,
        offer: state.offer,
        author: state.author,
        acceptor: state.acceptance.map(|a| a.agent),
        attestation_count,
        response_count,
        help_interest_count: help_interest.count,
        my_help_interest: help_interest.mine,
        average_stars,
        helpful_count,
        showed_up_count,
    })
}

/// Bucket index 0 = oldest week in the 12-week window, 11 = current week.
fn attestation_week_bucket_12(now: i64, created_ts: i64) -> Option<usize> {
    let age = now.saturating_sub(created_ts);
    if age < 0 {
        return None;
    }
    let w = 7_i64 * 86_400;
    let bi = (age / w) as usize;
    if bi > 11 {
        return None;
    }
    Some(11 - bi)
}

fn acceptance_summary(state: &OfferState) -> Option<AcceptanceSummary> {
    state.acceptance.as_ref().map(|a| AcceptanceSummary {
        created_ts: a.created_ts,
        acceptor: a.agent.clone(),
    })
}

/// Attestations by the poster and the settled acceptor, at most one each.
fn gather_attestation_summaries(state: &OfferState) -> ExternResult<Vec<AttestationSummary>> {
    if state.acceptance.is_none() {
        return Ok(vec![]);
    }
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for record in linked_records(state.root.action_address().clone(), LinkTypes::OfferToAttestation)? {
        let author = record.action().author().clone();
        if !state.is_participant(&author) {
            continue;
        }
        let Some(EntryTypes::Attestation(att)) = decode_record(&record) else {
            continue;
        };
        if !seen.insert(author.clone()) {
            continue;
        }
        out.push(AttestationSummary {
            kind: att.kind,
            note: att.note,
            stars: att.stars,
            helpful: att.helpful,
            showed_up: att.showed_up,
            created_ts: att.created_ts,
            author,
        });
    }
    out.sort_by_key(|a| a.created_ts);
    Ok(out)
}

fn gather_thread_replies(state: &OfferState) -> ExternResult<Vec<ThreadReplySummary>> {
    let mut out: Vec<ThreadReplySummary> =
        linked_records(state.root.action_address().clone(), LinkTypes::OfferToThreadReply)?
            .iter()
            .filter(|record| state.is_participant(record.action().author()))
            .filter_map(|record| match decode_record(record) {
                Some(EntryTypes::ThreadReply(t)) => Some(ThreadReplySummary {
                    body: t.body,
                    created_ts: t.created_ts,
                    author: record.action().author().clone(),
                }),
                _ => None,
            })
            .collect();
    out.sort_by_key(|r| r.created_ts);
    Ok(out)
}

/// The acceptance to cite in a reply: `None` for the poster.
fn thread_reply_acceptance(state: &OfferState) -> ExternResult<Option<ActionHash>> {
    let me = agent_info()?.agent_initial_pubkey;
    if state.offer.status == STATUS_CANCELLED {
        return Err(guest_error("thread closed on cancelled offer"));
    }
    if state.author == me {
        return Ok(None);
    }
    match &state.acceptance {
        None => Err(guest_error("only the poster can reply before someone accepts")),
        Some(a) if a.agent == me => Ok(Some(a.hash.clone())),
        Some(_) => Err(guest_error("only poster or acceptor can reply on this thread")),
    }
}

#[hdk_extern]
fn init(_: ()) -> ExternResult<InitCallbackResult> {
    Ok(InitCallbackResult::Pass)
}

/// Shares the name neighbors see. Does nothing if it is already the current one.
#[hdk_extern]
fn set_nickname(name: String) -> ExternResult<()> {
    let name = clean_nickname(&name);
    if name.is_empty() {
        return Err(guest_error("type a nickname first"));
    }
    let me = agent_info()?.agent_initial_pubkey;
    let old = nickname_links(&me)?;
    if nickname_from_links(&old).as_ref() == Some(&name) {
        return Ok(());
    }
    let tag = LinkTag::new([NICKNAME_TAG, name.as_bytes()].concat());
    create_link(me.clone(), me, LinkTypes::PathParent, tag)?;
    for link in old {
        delete_link(link.create_link_hash, GetOptions::local())?;
    }
    Ok(())
}

/// One answer per agent, in the same order. `None` for someone who has not shared a name.
#[hdk_extern]
fn get_nicknames(agents: Vec<AgentPubKey>) -> ExternResult<Vec<Option<String>>> {
    agents
        .iter()
        .map(|agent| Ok(nickname_from_links(&nickname_links(agent)?)))
        .collect()
}

#[hdk_extern]
fn create_neighborhood(input: NeighborhoodInput) -> ExternResult<ActionHash> {
    let now = now_secs()?;
    let join_code = if input.join_code.trim().is_empty() {
        format!("{}-{}", slugify_key(&input.name), now)
    } else {
        normalize_join_code(&input.join_code)
    };
    if join_code.is_empty() {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "join code required".into(),
        )));
    }
    let join_path = neighborhood_join_code_path(&join_code)?;
    join_path.ensure()?;
    let join_base = join_path.path_entry_hash()?;
    if !join_code_links(join_base.clone())?.is_empty() {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "join code already exists".into(),
        )));
    }

    let neighborhood = Neighborhood {
        name: input.name,
        description: input.description,
        area: input.area,
        join_code,
        created_ts: now,
    };
    let ah = create_entry(&EntryTypes::Neighborhood(neighborhood))?;
    let path = neighborhoods_path()?;
    path.ensure()?;
    let base = path.path_entry_hash()?;
    create_link(base, ah.clone(), LinkTypes::AnchorToNeighborhood, ())?;
    create_link(join_base, ah.clone(), LinkTypes::NeighborhoodJoinCode, ())?;
    let _ = upsert_membership(ah.clone(), "organizer")?;

    for (index, label) in DEFAULT_CATEGORY_LABELS.iter().enumerate() {
        let category = CategoryPreset {
            neighborhood_root_hash: ah.clone(),
            key: slugify_key(label),
            label: (*label).to_string(),
            sort_order: index as i32,
            hidden: false,
            created_ts: now,
        };
        let category_ah = create_entry(&EntryTypes::CategoryPreset(category))?;
        create_link(
            ah.clone(),
            category_ah,
            LinkTypes::NeighborhoodToCategory,
            (),
        )?;
    }
    Ok(ah)
}

#[hdk_extern]
fn list_neighborhoods(_: ()) -> ExternResult<Vec<NeighborhoodSummary>> {
    let base = neighborhoods_path()?.path_entry_hash()?;
    let q = LinkQuery::try_new(base, LinkTypes::AnchorToNeighborhood)?;
    let links = checked_links(q)?;
    let mut out = Vec::new();
    for l in links {
        let Some(ah) = l.target.into_action_hash() else {
            continue;
        };
        let Some(rec) = checked_record(ah.clone())?.map(|d| d.record) else {
            continue;
        };
        let Some(neighborhood) = neighborhood_from_record(&rec) else {
            continue;
        };
        out.push(NeighborhoodSummary {
            root_action_hash: ah.clone(),
            neighborhood,
            organizer: rec.action().author().clone(),
            member_count: neighborhood_member_count(ah.clone())?,
            category_count: neighborhood_category_count(ah.clone())?,
        });
    }
    out.sort_by(|a, b| {
        b.neighborhood
            .created_ts
            .cmp(&a.neighborhood.created_ts)
            .then(a.neighborhood.name.cmp(&b.neighborhood.name))
    });
    Ok(out)
}

#[hdk_extern]
fn join_neighborhood_by_code(input: JoinNeighborhoodInput) -> ExternResult<ActionHash> {
    let code = normalize_join_code(&input.join_code);
    let join_path = neighborhood_join_code_path(&code)?;
    let links = join_code_links(join_path.path_entry_hash()?)?;
    let Some(first) = links.first() else {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "join code not found".into(),
        )));
    };
    let neighborhood_root_hash = first
        .target
        .clone()
        .into_action_hash()
        .ok_or(wasm_error!(WasmErrorInner::Guest("invalid neighborhood target".into())))?;
    let _ = upsert_membership(neighborhood_root_hash.clone(), "member")?;
    Ok(neighborhood_root_hash)
}

#[hdk_extern]
fn list_category_presets(neighborhood_root_hash: ActionHash) -> ExternResult<Vec<CategoryPresetSummary>> {
    gather_category_presets(neighborhood_root_hash)
}

#[hdk_extern]
fn create_category_preset(input: CategoryPresetInput) -> ExternResult<ActionHash> {
    assert_neighborhood_organizer(input.neighborhood_root_hash.clone())?;
    let now = now_secs()?;
    let key = if input.key.trim().is_empty() {
        slugify_key(&input.label)
    } else {
        slugify_key(&input.key)
    };
    let category = CategoryPreset {
        neighborhood_root_hash: input.neighborhood_root_hash.clone(),
        key,
        label: input.label,
        sort_order: input.sort_order,
        hidden: input.hidden,
        created_ts: now,
    };
    let ah = create_entry(&EntryTypes::CategoryPreset(category))?;
    create_link(
        input.neighborhood_root_hash,
        ah.clone(),
        LinkTypes::NeighborhoodToCategory,
        (),
    )?;
    Ok(ah)
}

#[hdk_extern]
fn update_category_preset(input: CategoryPresetUpdateInput) -> ExternResult<ActionHash> {
    let record = get_latest_category_record(input.category_root_hash.clone())?;
    let category =
        category_from_record(&record).ok_or_else(|| guest_error("category not found"))?;
    assert_neighborhood_organizer(category.neighborhood_root_hash.clone())?;
    let next = CategoryPreset {
        neighborhood_root_hash: category.neighborhood_root_hash,
        key: category.key,
        label: input.label,
        sort_order: input.sort_order,
        hidden: input.hidden,
        created_ts: category.created_ts,
    };
    update_entry(record.action_address().clone(), &EntryTypes::CategoryPreset(next))
}

#[hdk_extern]
fn create_offer_or_need(input: OfferOrNeedInput) -> ExternResult<ActionHash> {
    let now = now_secs()?;
    let offer = OfferOrNeed {
        kind: input.kind,
        crisis_mode: input.crisis_mode,
        urgency_level: input.urgency_level,
        region_code: input.region_code,
        location_label: input.location_label,
        location_lat: input.location_lat,
        location_lng: input.location_lng,
        title: input.title,
        body: input.body,
        contact_hint: input.contact_hint,
        tags: input.tags,
        category_key: input.category_key,
        neighborhood_root_hash: input.neighborhood_root_hash,
        recurring: input.recurring,
        recurring_details: input.recurring_details,
        scheduled_for_ts: input.scheduled_for_ts,
        expires_ts: input.expires_ts,
        status: STATUS_OPEN,
        created_ts: now,
    };
    let ah = create_entry(&EntryTypes::OfferOrNeed(offer))?;
    let path = offers_path()?;
    path.ensure()?;
    let base = path.path_entry_hash()?;
    create_link(base, ah.clone(), LinkTypes::AnchorToOffer, ())?;
    Ok(ah)
}

fn gather_offer_summaries(
    only_open: bool,
    region_filter: Option<String>,
    neighborhood_root_hash: Option<ActionHash>,
) -> ExternResult<Vec<OfferSummary>> {
    let base = offers_path()?.path_entry_hash()?;
    let q = LinkQuery::try_new(base, LinkTypes::AnchorToOffer)?;
    let links = checked_links(q)?;
    let roots: HashSet<ActionHash> = links
        .into_iter()
        .filter_map(|l| l.target.into_action_hash())
        .collect();
    let mut out = Vec::new();
    for root in roots {
        let Ok(state) = get_offer_state(root) else {
            continue;
        };
        if only_open && state.offer.status != STATUS_OPEN {
            continue;
        }
        if region_filter
            .as_ref()
            .is_some_and(|r| r != &state.offer.region_code)
        {
            continue;
        }
        if neighborhood_root_hash.is_some()
            && state.offer.neighborhood_root_hash != neighborhood_root_hash
        {
            continue;
        }
        out.push(summarize_offer(state)?);
    }
    out.sort_by(|a, b| {
        (a.offer.created_ts, &a.root_action_hash).cmp(&(b.offer.created_ts, &b.root_action_hash))
    });
    Ok(out)
}

#[hdk_extern]
fn list_open_offers(region_filter: Option<String>) -> ExternResult<Vec<OfferSummary>> {
    gather_offer_summaries(true, region_filter, None)
}

#[hdk_extern]
fn list_open_offers_scoped(input: Option<OfferQueryInput>) -> ExternResult<Vec<OfferSummary>> {
    let query = input.unwrap_or(OfferQueryInput {
        region_filter: None,
        neighborhood_root_hash: None,
    });
    gather_offer_summaries(true, query.region_filter, query.neighborhood_root_hash)
}

/// All latest offer states on the anchor (for coordinator / thread deep-links).
#[hdk_extern]
fn list_offer_summaries_all(region_filter: Option<String>) -> ExternResult<Vec<OfferSummary>> {
    gather_offer_summaries(false, region_filter, None)
}

#[hdk_extern]
fn list_offer_summaries_all_scoped(input: Option<OfferQueryInput>) -> ExternResult<Vec<OfferSummary>> {
    let query = input.unwrap_or(OfferQueryInput {
        region_filter: None,
        neighborhood_root_hash: None,
    });
    gather_offer_summaries(false, query.region_filter, query.neighborhood_root_hash)
}

#[hdk_extern]
fn get_offer_latest(offer_root_hash: ActionHash) -> ExternResult<Option<OfferSummary>> {
    match get_offer_state(offer_root_hash) {
        Ok(state) => Ok(Some(summarize_offer(state)?)),
        Err(_) => Ok(None),
    }
}

#[hdk_extern]
fn accept_offer(offer_root_hash: ActionHash) -> ExternResult<ActionHash> {
    let me = agent_info()?.agent_initial_pubkey;
    let state = get_offer_state(offer_root_hash.clone())?;
    if state.author == me {
        return Err(guest_error("cannot accept your own offer"));
    }
    if state.acceptance.is_some() {
        return Err(guest_error("offer already accepted"));
    }
    if state.offer.status != STATUS_OPEN {
        return Err(guest_error("offer not open"));
    }
    let ah = create_entry(&EntryTypes::Acceptance(Acceptance {
        offer_create_hash: offer_root_hash.clone(),
        created_ts: now_secs()?,
    }))?;
    create_link(offer_root_hash, ah.clone(), LinkTypes::OfferToAcceptance, ())?;
    Ok(ah)
}

#[hdk_extern]
fn mark_in_progress(offer_root_hash: ActionHash) -> ExternResult<ActionHash> {
    let me = agent_info()?.agent_initial_pubkey;
    let state = get_offer_state(offer_root_hash.clone())?;
    let accepted = state.accepted()?;
    if accepted.agent != me {
        return Err(guest_error("only acceptor"));
    }
    if state.offer.status != STATUS_COMMITTED {
        return Err(guest_error("bad status"));
    }
    let ah = create_entry(&EntryTypes::ProgressMark(ProgressMark {
        offer_create_hash: offer_root_hash.clone(),
        acceptance_hash: accepted.hash.clone(),
        created_ts: now_secs()?,
    }))?;
    create_link(offer_root_hash, ah.clone(), LinkTypes::OfferToProgress, ())?;
    Ok(ah)
}

#[hdk_extern]
fn mark_fulfilled(input: MarkFulfilledInput) -> ExternResult<ActionHash> {
    let me = agent_info()?.agent_initial_pubkey;
    let state = get_offer_state(input.offer_root_hash.clone())?;
    let in_flight = matches!(state.offer.status, STATUS_COMMITTED | STATUS_IN_PROGRESS);
    if !in_flight || !state.is_participant(&me) {
        return Err(guest_error("cannot fulfill from this status or role"));
    }
    let ah = create_entry(&EntryTypes::FulfillmentNote(FulfillmentNote {
        offer_create_hash: input.offer_root_hash.clone(),
        acceptance_hash: state.accepted()?.hash.clone(),
        note: input.note,
        created_ts: now_secs()?,
    }))?;
    create_link(
        input.offer_root_hash,
        ah.clone(),
        LinkTypes::OfferToFulfillment,
        (),
    )?;
    Ok(ah)
}

#[hdk_extern]
fn cancel_offer(offer_root_hash: ActionHash) -> ExternResult<ActionHash> {
    let me = agent_info()?.agent_initial_pubkey;
    let state = get_offer_state(offer_root_hash.clone())?;
    if state.author != me {
        return Err(guest_error("only author"));
    }
    if state.acceptance.is_some() {
        return Err(guest_error("cannot cancel: offer has an acceptance"));
    }
    if state.offer.status != STATUS_OPEN {
        return Err(guest_error("can only cancel open offers"));
    }
    let mut offer = state.offer;
    offer.status = STATUS_CANCELLED;
    update_entry(offer_root_hash, &EntryTypes::OfferOrNeed(offer))
}

#[hdk_extern]
fn create_attestation(input: AttestationInput) -> ExternResult<ActionHash> {
    let me = agent_info()?.agent_initial_pubkey;
    let state = get_offer_state(input.offer_root_hash.clone())?;
    let fulfillment = match &state.fulfillment {
        Some(f) if state.offer.status == STATUS_FULFILLED => f,
        _ => return Err(guest_error("attest only after fulfilled")),
    };
    if !state.is_participant(&me) {
        return Err(guest_error("only the poster or acceptor can attest"));
    }
    let ah = create_entry(&EntryTypes::Attestation(Attestation {
        offer_create_hash: input.offer_root_hash.clone(),
        fulfillment_hash: fulfillment.hash.clone(),
        kind: input.kind,
        note: input.note,
        stars: input.stars,
        helpful: input.helpful,
        showed_up: input.showed_up,
        created_ts: now_secs()?,
    }))?;
    create_link(
        input.offer_root_hash,
        ah.clone(),
        LinkTypes::OfferToAttestation,
        my_link_tag()?,
    )?;
    Ok(ah)
}

#[hdk_extern]
fn create_report(input: ReportInput) -> ExternResult<ActionHash> {
    let _ = get_offer_root(input.offer_root_hash.clone())?;
    let now = now_secs()?;
    let r = Report {
        offer_create_hash: input.offer_root_hash.clone(),
        reason: input.reason,
        created_ts: now,
    };
    let ah = create_entry(&EntryTypes::Report(r))?;
    create_link(
        input.offer_root_hash.clone(),
        ah.clone(),
        LinkTypes::OfferToReport,
        my_link_tag()?,
    )?;
    Ok(ah)
}

#[hdk_extern]
fn create_thread_reply(input: ThreadReplyInput) -> ExternResult<ActionHash> {
    let acceptance_hash =
        thread_reply_acceptance(&get_offer_state(input.offer_root_hash.clone())?)?;
    let body = input.body.trim().to_string();
    if body.is_empty() || body.len() > NOTE_MAX {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "reply body empty or too long".into(),
        )));
    }
    let now = now_secs()?;
    let tr = ThreadReply {
        offer_create_hash: input.offer_root_hash.clone(),
        acceptance_hash,
        body: body.clone(),
        created_ts: now,
    };
    let ah = create_entry(&EntryTypes::ThreadReply(tr))?;
    create_link(
        input.offer_root_hash.clone(),
        ah.clone(),
        LinkTypes::OfferToThreadReply,
        (),
    )?;
    Ok(ah)
}

#[hdk_extern]
fn toggle_help_interest(offer_root_hash: ActionHash) -> ExternResult<HelpInterestSummary> {
    let me = agent_info()?.agent_initial_pubkey;
    let offer = get_offer_state(offer_root_hash.clone())?.offer;
    if offer.status == STATUS_FULFILLED || offer.status == STATUS_CANCELLED {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "cannot heart a finished or cancelled post".into(),
        )));
    }
    let existing = gather_help_interest_authors(offer_root_hash.clone())?;
    if existing.iter().any(|author| author == &me) {
        return Ok(HelpInterestSummary {
            count: existing.len(),
            mine: true,
        });
    }
    let now = now_secs()?;
    let interest = HelpInterest {
        offer_create_hash: offer_root_hash.clone(),
        created_ts: now,
    };
    let ah = create_entry(&EntryTypes::HelpInterest(interest))?;
    create_link(
        offer_root_hash.clone(),
        ah,
        LinkTypes::OfferToHelpInterest,
        (),
    )?;
    help_interest_summary(offer_root_hash)
}

#[hdk_extern]
fn count_attestations_for_offer(offer_root_hash: ActionHash) -> ExternResult<usize> {
    Ok(gather_attestation_summaries(&get_offer_state(offer_root_hash)?)?.len())
}

#[hdk_extern]
fn get_acceptance_summary(offer_root_hash: ActionHash) -> ExternResult<Option<AcceptanceSummary>> {
    Ok(acceptance_summary(&get_offer_state(offer_root_hash)?))
}

#[hdk_extern]
fn get_fulfillment_summary(offer_root_hash: ActionHash) -> ExternResult<Option<FulfillmentSummary>> {
    Ok(get_offer_state(offer_root_hash)?
        .fulfillment
        .map(|f| FulfillmentSummary {
            note: f.note.note,
            created_ts: f.note.created_ts,
            author: f.author,
        }))
}

#[hdk_extern]
fn list_attestation_summaries(offer_root_hash: ActionHash) -> ExternResult<Vec<AttestationSummary>> {
    gather_attestation_summaries(&get_offer_state(offer_root_hash)?)
}

#[hdk_extern]
fn list_thread_replies(offer_root_hash: ActionHash) -> ExternResult<Vec<ThreadReplySummary>> {
    gather_thread_replies(&get_offer_state(offer_root_hash)?)
}

#[hdk_extern]
fn get_coordinator_stats(region_filter: Option<String>) -> ExternResult<CoordinatorStats> {
    let all = gather_offer_summaries(false, region_filter, None)?;
    let now = now_secs()?;
    let mut s = CoordinatorStats {
        open_total: 0,
        open_offers: 0,
        open_needs: 0,
        open_crisis: 0,
        accepted_in_flight: 0,
        fulfilled: 0,
        cancelled: 0,
        attestation_entries_total: 0,
        attestation_weeks_12: vec![0; 12],
        attestor_leaderboard: vec![],
        avg_accept_hours: None,
        hours_since_last_post: None,
        hours_oldest_open_need: None,
    };
    let mut attestor_hits: HashMap<AgentPubKey, usize> = HashMap::new();
    let mut accept_deltas: Vec<i64> = Vec::new();
    let mut latest_post_ts: Option<i64> = None;
    let mut oldest_open_need_ts: Option<i64> = None;

    for sum in &all {
        let o = &sum.offer;
        latest_post_ts = Some(latest_post_ts.map_or(o.created_ts, |m| m.max(o.created_ts)));
        match o.status {
            STATUS_OPEN => {
                s.open_total += 1;
                if o.kind == OFFER_KIND_OFFER {
                    s.open_offers += 1;
                } else {
                    s.open_needs += 1;
                    oldest_open_need_ts = Some(
                        oldest_open_need_ts.map_or(o.created_ts, |m| m.min(o.created_ts)),
                    );
                }
                if o.crisis_mode {
                    s.open_crisis += 1;
                }
            }
            STATUS_COMMITTED => {
                s.accepted_in_flight += 1;
            }
            STATUS_IN_PROGRESS => {
                s.accepted_in_flight += 1;
            }
            STATUS_FULFILLED => {
                s.fulfilled += 1;
            }
            STATUS_CANCELLED => {
                s.cancelled += 1;
            }
            _ => {}
        }
        let state = get_offer_state(sum.root_action_hash.clone())?;
        if let Some(acc) = acceptance_summary(&state) {
            let delta = acc.created_ts - o.created_ts;
            if delta > 0 {
                accept_deltas.push(delta);
            }
        }
        let atts = gather_attestation_summaries(&state)?;
        s.attestation_entries_total += atts.len();
        for a in atts {
            *attestor_hits.entry(a.author).or_insert(0) += 1;
            if let Some(bi) = attestation_week_bucket_12(now, a.created_ts) {
                s.attestation_weeks_12[bi] += 1;
            }
        }
    }

    let mut ranks: Vec<AttestorRank> = attestor_hits
        .into_iter()
        .map(|(author, count)| AttestorRank { author, count })
        .collect();
    ranks.sort_by(|x, y| y.count.cmp(&x.count));
    ranks.truncate(8);
    s.attestor_leaderboard = ranks;

    if !accept_deltas.is_empty() {
        let sum_sec: f64 = accept_deltas.iter().map(|d| *d as f64).sum();
        s.avg_accept_hours = Some(sum_sec / (accept_deltas.len() as f64) / 3600.0);
    }
    if let Some(ts) = latest_post_ts {
        s.hours_since_last_post = Some((now.saturating_sub(ts).max(0) / 3600) as u64);
    }
    if let Some(ts) = oldest_open_need_ts {
        s.hours_oldest_open_need = Some((now.saturating_sub(ts).max(0) / 3600) as u64);
    }

    Ok(s)
}
