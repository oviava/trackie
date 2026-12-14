fn main() {
    println!("cargo:rerun-if-env-changed=npm_node_execpath");
    let node = std::env::var("npm_node_execpath").unwrap_or_else(|_| "node".into());
    println!("cargo:rustc-env=TRACKIE_NODE={node}");
    tauri_build::build()
}
