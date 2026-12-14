use std::{
    env,
    error::Error,
    io::{BufRead, BufReader},
    path::Path,
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::Duration,
};
use tauri::{webview::NewWindowResponse, Manager, Url, WebviewUrl, WebviewWindowBuilder};

fn start_dashboard(app: &tauri::App) -> Result<Url, Box<dyn Error>> {
    // Finder doesn't inherit the shell's PATH. Codex also needs Node on PATH.
    let node = Path::new(env!("TRACKIE_NODE"));
    let mut paths = vec![Path::new("/opt/homebrew/bin"), Path::new("/usr/local/bin")];
    if let Some(bin) = node.parent().filter(|bin| bin.is_absolute()) {
        paths.insert(0, bin);
    }
    let path = env::join_paths(
        paths
            .into_iter()
            .map(Path::to_owned)
            .chain(env::split_paths(&env::var_os("PATH").unwrap_or_default())),
    )?;

    let mut server = Command::new(if node.exists() {
        node
    } else {
        Path::new("node")
    })
    .env("PATH", path)
    .arg(app.path().resource_dir()?.join("dashboard/server.mjs"))
    .stdin(Stdio::piped())
    .stdout(Stdio::piped())
    .spawn()?;

    // Only load the address reported by our child after it binds its socket.
    let stdout = server.stdout.take().unwrap();
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let _ = tx.send(BufReader::new(stdout).lines().next());
    });
    let port = rx
        .recv_timeout(Duration::from_secs(10))?
        .ok_or("Dashboard exited during startup")??
        .parse::<u16>()?;
    // Keep the pipe open until Tauri exits. The server shuts down on EOF.
    app.manage(server.stdin.take().unwrap());
    let handle = app.handle().clone();
    thread::spawn(move || {
        let _ = server.wait();
        handle.exit(1);
    });
    Ok(format!("http://127.0.0.1:{port}/").parse()?)
}

fn open_link(url: &Url) {
    if matches!(url.scheme(), "http" | "https")
        || (url.scheme() == "codex" && url.host_str() == Some("threads"))
    {
        let _ = Command::new("/usr/bin/open").arg(url.as_str()).status();
    }
}

fn main() -> tauri::Result<()> {
    tauri::Builder::default()
        .setup(|app| {
            let url = match start_dashboard(app) {
                Ok(url) => url,
                Err(error) => {
                    eprintln!("Trackie startup failed: {error}");
                    let _ = Command::new("/usr/bin/osascript")
                        .args(["-e", r#"display alert "Trackie could not start" message "Check that Node 26 is installed and rebuild Trackie with npm run desktop:build." as critical"#])
                        .status();
                    app.handle().exit(1);
                    return Ok(());
                }
            };
            let origin = url.origin();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("Trackie")
                .inner_size(1100.0, 800.0)
                .min_inner_size(400.0, 440.0)
                .center()
                .on_navigation(move |url| {
                    if url.origin() == origin {
                        return true;
                    }
                    open_link(url);
                    false
                })
                .on_new_window(|url, _| {
                    open_link(&url);
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
}
