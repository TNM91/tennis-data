# TiQ 2.0 local preview

## Player experience

In My Lab, open **Your TiQ → Match performance**. The six-skill self-assessment remains a personal starting point. The separate 1–10 match estimate appears after an eligible league result. Toggle singles and doubles to see the most recent 12 steps in each format. The plotted range adjusts to the points, spans at least one unit and is labelled on the left. The history lists the exact displayed values.

From a saved scorecard, open **Quick match review**. Each answer is optional. The last two questions can suggest a drill. The performance view prioritizes a repeated training focus across the five latest scorecards, then repeated pressure concerns, then the assessment focus. It compares the last two complete counted attempts for the recommended drill in the same context and difficulty when available. Neither drill scores nor match notes award rating points.

Reviews use account-scoped local device storage and do not sync. Select Skip in both menus and tap the selected pressure choice again to clear an entry. A changed date, score, format or outcome invalidates the old answers. Deleting a personal scorecard in the app clears its review.

## Rating evidence

The authenticated GET endpoint accepts no player identifiers. The service-only database function resolves the signed-in member's current first-party league sample. The phone receives the owner's aggregate and recent steps without participant IDs, fixture IDs, other people's ratings or raw data. The endpoint has no scheduled work, persistent rating table or shared cache. It is called when the player opens the preview or retries.

- Only public native league fixtures within 365 calendar days qualify. Each person must pass the account age check for adults. The age declaration is a permission signal, not proof of identity.
- The score must have a separate reviewer, a current fixture and a matching official result. Only played, complete, valid best-of-three scores count. A private log, import, school result, tournament, retirement or walkover never updates the personal rating.
- Individual fixtures require the linked entries and an active official score. For team play a new trigger binds existing identified court records at approval. The exact records and official lines must still agree on reread. Old team approvals without a snapshot are skipped. No historical identity inference or backfill is performed. Where a captain cannot link a court to accounts, that court will not produce a rating.
- The sample includes up to 12 recently updated leagues, 501 fixtures and 1,001 court rows. Touching a limit marks the sample partial and caps confidence at provisional. These are personal, contextual estimates. Two people with different league histories can have different comparison pools.
- The engine rejects duplicate player assignments per fixture and format, ambiguous revisions, invalid identities and future dates. Exact retries count once. It replays day, fixture key and court in stable order. When times are unknown, same-day ordering is deterministic and may differ from actual play.

## Calculation and calibration

Each format opens at 5.50 internally. A player with no match has no displayed rating. The win expectation uses the mean of each side and a base-10 logistic curve with divisor 3. Each player's change is actual outcome minus expected outcome, multiplied by these factors.

1. Singles 0.64 or doubles 0.48.
2. 0.8 plus the absolute game margin as a fraction of games played, capped at 0.4 extra. Match tiebreak points do not inflate games.
3. Half weight per 180 days of age.
4. Inverse square root of one plus the mean number of previous opposing-player encounters.

Scores stay between 1 and 10. Overall is the format average weighted by match count. Each displayed change describes a single step in today's replay, so the overall number can move after corrections and as matches age.

Confidence is a coverage label. Developing requires three matches across two days, two opponents and at least one match within 90 days. Established requires eight, four days, four opponents, three recent matches and two doubles partners for doubles. High confidence requires 16, eight days, eight opponents, six recent matches and three doubles partners for doubles.

These thresholds and weights are provisional. Synthetic tests verify behavior, not predictive accuracy. The evaluator returns a separate offline Brier score for steps where both sides already have history. It is never sent to the client. Before a public rating rollout, measure date-separated holdout performance by format and sample size against even odds and a simple record baseline. Keep whole match days together, check doubles partner effects and test replay stability after corrections. Do not claim equivalence to an external rating.

## Role-specific use

- Coaches can select a shared assessment and observation, compare the largest observed skill difference and draft a practice block. Sending still needs the existing review step.
- Captain suggestions keep the existing availability filters and rank teams with prior wins by (wins + 2) / (matches + 4). This shrinks small samples toward even odds. An available second choice is shown when possible. Practice pairs and private ratings stay separate.
- A completed tournament division can suggest seeds after at least two entries have played two different opponents. League Office offers next-season placement review for complete standings with at least four results against three opponents and adjusted records at least 15 percentage points from even. Ties count half. Neither action modifies a draw, standing or assignment.
- In Schools the existing authorized season profile suggests a ten-rep practice check after three results in a format. No personal TiQ or school leaderboard is created.

## Release boundary

Local only. Before a future release, rehearse `20261224001900_native_tiq_evidence.sql` against a current isolated schema, check service-only privileges and query costs, test linked singles and doubles with adult test accounts and test an ineligible participant. Apply the migration before releasing the API and client. If the API is unreachable, the client shows an unavailable state and keeps the assessment and practice path available. No current store submission or live environment needs to change for this preview.
