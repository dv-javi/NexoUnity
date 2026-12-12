/// Plan usage per provider, from sources Nexo can read without borrowing another app's login:
/// - ChatGPT (Codex): the rate-limit snapshot Codex writes into its local session logs.
/// - OpenRouter: the key Nexo stored itself, via GET /api/v1/key.
use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct UsageWindow {
    pub label: String,
    pub used_percent: f64,
    /// Unix seconds; None when unknown or already reset.
    pub resets_at: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderUsage {
    pub provider_id: String,
    pub name: String,
    pub plan: Option<String>,
    pub windows: Vec<UsageWindow>,
    /// Spend summary for pay-as-you-go accounts, e.g. "Hoy $0.12 · Semana $1.40".
    pub spend: Option<String>,
    /// Unix seconds of the data snapshot.
    pub as_of: Option<i64>,
}

fn now() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

fn window_label(minutes: i64) -> String {
    match minutes {
        300 => "Límite de 5 horas".into(),
        1440 => "Diario".into(),
        10080 => "Semanal".into(),
        m if m >= 40000 => "Mensual".into(),
        m if m % 60 == 0 => format!("Límite de {} horas", m / 60),
        m => format!("Límite de {m} min"),
    }
}

/// One Codex rate-limit window ({used_percent, window_minutes, resets_at}); a window whose
/// reset time has passed is shown as fresh.
fn codex_window(v: &Value, now: i64) -> Option<UsageWindow> {
    let used = v.get("used_percent")?.as_f64()?;
    let minutes = v.get("window_minutes").and_then(Value::as_i64).unwrap_or(0);
    let resets = v.get("resets_at").and_then(Value::as_i64);
    let expired = resets.is_some_and(|r| r <= now);
    Some(UsageWindow {
        label: window_label(minutes),
        used_percent: if expired { 0.0 } else { used },
        resets_at: if expired { None } else { resets },
    })
}

fn find_key<'a>(v: &'a Value, key: &str) -> Option<&'a Value> {
    match v {
        Value::Object(m) => m.get(key).or_else(|| m.values().find_map(|x| find_key(x, key))),
        Value::Array(a) => a.iter().find_map(|x| find_key(x, key)),
        _ => None,
    }
}

fn newest_jsonl(dir: &Path) -> Option<PathBuf> {
    let mut best: Option<(std::time::SystemTime, PathBuf)> = None;
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
            } else if p.extension().is_some_and(|x| x == "jsonl") {
                let t = e.metadata().and_then(|m| m.modified()).unwrap_or(std::time::UNIX_EPOCH);
                if best.as_ref().map_or(true, |(bt, _)| t > *bt) {
                    best = Some((t, p));
                }
            }
        }
    }
    best.map(|(_, p)| p)
}

fn codex_from_log(text: &str, now: i64) -> Option<ProviderUsage> {
    let line = text.lines().rev().find(|l| l.contains("\"rate_limits\""))?;
    let v: Value = serde_json::from_str(line).ok()?;
    let rl = find_key(&v, "rate_limits")?;
    let windows: Vec<_> = ["primary", "secondary"].iter().filter_map(|k| codex_window(rl.get(*k)?, now)).collect();
    if windows.is_empty() {
        return None;
    }
    let as_of = v.get("timestamp").and_then(Value::as_str)
        .and_then(|t| chrono_like_parse(t));
    Some(ProviderUsage {
        provider_id: "codex".into(),
        name: "ChatGPT".into(),
        plan: rl.get("plan_type").and_then(Value::as_str).map(|p| {
            let mut c = p.chars();
            c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
        }),
        windows,
        spend: None,
        as_of,
    })
}

/// Parses "2026-12-09T22:35:39.123Z" to Unix seconds without a date crate.
fn chrono_like_parse(t: &str) -> Option<i64> {
    let (date, time) = t.split_once('T')?;
    let mut d = date.split('-').map(|x| x.parse::<i64>().ok());
    let (y, m, day) = (d.next()??, d.next()??, d.next()??);
    let mut hms = time.trim_end_matches('Z').split(':');
    let (h, mi) = (hms.next()?.parse::<i64>().ok()?, hms.next()?.parse::<i64>().ok()?);
    let s = hms.next()?.split('.').next()?.parse::<i64>().ok()?;
    // Days from civil (Howard Hinnant).
    let y2 = if m <= 2 { y - 1 } else { y };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    Some(days * 86400 + h * 3600 + mi * 60 + s)
}

fn codex_usage() -> Option<ProviderUsage> {
    let home = std::env::var("HOME").ok()?;
    let codex_home = Path::new(&home).join(".codex");
    let mut u = codex_usage_at(&codex_home)?;
    if let Some(p) = super::accounts::codex_plan(&codex_home) {
        if u.plan.as_deref().is_some_and(|lp| !lp.eq_ignore_ascii_case(&p)) {
            return None; // limits from an older plan
        }
        u.plan = Some(p);
    }
    Some(u)
}

/// Usage for one Codex home (the default ~/.codex or an extra account's CODEX_HOME).
pub fn codex_usage_at(codex_home: &Path) -> Option<ProviderUsage> {
    let file = newest_jsonl(&codex_home.join("sessions"))?;
    codex_from_log(&std::fs::read_to_string(file).ok()?, now())
}

async fn openrouter_usage() -> Option<ProviderUsage> {
    let key = keyring::Entry::new("com.nexoenvironment.harness", "provider:openrouter").ok()?.get_password().ok()?;
    let resp = reqwest::Client::new()
        .get("https://openrouter.ai/api/v1/key")
        .bearer_auth(key)
        .timeout(std::time::Duration::from_secs(8))
        .send()
        .await
        .ok()?;
    let v: Value = resp.json().await.ok()?;
    let d = v.get("data")?;
    let f = |k: &str| d.get(k).and_then(Value::as_f64);
    let mut windows = vec![];
    if let (Some(used), Some(limit)) = (f("usage"), f("limit")) {
        if limit > 0.0 {
            windows.push(UsageWindow { label: "Crédito de la clave".into(), used_percent: (used / limit * 100.0).min(100.0), resets_at: None });
        }
    }
    let spend = match (f("usage_daily"), f("usage_weekly")) {
        (Some(day), Some(week)) => Some(format!("Hoy ${day:.2} · Semana ${week:.2}")),
        _ => f("usage").map(|u| format!("Total ${u:.2}")),
    };
    Some(ProviderUsage {
        provider_id: "openrouter".into(),
        name: "OpenRouter".into(),
        plan: d.get("is_free_tier").and_then(Value::as_bool).map(|free| if free { "Gratis".into() } else { "Pago por uso".into() }),
        windows,
        spend,
        as_of: Some(now()),
    })
}

/// Claude Code keeps its sign-in in the Keychain ("Claude Code-credentials"); macOS asks the
/// user before Nexo can read it. The token is only sent to Anthropic, never to the UI.
async fn claude_usage() -> Option<ProviderUsage> {
    let user = std::env::var("USER").ok()?;
    let raw = tokio::task::spawn_blocking(move || keyring::Entry::new("Claude Code-credentials", &user).ok()?.get_password().ok())
        .await
        .ok()??;
    let creds: Value = serde_json::from_str(&raw).ok()?;
    let oauth = creds.get("claudeAiOauth")?;
    let token = oauth.get("accessToken")?.as_str()?;
    let resp = reqwest::Client::new()
        .get("https://api.anthropic.com/api/oauth/usage")
        .bearer_auth(token)
        .header("anthropic-beta", "oauth-2025-04-20")
        .timeout(std::time::Duration::from_secs(8))
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() {
        tracing::debug!(status = %resp.status(), "claude usage unavailable");
        return None;
    }
    let v: Value = resp.json().await.ok()?;
    claude_from_json(&v, oauth.get("subscriptionType").and_then(Value::as_str))
}

fn claude_from_json(v: &Value, plan: Option<&str>) -> Option<ProviderUsage> {
    let windows: Vec<_> = [("five_hour", "Límite de 5 horas"), ("seven_day", "Semanal · todos los modelos"), ("seven_day_opus", "Semanal · Opus")]
        .iter()
        .filter_map(|(k, label)| {
            let w = v.get(*k)?;
            Some(UsageWindow {
                label: (*label).into(),
                used_percent: w.get("utilization")?.as_f64()?,
                resets_at: w.get("resets_at").and_then(Value::as_str).and_then(|t| chrono_like_parse(&t[..t.len().min(19)])),
            })
        })
        .collect();
    if windows.is_empty() {
        return None;
    }
    Some(ProviderUsage {
        provider_id: "claude-code".into(),
        name: "Claude".into(),
        plan: plan.map(|p| {
            let mut c = p.chars();
            c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
        }),
        windows,
        spend: None,
        as_of: Some(now()),
    })
}

#[tauri::command]
pub async fn provider_usage() -> Vec<ProviderUsage> {
    let codex = tokio::task::spawn_blocking(codex_usage).await.ok().flatten();
    let (claude, openrouter) = tokio::join!(claude_usage(), openrouter_usage());
    claude.into_iter().chain(codex).chain(openrouter).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_claude_usage_windows() {
        let v: Value = serde_json::from_str(r#"{"five_hour":{"utilization":35.0,"resets_at":"2026-12-09T22:35:39.512+00:00"},"seven_day":{"utilization":28.0,"resets_at":null},"seven_day_opus":null}"#).unwrap();
        let u = claude_from_json(&v, Some("pro")).unwrap();
        assert_eq!(u.plan.as_deref(), Some("Pro"));
        assert_eq!(u.windows.len(), 2);
        assert_eq!(u.windows[0].resets_at, Some(1_796_855_739));
        assert_eq!(u.windows[1], UsageWindow { label: "Semanal · todos los modelos".into(), used_percent: 28.0, resets_at: None });
    }

    #[test]
    fn reads_codex_rate_limits_and_resets_expired_windows() {
        let log = r#"{"timestamp":"2026-12-09T22:35:39.000Z","payload":{"rate_limits":{"primary":{"used_percent":35.0,"window_minutes":300,"resets_at":2000},"secondary":{"used_percent":28.0,"window_minutes":10080,"resets_at":500},"plan_type":"plus"}}}"#;
        let u = codex_from_log(&format!("{{}}\n{log}\n"), 1000).unwrap();
        assert_eq!(u.plan.as_deref(), Some("Plus"));
        assert_eq!(u.windows[0], UsageWindow { label: "Límite de 5 horas".into(), used_percent: 35.0, resets_at: Some(2000) });
        assert_eq!(u.windows[1], UsageWindow { label: "Semanal".into(), used_percent: 0.0, resets_at: None });
        assert_eq!(u.as_of, Some(1_796_855_739));
    }
}
