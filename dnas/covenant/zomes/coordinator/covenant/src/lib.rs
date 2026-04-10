use covenant_integrity::*;
use hdk::prelude::*;
use std::collections::HashMap;
use std::convert::TryFrom;

fn offer_from_record_entry(entry: &RecordEntry) -> ExternResult<Option<OfferOrNeed>> {
    let e: &Entry = match entry {
        RecordEntry::Present(ent) => ent,
        _ => return Ok(None),
    };
    match EntryTypes::try_from((UnitEntryTypes::OfferOrNeed, e)) {
        Ok(EntryTypes::OfferOrNeed(o)) => Ok(Some(o)),
        Ok(_) => Ok(None),
        Err(err) => Err(err.into()),
    }
}

fn neighborhood_from_record_entry(entry: &RecordEntry) -> ExternResult<Option<Neighborhood>> {
    let e: &Entry = match entry {
        RecordEntry::Present(ent) => ent,
        _ => return Ok(None),
    };
    match EntryTypes::try_from((UnitEntryTypes::Neighborhood, e)) {
        Ok(EntryTypes::Neighborhood(n)) => Ok(Some(n)),
        Ok(_) => Ok(None),
        Err(err) => Err(err.into()),
    }
}

fn category_from_record_entry(entry: &RecordEntry) -> ExternResult<Option<CategoryPreset>> {
    let e: &Entry = match entry {
        RecordEntry::Present(ent) => ent,
        _ => return Ok(None),
    };
    match EntryTypes::try_from((UnitEntryTypes::CategoryPreset, e)) {
        Ok(EntryTypes::CategoryPreset(c)) => Ok(Some(c)),
        Ok(_) => Ok(None),
        Err(err) => Err(err.into()),
    }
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

fn offers_path() -> ExternResult<TypedPath> {
    Path::from("covenant.offers").typed(LinkTypes::PathParent)
}

fn neighborhoods_path() -> ExternResult<TypedPath> {
    Path::from("covenant.neighborhoods").typed(LinkTypes::PathParent)
}

fn neighborhood_join_code_path(join_code: &str) -> ExternResult<TypedPath> {
    Path::from(format!("covenant.neighborhood.join.{}", join_code.to_lowercase()))
        .typed(LinkTypes::PathParent)
}

fn agent_link_tag() -> ExternResult<LinkTag> {
    let pk = agent_info()?.agent_initial_pubkey;
    let raw: &[u8] = pk.as_ref();
    Ok(LinkTag::new(&raw[..16]))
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

/// Rank for disambiguating parallel updates at the same parent (see HDK `get_details`).
fn offer_status_rank(status: u8) -> u8 {
    match status {
        STATUS_OPEN => 0,
        STATUS_COMMITTED => 1,
        STATUS_IN_PROGRESS => 2,
        STATUS_FULFILLED => 3,
        STATUS_CANCELLED => 3,
        _ => 0,
    }
}

/// Resolve the latest `OfferOrNeed` record for APIs keyed by the **create** action hash.
///
/// `get(create)` only returns the create; each `update_entry` references the previous action, forming a
/// chain. `get_details(ah).updates` lists only **direct** child updates, so we walk to a leaf.
fn get_latest_offer_record(root: ActionHash) -> ExternResult<Record> {
    let mut current_ah = root;
    loop {
        let Some(Details::Record(rd)) = get_details(current_ah.clone(), GetOptions::network())? else {
            return Err(wasm_error!(WasmErrorInner::Guest("offer not found".into())));
        };
        if rd.updates.is_empty() {
            return Ok(rd.record);
        }
        let mut pick: Option<(u8, i64, ActionHash)> = None;
        for sa in rd.updates.iter() {
            let ah = ActionHash::from(sa.as_hash().clone());
            let Some(rec) = get(ah.clone(), GetOptions::network())? else {
                continue;
            };
            let Some(o) = offer_from_record_entry(rec.entry())? else {
                continue;
            };
            let rank = offer_status_rank(o.status);
            let ts = o.created_ts;
            let better = match &pick {
                None => true,
                Some((r0, t0, _)) => rank > *r0 || (rank == *r0 && ts >= *t0),
            };
            if better {
                pick = Some((rank, ts, ah));
            }
        }
        let Some((_, _, next_ah)) = pick else {
            return Ok(rd.record);
        };
        current_ah = next_ah;
    }
}

fn get_latest_category_record(root: ActionHash) -> ExternResult<Record> {
    let mut current_ah = root;
    loop {
        let Some(Details::Record(rd)) = get_details(current_ah.clone(), GetOptions::network())? else {
            return Err(wasm_error!(WasmErrorInner::Guest("category not found".into())));
        };
        if rd.updates.is_empty() {
            return Ok(rd.record);
        }
        let mut pick: Option<(Timestamp, ActionHash)> = None;
        for sa in rd.updates.iter() {
            let ah = ActionHash::from(sa.as_hash().clone());
            let Some(rec) = get(ah.clone(), GetOptions::network())? else {
                continue;
            };
            if category_from_record_entry(rec.entry())?.is_none() {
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
    Ok(get_links(q, GetStrategy::default())?.len())
}

fn offer_response_count(offer_root_hash: ActionHash) -> ExternResult<usize> {
    let acceptance = acceptance_link_count(offer_root_hash.clone())?;
    let replies = get_links(
        LinkQuery::try_new(offer_root_hash, LinkTypes::OfferToThreadReply)?,
        GetStrategy::default(),
    )?
    .len();
    Ok(acceptance + replies)
}

fn gather_help_interest_authors(offer_root_hash: ActionHash) -> ExternResult<Vec<AgentPubKey>> {
    let q = LinkQuery::try_new(offer_root_hash, LinkTypes::OfferToHelpInterest)?;
    let links = get_links(q, GetStrategy::default())?;
    let mut authors = Vec::new();
    for l in links {
        let Some(ah) = l.target.into_action_hash() else {
            continue;
        };
        let Some(rec) = get(ah, GetOptions::network())? else {
            continue;
        };
        let entry = match rec.entry() {
            RecordEntry::Present(e) => e,
            _ => continue,
        };
        let _interest = match EntryTypes::try_from((UnitEntryTypes::HelpInterest, entry)) {
            Ok(EntryTypes::HelpInterest(i)) => i,
            _ => continue,
        };
        let author = rec.action().author().clone();
        if !authors.iter().any(|existing| existing == &author) {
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
    Ok(get_links(q, GetStrategy::default())?.len())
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
    let links = get_links(q, GetStrategy::default())?;
    let mut out = Vec::new();
    for l in links {
        let Some(ah) = l.target.into_action_hash() else {
            continue;
        };
        let rec = match get_latest_category_record(ah.clone()) {
            Ok(r) => r,
            Err(_) => continue,
        };
        let Some(category) = category_from_record_entry(rec.entry())? else {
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

fn offer_reputation_stats(offer_root_hash: ActionHash) -> ExternResult<(usize, Option<f64>, usize, usize)> {
    let atts = gather_attestation_summaries(offer_root_hash)?;
    let total = atts.len();
    let mut star_sum = 0u64;
    let mut star_count = 0usize;
    let mut helpful_count = 0usize;
    let mut showed_up_count = 0usize;
    for a in &atts {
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
    Ok((total, average_stars, helpful_count, showed_up_count))
}

fn acceptance_link_count(offer_root: ActionHash) -> ExternResult<usize> {
    let q = LinkQuery::try_new(offer_root, LinkTypes::OfferToAcceptance)?;
    Ok(get_links(q, GetStrategy::default())?.len())
}

fn offer_author_agent(root: ActionHash) -> ExternResult<AgentPubKey> {
    let record = must_get_valid_record(root.clone())?;
    Ok(record.action().author().clone())
}

fn acceptance_agent(offer_root: ActionHash) -> ExternResult<AgentPubKey> {
    let q = LinkQuery::try_new(offer_root.clone(), LinkTypes::OfferToAcceptance)?;
    let links = get_links(q, GetStrategy::default())?;
    let first = links
        .first()
        .ok_or(wasm_error!(WasmErrorInner::Guest("no acceptance".into())))?;
    let ah = first
        .target
        .clone()
        .into_action_hash()
        .ok_or(wasm_error!(WasmErrorInner::Guest("bad link target".into())))?;
    let rec = must_get_valid_record(ah)?;
    Ok(rec.action().author().clone())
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

fn fetch_acceptance_summary(offer_root_hash: ActionHash) -> ExternResult<Option<AcceptanceSummary>> {
    let q = LinkQuery::try_new(offer_root_hash, LinkTypes::OfferToAcceptance)?;
    let links = get_links(q, GetStrategy::default())?;
    let Some(first) = links.first() else {
        return Ok(None);
    };
    let Some(ah) = first.target.clone().into_action_hash() else {
        return Ok(None);
    };
    let Some(rec) = get(ah, GetOptions::network())? else {
        return Ok(None);
    };
    let entry = match rec.entry() {
        RecordEntry::Present(e) => e,
        _ => return Ok(None),
    };
    let acc = match EntryTypes::try_from((UnitEntryTypes::Acceptance, entry)) {
        Ok(EntryTypes::Acceptance(a)) => a,
        _ => return Ok(None),
    };
    Ok(Some(AcceptanceSummary {
        created_ts: acc.created_ts,
        acceptor: rec.action().author().clone(),
    }))
}

fn gather_attestation_summaries(offer_root_hash: ActionHash) -> ExternResult<Vec<AttestationSummary>> {
    let q = LinkQuery::try_new(offer_root_hash, LinkTypes::OfferToAttestation)?;
    let links = get_links(q, GetStrategy::default())?;
    let mut out = Vec::new();
    for l in links {
        let Some(ah) = l.target.into_action_hash() else {
            continue;
        };
        let Some(rec) = get(ah, GetOptions::network())? else {
            continue;
        };
        let entry = match rec.entry() {
            RecordEntry::Present(e) => e,
            _ => continue,
        };
        let att = match EntryTypes::try_from((UnitEntryTypes::Attestation, entry)) {
            Ok(EntryTypes::Attestation(a)) => a,
            _ => continue,
        };
        out.push(AttestationSummary {
            kind: att.kind,
            note: att.note,
            stars: att.stars,
            helpful: att.helpful,
            showed_up: att.showed_up,
            created_ts: att.created_ts,
            author: rec.action().author().clone(),
        });
    }
    out.sort_by_key(|a| a.created_ts);
    Ok(out)
}

fn assert_can_post_thread_reply(offer_root: ActionHash) -> ExternResult<()> {
    let me = agent_info()?.agent_initial_pubkey;
    let author = offer_author_agent(offer_root.clone())?;
    let record = get_latest_offer_record(offer_root.clone())?;
    let offer = offer_from_record_entry(record.entry())?
        .ok_or(wasm_error!(WasmErrorInner::Guest("not an offer".into())))?;
    if offer.status == STATUS_CANCELLED {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "thread closed on cancelled offer".into(),
        )));
    }
    if offer.status == STATUS_OPEN {
        return if author == me {
            Ok(())
        } else {
            Err(wasm_error!(WasmErrorInner::Guest(
                "only the poster can reply before someone accepts".into(),
            )))
        };
    }
    let acceptor = acceptance_agent(offer_root.clone())?;
    if author == me || acceptor == me {
        Ok(())
    } else {
        Err(wasm_error!(WasmErrorInner::Guest(
            "only poster or acceptor can reply on this thread".into(),
        )))
    }
}

#[hdk_extern]
fn init(_: ()) -> ExternResult<InitCallbackResult> {
    Ok(InitCallbackResult::Pass)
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
    let existing = get_links(
        LinkQuery::try_new(join_base.clone(), LinkTypes::NeighborhoodJoinCode)?,
        GetStrategy::default(),
    )?;
    if !existing.is_empty() {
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
    let path = neighborhoods_path()?;
    path.ensure()?;
    let base = path.path_entry_hash()?;
    let q = LinkQuery::try_new(base, LinkTypes::AnchorToNeighborhood)?;
    let links = get_links(q, GetStrategy::default())?;
    let mut out = Vec::new();
    for l in links {
        let Some(ah) = l.target.into_action_hash() else {
            continue;
        };
        let Some(rec) = get(ah.clone(), GetOptions::network())? else {
            continue;
        };
        let Some(neighborhood) = neighborhood_from_record_entry(rec.entry())? else {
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
    join_path.ensure()?;
    let base = join_path.path_entry_hash()?;
    let links = get_links(
        LinkQuery::try_new(base, LinkTypes::NeighborhoodJoinCode)?,
        GetStrategy::default(),
    )?;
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
    let category = category_from_record_entry(record.entry())?
        .ok_or(wasm_error!(WasmErrorInner::Guest("category not found".into())))?;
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
    let path = offers_path()?;
    path.ensure()?;
    let base = path.path_entry_hash()?;
    let q = LinkQuery::try_new(base, LinkTypes::AnchorToOffer)?;
    let links = get_links(q, GetStrategy::default())?;
    let mut out = Vec::new();
    for l in links {
        let Some(ah) = l.target.clone().into_action_hash() else {
            continue;
        };
        let rec = match get_latest_offer_record(ah.clone()) {
            Ok(r) => r,
            Err(_) => continue,
        };
        if let Some(o) = offer_from_record_entry(rec.entry())? {
            if only_open && o.status != STATUS_OPEN {
                continue;
            }
            if let Some(ref r) = region_filter {
                if &o.region_code != r {
                    continue;
                }
            }
            if let Some(ref n) = neighborhood_root_hash {
                if o.neighborhood_root_hash.as_ref() != Some(n) {
                    continue;
                }
            }
            let author = must_get_valid_record(ah.clone())?
                .action()
                .author()
                .clone();
            let (attestation_count, average_stars, helpful_count, showed_up_count) =
                offer_reputation_stats(ah.clone())?;
            let response_count = offer_response_count(ah.clone())?;
            let help_interest = help_interest_summary(ah.clone())?;
            out.push(OfferSummary {
                root_action_hash: ah,
                offer: o,
                author,
                attestation_count,
                response_count,
                help_interest_count: help_interest.count,
                my_help_interest: help_interest.mine,
                average_stars,
                helpful_count,
                showed_up_count,
            });
        }
    }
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
    let rec = match get_latest_offer_record(offer_root_hash.clone()) {
        Ok(r) => r,
        Err(_) => return Ok(None),
    };
    if let Some(o) = offer_from_record_entry(rec.entry())? {
        let author = offer_author_agent(offer_root_hash.clone())?;
        let (attestation_count, average_stars, helpful_count, showed_up_count) =
            offer_reputation_stats(offer_root_hash.clone())?;
        let response_count = offer_response_count(offer_root_hash.clone())?;
        let help_interest = help_interest_summary(offer_root_hash.clone())?;
        Ok(Some(OfferSummary {
            root_action_hash: offer_root_hash,
            offer: o,
            author,
            attestation_count,
            response_count,
            help_interest_count: help_interest.count,
            my_help_interest: help_interest.mine,
            average_stars,
            helpful_count,
            showed_up_count,
        }))
    } else {
        Ok(None)
    }
}

#[hdk_extern]
fn accept_offer(offer_root_hash: ActionHash) -> ExternResult<ActionHash> {
    let me = agent_info()?.agent_initial_pubkey;
    let author = offer_author_agent(offer_root_hash.clone())?;
    if author == me {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "cannot accept your own offer".into()
        )));
    }
    if acceptance_link_count(offer_root_hash.clone())? > 0 {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "offer already accepted".into()
        )));
    }
    let record = get_latest_offer_record(offer_root_hash.clone())?;
    let mut offer = offer_from_record_entry(record.entry())?
        .ok_or(wasm_error!(WasmErrorInner::Guest("not an offer".into())))?;
    if offer.status != STATUS_OPEN {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "offer not open".into()
        )));
    }
    let now = now_secs()?;
    let acc = Acceptance {
        offer_create_hash: offer_root_hash.clone(),
        created_ts: now,
    };
    let acc_ah = create_entry(&EntryTypes::Acceptance(acc))?;
    create_link(
        offer_root_hash.clone(),
        acc_ah.clone(),
        LinkTypes::OfferToAcceptance,
        (),
    )?;
    offer.status = STATUS_COMMITTED;
    let latest = record.action_address().clone();
    update_entry(latest, &EntryTypes::OfferOrNeed(offer))?;
    Ok(acc_ah)
}

#[hdk_extern]
fn mark_in_progress(offer_root_hash: ActionHash) -> ExternResult<ActionHash> {
    let me = agent_info()?.agent_initial_pubkey;
    let acceptor = acceptance_agent(offer_root_hash.clone())?;
    if acceptor != me {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "only acceptor".into()
        )));
    }
    let record = get_latest_offer_record(offer_root_hash.clone())?;
    let mut offer = offer_from_record_entry(record.entry())?
        .ok_or(wasm_error!(WasmErrorInner::Guest("not an offer".into())))?;
    if offer.status != STATUS_COMMITTED {
        return Err(wasm_error!(WasmErrorInner::Guest("bad status".into())));
    }
    offer.status = STATUS_IN_PROGRESS;
    let latest = record.action_address().clone();
    update_entry(latest, &EntryTypes::OfferOrNeed(offer))
}

#[hdk_extern]
fn mark_fulfilled(input: MarkFulfilledInput) -> ExternResult<ActionHash> {
    let offer_root_hash = input.offer_root_hash;
    let note = input.note;
    let me = agent_info()?.agent_initial_pubkey;
    let author = offer_author_agent(offer_root_hash.clone())?;
    let acceptor = acceptance_agent(offer_root_hash.clone()).ok();
    let record = get_latest_offer_record(offer_root_hash.clone())?;
    let mut offer = offer_from_record_entry(record.entry())?
        .ok_or(wasm_error!(WasmErrorInner::Guest("not an offer".into())))?;
    let allowed = match offer.status {
        st if st == STATUS_COMMITTED || st == STATUS_IN_PROGRESS => {
            me == author || acceptor.as_ref() == Some(&me)
        }
        _ => false,
    };
    if !allowed {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "cannot fulfill from this status or role".into()
        )));
    }
    let now = now_secs()?;
    let ful = FulfillmentNote {
        offer_create_hash: offer_root_hash.clone(),
        note: note.clone(),
        created_ts: now,
    };
    let ful_ah = create_entry(&EntryTypes::FulfillmentNote(ful))?;
    create_link(
        offer_root_hash.clone(),
        ful_ah.clone(),
        LinkTypes::OfferToFulfillment,
        (),
    )?;
    offer.status = STATUS_FULFILLED;
    let latest = record.action_address().clone();
    update_entry(latest, &EntryTypes::OfferOrNeed(offer))?;
    Ok(ful_ah)
}

#[hdk_extern]
fn cancel_offer(offer_root_hash: ActionHash) -> ExternResult<ActionHash> {
    let me = agent_info()?.agent_initial_pubkey;
    let author = offer_author_agent(offer_root_hash.clone())?;
    if author != me {
        return Err(wasm_error!(WasmErrorInner::Guest("only author".into())));
    }
    if acceptance_link_count(offer_root_hash.clone())? > 0 {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "cannot cancel: offer has an acceptance".into()
        )));
    }
    let record = get_latest_offer_record(offer_root_hash.clone())?;
    let mut offer = offer_from_record_entry(record.entry())?
        .ok_or(wasm_error!(WasmErrorInner::Guest("not an offer".into())))?;
    if offer.status != STATUS_OPEN {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "can only cancel open offers".into()
        )));
    }
    offer.status = STATUS_CANCELLED;
    let latest = record.action_address().clone();
    update_entry(latest, &EntryTypes::OfferOrNeed(offer))
}

#[hdk_extern]
fn create_attestation(input: AttestationInput) -> ExternResult<ActionHash> {
    let record = get_latest_offer_record(input.offer_root_hash.clone())?;
    let offer = offer_from_record_entry(record.entry())?
        .ok_or(wasm_error!(WasmErrorInner::Guest("not an offer".into())))?;
    if offer.status != STATUS_FULFILLED {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "attest only after fulfilled".into()
        )));
    }
    let now = now_secs()?;
    let a = Attestation {
        offer_create_hash: input.offer_root_hash.clone(),
        kind: input.kind,
        note: input.note,
        stars: input.stars,
        helpful: input.helpful,
        showed_up: input.showed_up,
        created_ts: now,
    };
    let ah = create_entry(&EntryTypes::Attestation(a))?;
    create_link(
        input.offer_root_hash.clone(),
        ah.clone(),
        LinkTypes::OfferToAttestation,
        agent_link_tag()?,
    )?;
    Ok(ah)
}

#[hdk_extern]
fn create_report(input: ReportInput) -> ExternResult<ActionHash> {
    let _ = get_latest_offer_record(input.offer_root_hash.clone())?;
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
        agent_link_tag()?,
    )?;
    Ok(ah)
}

#[hdk_extern]
fn create_thread_reply(input: ThreadReplyInput) -> ExternResult<ActionHash> {
    assert_can_post_thread_reply(input.offer_root_hash.clone())?;
    let body = input.body.trim().to_string();
    if body.is_empty() || body.len() > NOTE_MAX {
        return Err(wasm_error!(WasmErrorInner::Guest(
            "reply body empty or too long".into(),
        )));
    }
    let now = now_secs()?;
    let tr = ThreadReply {
        offer_create_hash: input.offer_root_hash.clone(),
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
    let record = get_latest_offer_record(offer_root_hash.clone())?;
    let offer = offer_from_record_entry(record.entry())?
        .ok_or(wasm_error!(WasmErrorInner::Guest("not an offer".into())))?;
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

fn count_attestation_links(offer_root_hash: ActionHash) -> ExternResult<usize> {
    let q = LinkQuery::try_new(offer_root_hash, LinkTypes::OfferToAttestation)?;
    let links = get_links(q, GetStrategy::default())?;
    Ok(links.len())
}

#[hdk_extern]
fn count_attestations_for_offer(offer_root_hash: ActionHash) -> ExternResult<usize> {
    count_attestation_links(offer_root_hash)
}

#[hdk_extern]
fn get_acceptance_summary(offer_root_hash: ActionHash) -> ExternResult<Option<AcceptanceSummary>> {
    fetch_acceptance_summary(offer_root_hash)
}

#[hdk_extern]
fn get_fulfillment_summary(offer_root_hash: ActionHash) -> ExternResult<Option<FulfillmentSummary>> {
    let q = LinkQuery::try_new(offer_root_hash, LinkTypes::OfferToFulfillment)?;
    let links = get_links(q, GetStrategy::default())?;
    let Some(first) = links.first() else {
        return Ok(None);
    };
    let Some(ah) = first.target.clone().into_action_hash() else {
        return Ok(None);
    };
    let Some(rec) = get(ah, GetOptions::network())? else {
        return Ok(None);
    };
    let entry = match rec.entry() {
        RecordEntry::Present(e) => e,
        _ => return Ok(None),
    };
    let ful = match EntryTypes::try_from((UnitEntryTypes::FulfillmentNote, entry)) {
        Ok(EntryTypes::FulfillmentNote(f)) => f,
        _ => return Ok(None),
    };
    Ok(Some(FulfillmentSummary {
        note: ful.note,
        created_ts: ful.created_ts,
        author: rec.action().author().clone(),
    }))
}

#[hdk_extern]
fn list_attestation_summaries(offer_root_hash: ActionHash) -> ExternResult<Vec<AttestationSummary>> {
    gather_attestation_summaries(offer_root_hash)
}

#[hdk_extern]
fn list_thread_replies(offer_root_hash: ActionHash) -> ExternResult<Vec<ThreadReplySummary>> {
    let q = LinkQuery::try_new(offer_root_hash, LinkTypes::OfferToThreadReply)?;
    let links = get_links(q, GetStrategy::default())?;
    let mut out = Vec::new();
    for l in links {
        let Some(ah) = l.target.into_action_hash() else {
            continue;
        };
        let Some(rec) = get(ah, GetOptions::network())? else {
            continue;
        };
        let entry = match rec.entry() {
            RecordEntry::Present(e) => e,
            _ => continue,
        };
        let tr = match EntryTypes::try_from((UnitEntryTypes::ThreadReply, entry)) {
            Ok(EntryTypes::ThreadReply(t)) => t,
            _ => continue,
        };
        out.push(ThreadReplySummary {
            body: tr.body,
            created_ts: tr.created_ts,
            author: rec.action().author().clone(),
        });
    }
    out.sort_by_key(|r| r.created_ts);
    Ok(out)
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
        if let Some(acc) = fetch_acceptance_summary(sum.root_action_hash.clone())? {
            let delta = acc.created_ts - o.created_ts;
            if delta > 0 {
                accept_deltas.push(delta);
            }
        }
        let atts = gather_attestation_summaries(sum.root_action_hash.clone())?;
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
