//! Updates from the latest release on GitHub, as the page asks: a newer version is downloaded, and
//! runs from the next start. See docs/desktop.md#更新, docs/local.md#更新 and docs/design/updates.md.

use std::sync::Mutex;
use std::sync::atomic::{AtomicU8, AtomicU64, Ordering};
use std::time::Duration;

use serde::Serialize;

use tauri::ipc::Channel;
use tauri::utils::config::BundleType;
use tauri::{AppHandle, Manager, State, Url};
use tauri_plugin_http::reqwest;
use tauri_plugin_updater::{Update, UpdaterExt};

/// A version downloaded on Windows or as a deb or an rpm, installed when the app restarts: Windows's
/// installer quits the app at once, and a deb or an rpm asks for the password (`pkexec`). macOS and
/// an AppImage install it in place right away, to run from the next start.
#[derive(Default)]
pub struct Downloaded(Mutex<Option<(Update, Vec<u8>)>>);

fn installs_on_restart() -> bool {
    cfg!(windows) || matches!(tauri::utils::platform::bundle_type(), Some(BundleType::Deb | BundleType::Rpm))
}

/// Why looking for or getting a version failed, which the page tells the user in its words
/// (apps/web/src/updates.ts): GitHub could not be reached, nothing usable there, or a version
/// downloaded that would not install. What went wrong exactly goes to the log.
#[derive(Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Failure {
    Offline,
    Unavailable,
    Install,
}

impl Failure {
    /// Offline when GitHub could not be reached, else unavailable; logged under `doing`. Errors
    /// are logged without their address: GitHub's downloads redirect to addresses signed for a while.
    fn fetching(doing: &str, unreached: bool, e: impl std::fmt::Display) -> Self {
        (if unreached { Failure::Offline } else { Failure::Unavailable }).logged(doing, e)
    }

    fn logged(self, doing: &str, e: impl std::fmt::Display) -> Self {
        tracing::warn!("{doing}: {e}");
        self
    }
}

/// A release's files on GitHub, as the manifests name them.
const GITHUB: &str = "https://github.com/Joeyli08/GetDone/releases";
/// How long GitHub may take to give the manifest before giving up as a timeout.
const PATIENCE: Duration = Duration::from_secs(10);

/// What a look for updates found: the version downloaded, if there was a newer one.
#[derive(Serialize)]
pub struct Found {
    version: Option<String>,
}

/// How far the download of `version` has come, for the page to show: the percent, when its size is known.
#[derive(Clone, Serialize)]
pub struct Progress {
    version: String,
    percent: Option<u8>,
}

/// Downloads the version of the latest GitHub release when it is newer, and returns it; nothing
/// when this one is the newest. Tells `progress` how far the download has come.
#[tauri::command]
pub async fn update(app: AppHandle, downloaded: State<'_, Downloaded>, progress: Channel<Progress>) -> Result<Found, Failure> {
    // `tauri dev` runs from the build folder, not a bundle: the released app would be installed over
    // the folder, and the one running would no longer be what macOS knows it as.
    if tauri::is_dev() {
        return Ok(Found { version: None });
    }
    let (url, manifest) = manifest(&format!("{GITHUB}/latest/download/desktop.json")).await?;
    let updater = app
        .updater_builder()
        .endpoints(vec![url])
        .and_then(|b| b.build())
        .map_err(|e| Failure::Unavailable.logged("checking for updates", e))?;
    let Some(mut update) = updater.restore_update(manifest).map_err(|e| Failure::Unavailable.logged("update manifest invalid", e))? else {
        return Ok(Found { version: None });
    };
    // The plugin's client brings no TLS crypto, and panics with none installed: its own check
    // installs ring, which restoring an update skips. Installing fails only when one is already.
    let _ = rustls::crypto::ring::default_provider().install_default();
    update.proxy = proxy(update.download_url.as_str()).await?;
    let bytes = download(&update, &progress).await?;
    let version = update.version.clone();
    if installs_on_restart() {
        *downloaded.0.lock().expect("never poisoned") = Some((update, bytes));
    } else {
        update.install(bytes).map_err(|e| Failure::Install.logged("installing the update", e))?;
    }
    Ok(Found { version: Some(version) })
}

/// The manifest at `url`, its downloads made full addresses: a server gives them relative to itself,
/// so that it does not need to know its own address; a release in full.
async fn manifest(url: &str) -> Result<(Url, serde_json::Value), Failure> {
    let url = Url::parse(url).map_err(|e| Failure::Unavailable.logged("update address invalid", e))?;
    let mut manifest: serde_json::Value =
        serde_json::from_slice(&get(url.as_str()).await?).map_err(|e| Failure::Unavailable.logged("update manifest invalid", e))?;
    if let Some(platforms) = manifest["platforms"].as_object_mut() {
        for platform in platforms.values_mut() {
            let download = platform["url"]
                .as_str()
                .and_then(|u| url.join(u).ok())
                .ok_or_else(|| Failure::Unavailable.logged("update manifest invalid", "no download address"))?;
            platform["url"] = download.as_str().into();
        }
    }
    Ok((url, manifest))
}

/// The file at `url`, giving up after `PATIENCE`.
async fn get(url: &str) -> Result<Vec<u8>, Failure> {
    let fetched = |e: reqwest::Error| {
        let e = e.without_url();
        Failure::fetching("checking for updates", e.is_connect() || e.is_timeout(), e)
    };
    let mut client = reqwest::Client::builder().timeout(PATIENCE);
    if let Some(proxy) = proxy(url).await? {
        client = client.proxy(reqwest::Proxy::all(proxy).expect("a proxy reqwest takes"));
    }
    let client = client.build().map_err(|e| Failure::Unavailable.logged("checking for updates", e))?;
    let res = client.get(url).send().await.and_then(|r| r.error_for_status()).map_err(fetched)?;
    Ok(res.bytes().await.map_err(fetched)?.to_vec())
}

/// The proxy the system gives for `url` on Linux, where reqwest finds none by itself; none elsewhere.
async fn proxy(url: &str) -> Result<Option<Url>, Failure> {
    #[cfg(target_os = "linux")]
    return crate::proxy::for_url(url.to_owned()).await.map_err(|e| Failure::Offline.logged("finding the proxy", e));
    #[cfg(not(target_os = "linux"))]
    {
        let _ = url;
        Ok(None)
    }
}

/// The update downloaded from GitHub, and checked against its signature.
async fn download(update: &Update, progress: &Channel<Progress>) -> Result<Vec<u8>, Failure> {
    let (got, total, told) = (AtomicU64::new(0), AtomicU64::new(0), AtomicU8::new(u8::MAX));
    // A page gone meanwhile has nothing to show it on.
    let tell = |percent| drop(progress.send(Progress { version: update.version.clone(), percent }));
    tell(None);
    let counted = |n: usize, of: Option<u64>| {
        let n = got.fetch_add(n as u64, Ordering::Relaxed) + n as u64;
        total.store(of.unwrap_or(0), Ordering::Relaxed);
        if let Some(of) = of.filter(|&of| of > 0) {
            let percent = (n * 100 / of).min(100) as u8;
            if told.swap(percent, Ordering::Relaxed) != percent {
                tell(Some(percent));
            }
        }
    };
    update.download(counted, || {}).await.map_err(|e| match e {
        tauri_plugin_updater::Error::Reqwest(e) => {
            let e = e.without_url();
            Failure::fetching("downloading the update", e.is_connect() || e.is_timeout(), e)
        }
        e => Failure::Install.logged("downloading the update", e),
    })
}

/// Starts the app again, running the version downloaded if there is one: on Windows its installer
/// does, once it has installed it; a deb or an rpm is installed first, off the thread that runs the app,
/// which would stop answering while the system asks for the password. The app exits first as when quit,
/// letting go of what it holds, such as the single instance's socket and local mode's data directory.
#[tauri::command]
pub async fn restart(app: AppHandle) -> Result<(), Failure> {
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        // Held while installing, so that a second click waits for the first; kept should it fail,
        // for another try.
        let state = handle.state::<Downloaded>();
        let mut downloaded = state.0.lock().expect("never poisoned");
        if let Some((update, bytes)) = downloaded.as_ref() {
            install(update, bytes).map_err(|e| Failure::Install.logged("installing the update", e))?;
            *downloaded = None;
        }
        Ok(())
    })
    .await
    .map_err(|e| Failure::Install.logged("installing the update", e))??;
    app.request_restart();
    Ok(())
}

fn install(update: &Update, bytes: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(target_os = "linux")]
    if tauri::utils::platform::bundle_type() == Some(BundleType::Rpm) {
        return install_rpm(bytes);
    }
    Ok(update.install(bytes)?)
}

/// The plugin installs an rpm with `rpm -U`, which Fedora's rpm refuses for a package without an rpm
/// signature, as ours are: their bytes were checked against the update's own signature on download.
#[cfg(target_os = "linux")]
fn install_rpm(bytes: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
    let file = tempfile::Builder::new().suffix(".rpm").tempfile()?;
    std::fs::write(file.path(), bytes)?;
    let status = std::process::Command::new("pkexec").args(["rpm", "-U", "--nosignature"]).arg(file.path()).status()?;
    if !status.success() {
        return Err(format!("pkexec rpm -U：{status}").into());
    }
    Ok(())
}
