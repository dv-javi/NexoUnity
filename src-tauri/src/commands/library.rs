/// Skills and plugins library, in Claude Code's own formats and folders, so whatever is
/// installed here is also what Claude Code (and Nexo's Claude agents) load:
/// - skills: ~/.claude/skills/<name>/SKILL.md, plus the skills bundled in installed plugins;
/// - plugins: marketplaces under ~/.claude/plugins, installed and toggled with `claude plugin`.
use super::connections::{run, ConnectResult};
use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Skill {
    pub name: String,
    pub description: String,
    /// "user" for ~/.claude/skills, otherwise the plugin that ships it.
    pub source: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Plugin {
    /// "name@marketplace", the id `claude plugin` takes.
    pub id: String,
    pub name: String,
    pub marketplace: String,
    pub description: String,
    pub version: Option<String>,
    pub category: Option<String>,
    pub installed: bool,
    pub enabled: bool,
    /// A mod: a plugin that ships a hooks module (it changes Claude's own interface or behaviour).
    pub is_mod: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    pub skills: Vec<Skill>,
    pub plugins: Vec<Plugin>,
    pub marketplaces: Vec<String>,
    pub claude_installed: bool,
}

fn claude_dir() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_default()).join(".claude")
}

fn read_json(p: &Path) -> Option<Value> {
    serde_json::from_str(&std::fs::read_to_string(p).ok()?).ok()
}

/// `name` and `description` from SKILL.md front matter (plain or `>-` folded values).
fn parse_skill(md: &str) -> Option<(String, String)> {
    let body = md.strip_prefix("---")?;
    let fm = &body[..body.find("\n---")?];
    let (mut name, mut desc, mut in_desc) = (None, String::new(), false);
    for line in fm.lines() {
        if let Some(v) = line.strip_prefix("name:") {
            name = Some(v.trim().trim_matches('"').to_string());
            in_desc = false;
        } else if let Some(v) = line.strip_prefix("description:") {
            let v = v.trim();
            in_desc = v.is_empty() || v.starts_with('>') || v.starts_with('|');
            if !in_desc {
                desc = v.trim_matches('"').to_string();
            }
        } else if in_desc && line.starts_with([' ', '\t']) {
            if !desc.is_empty() {
                desc.push(' ');
            }
            desc.push_str(line.trim());
        } else {
            in_desc = false;
        }
    }
    Some((name?, desc))
}

fn skills_in(dir: &Path, source: &str, out: &mut Vec<Skill>) {
    for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let Ok(md) = std::fs::read_to_string(e.path().join("SKILL.md")) else { continue };
        if let Some((name, description)) = parse_skill(&md) {
            out.push(Skill { name, description, source: source.into() });
        }
    }
}

/// Whether the plugin folder ships a hooks module (`hooks/hooks.json` with `modules`), which is what makes it a mod.
fn is_mod(plugin_dir: &Path) -> bool {
    read_json(&plugin_dir.join("hooks/hooks.json"))
        .and_then(|v| v.get("modules").and_then(Value::as_array).map(|m| !m.is_empty()))
        .unwrap_or(false)
}

#[tauri::command]
pub async fn library_list() -> Library {
    tokio::task::spawn_blocking(|| {
        let root = claude_dir();
        let plugins_dir = root.join("plugins");
        let installed = read_json(&plugins_dir.join("installed_plugins.json"))
            .and_then(|v| v.get("plugins").cloned())
            .unwrap_or(Value::Null);
        let enabled = read_json(&root.join("settings.json"))
            .and_then(|v| v.get("enabledPlugins").cloned())
            .unwrap_or(Value::Null);

        let mut skills = vec![];
        skills_in(&root.join("skills"), "user", &mut skills);
        if let Some(map) = installed.as_object() {
            for (id, entries) in map {
                let path = entries.get(0).and_then(|e| e.get("installPath")).and_then(Value::as_str);
                if let Some(p) = path {
                    skills_in(&Path::new(p).join("skills"), id.split('@').next().unwrap_or(id), &mut skills);
                }
            }
        }

        let mut plugins = vec![];
        let mut marketplaces = vec![];
        for e in std::fs::read_dir(plugins_dir.join("marketplaces")).into_iter().flatten().flatten() {
            let mkt = e.file_name().to_string_lossy().to_string();
            let Some(manifest) = read_json(&e.path().join(".claude-plugin/marketplace.json")) else { continue };
            marketplaces.push(mkt.clone());
            for p in manifest.get("plugins").and_then(Value::as_array).into_iter().flatten() {
                let Some(name) = p.get("name").and_then(Value::as_str) else { continue };
                let id = format!("{name}@{mkt}");
                let s = |k: &str| p.get(k).and_then(Value::as_str).map(String::from);
                // Installed: look in its install folder; otherwise in the marketplace's copy, when the source is local.
                let dir = installed.get(&id).and_then(|e| e.get(0)).and_then(|e| e.get("installPath")).and_then(Value::as_str).map(PathBuf::from)
                    .or_else(|| s("source").filter(|src| src.starts_with("./")).map(|src| e.path().join(src)));
                plugins.push(Plugin {
                    is_mod: dir.is_some_and(|d| is_mod(&d)),
                    installed: installed.get(&id).is_some(),
                    enabled: enabled.get(&id).and_then(Value::as_bool).unwrap_or(false),
                    description: s("description").unwrap_or_default(),
                    version: s("version"),
                    category: s("category"),
                    name: name.into(),
                    marketplace: mkt.clone(),
                    id,
                });
            }
        }
        plugins.sort_by(|a, b| b.installed.cmp(&a.installed).then(a.name.cmp(&b.name)));
        skills.sort_by(|a, b| a.name.cmp(&b.name));
        marketplaces.sort();
        Library { skills, plugins, marketplaces, claude_installed: super::connections::which("claude") }
    })
    .await
    .unwrap_or(Library { skills: vec![], plugins: vec![], marketplaces: vec![], claude_installed: false })
}

/// Plugin ids, marketplace sources and skill names reach a command line: allow only plain tokens.
fn safe(arg: &str) -> bool {
    !arg.is_empty()
        && !arg.starts_with('-')
        && arg.len() < 300
        && arg.chars().all(|c| c.is_ascii_alphanumeric() || "@._-/:".contains(c))
}

/// install | uninstall | enable | disable a plugin, add a marketplace, or remove a user skill.
#[tauri::command]
pub async fn library_action(action: String, target: String) -> ConnectResult {
    tracing::info!(%action, %target, "library_action");
    if !safe(&target) {
        return ConnectResult { ok: false, error: Some("Nombre no válido".into()) };
    }
    let r = match action.as_str() {
        "install" | "uninstall" | "enable" | "disable" => run("claude", &["plugin", &action, &target], &[], 300).await,
        "add-marketplace" => run("claude", &["plugin", "marketplace", "add", &target], &[], 300).await,
        "remove-skill" if !target.contains(['/', '.']) => {
            std::fs::remove_dir_all(claude_dir().join("skills").join(&target)).map_err(|e| e.to_string())
        }
        _ => Err("Acción no válida".into()),
    };
    match r {
        Ok(()) => ConnectResult { ok: true, error: None },
        Err(e) => ConnectResult { ok: false, error: Some(e) },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_plain_and_folded_front_matter() {
        assert_eq!(
            parse_skill("---\nname: find-skills\ndescription: Finds skills.\n---\n# x"),
            Some(("find-skills".into(), "Finds skills.".into()))
        );
        assert_eq!(
            parse_skill("---\nname: cli\ndescription: >-\n  Use this\n  for X.\nlicense: MIT\n---\n"),
            Some(("cli".into(), "Use this for X.".into()))
        );
        assert_eq!(parse_skill("no front matter"), None);
    }

    #[test]
    fn detects_mods_by_their_hooks_module() {
        let dir = std::env::temp_dir().join(format!("nexo-mod-test-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("hooks")).unwrap();
        assert!(!is_mod(&dir));
        std::fs::write(dir.join("hooks/hooks.json"), r#"{"hooks":{}}"#).unwrap();
        assert!(!is_mod(&dir));
        std::fs::write(dir.join("hooks/hooks.json"), r#"{"modules":["./register.tsx"]}"#).unwrap();
        assert!(is_mod(&dir));
        std::fs::remove_dir_all(dir).ok();
    }

    #[test]
    fn rejects_unsafe_arguments() {
        assert!(safe("vercel@claude-plugins-official"));
        assert!(safe("anthropics/claude-code"));
        assert!(!safe("--force"));
        assert!(!safe("a; rm -rf ~"));
        assert!(!safe(""));
    }
}
