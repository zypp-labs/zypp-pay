# Zypp Pay — Beta v2 Release Plan

## Overview

Beta v2 is a **pre-release hardening sprint** focused on four critical user-facing areas:

1. **Payment Performance** — Fast, reliable local signing and relay handoff
2. **Android Experience** — Fix broken swipe-to-pay; restore core flow
3. **Account Recovery** — Complete Google backup setup and restoration
4. **QR Code Design** — Custom branded QR codes with improved visual identity

Success means users experience **fast payments**, **working Android flows**, **account safety**, and **professional polish**. All four areas contribute to release readiness.

---

## 1. Payment Performance & Latency (Area 1)

### What We're Fixing

Users should see fast feedback when they confirm a payment. Currently, delays in **signing**, **relay handoff**, or **confirmation polling** create uncertain states.

### Deliverables

- **Baseline measurements**: Signing time, relay handoff time, end-to-end completion time
- **Target thresholds**: Signing <500ms, relay handoff <2s, 95% complete within 10s
- **Performance instrumentation**: Logging at key checkpoints (confirm → sign → handoff → relay → polled)
- **Latency fixes**: Eliminate avoidable delays, retries, waiting states
- **Status UX**: Clear "Signing...", "Sending...", "Confirming..." states with fallback guidance

### Acceptance Criteria

- ✓ Median signing time improves against baseline
- ✓ Median relay handoff time improves against baseline
- ✓ 95%+ of test transactions reach success/retry/failure state within target window
- ✓ No new payment-blocking defects in regression testing
- ✓ Network edge cases (3G, wifi congestion, poor signal) handled with clear UX

### Risks & Mitigations


| Risk                                     | Mitigation                                                |
| ---------------------------------------- | --------------------------------------------------------- |
| Faster retries cause duplicates          | Add idempotency checks; validate nonce deduplication      |
| Device/network variance hides slow paths | Test on representative devices, multiple network profiles |
| Measurement gaps hide real delays        | Define checkpoints upfront; instrument before optimizing  |


---

## 2. Android Swipe-to-Pay Fix (Area 2)

### What We're Fixing

Swipe-to-pay is broken on Android, preventing users from completing the core payment flow. This is release-blocking.

### Deliverables

- **Reproduction & diagnosis**: Root cause documented (not necessarily sensitive, but clear)
- **Functional fix**: Users can complete swipe-to-pay on supported Android versions
- **UX refinements**: Clear states for success, cancellation, insufficient balance, network failure, unavailable service
- **Android QA matrix**: Testing across OS versions (min support → latest) and representative devices
- **Regression checklist**: Payment, swipe-to-pay, and account flows validated

### Acceptance Criteria

- ✓ Swipe-to-pay completes successfully on supported Android devices (API 28+)
- ✓ All outcome states (success, cancel, insufficient balance, failure, retry) are clear to user
- ✓ 95%+ of scripted Android test runs pass without blocking defects
- ✓ No regressions in adjacent payment or account flows

### Risks & Mitigations


| Risk                                             | Mitigation                                           |
| ------------------------------------------------ | ---------------------------------------------------- |
| Fix works on new devices, fails on older Android | Include representative OS + device matrix in QA      |
| Unclear copy creates user confusion              | Keep language conservative, aligned with existing UX |
| Service dependency fails during testing          | Separate app validation from service availability    |


---

## 3. Google Backup & Account Retrieval (Area 3)

### What We're Fixing

Account recovery through Google backup is incomplete. Users need a **safe, complete** path to restore access if they lose device access.

### Deliverables

- **Backup setup flow**: Users can enable Google backup with clear confirmation
- **Retrieval flow**: Users can restore account access on new device
- **Status messaging**: Clear copy for setup, retrieval, permission denials, failures, unavailable states
- **Security review**: Backup/retrieval validated against account safety requirements
- **QA coverage**: Setup, retrieval, cancellation, permission denial, unavailable service scenarios

### Acceptance Criteria

- ✓ Eligible users complete backup setup → confirmed success in test scenarios
- ✓ Eligible users retrieve account access via documented recovery path
- ✓ Setup status and retrieval status always clear (active, pending, denied, failed, unavailable)
- ✓ 95%+ of scripted backup + retrieval test runs reach expected outcome
- ✓ No account-access regressions introduced
- ✓ Security and privacy review completed before release

### Risks & Mitigations


| Risk                                                 | Mitigation                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------- |
| Users assume backup is active before setup completes | Show explicit setup status; require confirmation              |
| Permission or account mismatches confuse users       | Plain-language messages; direct next steps; fallback guidance |
| Recovery flows sensitive to bugs; affect user trust  | Focused QA + security review; staged rollout                  |


---

## 4. QR Code Design & UI Enhancement (Area 4)

### What We're Doing

Currently, QR codes are functional but generic. We're implementing **custom styled QR codes** using `react-native-qrcode-styled` to make the payment experience more visually cohesive, trustworthy, and on-brand. This improves user confidence and makes QR scanning more intuitive.

### Key Features

Using [react-native-qrcode-styled](https://github.com/tokkozhin/react-native-qrcode-styled):

- **Custom styling** — Rounded/cut corners, branded colors, gradients
- **Logo integration** — Zypp Pay branding in QR center (Zypp logo or icon)
- **Piece animations** — Subtle visual effects without compromising scannability
- **Adaptive sizing** — Responsive QR size based on screen and content
- **Error correction** — Maintain high error correction level (L/M/H/Q) for reliability

### Deliverables

- **Branded QR component** — Reusable React Native component with Zypp Pay theming
- **Design system** — Consistent styling across send/receive QR flows
- **Scannability validation** — Test QR codes scan reliably across 10+ phone scanners
- **Performance check** — No latency added to QR rendering; generation <100ms
- **Accessibility** — Fallback text-based payload sharing for users who can't scan
- **Documentation** — Component usage guide, design rationale, customization guide

### Design Specs


| Aspect                | Spec                                                                               |
| --------------------- | ---------------------------------------------------------------------------------- |
| **Colors**            | Solid black pieces, white background — no gradients or accents                     |
| **Corner Style**      | Fully rounded (pieceCornerType: 'rounded') — all corners smooth                    |
| **Border Radius**     | 6–10px per piece; large rounded corner markers prominent (finder patterns)         |
| **Piece Size**        | Chunky, bold appearance — each piece clearly visible and well-defined              |
| **Piece Scale**       | 1.05–1.08 (visible gaps between pieces for clean, modern look)                     |
| **Logo/Branding**     | Zypp logo optional for V1; if added: 20% QR size centered; prioritize scannability |
| **Error Correction**  | High (H) standard; fallback to Medium (M) if logo integration needed               |
| **Background**        | Solid white; subtle light gray container for visual separation                     |
| **Overall Aesthetic** | Modern, professional, bold — inspired by crypto/payment apps (Twix.im style)       |


### Acceptance Criteria

- ✓ QR codes render with Zypp branding applied (logo, colors, rounded corners)
- ✓ QR codes scan reliably across 10+ representative phone scanners (iOS/Android)
- ✓ QR generation time <100ms; no perceptible UI lag
- ✓ Component works in both send (share intent) and receive (scan intent) flows
- ✓ Fallback text sharing works if scan fails or user prefers copy/paste
- ✓ No regression in QR payload encoding/decoding
- ✓ Design is consistent across light and dark mode

### Risks & Mitigations


| Risk                                                        | Mitigation                                                           |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| Logo or styling breaks QR scannability                      | Test with 10+ scanners before finalizing; keep error correction high |
| QR generation slows down payment flow                       | Benchmark rendering time; use memoization to avoid re-renders        |
| Custom styling not supported on older React Native versions | Test on RN 0.72+; fall back to plain QR if needed                    |
| Accessibility issue — QR-only sharing                       | Always provide fallback: copy-to-clipboard payload                   |


---

## Release Readiness

### Prerequisites

- Test accounts and representative transaction scenarios available
- Supported Android versions and minimum device requirements defined
- Google account eligibility and permission model documented
- Security and privacy review process assigned to owner
- Zypp Pay brand assets available (logo, color palette, typography)
- QR code design mockups and brand guidelines finalized

### Pre-Work Checklist

- Set up performance instrumentation (timing checkpoints, logging)
- Define baseline metrics and target thresholds
- Reproduce Android swipe-to-pay issue; document root cause
- Define core regression test suite (payment, swipe, account flows)
- Create monitoring dashboards (latency, Android completion, backup status)
- Schedule daily 15-min check-in during pre-release window

### Metrics to Monitor

**Payment Performance:**

- Signing duration (p50, p95, p99)
- Relay handoff duration (p50, p95)
- End-to-end completion rate and time
- Timeout and retry rates
- Failed transaction rate

**Android Swipe-to-Pay:**

- Flow start rate (daily active)
- Completion rate (success %)
- Cancellation rate
- Failure rate by error type
- Crash-free session rate

**Account Backup & Retrieval:**

- Backup setup start rate
- Successful setup completion rate
- Retrieval start rate
- Successful retrieval rate
- Permission denial rate
- Failed attempt rate (by reason)

**QR Code Design:**

- QR generation time (avg, p95, p99 in ms)
- QR scan success rate across scanner devices
- QR code render latency (UI responsiveness)
- Fallback text-share usage rate
- User feedback on visual appeal and professionalism

---

## Rollout & Monitoring

### Rollout Steps

1. Confirm baseline measurements and target thresholds ✓ — [baseline-v2.md](./baseline-v2.md)
2. Apply fixes in pre-release build
3. Run focused regression testing across all three areas
4. Review metrics; confirm acceptance criteria met
5. Release behind standard rollout controls

### Decision Criteria for Go/No-Go

**GO if:**

- All acceptance criteria met or formally deferred with approval
- No open critical or high-severity release-blocking defects
- 95%+ test pass rate across regression suite
- User-facing copy reviewed and clear
- Monitoring dashboards ready

**NO-GO if:**

- Payment completion rate drops below 95%
- Android swipe-to-pay failure rate >5%
- Backup/retrieval causes account-access issues
- Critical regression found

### Rollback Plan

- **Payment latency:** Revert performance changes; keep instrumentation
- **Android fix:** Disable swipe-to-pay if regression found; guide users to alternative flow
- **Google backup:** Disable setup/retrieval; direct users to fallback recovery method

---

## To-Do List

### Immediate (Day 1–2)

- **Instrumentation Setup** — Add performance logging at signing, relay handoff, and polling checkpoints
- **Baseline Measurement** — 5/5 real devnet txs confirmed; see [baseline-v2.md](./baseline-v2.md) for p50/p95
- **Target Thresholds** — Signing <500ms, relay <2s, end-to-end <10s (95%); steady-state meets signing/relay/total; polling ~6.6s median (on-chain)
- **Android Reproduction** — Reproduce swipe-to-pay failure; document steps and expected vs. actual behavior
- **Root Cause Analysis** — Identify why swipe-to-pay fails (UI freeze, API error, navigation issue, service mismatch)
- **Google Backup Audit** — Review existing implementation; identify missing flows (setup, retrieval, status checks)
- **Define Regression Suite** — List all payment, swipe-to-pay, and account flows to test; prioritize by user impact
- **Create Monitoring Dashboards** — Set up real-time views for latency, Android metrics, backup metrics
- **Assign Owners** — Name owner for each area; establish daily check-in schedule

### Latency Fixes (Day 3–5)

- **Identify Latency Bottlenecks** — Review signing code (tweetnacl, crypto operations); relay handoff code (queue, network); polling logic
- **Optimize Signing** — Parallelize crypto operations where safe; cache blockhash locally if possible
- **Optimize Relay Handoff** — Reduce unnecessary API calls; batch queue submissions; improve error handling for fast retry
- **Improve Status Feedback** — Add intermediate states ("Signing...", "Sending...", "Waiting for confirmation...")
- **Handle Network Edge Cases** — Add explicit handling for slow networks, offline→online transitions, timeouts
- **Re-measure Latency** — Confirm improvements against baseline; document before/after metrics
- **Update Loading States** — Reflect clearer UX for all signing, sending, and polling phases

### Android Swipe-to-Pay (Day 3–5)

- **Fix Identified Issue** — Implement functional patch to unblock flow
- **Improve Error States** — Add clear, user-friendly messages for cancellation, insufficient balance, network failure, unavailable service
- **Test Android 8.x, 9.x, 10, 11, 12, 13, 14+** — Use emulator + real devices; log issues by version
- **Run Android Regression Suite** — Swipe-to-pay, payment creation, balance checks, account settings
- **Update Android-Specific Copy** — Align button labels, status messages, error guidance with Android conventions
- **Document Known Limitations** — If any Android version or device class has expected limitations, document clearly

### Google Backup & Retrieval (Day 3–7)

- **Complete Backup Setup Flow** — UI, permissions request, confirmation, status storage
- **Complete Retrieval Flow** — Login → request recovery → validate Google account → restore access → confirm
- **Define Eligibility** — Clarify: new users only? Existing? MFA required? Account age minimum?
- **Add Status Messaging** — Show setup status (not active, pending, active, failed); retrieval status (in progress, success, denied, failed)
- **Handle Permission Denial** — User denies Google permission → show fallback recovery method
- **Handle Service Unavailability** — Google services down → explain to user; offer alternatives
- **Security Review** — Validate against: key storage, backup encryption, retrieval authorization, account mismatch handling
- **QA Coverage** — Test: new setup, retrieval on same device, retrieval on new device, permission denial, unavailable service, account mismatch
- **Document Fallback Path** — If Google backup fails, what do users do? (e.g., PIN recovery, support contact)

### QR Code Design & Styling (Day 2–5)

- **Install Dependencies** — Add `react-native-qrcode-styled` and `react-native-svg` to package.json
- **Design QR Component** — Create reusable `StyledQRCode.tsx` component with brand styling (colors, logo, rounded corners)
- **Extract Brand Assets** — Define Zypp green, white backgrounds, logo SVG, sizing rules in design tokens
- **Implement Send QR** — Integrate branded QR into payment confirmation screen (user shares intent)
- **Implement Receive QR** — Integrate branded QR into QR scanner screen (user scans intent)
- **Add Fallback Copy** — Implement "Copy to Clipboard" for QR payload if scan fails or user prefers manual entry
- **Benchmark QR Generation** — Measure rendering time; ensure <100ms for <200 character payloads
- **Test Error Correction** — Validate QR codes work with High/Medium error correction; balance logo size vs. scannability
- **Light & Dark Mode Support** — Ensure QR codes render correctly in both light and dark theme
- **Accessibility Review** — Confirm fallback text-share option is easily accessible for users who can't use camera
- **Performance Optimization** — Memoize QR component to prevent unnecessary re-renders; test on low-end devices
- **Document Component Usage** — Create usage guide: props, customization, fallback handling, design rationale

### Testing & QA (Day 6–8)

- **Payment Regression Suite** — Create → sign → send → poll → confirm (success, failure, retry, timeout paths)
- **Android Regression Suite** — Run above + swipe-to-pay-specific scenarios on representative Android devices
- **Account & Recovery Suite** — Account creation, backup setup, retrieval, permission denial, service failure scenarios
- **QR Code Scannability Testing** — Test branded QR codes with 10+ representative phone scanners (iOS/Android native, Google Lens, etc.)
- **Network Simulation** — Test on 3G, wifi congestion, offline→online transitions; confirm UX is clear in all cases
- **Device Matrix Validation** — Confirm testing across: iOS 12+, Android 8+, old devices, new devices, slow networks
- **Crash & Error Logging** — Collect logs from all test runs; identify any new crashes or silent failures

### Monitoring & Metrics (Day 8–9)

- **Set Up Dashboards** — Payment latency (p50/p95/p99), Android completion rate, backup setup rate, retrieval success rate
- **Define Alert Thresholds** — If latency exceeds target by 20%, if Android completion <90%, if backup setup <50%, alert immediately
- **Create Daily Report** — Baseline metrics, progress on each fix, any blockers or regressions, release confidence
- **Prepare Rollback Documentation** — Document how to disable/revert each fix if needed

### Release Approval (Day 9–10)

- **Confirm All Acceptance Criteria Met** — No exceptions without explicit approval
- **Security & Privacy Review Sign-Off** — Google backup + retrieval signed off by security team
- **Support & Ops Readiness** — Brief team on expected changes, known limitations, how to help users with failed backups/retrievals
- **Final Metrics Review** — All three areas meet acceptance criteria; no critical bugs; monitoring ready
- **Release Candidate Build** — Tag release candidate with version number; document build date, test results
- **Staged Rollout Plan** — Decide: 5% → 25% → 100%, or full release? What's the hold/rollback criteria?

---

## Success Criteria Summary


| Area                     | Success Looks Like                                                                  |
| ------------------------ | ----------------------------------------------------------------------------------- |
| **Payment Latency**      | Signing <500ms, relay <2s, 95% complete within 10s; no new payment-blocking bugs    |
| **Android Swipe-to-Pay** | Users can complete flow on supported devices; all outcomes clear; 95%+ QA pass rate |
| **Google Backup**        | Users complete setup and retrieval; account access restored; security review passed |
| **QR Code Design**       | QR codes scan reliably, render in <100ms, branded visually, all flows support QR    |


---

## Daily Stand-In (15 min)

**During pre-release window, daily at [TIME]:**

1. **Progress on each area** (1 min each)
  - Latency: baseline → fixes → testing
  - Android: diagnosis → fix → QA
  - Backup: flows → security → QA
  - QR Design: component → integration → testing
2. **Blockers & risks** (2 min)
  - Any test failures, dependency delays, scope creep?
3. **Metrics update** (1 min)
  - Latency improving? Android pass rate? Backup setup rate? QR scan success?
4. **Release confidence** (1 min)
  - Go or no-go trending?

---

**Owner:** Zypp Labs

**Last Updated:** 16-06-2026

**Next Review:** 18-06-2026