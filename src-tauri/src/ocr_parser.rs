use regex::Regex;
use serde::Serialize;
use std::sync::OnceLock;

use crate::balancer::parse_rank;

#[derive(Debug, Clone, Serialize)]
pub struct ParsedPlayer {
    pub name: String,
    pub rank: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RankAnchor {
    pub rank: String,
    pub y0: i32,
    pub y1: i32,
}

#[derive(Debug, Clone)]
pub struct OcrLineData {
    pub text: String,
    pub y0: f64,
    pub y1: f64,
}

fn noise_patterns() -> &'static Vec<Regex> {
    static PATTERNS: OnceLock<Vec<Regex>> = OnceLock::new();
    PATTERNS.get_or_init(|| {
        vec![
            Regex::new(r"(?i)custom\s*game").unwrap(),
            Regex::new(r"(?i)summoner'?s?\s*rift").unwrap(),
            Regex::new(r"(?i)howling\s*abyss").unwrap(),
            Regex::new(r"(?i)blue\s*team").unwrap(),
            Regex::new(r"(?i)red\s*team").unwrap(),
            Regex::new(r"(?i)team\s*[12]").unwrap(),
            Regex::new(r"(?i)spectators?").unwrap(),
            Regex::new(r"(?i)start\s*game").unwrap(),
            Regex::new(r"(?i)invite").unwrap(),
            Regex::new(r"(?i)lobby").unwrap(),
            Regex::new(r"(?i)tournament").unwrap(),
            Regex::new(r"(?i)blind\s*pick").unwrap(),
            Regex::new(r"(?i)draft\s*pick").unwrap(),
            Regex::new(r"(?i)swap\s*teams?").unwrap(),
            Regex::new(r"(?i)add\s*bot").unwrap(),
            Regex::new(r"(?i)\(ranked\)").unwrap(),
            Regex::new(r"(?i)^w:\s*\d+").unwrap(),
            Regex::new(r"(?i)^\d+v\d+$").unwrap(),
            Regex::new(r"(?i)^lvl?\s*\d+$").unwrap(),
        ]
    })
}

fn rank_inline_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(
            r"(?i)\b(unranked|iron|bronze|silver|gold|plat(?:inum)?|emerald|diamond|master|grand\s*master|challenger)(?:\s+(?:[ivl1-4]{1,3}))?\b",
        )
        .unwrap()
    })
}

fn is_noise_line(line: &str) -> bool {
    let trimmed = line.trim();
    if trimmed.chars().count() < 2 {
        return true;
    }
    if trimmed.chars().all(|c| c.is_ascii_digit()) {
        return true;
    }
    noise_patterns().iter().any(|re| re.is_match(trimmed))
}

pub fn clean_player_name(raw: &str) -> String {
    static RE_PUNCT: OnceLock<Regex> = OnceLock::new();
    static RE_LVL_TAG: OnceLock<Regex> = OnceLock::new();
    static RE_PREFIX_GARBAGE: OnceLock<Regex> = OnceLock::new();
    static RE_LEAD_DASH: OnceLock<Regex> = OnceLock::new();
    static RE_TRAIL_DASH: OnceLock<Regex> = OnceLock::new();

    let re_punct = RE_PUNCT.get_or_init(|| Regex::new(r#"[|\[\]{}()<>\\/,.:;~"'`®©]+"#).unwrap());
    let re_lvl_tag =
        RE_LVL_TAG.get_or_init(|| Regex::new(r"^\s*\d{1,4}\s+[A-Za-z0-9®©]{1,3}\s+").unwrap());
    let re_prefix =
        RE_PREFIX_GARBAGE.get_or_init(|| Regex::new(r"^\s*(?:[Xx]|MM|oo|fo|A)\s+").unwrap());
    let re_lead_dash = RE_LEAD_DASH.get_or_init(|| Regex::new(r"^\s*[-–—•:]+\s*").unwrap());
    let re_trail_dash = RE_TRAIL_DASH.get_or_init(|| Regex::new(r"\s*[-–—•:]+\s*$").unwrap());

    let s = re_punct.replace_all(raw, " ");
    let s = re_lvl_tag.replace_all(&s, "");
    let s = re_prefix.replace_all(&s, "");
    let s = re_lead_dash.replace_all(&s, "");
    let s = re_trail_dash.replace_all(&s, "");
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn parse_ocr_text(raw_text: &str) -> Vec<ParsedPlayer> {
    let lines: Vec<&str> = raw_text
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .collect();

    let mut players: Vec<ParsedPlayer> = Vec::new();
    let inline_re = rank_inline_regex();
    let mut i = 0;

    while i < lines.len() {
        let line = lines[i];
        if is_noise_line(line) {
            i += 1;
            continue;
        }

        if let Some(full_rank) = parse_rank(line) {
            if let Some(last) = players.last_mut() {
                if last.rank == "Unranked" {
                    last.rank = full_rank.label;
                }
            }
            i += 1;
            continue;
        }

        if let Some(m) = inline_re.find(line) {
            if let Some(parsed_rank) = parse_rank(m.as_str()) {
                let combined = format!("{} {}", &line[..m.start()], &line[m.end()..]);
                let name_part = clean_player_name(&combined);
                if name_part.chars().count() >= 2 {
                    players.push(ParsedPlayer {
                        name: name_part,
                        rank: parsed_rank.label,
                    });
                    i += 1;
                    continue;
                }
            }
        }

        let name = clean_player_name(line);
        if name.chars().count() >= 2 {
            let mut rank = "Unranked".to_string();
            if i + 1 < lines.len() {
                if let Some(next_rank) = parse_rank(lines[i + 1]) {
                    rank = next_rank.label;
                    i += 1;
                }
            }
            players.push(ParsedPlayer { name, rank });
        }

        i += 1;
    }

    players.truncate(10);
    players
}

pub fn extract_rank_anchors_from_lines(lines: &[OcrLineData], scale: f64) -> Vec<RankAnchor> {
    static RANKED_RE: OnceLock<Regex> = OnceLock::new();
    static W_RE: OnceLock<Regex> = OnceLock::new();

    let ranked_re = RANKED_RE.get_or_init(|| Regex::new(r"(?i)\(ranked\)").unwrap());
    let w_re = W_RE.get_or_init(|| Regex::new(r"(?i)^w:").unwrap());
    let inline_re = rank_inline_regex();

    let mut anchors = Vec::new();
    for line in lines {
        let text = line.text.trim();
        if text.is_empty() || ranked_re.is_match(text) || w_re.is_match(text) {
            continue;
        }
        if let Some(m) = inline_re.find(text) {
            if let Some(parsed) = parse_rank(m.as_str()) {
                anchors.push(RankAnchor {
                    rank: parsed.label,
                    y0: (line.y0 / scale).round() as i32,
                    y1: (line.y1 / scale).round() as i32,
                });
            }
        }
    }
    anchors.truncate(5);
    anchors
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleans_player_names() {
        assert_eq!(clean_player_name("254 Xx Mangulica |"), "Mangulica");
        assert_eq!(clean_player_name("Bishøp"), "Bishøp");
    }

    #[test]
    fn parses_inline_and_multiline_ocr() {
        let text = "MistaAze\nDiamond III\nParadox Gold II";
        let players = parse_ocr_text(text);
        assert_eq!(players.len(), 2);
        assert_eq!(players[0].name, "MistaAze");
        assert_eq!(players[0].rank, "Diamond III");
        assert_eq!(players[1].name, "Paradox");
        assert_eq!(players[1].rank, "Gold II");
    }
}
