//! Test only. Stands in for a peer running a modified app: it writes whatever it is told, using
//! the real integrity zome, so anything that gets through is a hole in validation.
//! Coordinator zomes are not part of the DNA hash, so this really could join the live network.
use covenant_integrity::*;
use hdk::prelude::*;

fn write(entry: EntryTypes) -> ExternResult<ActionHash> {
    create_entry(&entry)
}

#[derive(Serialize, Deserialize, Debug)]
pub struct RawLink {
    pub base: AnyLinkableHash,
    pub target: AnyLinkableHash,
    pub link_type: String,
    #[serde(default)]
    pub tag: Vec<u8>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct RawUpdate {
    pub original: ActionHash,
    pub offer: OfferOrNeed,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct LinksOf {
    pub base: AnyLinkableHash,
    pub link_type: String,
}

fn link_type(name: &str) -> ExternResult<LinkTypes> {
    Ok(match name {
        "AnchorToOffer" => LinkTypes::AnchorToOffer,
        "NeighborhoodJoinCode" => LinkTypes::NeighborhoodJoinCode,
        "OfferToAcceptance" => LinkTypes::OfferToAcceptance,
        "OfferToFulfillment" => LinkTypes::OfferToFulfillment,
        "OfferToAttestation" => LinkTypes::OfferToAttestation,
        "OfferToThreadReply" => LinkTypes::OfferToThreadReply,
        "PathParent" => LinkTypes::PathParent,
        _ => return Err(wasm_error!(WasmErrorInner::Guest(format!("unmapped link type {name}")))),
    })
}

#[hdk_extern]
fn offers_base(_: ()) -> ExternResult<EntryHash> {
    Path::from(OFFERS_PATH).path_entry_hash()
}
#[hdk_extern]
fn join_base(code: String) -> ExternResult<EntryHash> {
    join_code_path(&code).path_entry_hash()
}
#[hdk_extern]
fn raw_link(l: RawLink) -> ExternResult<ActionHash> {
    create_link(l.base, l.target, link_type(&l.link_type)?, LinkTag::new(l.tag))
}
#[hdk_extern]
fn raw_delete_link(h: ActionHash) -> ExternResult<ActionHash> {
    delete_link(h, GetOptions::network())
}
#[hdk_extern]
fn raw_delete_entry(h: ActionHash) -> ExternResult<ActionHash> {
    delete_entry(h)
}
#[hdk_extern]
fn raw_update_offer(u: RawUpdate) -> ExternResult<ActionHash> {
    update_entry(u.original, &EntryTypes::OfferOrNeed(u.offer))
}
#[hdk_extern]
fn link_hashes(q: LinksOf) -> ExternResult<Vec<ActionHash>> {
    let links = get_links(LinkQuery::try_new(q.base, link_type(&q.link_type)?)?, GetStrategy::Network)?;
    Ok(links.into_iter().map(|l| l.create_link_hash).collect())
}
#[hdk_extern]
fn raw_offer(e: OfferOrNeed) -> ExternResult<ActionHash> {
    write(EntryTypes::OfferOrNeed(e))
}
#[hdk_extern]
fn raw_acceptance(e: Acceptance) -> ExternResult<ActionHash> {
    write(EntryTypes::Acceptance(e))
}
#[hdk_extern]
fn raw_progress(e: ProgressMark) -> ExternResult<ActionHash> {
    write(EntryTypes::ProgressMark(e))
}
#[hdk_extern]
fn raw_fulfillment(e: FulfillmentNote) -> ExternResult<ActionHash> {
    write(EntryTypes::FulfillmentNote(e))
}
#[hdk_extern]
fn raw_attestation(e: Attestation) -> ExternResult<ActionHash> {
    write(EntryTypes::Attestation(e))
}
#[hdk_extern]
fn raw_reply(e: ThreadReply) -> ExternResult<ActionHash> {
    write(EntryTypes::ThreadReply(e))
}
#[hdk_extern]
fn raw_help_interest(e: HelpInterest) -> ExternResult<ActionHash> {
    write(EntryTypes::HelpInterest(e))
}
#[hdk_extern]
fn raw_category(e: CategoryPreset) -> ExternResult<ActionHash> {
    write(EntryTypes::CategoryPreset(e))
}
#[hdk_extern]
fn raw_membership(e: NeighborhoodMembership) -> ExternResult<ActionHash> {
    write(EntryTypes::NeighborhoodMembership(e))
}
/// Bytes that do not decode as an offer, filed under the offer entry type.
#[hdk_extern]
fn raw_malformed_offer(_: ()) -> ExternResult<ActionHash> {
    let def = ScopedEntryDefIndex::try_from(UnitEntryTypes::OfferOrNeed)?;
    let bytes = SerializedBytes::from(UnsafeBytes::from(vec![0xc0]));
    let entry = Entry::App(AppEntryBytes::try_from(bytes).map_err(|e| wasm_error!(WasmErrorInner::Guest(e.to_string())))?);
    create(CreateInput::new(
        EntryDefLocation::app(def.zome_index, def.zome_type),
        EntryVisibility::Public,
        entry,
        ChainTopOrdering::default(),
    ))
}
/// What this device made of a record: "Valid", "Rejected" or "unknown".
#[hdk_extern]
fn local_status(h: ActionHash) -> ExternResult<String> {
    Ok(match get_details(h, GetOptions::local())? {
        Some(Details::Record(d)) => format!("{:?}", d.validation_status),
        _ => "unknown".into(),
    })
}
