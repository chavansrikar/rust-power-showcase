//! Playable games whose logic lives entirely in Rust.
//!
//! The browser is only a window: it renders JSON state and sends inputs.
//! Snake movement/collision/food, the guessing secret, and reaction
//! timing are all decided here, on the server — the client cannot cheat
//! because it never sees the secret or the food-spawn logic. Randomness
//! comes from a tiny std-only xorshift64* PRNG seeded from system time.

use crate::util::json_escape;
use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

/// xorshift64* — a few nanoseconds of math, plenty for game randomness.
#[derive(Debug)]
pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Self {
        Rng(if seed == 0 {
            0x9E37_79B9_7F4A_7C15
        } else {
            seed
        })
    }

    pub fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(2_685_821_657_736_338_717)
    }

    /// Uniform-ish value in `0..n` (modulo bias is fine for a demo).
    pub fn below(&mut self, n: u64) -> u64 {
        if n == 0 {
            0
        } else {
            self.next_u64() % n
        }
    }
}

/// Fresh RNG seeded from wall-clock nanoseconds + pid + a counter,
/// so back-to-back sessions never share a sequence.
pub fn seed_rng() -> Rng {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0x2545_F491_4F6C_DD1D);
    let n = COUNTER.fetch_add(0x9E37_79B9, Ordering::Relaxed);
    Rng::new(nanos ^ n ^ ((std::process::id() as u64) << 32))
}

// ---------------------------------------------------------------------------
// Snake
// ---------------------------------------------------------------------------

pub const SNAKE_W: i32 = 20;
pub const SNAKE_H: i32 = 20;

#[derive(Debug)]
pub struct SnakeGame {
    body: VecDeque<(i32, i32)>, // head first
    dir: (i32, i32),
    pending: (i32, i32),
    food: (i32, i32),
    score: u32,
    alive: bool,
    won: bool,
    rng: Rng,
}

impl SnakeGame {
    pub fn new(rng: Rng) -> Self {
        let mut g = SnakeGame {
            body: VecDeque::from([(9, 10), (8, 10), (7, 10)]),
            dir: (1, 0),
            pending: (1, 0),
            food: (0, 0),
            score: 0,
            alive: true,
            won: false,
            rng,
        };
        g.spawn_food();
        g
    }

    fn spawn_food(&mut self) {
        let empty: Vec<(i32, i32)> = (0..SNAKE_W)
            .flat_map(|x| (0..SNAKE_H).map(move |y| (x, y)))
            .filter(|c| !self.body.contains(c))
            .collect();
        if empty.is_empty() {
            self.won = true;
            return;
        }
        let idx = self.rng.below(empty.len() as u64) as usize;
        self.food = empty[idx];
    }

    /// Queue a direction change. Reversing into your own neck is ignored.
    pub fn set_dir(&mut self, name: &str) {
        let next = match name {
            "up" | "w" => (0, -1),
            "down" | "s" => (0, 1),
            "left" | "a" => (-1, 0),
            "right" | "d" => (1, 0),
            _ => return, // "keep" or anything else: no change
        };
        if self.body.len() > 1 && next == (-self.dir.0, -self.dir.1) {
            return;
        }
        self.pending = next;
    }

    pub fn step(&mut self) {
        if !self.alive || self.won {
            return;
        }
        self.dir = self.pending;
        let (hx, hy) = *self.body.front().unwrap();
        let head = (hx + self.dir.0, hy + self.dir.1);
        let eats = head == self.food;

        if head.0 < 0 || head.0 >= SNAKE_W || head.1 < 0 || head.1 >= SNAKE_H {
            self.alive = false;
            return;
        }
        // The tail cell vacates this tick unless we eat, so exclude it.
        let collides = self
            .body
            .iter()
            .enumerate()
            .any(|(i, c)| *c == head && (eats || i + 1 != self.body.len()));
        if collides {
            self.alive = false;
            return;
        }

        self.body.push_front(head);
        if eats {
            self.score += 10;
            if self.body.len() as i32 == SNAKE_W * SNAKE_H {
                self.won = true;
            } else {
                self.spawn_food();
            }
        } else {
            self.body.pop_back();
        }
    }

    fn dir_name(&self) -> &'static str {
        match self.dir {
            (0, -1) => "up",
            (0, 1) => "down",
            (-1, 0) => "left",
            _ => "right",
        }
    }

    pub fn to_json(&self) -> String {
        let cells: Vec<String> = self
            .body
            .iter()
            .map(|&(x, y)| format!("[{x},{y}]"))
            .collect();
        format!(
            "{{\"snake\":[{}],\"food\":[{},{}],\"dir\":\"{}\",\"score\":{},\"alive\":{},\"won\":{},\"width\":{},\"height\":{}}}",
            cells.join(","),
            self.food.0,
            self.food.1,
            self.dir_name(),
            self.score,
            self.alive,
            self.won,
            SNAKE_W,
            SNAKE_H
        )
    }
}

// ---------------------------------------------------------------------------
// Number guessing (1..=100)
// ---------------------------------------------------------------------------

#[derive(Debug)]
pub struct GuessGame {
    secret: u32,
    pub attempts: u32,
    pub done: bool,
}

impl GuessGame {
    pub fn new(rng: &mut Rng) -> Self {
        GuessGame {
            secret: 1 + rng.below(100) as u32,
            attempts: 0,
            done: false,
        }
    }

    /// Returns "too_low" / "too_high" / "correct".
    pub fn guess(&mut self, value: u32) -> &'static str {
        if self.done {
            return "correct";
        }
        self.attempts += 1;
        match value.cmp(&self.secret) {
            std::cmp::Ordering::Less => "too_low",
            std::cmp::Ordering::Greater => "too_high",
            std::cmp::Ordering::Equal => {
                self.done = true;
                "correct"
            }
        }
    }

    pub fn to_json_new(&self) -> String {
        format!(
            "{{\"min\":1,\"max\":100,\"attempts\":{},\"done\":{}}}",
            self.attempts, self.done
        )
    }

    pub fn to_json_result(&self, result: &str) -> String {
        format!(
            "{{\"result\":\"{}\",\"attempts\":{},\"done\":{}}}",
            json_escape(result),
            self.attempts,
            self.done
        )
    }
}

// ---------------------------------------------------------------------------
// Reaction timer
// ---------------------------------------------------------------------------

#[derive(Debug)]
pub struct ReactionGame {
    delay: Duration,
    go_at: Instant,
    clicked_ms: Option<u128>,
}

impl ReactionGame {
    pub fn new(rng: &mut Rng) -> Self {
        Self::with_delay(Duration::from_millis(1200 + rng.below(2800)))
    }

    fn with_delay(delay: Duration) -> Self {
        ReactionGame {
            delay,
            go_at: Instant::now() + delay,
            clicked_ms: None,
        }
    }

    pub fn status(&self) -> &'static str {
        if self.clicked_ms.is_some() {
            "done"
        } else if Instant::now() >= self.go_at {
            "ready"
        } else {
            "waiting"
        }
    }

    /// Returns ("done", Some(ms)) | ("too_early", None) | ("done", Some(ms)) again.
    pub fn click(&mut self) -> (&'static str, Option<u128>) {
        if let Some(ms) = self.clicked_ms {
            return ("done", Some(ms));
        }
        let now = Instant::now();
        if now < self.go_at {
            self.go_at = now + self.delay; // kind reset: a fresh chance
            return ("too_early", None);
        }
        let ms = now.duration_since(self.go_at).as_millis();
        self.clicked_ms = Some(ms);
        ("done", Some(ms))
    }

    pub fn to_json(&self, override_status: Option<&str>) -> String {
        let status = override_status.unwrap_or_else(|| self.status());
        match (status, self.clicked_ms) {
            ("done", Some(ms)) => format!("{{\"status\":\"done\",\"reaction_ms\":{ms}}}"),
            _ => format!("{{\"status\":\"{}\"}}", json_escape(status)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rng_is_deterministic_per_seed() {
        let mut a = Rng::new(42);
        let mut b = Rng::new(42);
        assert_eq!(a.next_u64(), b.next_u64());
        assert!(a.below(10) < 10);
    }

    #[test]
    fn snake_starts_alive_with_food_off_body() {
        let g = SnakeGame::new(Rng::new(7));
        assert!(g.alive);
        assert_eq!(g.body.len(), 3);
        assert!(!g.body.contains(&g.food));
        assert!(g.to_json().contains("\"alive\":true"));
    }

    #[test]
    fn snake_step_moves_head() {
        let mut g = SnakeGame::new(Rng::new(7));
        g.food = (0, 0); // keep food out of the way
        let before = *g.body.front().unwrap();
        g.step();
        assert_eq!(g.body.front().unwrap().0, before.0 + 1);
        assert_eq!(g.body.len(), 3); // no food eaten: tail popped
    }

    #[test]
    fn snake_reversal_is_ignored() {
        let mut g = SnakeGame::new(Rng::new(7));
        g.set_dir("left"); // opposite of travel direction (right)
        assert_eq!(g.pending, (1, 0));
        g.set_dir("up");
        assert_eq!(g.pending, (0, -1));
    }

    #[test]
    fn snake_wall_collision_kills() {
        let mut g = SnakeGame::new(Rng::new(7));
        g.body = VecDeque::from([(19, 5), (18, 5), (17, 5)]);
        g.dir = (1, 0);
        g.pending = (1, 0);
        g.food = (0, 0);
        g.step();
        assert!(!g.alive);
    }

    #[test]
    fn snake_eating_grows_and_scores() {
        let mut g = SnakeGame::new(Rng::new(7));
        let head = *g.body.front().unwrap();
        g.food = (head.0 + 1, head.1);
        g.step();
        assert_eq!(g.score, 10);
        assert_eq!(g.body.len(), 4);
    }

    #[test]
    fn guess_game_flow() {
        let mut rng = Rng::new(99);
        let mut g = GuessGame::new(&mut rng);
        let low = g.guess(1);
        assert!(low == "too_low" || low == "correct");
        let secret = g.secret;
        assert_eq!(g.guess(secret), "correct");
        assert!(g.done);
        assert!(g.to_json_new().contains("\"min\":1"));
        assert!(!g.to_json_new().contains(&secret.to_string()) || secret == 1);
    }

    #[test]
    fn reaction_too_early_then_ready() {
        let mut g = ReactionGame::with_delay(Duration::from_secs(60));
        assert_eq!(g.status(), "waiting");
        assert_eq!(g.click().0, "too_early");

        let mut ready = ReactionGame::with_delay(Duration::ZERO);
        assert_eq!(ready.status(), "ready");
        let (status, ms) = ready.click();
        assert_eq!(status, "done");
        assert!(ms.is_some());
        assert_eq!(ready.click().1, ms); // idempotent after done
    }
}
