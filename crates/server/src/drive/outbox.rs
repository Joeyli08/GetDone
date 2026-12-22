//! Local changes waiting for the user's next manual sync.

use getdone_core::model::MutationId;
use getdone_core::ops::Op;
use rusqlite::Connection;

use super::commit::{FORMAT, Item, Made};
use crate::error::ApiError;
use crate::mutate::{Actor, Done};

/// Keeps a locally applied mutation beside that mutation, in the same transaction.
pub(crate) fn record(c: &Connection, actor: &Actor, id: MutationId, ops: &[Op], done: &Done, now: i64) -> Result<(), ApiError> {
    let configured: bool = c.query_row("SELECT EXISTS (SELECT 1 FROM sync_state)", [], |r| r.get(0))?;
    if !configured {
        return Ok(());
    }
    let made = Made {
        id,
        at: now,
        via: actor.via.map(str::to_owned),
        plugin: actor.plugin.cloned(),
        ops: done.ops(ops),
        effects: done.effects(),
        older: Vec::new(),
    };
    let commit = super::commit::Commit { id: uuid::Uuid::now_v7(), format: FORMAT, items: vec![Item::Mutation(made)] };
    c.execute("INSERT INTO sync_outbox (item) VALUES (?1)", [serde_json::to_string(&commit)?])?;
    Ok(())
}

/// Keeps an item that has no mutation log entry, such as an AI note.
pub(crate) fn put(c: &Connection, item: Item) -> Result<(), ApiError> {
    let configured: bool = c.query_row("SELECT EXISTS (SELECT 1 FROM sync_state)", [], |r| r.get(0))?;
    if !configured {
        return Ok(());
    }
    let commit = super::commit::Commit { id: uuid::Uuid::now_v7(), format: FORMAT, items: vec![item] };
    c.execute("INSERT INTO sync_outbox (item) VALUES (?1)", [serde_json::to_string(&commit)?])?;
    Ok(())
}

/// Takes the next batch, oldest first, without removing it before the upload succeeds.
pub(crate) fn take(c: &Connection, limit: usize) -> Result<Vec<(i64, Item)>, ApiError> {
    let mut statement = c.prepare("SELECT position, item FROM sync_outbox ORDER BY position LIMIT ?1")?;
    let rows = statement.query_map([i64::try_from(limit).unwrap_or(i64::MAX)], |r| Ok((r.get(0)?, r.get::<_, String>(1)?)))?;
    rows.map(|row| {
        let (position, item) = row?;
        let commit: super::commit::Commit = serde_json::from_str(&item)?;
        Ok((position, commit.items.into_iter().next().expect("one item per outbox row")))
    })
    .collect()
}

/// Removes only the items whose upload has been confirmed.
pub(crate) fn done(c: &Connection, positions: &[i64]) -> Result<(), ApiError> {
    for position in positions {
        c.execute("DELETE FROM sync_outbox WHERE position = ?1", [position])?;
    }
    Ok(())
}

pub(crate) fn count(c: &Connection) -> Result<i64, ApiError> {
    Ok(c.query_row("SELECT count(*) FROM sync_outbox", [], |r| r.get(0))?)
}
