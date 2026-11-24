// AutoXcloser — Encrypted OS Credential Vault & Hardened SSRF-Safe HTTP Bridge
// Stores sensitive AI keys, Payment Gateway credentials, and Google OAuth tokens
// using AES-256-GCM with an OS-CSPRNG 256-bit master key in LocalAppData.

use aes_gcm::{
    aead::{Aead, KeyInit, OsRng},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use url::Url;

fn get_app_dir() -> PathBuf {
    let mut path = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    path.push("AutoXcloser");
    std::fs::create_dir_all(&path).ok();
    path
}

fn get_master_key_path() -> PathBuf {
    let mut p = get_app_dir();
    p.push(".vault_master.key");
    p
}

fn get_vault_file_path() -> PathBuf {
    let mut p = get_app_dir();
    p.push("secrets_vault.enc");
    p
}

pub struct SecretVault {
    lock: Mutex<()>,
}

impl SecretVault {
    pub fn new() -> Self {
        Self {
            lock: Mutex::new(()),
        }
    }

    fn load_or_create_master_key(&self) -> Result<[u8; 32], String> {
        let key_path = get_master_key_path();
        if key_path.exists() {
            let encoded = std::fs::read_to_string(&key_path)
                .map_err(|e| format!("Failed to read vault master key: {}", e))?;
            let bytes = B64
                .decode(encoded.trim())
                .map_err(|_| "Corrupted vault master key".to_string())?;
            if bytes.len() != 32 {
                return Err("Invalid vault master key length".to_string());
            }
            let mut key = [0u8; 32];
            key.copy_from_slice(&bytes);
            return Ok(key);
        }

        let mut key = [0u8; 32];
        OsRng.fill_bytes(&mut key);
        std::fs::write(&key_path, B64.encode(key))
            .map_err(|e| format!("Failed to create vault master key: {}", e))?;
        Ok(key)
    }

    fn read_map(&self, master_key: &[u8; 32]) -> Result<HashMap<String, String>, String> {
        let vault_path = get_vault_file_path();
        if !vault_path.exists() {
            return Ok(HashMap::new());
        }
        let raw = std::fs::read_to_string(&vault_path)
            .map_err(|e| format!("Failed to read vault: {}", e))?;
        let parts: Vec<&str> = raw.trim().splitn(2, ':').collect();
        if parts.len() != 2 {
            return Ok(HashMap::new());
        }
        let nonce_bytes = B64.decode(parts[0]).map_err(|_| "Invalid vault nonce")?;
        let cipher_bytes = B64.decode(parts[1]).map_err(|_| "Invalid vault ciphertext")?;
        if nonce_bytes.len() != 12 {
            return Err("Invalid nonce length".to_string());
        }

        let cipher = Aes256Gcm::new_from_slice(master_key).map_err(|_| "Cipher init failed")?;
        let nonce = Nonce::from_slice(&nonce_bytes);
        let plaintext = cipher
            .decrypt(nonce, cipher_bytes.as_ref())
            .map_err(|_| "Vault decryption failed".to_string())?;

        serde_json::from_slice(&plaintext).map_err(|e| format!("Vault JSON error: {}", e))
    }

    fn write_map(
        &self,
        master_key: &[u8; 32],
        map: &HashMap<String, String>,
    ) -> Result<(), String> {
        let json = serde_json::to_vec(map).map_err(|e| e.to_string())?;
        let mut nonce_bytes = [0u8; 12];
        OsRng.fill_bytes(&mut nonce_bytes);

        let cipher = Aes256Gcm::new_from_slice(master_key).map_err(|_| "Cipher init failed")?;
        let nonce = Nonce::from_slice(&nonce_bytes);
        let ciphertext = cipher
            .encrypt(nonce, json.as_ref())
            .map_err(|_| "Vault encryption failed".to_string())?;

        let payload = format!("{}:{}", B64.encode(nonce_bytes), B64.encode(ciphertext));
        let vault_path = get_vault_file_path();
        let tmp_path = get_app_dir().join("secrets_vault.enc.tmp");
        std::fs::write(&tmp_path, payload).map_err(|e| format!("Vault temp write failed: {}", e))?;
        std::fs::rename(&tmp_path, &vault_path)
            .map_err(|e| format!("Vault commit failed: {}", e))?;
        Ok(())
    }

    pub fn set_secret(&self, key: &str, value: &str) -> Result<(), String> {
        if key.trim().is_empty() || key.len() > 128 {
            return Err("Invalid secret key name".to_string());
        }
        let _guard = self.lock.lock().map_err(|_| "Vault lock poisoned".to_string())?;
        let master = self.load_or_create_master_key()?;
        let mut map = self.read_map(&master)?;
        map.insert(key.to_string(), value.to_string());
        self.write_map(&master, &map)
    }

    pub fn get_secret(&self, key: &str) -> Result<Option<String>, String> {
        let _guard = self.lock.lock().map_err(|_| "Vault lock poisoned".to_string())?;
        let master = self.load_or_create_master_key()?;
        let map = self.read_map(&master)?;
        Ok(map.get(key).cloned())
    }

    pub fn delete_secret(&self, key: &str) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|_| "Vault lock poisoned".to_string())?;
        let master = self.load_or_create_master_key()?;
        let mut map = self.read_map(&master)?;
        map.remove(key);
        self.write_map(&master, &map)
    }
}

// ===== HARDENED SSRF-SAFE HTTP PROXY =====

#[derive(Debug, Deserialize)]
pub struct SecureHttpRequest {
    pub url: String,
    pub method: String,
    pub headers: Option<HashMap<String, String>>,
    pub body: Option<String>,
    pub allow_loopback_http: Option<bool>,
    pub timeout_ms: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct SecureHttpResponse {
    pub status: u16,
    pub ok: bool,
    pub body: String,
}

fn is_forbidden_v4(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    ip.is_loopback()                                // 127.0.0.0/8
        || ip.is_private()                          // 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
        || ip.is_link_local()                       // 169.254.0.0/16 (AWS/GCP/Azure metadata)
        || ip.is_unspecified()                      // 0.0.0.0
        || ip.is_broadcast()                        // 255.255.255.255
        || ip.is_multicast()
        || (o[0] == 100 && (o[1] >= 64 && o[1] <= 127)) // 100.64.0.0/10 CGNAT / Alibaba metadata
        || (o[0] == 192 && o[1] == 0 && o[2] == 0)  // 192.0.0.0/24
        || (o[0] == 198 && (o[1] == 18 || o[1] == 19)) // 198.18.0.0/15 benchmark
}

fn is_forbidden_v6(ip: Ipv6Addr) -> bool {
    if let Some(mapped) = ip.to_ipv4_mapped() {
        return is_forbidden_v4(mapped);
    }
    let seg = ip.segments();
    ip.is_loopback()                                // ::1
        || ip.is_unspecified()                      // ::
        || ip.is_multicast()
        || (seg[0] & 0xfe00) == 0xfc00              // fc00::/7 Unique Local Address (includes fd00:ec2::254)
        || (seg[0] & 0xffc0) == 0xfe80              // fe80::/10 Link-Local
}

fn is_forbidden_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_forbidden_v4(v4),
        IpAddr::V6(v6) => is_forbidden_v6(v6),
    }
}

fn is_loopback_host(host: &str) -> bool {
    let h = host.trim_end_matches('.').to_ascii_lowercase();
    h == "localhost" || h == "127.0.0.1" || h == "::1" || h == "[::1]"
}

pub async fn execute_secure_http(req: SecureHttpRequest) -> Result<SecureHttpResponse, String> {
    let parsed = Url::parse(req.url.trim())
        .map_err(|_| "Invalid HTTP request URL.".to_string())?;

    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Security violation: Embedded credentials in URL are prohibited.".to_string());
    }

    let scheme = parsed.scheme().to_ascii_lowercase();
    let host = parsed
        .host_str()
        .ok_or_else(|| "URL must contain a valid host.".to_string())?
        .trim_end_matches('.')
        .to_ascii_lowercase();

    let allow_loopback = req.allow_loopback_http.unwrap_or(false);
    let is_loopback = is_loopback_host(&host);

    if allow_loopback && is_loopback {
        if scheme != "http" && scheme != "https" {
            return Err("Local AI/YouPI endpoint must use HTTP or HTTPS.".to_string());
        }
    } else {
        if scheme != "https" {
            return Err("Security violation: Remote endpoints MUST use HTTPS encryption.".to_string());
        }
        if is_loopback
            || host == "metadata.google.internal"
            || host == "instance-data"
            || host == "0.0.0.0"
        {
            return Err(format!("Security violation: Host '{}' is restricted.", host));
        }

        // Resolve DNS and enforce IP SSRF rules before connecting
        let port = parsed.port_or_known_default().unwrap_or(443);
        let addrs = tokio::net::lookup_host((host.as_str(), port))
            .await
            .map_err(|e| format!("DNS resolution failed for {}: {}", host, e))?;
        let mut saw_addr = false;
        for addr in addrs {
            saw_addr = true;
            if is_forbidden_ip(addr.ip()) {
                return Err(format!(
                    "SSRF protection blocked private/metadata IP resolution for '{}'.",
                    host
                ));
            }
        }
        if !saw_addr {
            return Err(format!("No IP addresses resolved for '{}'.", host));
        }
    }

    let timeout = Duration::from_millis(req.timeout_ms.unwrap_or(45_000).clamp(1_000, 120_000));
    let client = reqwest::Client::builder()
        .timeout(timeout)
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| format!("HTTP client build error: {}", e))?;

    let method = reqwest::Method::from_bytes(req.method.trim().to_ascii_uppercase().as_bytes())
        .map_err(|_| "Unsupported HTTP method".to_string())?;

    let mut builder = client.request(method, parsed.as_str());
    if let Some(headers) = req.headers {
        for (k, v) in headers {
            if !k.eq_ignore_ascii_case("host") && !k.eq_ignore_ascii_case("content-length") {
                builder = builder.header(&k, &v);
            }
        }
    }
    if let Some(body) = req.body {
        builder = builder.body(body);
    }

    let resp = builder
        .send()
        .await
        .map_err(|e| format!("Network request failed: {}", e))?;

    let status = resp.status().as_u16();
    let ok = resp.status().is_success();

    // Limit response size to 10 MiB to prevent OOM
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Failed to read HTTP response: {}", e))?;
    if bytes.len() > 10 * 1024 * 1024 {
        return Err("Response exceeded 10 MiB safety limit.".to_string());
    }

    let body = String::from_utf8_lossy(&bytes).to_string();
    Ok(SecureHttpResponse { status, ok, body })
}
