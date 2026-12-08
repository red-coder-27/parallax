# Scoring System

Implemented cleanly in `src/shared/puzzles/scoring.ts` and shared identically between test tooling and `submitCompletion()` in `src/server/core/dailyService.ts`.

---

## 1. Score Computation Pipeline

```mermaid
flowchart TD
    Base["BASE_SOLVE_POINTS = 700"] --> Sum["Raw Total = Base + Accuracy + Efficiency - HintPenalty"]
    RMS["rmsError & tolerance.rmsThreshold"] --> Acc["accuracyRatio = clamp(1 - rms / threshold, 0..1) -> round(150 * ratio)"]
    Adj["adjustmentCount (>=1)"] --> Eff["excess = max(0, adj - 12) -> max(20, round(150 - 3 * excess))"]
    Hints["Server HintState (Redis)"] --> Pen["directionUsed (-75) + elevationUsed (-100) + ghostBoostUsed (-150)"]
    Acc --> Sum
    Eff --> Sum
    Pen --> Sum
    Sum --> Floor["totalScore = max(100, rawTotal)"]
    Floor --> Encode["Leaderboard Score = totalScore * 10000 + (9999 - clamp(elapsedSeconds, 0..9999))"]
```

---

## 2. Exact Constants & Formulas

Verified in `src/shared/puzzles/scoring.ts`:

| Constant | Value | Role |
| :--- | :-: | :--- |
| `BASE_SOLVE_POINTS` | `700` | Fixed base points awarded for any verified alignment. |
| `MAX_ACCURACY_BONUS` | `150` | Maximum bonus when `rmsError == 0`. Scales linearly as `round(150 * clamp(1 - rms / max(1e-4, threshold), 0, 1))`. |
| `MAX_EFFICIENCY_BONUS` | `150` | Awarded up to `12` adjustments (`adjustmentCount <= 12`). |
| `MIN_EFFICIENCY_BONUS` | `20` | Minimum efficiency floor; every adjustment past `12` deducts `3` points until floor `20` (`>= 56` adjustments). |
| `HINT_PENALTIES.direction` | `75` | Penalty when Hint 1 (`directionUsed`) was requested from `/api/hint`. |
| `HINT_PENALTIES.elevation` | `100` | Penalty when Hint 2 (`elevationUsed`) was requested from `/api/hint`. |
| `HINT_PENALTIES.ghostBoost` | `150` | Penalty when Hint 3 (`ghostBoostUsed`) was requested from `/api/hint`. |
| `MINIMUM_TOTAL_SCORE` | `100` | Hard floor (`Math.max(100, rawTotal)`), ensuring a solve never drops below `100`. |

> **Maximum Theoretical Score:** `700 + 150 + 150 - 0 = 1000`.
> **Minimum Possible Score:** `Math.max(100, 700 + 0 + 20 - 325) = 395` (with normal threshold values, or floored at `100` defensively).

---

## 3. Worked Numerical Examples

| Scenario | `rmsError` (`threshold = 0.036`) | Adjustments | Hints Used | Accuracy Bonus | Efficiency Bonus | Hint Penalty | Final Score |
| :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| **Grandmaster Precision** | `0.000` | `8` | None | `round(150 * 1.0) = 150` | `150` | `0` | **`1000`** |
| **Clean Standard Solve** | `0.018` | `22` | None | `round(150 * 0.5) = 75` | `150 - (10 * 3) = 120` | `0` | **`895`** |
| **Assisted Exploratory Solve** | `0.036` | `70` | Hints 1 + 2 | `round(150 * 0.0) = 0` | `max(20, 150 - 58*3) = 20` | `175` | **`545`** |
| **Full Hint Solve** | `0.010` | `12` | Hints 1 + 2 + 3 | `round(150 * 0.7222) = 108` | `150` | `325` | **`633`** |

*(Each scenario follows directly from `calculateScore` in `src/shared/puzzles/scoring.ts:26-72`.)*

---

## 4. Leaderboard Tie-Breaker Encoding

Source: `encodeLeaderboardScore` & `decodeLeaderboardScore` (`src/shared/puzzles/scoring.ts:78-100`).

Because Redis sorted sets (`zAdd`) order members by a single floating-point number, PARALLAX packs both `totalScore` (`0–2000` clamped) and `elapsedSeconds` (`0–9999` clamped) into one integer:

$$\text{composite} = \text{clampedScore} \times 10000 + (9999 - \text{clampedTime})$$

- Higher `totalScore` always produces a strictly larger `10000`-bucket integer.
- When two players achieve an equal `totalScore`, the faster solver (`smaller elapsedSeconds`) has a larger `(9999 - elapsedSeconds)` remainder and ranks higher when queried with `reverse: true`.
- Full exact metadata (`username`, `totalScore`, `elapsedSeconds`, `hintsUsedCount`) is additionally persisted in `parallax:v1:lbmeta:${dateKey}` for UI rendering.
