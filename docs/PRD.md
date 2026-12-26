# Claude Virtual Office — Product Requirements Document (PRD)

**Version:** 1.0  
**Status:** V1 Development Specification  
**Platform:** Windows PC + Google Chrome  
**Dashboard:** Web (desktop, laptop, smartphone)  
**Initial capacity:** 8 Claude accounts

---

## 1. Product Overview

Claude Virtual Office is a web-based monitoring dashboard that represents up to eight Claude Web accounts as employees inside a small virtual 3D office.

Each Claude account is accessed through a separate Google Chrome Profile. A Chrome Extension installed in each profile observes Claude Web's visible generation state and reports a minimal activity status to a central backend.

The dashboard displays the employees in a stylized low-poly office. Their appearance and animation change according to the account's monitoring status.

The product is intended for personal monitoring and coordination. It does not control Claude, read conversations, or automate prompts.

## 2. Product Goals

1. Monitor up to eight Claude Web accounts from one dashboard.
2. Show whether each account is Working, Idle, or Offline.
3. Reflect status changes on the dashboard with minimal delay.
4. Make monitoring understandable through an engaging 3D office metaphor.
5. Allow the dashboard to be accessed from a phone or computer.
6. Keep the system lightweight enough for ordinary desktop and mobile browsers.
7. Avoid collecting Claude conversation content or other unnecessary personal data.

## 3. V1 Scope

### Included

- Windows PC as the monitoring host.
- Google Chrome and separate Chrome Profiles.
- Claude Web only.
- One Chrome Extension installation per Claude account/profile.
- Initial capacity of eight employees/accounts.
- Manual device-to-employee pairing.
- Working, Idle, and Offline states.
- Heartbeat and automatic offline timeout.
- Supabase database and realtime updates.
- Web dashboard built with Next.js.
- Stylized low-poly 3D office with eight desks and characters.
- Basic employee information and activity history.
- Vercel deployment for the dashboard.

### Excluded

- Claude Desktop monitoring.
- Claude Code monitoring.
- macOS or Linux monitoring host in V1.
- Reading, storing, or displaying prompts and Claude responses.
- Sending prompts or controlling Claude sessions.
- Windows-wide activity monitoring.
- Complex employee management, payroll, or team administration.
- Advanced 3D physics, multiplayer avatars, or elaborate animations.

## 4. Users and Primary Workflow

The primary user is the owner/operator who has several Claude accounts open in separate Chrome Profiles.

Typical workflow:

1. The user opens the dashboard.
2. The user creates or selects an employee entry.
3. The dashboard generates a temporary pairing code.
4. The user opens the Chrome Extension in the corresponding Chrome Profile.
5. The user enters the pairing code.
6. The extension is linked to that employee.
7. When Claude Web is open, the extension observes its activity state.
8. The extension sends status heartbeats to the backend.
9. The dashboard updates the employee's status and 3D character.

Each Chrome Profile represents one employee. Profile names are not trusted as identity; pairing establishes the relationship.

## 5. Employee Model

V1 starts with eight employees and eight desk positions.

Each employee has:
- Unique ID.
- Display name.
- Optional avatar or character appearance identifier.
- Desk number.
- Active/inactive flag.
- Created and updated timestamps.

The initial interface should be designed around eight employees, but the data model should not make future expansion fundamentally difficult.

## 6. Monitoring and Status Requirements

The system has exactly three visible statuses in V1:

| Status | Meaning | 3D representation |
|---|---|---|
| Working | Claude Web is visibly generating a response | Character sits and types |
| Idle | Claude Web is available, with no active generation | Character sits/rests |
| Offline | No valid monitored Claude Web tab or heartbeat has expired | Character is hidden/absent |

### 6.1 Working

The extension should detect visible Claude Web UI signals that indicate response generation. Possible signals include a Stop Generating control or other verified streaming/generation indicators.

Detection must be validated against the actual current Claude Web interface. Selectors must not be treated as permanent or guaranteed.

### 6.2 Idle

An employee is Idle when at least one eligible Claude Web tab is available, none of the eligible tabs is generating, and the device heartbeat is valid.

### 6.3 Offline

An employee is Offline when no eligible Claude Web tab is available or the server has not received a valid heartbeat within the configured timeout.

The initial heartbeat interval is 15 seconds and the offline timeout is 60 seconds.

### 6.4 Multiple Claude Tabs in One Profile

- If any eligible Claude Web tab is generating, the employee is Working.
- If at least one eligible tab is available and none is generating, the employee is Idle.
- If no eligible Claude Web tab remains, the employee is Offline.

This prevents a background tab from incorrectly forcing an employee Offline.

### 6.5 Detection Limitations

Claude Web does not provide a guaranteed public activity-status API for this purpose. The extension therefore relies on observed UI/DOM signals. The implementation must:
- Use robust, testable detection logic.
- Handle missing or changed UI elements safely.
- Avoid claiming certainty when the state cannot be determined.
- Be tested against the live Claude Web interface.
- Never collect prompt text, response text, conversation history, or uploaded files.

## 7. Chrome Extension Requirements

The extension uses Chrome Extension Manifest V3.

It must:
- Run in the intended Chrome Profile.
- Detect eligible Claude Web tabs.
- Observe generation state without reading conversation content.
- Aggregate state across multiple Claude tabs in the same profile.
- Send a heartbeat approximately every 15 seconds.
- Pair with an employee using a temporary pairing code.
- Store the issued device credential locally.
- Reconnect after temporary network interruptions.
- Stop reporting when no eligible Claude Web tab remains.
- Provide a small popup showing pairing/connection state and the linked employee.
- Allow the device to be disconnected or revoked.

One extension installation/profile is paired to one employee.

## 8. Pairing Requirements

Pairing is manual and initiated from the dashboard.

Flow:
1. User selects an employee.
2. Backend creates a short-lived, single-use pairing code.
3. User enters the code in the extension popup.
4. Extension sends the code to the backend.
5. Backend validates and consumes the code.
6. Backend associates the extension device with the employee.
7. Backend issues a device credential.
8. The extension stores the credential and begins monitoring.

Pairing codes must expire and must not be reusable. Devices must be revocable.

## 9. Heartbeat, Offline, and Reconnection

Initial configuration:
- Heartbeat interval: 15 seconds.
- Offline timeout: 60 seconds.

Requirements:
- The backend records the latest valid heartbeat.
- The backend is the source of truth for connection freshness.
- A stale device must not remain displayed as Working or Idle.
- The dashboard should also account for heartbeat expiry so the display does not remain stale between realtime events.
- A device that reconnects should automatically resume reporting.
- Reconnection must restore the correct state based on current Claude Web tabs.

Heartbeat pulses must not create activity-history entries individually.

## 10. Backend and Data Requirements

Supabase provides:
- PostgreSQL persistence.
- Edge Functions for sensitive operations.
- Realtime updates.
- Row Level Security.

Core entities:
- `employees`
- `extension_devices`
- `employee_status`
- `activity_logs`
- `pairing_codes`

The backend must validate device credentials and associate each device with its employee. The extension must not be allowed to choose an arbitrary employee identity in heartbeat requests.

Activity history records status transitions, not every heartbeat.

## 11. Activity History

The dashboard should provide a basic activity history per employee.

Each record includes:
- Status.
- Start timestamp.
- End timestamp, when available.
- Duration, when available.

Example:
- 09:00 — Working
- 09:25 — Idle
- 09:40 — Working
- 10:15 — Idle

The backend should close the previous status interval and create a new one when a valid status transition occurs. Offline transitions must also be represented consistently.

## 12. Virtual Office — Visual Requirements

### 12.1 Art Direction

Use a stylized low-poly 3D aesthetic:
- Compact open office.
- One room.
- Isometric camera.
- Chibi humanoid characters.
- Simple desks, computers, and chairs.
- A few plants and restrained decorations.
- Warm, soft lighting.
- Clear status readability.

The result should feel polished and inviting without requiring highly detailed assets.

### 12.2 Layout

The room contains eight desks:
- Four desks on the left.
- Four desks on the right.
- A central aisle.

Each desk represents one employee. Desk assignment should be consistent with the employee's `desk_number`.

### 12.3 Characters

Use one reusable base character model with variations such as:
- Clothing colors.
- Hair.
- Accessories.
- Character colors or other lightweight visual identifiers.

Avoid creating eight completely independent character rigs if a shared base model can achieve the desired variety.

### 12.4 Status Animations

| Status | Required behavior |
|---|---|
| Working | Seated typing animation |
| Idle | Seated resting/idle animation |
| Offline | Character hidden or absent |

Only simple Working and Idle animations are required for V1.

### 12.5 Camera and Controls

Provide:
- Isometric default camera.
- Zoom in/out.
- Pan.
- Reset camera.

Controls must work on desktop and mobile, including touch input where appropriate.

### 12.6 Performance

Prioritize:
- Reasonable polygon counts.
- Reusable geometry/materials where practical.
- Limited draw calls.
- Restrained shadows and post-processing.
- No unnecessary particle effects.
- Responsive loading and usable mobile rendering.

## 13. Dashboard Requirements

The dashboard should include:

### Overview
- Total active employees.
- Working count.
- Idle count.
- Offline count.
- Virtual office as the primary visual area.

### Employee Information
For each employee:
- Name.
- Current status.
- Desk number.
- Last seen.
- Current status duration, where available.

### Activity History
- Status transitions.
- Start and end times.
- Duration.

### Connection Feedback
The interface should make it clear when:
- Realtime is connected.
- Realtime is reconnecting or disconnected.
- An employee is Offline.
- A device has not completed pairing.

## 14. Realtime Requirements

The dashboard should:
1. Fetch the initial employee and status data.
2. Subscribe to Supabase Realtime changes.
3. Update employee status without a full page reload.
4. Update status counts and character animations together.
5. Recover after a realtime connection interruption.
6. Refresh relevant data after reconnecting.

Avoid aggressive one-second polling as the primary update mechanism.

## 15. Security and Privacy

The system must:
- Never expose the Supabase Service Role key in frontend code or the extension.
- Use Edge Functions for sensitive device operations.
- Validate device credentials on every heartbeat.
- Support device revocation.
- Apply appropriate RLS policies.
- Keep pairing codes short-lived and single-use.
- Avoid collecting Claude prompts, responses, conversation history, or uploaded files.
- Send only device identity, status, and timestamps required for monitoring.

## 16. Technical Stack

| Layer | Technology |
|---|---|
| Web application | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| 3D | Three.js, React Three Fiber, Drei |
| Browser extension | Chrome Extension Manifest V3, TypeScript |
| Database | Supabase PostgreSQL |
| Backend operations | Supabase Edge Functions |
| Realtime | Supabase Realtime |
| Hosting | Vercel |
| Source control | GitHub |

## 17. Development Phases

### Phase 1 — Foundation
- Create repository and workspace structure.
- Configure Next.js application.
- Configure extension project.
- Configure Supabase project and environment variables.
- Establish shared TypeScript contracts.

### Phase 2 — Chrome Extension
- Implement Manifest V3 foundation.
- Detect Claude Web tabs.
- Implement initial UI/DOM activity detection.
- Build extension popup and connection state.

### Phase 3 — Backend and Pairing
- Create database schema and migrations.
- Configure RLS.
- Implement pairing code generation and redemption.
- Issue and validate device credentials.
- Implement heartbeat endpoint.

### Phase 4 — Monitoring and Realtime
- Implement Working/Idle aggregation.
- Implement heartbeat freshness and Offline behavior.
- Implement status transition logs.
- Configure Supabase Realtime.
- Implement reconnect handling.

### Phase 5 — Virtual Office
- Build the 3D room.
- Add eight desk positions.
- Add reusable character model and variations.
- Add Working and Idle animations.
- Add camera controls and responsive behavior.

### Phase 6 — Dashboard Integration and Deployment
- Connect frontend to Supabase.
- Replace mock data with real data.
- Test multiple Chrome Profiles.
- Test mobile and desktop.
- Deploy the web application to Vercel.
- Document extension installation and pairing.

## 18. Acceptance Criteria

V1 is ready for initial use when:

1. The web dashboard can be opened from desktop and smartphone browsers.
2. Eight employee entries can be represented in the office.
3. Each employee can be paired with a separate Chrome Profile.
4. The extension detects a supported Claude Web generation state in tested conditions.
5. Working and Idle changes reach the dashboard.
6. A missing heartbeat causes Offline after the configured timeout.
7. A reconnected device resumes reporting.
8. Realtime updates do not require a manual page reload.
9. Activity logs record status transitions rather than heartbeat pulses.
10. Device credentials can be revoked.
11. The application does not collect conversation content.
12. The 3D scene remains usable on target mobile and desktop browsers.

## 19. Product Priorities

Priority order for V1:
1. Monitoring correctness and honest handling of detection limitations.
2. Reliable heartbeat and Offline behavior.
3. Realtime synchronization.
4. Secure pairing and device authentication.
5. Attractive, understandable 3D visualization.
6. Desktop and mobile performance.
7. Activity history and supporting dashboard details.

## 20. Final Vision

Claude Virtual Office should feel like a small, living virtual workplace for the user's Claude accounts.

When Claude is generating, its character types at the desk. When Claude is available but not generating, the character rests. When the monitored profile or connection is unavailable, the character disappears.

The dashboard brings all eight accounts together in one place while keeping monitoring lightweight, private, and understandable.
