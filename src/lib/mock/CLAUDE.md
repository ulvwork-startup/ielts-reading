# Mock test (feature 17)

- Mock test (this folder, `src/db/mock.ts`, `/mock`): passages picked so marks sum to exactly 40 with rising bands; `offsetGroup` renumbers public groups (item numbers and `{{n}}` gaps) to 1–40 and `splitResponses` maps answers back. The server stores the deadline and autosaved answers; `getMock`/`activeMock` submit an expired test with the saved answers. Each passage is graded through `recordAttempt` (mode `mock`). Band is `estimatedBand` (Academic table) and must always be labelled as an estimate.
- Selection also prefers the official total length (2,150–2,750 words) and at least one argumentative passage (one with a Y/N/NG group); both are cost penalties, not hard limits, because low-level centres cannot always reach the length.
