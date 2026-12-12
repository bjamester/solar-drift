# F1 Live Timing findings

Investigated on 6 December 2026 during the Abu Dhabi Grand Prix using the
[F1 Live Timing page](https://www.formula1.com/en/timing/f1-live). The account
sign-in succeeded, and the live timing interface launched.

## How the page receives data

The timing interface is a Unity WebGL application. It receives updates through
SignalR over a WebSocket rather than repeatedly refreshing the page.

The observed sequence was:

1. The page fetches session and streaming information from
   `https://livetiming.formula1.com/static/SessionInfo.json` and
   `https://livetiming.formula1.com/static/StreamingStatus.json`.
2. The client sends a `POST` to
   `https://livetiming.formula1.com/signalrcore/negotiate`.
3. It connects to `wss://livetiming.formula1.com/signalrcore` and starts
   SignalR's JSON protocol, version 1.
4. It invokes `Subscribe`, initially for `SessionInfo`, then for a broader set
   of topics:

   ```text
   Heartbeat, DriverList, ExtrapolatedClock, SessionInfo, SessionStatus,
   TimingAppData, TimingStats, TrackStatus, WeatherData, ContentStreams,
   SessionData, TimingData, LapCount, ChampionshipPrediction
   ```

5. Subscription responses provide initial state. Subsequent SignalR `feed`
   messages contain a topic, a partial update, and a timestamp.

For example, the observed `TimingData` snapshot included `Lines`, `Withheld`,
and `_kf`. A driver's initial line included fields such as `Position`,
`GapToLeader`, `IntervalToPositionAhead`, `Sectors`, `LastLapTime`, and
`NumberOfPitStops`. A subsequent update contained only changed gap fields.
Consumers therefore need to maintain state rather than treating every update as
a complete replacement.

## Authentication and access

- The website sign-in used an OpenID Connect authorization-code flow with
  PKCE. The timing negotiation request was made with browser credentials enabled.
- Anonymous HTTP requests to the two static endpoints and the negotiation
  endpoint returned `200` during the investigation.
- A separate anonymous WebSocket connection attempt failed, but the cause was
  not established. Consequently, these observations do **not** establish
  whether account authentication is required for the timing stream.
- Credentials, cookies, connection tokens, and session-specific URLs are
  intentionally omitted from this document.

## Using the data elsewhere

A SignalR client could negotiate the connection, invoke `Subscribe`, initialize
its state from the subscription response, and apply subsequent partial `feed`
updates. An application should handle disconnections, resubscription, and
resynchronization; it should not assume that a missing field means the field
was cleared.

This is an undocumented F1 interface, and its behavior, access requirements,
and data formats can change. Successful access does not establish permission to
reuse or redistribute the data. Check F1's terms and obtain appropriate
permission or licensing for the intended use.

An alternative is [OpenF1](https://openf1.org/), an independent, documented
service. It offers free historical data and paid live access through REST,
MQTT, and WebSocket for personal use. Verify its current pricing, limits, and
licensing for the intended application.
