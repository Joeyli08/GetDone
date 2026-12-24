//! Starting the server, the same way on a server and in the app (docs/local.md#启动): the database
//! checked, opened and migrated, then the jobs a stop cut short failed, then listening, and only then
//! anything in the background. A failure on the way leaves nothing running. In the browser there is
//! nothing to listen on: the page's requests come in as messages (docs/local/web.md#做法).

#[cfg(not(target_family = "wasm"))]
use std::net::SocketAddr;
#[cfg(not(target_family = "wasm"))]
use std::path::{Path, PathBuf};
use std::time::Duration;

#[cfg(not(target_family = "wasm"))]
use axum::Router;
use rusqlite::Connection;
#[cfg(not(target_family = "wasm"))]
use tokio::net::TcpListener;

use crate::ai;
#[cfg(not(target_family = "wasm"))]
use crate::ai::Ai;
use getdone_core::board::Now;
use getdone_core::model::MutationId;
use getdone_core::ops::Op;
use uuid::Uuid;

use crate::drive::{Maker, Route, StepFn};
use crate::error::ApiError;
#[cfg(not(target_family = "wasm"))]
use crate::files::{self, Files};
use crate::{AppState, MUTATION_RETENTION_MS, attachments, auth, db, mutate, store};
#[cfg(not(target_family = "wasm"))]
use crate::{Clock, Db, snapshots::Daily};

#[cfg(not(target_family = "wasm"))]
/// Ready to serve, with nothing running yet.
pub struct Started {
    pub state: AppState,
    pub listener: TcpListener,
}

/// Opens the database at `db`, runs `prepare` on it, fails the jobs a stop cut short and listens on
/// `listen`. Attachments' files are beside the database, in `files/`; daily snapshots will go to
/// `snapshots`. In the app, `local` is its data directory: syncing through a drive goes on from there
/// before any request.
#[cfg(not(target_family = "wasm"))]
pub async fn start<T: Send + 'static>(
    db: &Path,
    snapshots: PathBuf,
    listen: SocketAddr,
    ai: Ai,
    local: Option<PathBuf>,
    prepare: impl FnOnce(&mut Connection) -> Result<T, ApiError> + Send + 'static,
) -> anyhow::Result<(Started, T)> {
    let dir = db.parent().expect("a database in a directory");
    let files = Files::new(dir.join(files::DIR));
    let state = AppState {
        local,
        snapshots: Some(Daily::new(db.to_owned(), snapshots)),
        ..AppState::new(Db::open(db)?, Clock::system(), files).with_ai(ai)
    };
    // A stand-in for GitHub, to try plugins without it (docs/design/plugins/install.md).
    let state = match std::env::var("GETDONE_GITHUB") {
        Ok(base) if !base.is_empty() => state.with_github(&base),
        _ => state,
    };
    let prepared = ready(&state, prepare).await?;
    let listener = TcpListener::bind(listen).await?;
    Ok((Started { state, listener }, prepared))
}

/// Runs `prepare` on the database of `state` and fails the jobs a stop cut short, so that requests can
/// come in. In the app, syncing through a drive goes on from its data directory first.
pub async fn ready<T: Send + 'static>(
    state: &AppState,
    prepare: impl FnOnce(&mut Connection) -> Result<T, ApiError> + Send + 'static,
) -> anyhow::Result<T> {
    let prepared = state.db.call(prepare).await?;
    // The browser syncs through no drive (docs/local/web.md#不做).
    #[cfg(not(target_family = "wasm"))]
    if let Some(dir) = &state.local {
        crate::drive::setup::resume(state, dir).await?;
    }
    // Before any request: a job the user starts would otherwise race these.
    ai::interrupted(state).await?;
    Ok(prepared)
}

#[cfg(not(target_family = "wasm"))]
impl Started {
    /// Starts the daily snapshots and the AI queue, and serves `router`.
    pub fn serve(self, router: Router) -> axum::serve::Serve<TcpListener, Router, Router> {
        background(self.state);
        axum::serve(self.listener, router)
    }
}

/// Starts the daily clearing and snapshots, and the AI queue.
pub fn background(state: AppState) {
    crate::spawn(daily(state.clone()));
    crate::spawn(ai::run_queue(state));
}

/// How long a task stays in the recycle bin before it is deleted for good.
pub const TRASH_RETENTION_MS: i64 = 30 * 24 * 3600 * 1000;
/// What changes made by the daily clearing are from (docs/design.md#回收站).
pub const TRASH_ACTOR: &str = "自动清理";

/// Once at start and then every day: clears the old part of the mutation log, the files no longer
/// used and what has been in the recycle bin for thirty days, signs out the sessions not used for
/// long, snapshots the database where the state says, and checks plugins from GitHub for updates. A
/// failure is logged and tried again the next day.
async fn daily(state: AppState) {
    let mut tick = crate::rt::interval(Duration::from_secs(24 * 3600));
    loop {
        tick.tick().await;
        let cutoff = state.clock.now() - MUTATION_RETENTION_MS;
        // a failure is already logged by the error conversion
        if let Ok(cleared) = state.db.call(move |c| Ok(db::prune(c, cutoff)?)).await {
            tracing::info!(cleared, "pruned mutation log");
        }
        let (now, hub, local) = (state.clock.now(), state.hub.clone(), state.local.is_some());
        let expired = state.db.call(move |c| Ok(auth::expire_sessions(c, now, local)?)).await;
        if let Ok(users) = expired {
            // Their sync connections check their tokens again, and close.
            users.iter().for_each(|u| hub.changed(u));
            tracing::info!(users = users.len(), "expired unused sessions");
        }
        let (files, now) = (state.files.clone(), state.clock.now());
        match state.drive.route().await {
            Route::Drive(drive) => {
                // Cleared on every device at once, through the drive (docs/local/drive.md#附件).
                crate::spawn(drive.purge(attachments::unused_before(now)));
                if let Ok(swept) = state.db.call(move |c| attachments::sweep(c, &files)).await {
                    tracing::info!(swept, "swept files");
                }
            }
            Route::Direct(_held) => {
                if let Ok((expired, swept)) = state.db.call(move |c| attachments::clear(c, &files, now)).await {
                    tracing::info!(expired, swept, "cleared files");
                }
            }
        }
        if let Err(e) = purge_expired_trash(&state).await {
            tracing::warn!(error = %e.describe(), "clearing the recycle bin failed");
        }
        #[cfg(not(target_family = "wasm"))]
        if let Some(daily) = &state.snapshots {
            crate::snapshots::take(&state, daily).await;
        }
        // Not waited for: a change through a drive waits for it.
        #[cfg(not(target_family = "wasm"))]
        crate::spawn({
            let state = state.clone();
            async move {
                if let Err(e) = crate::plugins::updates::check(&state).await {
                    tracing::warn!(error = %e.describe(), "checking plugins for updates failed");
                }
            }
        });
    }
}

/// Deletes for good the tasks that have been in the recycle bin for thirty days (docs/design.md#回收站),
/// in batches, through the drive when syncing through one.
async fn purge_expired_trash(state: &AppState) -> Result<(), ApiError> {
    let cutoff = state.clock.now() - TRASH_RETENTION_MS;
    let owners = state.db.call(move |c| Ok(store::expired_trash_owners(c, cutoff)?)).await?;
    for user in owners {
        while purge_trash_batch(state, &user).await? {}
    }
    Ok(())
}

/// Deletes one batch of `user`'s expired trash; false when none is left.
async fn purge_trash_batch(st: &AppState, user: &str) -> Result<bool, ApiError> {
    let maker = Maker { user: user.to_owned(), token_id: String::new(), via: Some(TRASH_ACTOR.to_owned()) };
    let id = MutationId(Uuid::now_v7());
    let step: StepFn = Box::new(|c, actor, now| {
        let ids = store::expired_trash(c, actor.user, now - TRASH_RETENTION_MS)?;
        let ops: Vec<Op> = ids.into_iter().take(900).map(|id| Op::TaskPurge { id }).collect();
        if ops.is_empty() {
            return Ok(None);
        }
        let done = mutate::run(c, actor, &ops, now, &Now::utc(now))?;
        Ok(Some((ops, done)))
    });
    let _direct = match st.drive.route().await {
        Route::Drive(drive) => return drive.step(maker, id, step).await,
        Route::Direct(held) => held,
    };
    let (now, hub) = (st.clock.now(), st.hub.clone());
    st.db
        .call(move |c| {
            let tx = c.transaction()?;
            let actor = maker.actor();
            let Some((ops, done)) = step(&tx, &actor, now)? else { return Ok(false) };
            let recorded = mutate::record(&tx, &actor, id, &ops, &done, now)?;
            tx.commit()?;
            hub.notify(&recorded.to);
            Ok(true)
        })
        .await
}
