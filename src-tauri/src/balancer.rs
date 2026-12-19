use rand::seq::SliceRandom;
use rand::Rng;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::OnceLock;

pub const ROLES: [&str; 5] = ["Top", "Jungle", "Mid", "ADC", "Support"];

const TIERS_WITH_DIVISIONS: [&str; 7] = [
    "Iron",
    "Bronze",
    "Silver",
    "Gold",
    "Platinum",
    "Emerald",
    "Diamond",
];
const DIVISIONS: [&str; 4] = ["IV", "III", "II", "I"];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct RankInfo {
    pub label: String,
    pub score: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerInput {
    pub name: String,
    #[serde(default)]
    pub rank: Option<String>,
    #[serde(default)]
    pub locked_role: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchedPlayer {
    pub name: String,
    pub rank: String,
    pub score: i32,
    pub locked_role: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Matchup {
    pub role: String,
    pub blue: MatchedPlayer,
    pub red: MatchedPlayer,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchupResult {
    pub matchups: Vec<Matchup>,
    pub blue_total: i32,
    pub red_total: i32,
    pub diff: i32,
}

pub fn get_ranks() -> &'static Vec<RankInfo> {
    static RANKS: OnceLock<Vec<RankInfo>> = OnceLock::new();
    RANKS.get_or_init(|| {
        let mut ranks = vec![RankInfo {
            label: "Unranked".to_string(),
            score: 0,
        }];
        let mut score = 1;
        for tier in TIERS_WITH_DIVISIONS {
            for div in DIVISIONS {
                ranks.push(RankInfo {
                    label: format!("{tier} {div}"),
                    score,
                });
                score += 1;
            }
        }
        for apex in ["Master", "Grandmaster", "Challenger"] {
            ranks.push(RankInfo {
                label: apex.to_string(),
                score,
            });
            score += 1;
        }
        ranks
    })
}

fn find_rank_by_label(label_lower: &str) -> Option<RankInfo> {
    get_ranks()
        .iter()
        .find(|r| r.label.to_lowercase() == label_lower)
        .cloned()
}

fn normalize_division(raw: &str) -> Option<&'static str> {
    let orig = raw.trim();
    if orig.is_empty() {
        return Some("IV");
    }
    match orig {
        "4" => return Some("IV"),
        "3" => return Some("III"),
        "2" => return Some("II"),
        "1" => return Some("I"),
        _ => {}
    }
    let cleaned: String = orig
        .chars()
        .map(|c| match c {
            '1' | 'l' | 'L' | '|' | 'i' | 'I' => 'I',
            _ => c.to_ascii_uppercase(),
        })
        .collect();
    match cleaned.as_str() {
        "IV" => Some("IV"),
        "III" => Some("III"),
        "II" => Some("II"),
        "I" => Some("I"),
        _ => None,
    }
}

struct TierAlias {
    regex: Regex,
    tier: &'static str,
    has_div: bool,
}

fn tier_aliases() -> &'static Vec<TierAlias> {
    static ALIASES: OnceLock<Vec<TierAlias>> = OnceLock::new();
    ALIASES.get_or_init(|| {
        vec![
            TierAlias {
                regex: Regex::new(r"(?i)^(?:unranked|unrank)$").unwrap(),
                tier: "Unranked",
                has_div: false,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:ir[o0]n)$").unwrap(),
                tier: "Iron",
                has_div: true,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:br[o0]nze)$").unwrap(),
                tier: "Bronze",
                has_div: true,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:s[i1l]lver|s[i1l]1ver)$").unwrap(),
                tier: "Silver",
                has_div: true,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:g[o0]ld)$").unwrap(),
                tier: "Gold",
                has_div: true,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:plat(?:[i1l]num)?|p[i1l]at(?:[i1l]num)?)$").unwrap(),
                tier: "Platinum",
                has_div: true,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:emera[l1]d|eme)$").unwrap(),
                tier: "Emerald",
                has_div: true,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:d[i1l]a(?:m[o0]nd)?)$").unwrap(),
                tier: "Diamond",
                has_div: true,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:master|masters)$").unwrap(),
                tier: "Master",
                has_div: false,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:grandmaster|grand\s*master|gm)$").unwrap(),
                tier: "Grandmaster",
                has_div: false,
            },
            TierAlias {
                regex: Regex::new(r"(?i)^(?:cha[l1][l1]enger|chall)$").unwrap(),
                tier: "Challenger",
                has_div: false,
            },
        ]
    })
}

pub fn parse_rank(text: &str) -> Option<RankInfo> {
    static PUNCT_RE: OnceLock<Regex> = OnceLock::new();
    static SHORT_RE: OnceLock<Regex> = OnceLock::new();
    static GM_RE: OnceLock<Regex> = OnceLock::new();

    let punct_re = PUNCT_RE.get_or_init(|| Regex::new(r"[()\[\],:;•|]").unwrap());
    let short_re = SHORT_RE.get_or_init(|| Regex::new(r"(?i)^([ibsgped])\s*([1-4])$").unwrap());
    let gm_re = GM_RE.get_or_init(|| Regex::new(r"(?i)^grand\s*master$").unwrap());

    let replaced = punct_re.replace_all(text.trim(), " ");
    let cleaned: String = replaced.split_whitespace().collect::<Vec<_>>().join(" ");
    if cleaned.is_empty() {
        return None;
    }

    let lower = cleaned.to_lowercase();
    if let Some(exact) = find_rank_by_label(&lower) {
        return Some(exact);
    }

    match lower.as_str() {
        "u" => return find_rank_by_label("unranked"),
        "m" => return find_rank_by_label("master"),
        "c" => return find_rank_by_label("challenger"),
        _ => {}
    }

    if let Some(caps) = short_re.captures(&cleaned) {
        let tier = match caps[1].to_ascii_lowercase().as_str() {
            "i" => "Iron",
            "b" => "Bronze",
            "s" => "Silver",
            "g" => "Gold",
            "p" => "Platinum",
            "e" => "Emerald",
            "d" => "Diamond",
            _ => return None,
        };
        let div = normalize_division(&caps[2])?;
        return find_rank_by_label(&format!("{tier} {div}").to_lowercase());
    }

    if gm_re.is_match(&cleaned) {
        return find_rank_by_label("grandmaster");
    }

    let mut parts = cleaned.split_whitespace();
    let tier_token = parts.next()?;
    let div_token = parts.next();

    for alias in tier_aliases() {
        if alias.regex.is_match(tier_token) {
            if !alias.has_div {
                return find_rank_by_label(&alias.tier.to_lowercase());
            }
            let div = div_token
                .and_then(normalize_division)
                .unwrap_or("IV");
            return find_rank_by_label(&format!("{} {}", alias.tier, div).to_lowercase());
        }
    }

    None
}

pub fn generate_matchups(players: Vec<PlayerInput>) -> Result<MatchupResult, String> {
    let mut rng = rand::thread_rng();

    struct InternalPlayer {
        player: MatchedPlayer,
        tie_breaker: f64,
    }

    let mut valid: Vec<InternalPlayer> = players
        .into_iter()
        .filter(|p| !p.name.trim().is_empty())
        .map(|p| {
            let parsed = p
                .rank
                .as_deref()
                .and_then(parse_rank)
                .unwrap_or(RankInfo {
                    label: "Unranked".to_string(),
                    score: 0,
                });
            let locked_role = p
                .locked_role
                .filter(|r| ROLES.contains(&r.as_str()));
            InternalPlayer {
                player: MatchedPlayer {
                    name: p.name.trim().to_string(),
                    rank: parsed.label,
                    score: parsed.score,
                    locked_role,
                },
                tie_breaker: rng.gen::<f64>(),
            }
        })
        .collect();

    if valid.len() < 2 || valid.len() % 2 != 0 {
        return Err("An even number of players is required (e.g. 10 for 5v5).".to_string());
    }

    valid.sort_by(|a, b| {
        b.player
            .score
            .cmp(&a.player.score)
            .then_with(|| b.tie_breaker.partial_cmp(&a.tie_breaker).unwrap())
    });

    let pairs: Vec<[MatchedPlayer; 2]> = valid
        .chunks_exact(2)
        .map(|chunk| [chunk[0].player.clone(), chunk[1].player.clone()])
        .collect();

    let pair_count = pairs.len();
    let total_masks = 1usize << pair_count;

    #[derive(Clone, Copy)]
    struct Candidate {
        mask: usize,
        diff: i32,
        blue_sum: i32,
        red_sum: i32,
    }

    let mut candidates = Vec::with_capacity(total_masks);
    let mut min_diff = i32::MAX;

    for mask in 0..total_masks {
        let mut blue_sum = 0;
        let mut red_sum = 0;
        for (i, [p0, p1]) in pairs.iter().enumerate() {
            if (mask >> i) & 1 == 1 {
                blue_sum += p1.score;
                red_sum += p0.score;
            } else {
                blue_sum += p0.score;
                red_sum += p1.score;
            }
        }
        let diff = (blue_sum - red_sum).abs();
        if diff < min_diff {
            min_diff = diff;
        }
        candidates.push(Candidate {
            mask,
            diff,
            blue_sum,
            red_sum,
        });
    }

    let mut pool: Vec<Candidate> = candidates
        .iter()
        .copied()
        .filter(|c| c.diff == min_diff)
        .collect();
    if pool.len() < 2 {
        let near_pool: Vec<Candidate> = candidates
            .iter()
            .copied()
            .filter(|c| c.diff <= min_diff + 1)
            .collect();
        if near_pool.len() >= 2 {
            pool = near_pool;
        }
    }

    let chosen = *pool.choose(&mut rng).unwrap();

    let role_pool: Vec<&str> = ROLES.iter().copied().take(pair_count).collect();
    let mut used_roles: HashSet<String> = HashSet::new();
    let mut assigned_roles: Vec<Option<String>> = vec![None; pair_count];

    let mut pair_order: Vec<usize> = (0..pair_count).collect();
    pair_order.shuffle(&mut rng);

    for idx in pair_order {
        let [p0, p1] = &pairs[idx];
        let mut locks: Vec<String> = [p0.locked_role.as_deref(), p1.locked_role.as_deref()]
            .into_iter()
            .flatten()
            .filter(|r| role_pool.contains(r))
            .map(|r| r.to_string())
            .collect();
        locks.shuffle(&mut rng);
        for lock in locks {
            if !used_roles.contains(&lock) {
                used_roles.insert(lock.clone());
                assigned_roles[idx] = Some(lock);
                break;
            }
        }
    }

    let mut remaining_roles: Vec<String> = role_pool
        .into_iter()
        .filter(|r| !used_roles.contains(*r))
        .map(|r| r.to_string())
        .collect();
    remaining_roles.shuffle(&mut rng);

    let mut rem_idx = 0;
    for role_slot in &mut assigned_roles {
        if role_slot.is_none() {
            *role_slot = remaining_roles.get(rem_idx).cloned();
            rem_idx += 1;
        }
    }

    let mut matchups: Vec<Matchup> = pairs
        .into_iter()
        .enumerate()
        .map(|(i, [p0, p1])| {
            let flip = ((chosen.mask >> i) & 1) == 1;
            let role = assigned_roles[i]
                .clone()
                .unwrap_or_else(|| format!("Slot {}", i + 1));
            let (blue, red) = if flip { (p1, p0) } else { (p0, p1) };
            Matchup { role, blue, red }
        })
        .collect();

    matchups.sort_by_key(|m| {
        ROLES
            .iter()
            .position(|r| *r == m.role)
            .unwrap_or(usize::MAX)
    });

    Ok(MatchupResult {
        matchups,
        blue_total: chosen.blue_sum,
        red_total: chosen.red_sum,
        diff: chosen.diff,
    })
}

pub fn format_for_chat(result: &MatchupResult) -> String {
    let mut lines = Vec::new();
    lines.push("⚔️ TEAM DIFF — CUSTOM LOBBY".to_string());
    lines.push(format!("🔵 BLUE TEAM (Score: {})", result.blue_total));
    for m in &result.matchups {
        lines.push(format!("  {:<7} | {} ({})", m.role, m.blue.name, m.blue.rank));
    }
    lines.push(String::new());
    lines.push(format!("🔴 RED TEAM (Score: {})", result.red_total));
    for m in &result.matchups {
        lines.push(format!("  {:<7} | {} ({})", m.role, m.red.name, m.red.rank));
    }
    lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ranks_correctly() {
        assert_eq!(parse_rank("Gold II").unwrap().label, "Gold II");
        assert_eq!(parse_rank("plat 1").unwrap().label, "Platinum I");
        assert_eq!(parse_rank("E4").unwrap().label, "Emerald IV");
        assert_eq!(parse_rank("gm").unwrap().label, "Grandmaster");
        assert_eq!(parse_rank("Diamond 3").unwrap().label, "Diamond III");
    }

    #[test]
    fn generates_balanced_5v5() {
        let players: Vec<PlayerInput> = (0..10)
            .map(|i| PlayerInput {
                name: format!("Player{i}"),
                rank: Some(if i < 4 { "Diamond IV" } else { "Gold I" }.to_string()),
                locked_role: None,
            })
            .collect();
        let res = generate_matchups(players).unwrap();
        assert_eq!(res.matchups.len(), 5);
        assert_eq!(res.diff, 0);
    }
}
