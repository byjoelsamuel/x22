//! The little bit of JSON, base64 and picture sniffing needed, without pulling in libraries.

/// A JSON string, quotes included.
pub fn quote(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

pub fn base64(bytes: &[u8]) -> String {
    const SET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = (chunk[0] as u32) << 16 | (*chunk.get(1).unwrap_or(&0) as u32) << 8 | *chunk.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            out.push(if i <= chunk.len() { SET[(n >> (18 - 6 * i)) as usize & 63] as char } else { '=' });
        }
    }
    out
}

/// What kind of picture this is, going by its first bytes. None for anything else.
pub fn picture_type(b: &[u8]) -> Option<&'static str> {
    if b.starts_with(&[0xff, 0xd8, 0xff]) {
        Some("image/jpeg")
    } else if b.starts_with(b"\x89PNG") {
        Some("image/png")
    } else if b.starts_with(b"RIFF") && b.get(8..12) == Some(b"WEBP") {
        Some("image/webp")
    } else if b.starts_with(b"BM") {
        Some("image/bmp")
    } else {
        None
    }
}

/// FNV-1a: only has to notice that a picture changed.
pub fn fingerprint(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf29ce484222325, |h, b| (h ^ *b as u64).wrapping_mul(0x100000001b3))
}

/// x22 shows up in Windows' media controls too, and must not follow itself.
pub fn is_x22(id: &str) -> bool {
    let id = id.to_lowercase();
    id == "dev.x22.player" || id.ends_with("x22.exe") || id.ends_with("electron.exe")
}

/// YouTube Music installed as an app of its own (from Chrome, Edge, …) or as a desktop client.
pub fn is_youtube_music(id: &str) -> bool {
    let id = id.to_lowercase();
    ["cinhimbnkkaeohfgghhklpknlkffjgod", "_crx_cinhimb", "music.youtube", "youtube-music", "youtubemusic"].iter().any(|s| id.contains(s))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_strings_are_escaped() {
        assert_eq!(quote("a \"b\" \\ \n é"), "\"a \\\"b\\\" \\\\ \\u000a é\"");
    }

    #[test]
    fn base64_matches_the_standard() {
        for (from, to) in [("", ""), ("f", "Zg=="), ("fo", "Zm8="), ("foo", "Zm9v"), ("foobar", "Zm9vYmFy")] {
            assert_eq!(base64(from.as_bytes()), to);
        }
    }

    #[test]
    fn only_pictures_are_pictures() {
        assert_eq!(picture_type(b"\x89PNG\r\n"), Some("image/png"));
        assert_eq!(picture_type(b"RIFF\0\0\0\0WEBPVP8"), Some("image/webp"));
        assert_eq!(picture_type(b"<svg onload="), None);
        assert_eq!(picture_type(b""), None);
    }

    #[test]
    fn knows_x22_from_other_players() {
        assert!(is_x22("dev.x22.player") && is_x22("C:\\Apps\\x22.exe"));
        assert!(!is_x22("Chrome") && !is_x22("Spotify.exe"));
        assert!(is_youtube_music("Chrome._crx_cinhimbnkkaeohfgghhklp") && !is_youtube_music("Chrome"));
    }
}
