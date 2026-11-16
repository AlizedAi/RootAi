# ROOT AI — UI/UX MASTER CONCEPT
Version 1.0 — implementation handoff

## Purpose
Build the Root Ai Android UI as a mobile-first, portrait, Neon Blue / Dark Glass / Waterglass interface. This document is the source of truth for the first visual prototype. Do not invent unspecified features or replace the supplied Root Ai logo.

## Visual identity
- Near-black and midnight-blue background; electric/cyan blue edge light and restrained glow.
- Dark translucent glass panels, fine blue outlines, subtle inner reflections and rounded/pill controls.
- Cool-white primary text; blue-grey secondary text; electric-blue accents.
- Use the exact Root Ai emblem and wordmark from the supplied reference artwork. Do not substitute a generic chip icon.
- Keep glow selective. Surfaces and text must remain legible.

## Global layout
- Portrait-first, responsive to screen dimensions and Android safe areas.
- Root Ai logo horizontally centered at the top of the app content area. After launch it stays visible at top-center for the entire session.
- Main content occupies the LEFT side of the screen.
- Five primary icon-only navigation buttons form a vertical rail on the RIGHT edge, starting around the screen midpoint and extending toward the bottom safe area. They are equal in size, shape, spacing, glass material, border and icon scale.
- A separate sixth Dashboard shortcut button sits ABOVE the five-button rail. It is the same size and style as the other five and is horizontally aligned with the section-header area (opposite the header), not with the logo. It shows only a dashboard/layout icon; never put the word Dashboard inside this button.
- The right rail and Dashboard shortcut remain fixed while section content changes.
- Do not mirror the rail for Persian/RTL. Text direction may change; navigation geometry stays on the right.

## Dashboard section and its three child pages
Dashboard is ONE primary section/header containing exactly three horizontally paged child pages in this order:
1. About
2. Hint
3. Dashboard

Do not create three separate main navigation buttons or three independent primary section headers. The section header displays its icon and the text “Dashboard”. The separate shortcut button is opposite this header on the right.

### Child pages
- About: first page and cold-launch default. Reserve content for product description, creator/credits and approved About copy. Use clearly marked placeholder text until supplied; do not fabricate real names or contact details.
- Hint: second page; reserve for future help/tips content.
- Dashboard: third page; reserve for the later detailed Dashboard design. Do not invent charts, metrics or controls in this phase.

Swiping right-to-left advances About → Hint → Dashboard; left-to-right goes backward. Use a smooth physical page-turn-like transition, not an abrupt tab snap. The Dashboard header remains unchanged throughout these pages.

## Exact navigation state rules
Maintain separate state values:
- activeSection: the currently open primary section.
- dashboardPage: the selected child page inside the Dashboard section.

Cold launch (every time the app starts from closed):
- activeSection = Dashboard
- dashboardPage = About
- Header text = Dashboard
- Do not restore a previous child page on a fresh launch.

Dashboard shortcut tapped while in another section (Settings, Models, Server, Chat, etc.):
- Navigate to activeSection = Dashboard
- Set dashboardPage = Dashboard (third child page), NOT About or Hint.

Swiping while Dashboard section is active changes dashboardPage only; it does not change activeSection or the header.

Selecting one of the five primary rail buttons opens that button's primary section. The Dashboard shortcut is a distinct action and must retain the special behavior above.

## Signature primary-section transition
When one of the five primary buttons is tapped:
1. Animate that exact button from its rail position to the section-header position.
2. At the same time, move the previous header/section identity back to its appropriate resting rail slot.
3. Use a shared-element / FLIP-style transition so the button looks like one physical object travelling, not a duplicate teleporting.
4. Keep the logo fixed.
5. Only after the movement finishes, reveal the new section content panel from TOP to BOTTOM.
6. Preserve the button's icon, size, glass surface, edge glow and scale during travel. Fade in the section title as the header settles.
7. Prevent overlapping navigation transitions; ignore or queue repeated taps safely.

## Launch animation sequence
A. Start with a pure or near-black screen. Show the exact full Root Ai emblem + wordmark large and precisely centered both horizontally and vertically. Hide all other UI.
B. Smoothly scale the logo down while moving it from screen center to top-center. Use calm ease-in-out; no harsh acceleration or exaggerated bounce.
C. While the logo moves, assemble the UI from bottom to top. Main content rises into view. The five right-side primary buttons enter ONE AT A TIME, descending from above their final positions and settling gently as if floating. Stagger arrivals; do not animate all buttons together. The separate Dashboard shortcut enters its dedicated slot. Avoid heavy/crashing motion.
D. Reveal the Dashboard header and About content top-to-bottom using a soft mask/vertical expansion. Enable horizontal page swipes after the pager appears. Final state: logo at top-center, content on left, six-button rail arrangement on right.

## Motion starting points
Tune on target Android hardware; prioritize smoothness.
| Motion | Duration | Behavior |
|---|---:|---|
| Initial logo hold | 450–650 ms | calm focus |
| Logo center-to-top | 850–1100 ms | ease-in-out |
| Main content rise | 650–900 ms | bottom-to-top |
| Each rail button arrival | 420–560 ms | 90–130 ms stagger |
| Dashboard shortcut arrival | 420–560 ms | coordinated |
| Button-to-header travel | 500–700 ms | shared element |
| Previous header return | 500–700 ms | synchronized |
| Section panel reveal | 450–650 ms | top-to-bottom, after travel |
| Dashboard page turn | 500–750 ms | page-turn effect |

Use one coherent easing family (cubic ease-in-out or low-bounce spring). No flashing, hard cuts, excessive bloom or elastic overshoot. Respect Android reduced-motion settings with short fades/minimal movement.

## Design tokens (starting values)
- Background: #020611
- Deep blue: #06142B
- Glass surface: #071A34 at approximately 55–75% opacity
- Primary neon: #078BFF
- Bright cyan: #20C8FF
- Primary text: #EAF4FF
- Secondary text: #9BB9D8
- Thin low-opacity electric-blue borders; rounded glass/capsule corners; localized soft blue glow.
Use a modern legible sans-serif. Avoid glow on every text line. Water droplets are decorative only and must not obscure text or touch targets.

## Component architecture guidance
Build reusable pieces rather than one giant screen:
- RootAiLogo
- MainContentHost
- SectionHeader
- DashboardPager
- DashboardAboutPage
- DashboardHintPage
- DashboardHomePage (third child page named Dashboard)
- RightNavigationRail
- PrimaryNavigationButton
- DashboardShortcutButton
- GlassPanel
- PageTurnTransition
- SharedElementNavigationTransition

## Responsive and accessibility rules
- Respect status bar, camera cutouts, gesture/navigation bar and safe-area insets.
- Minimum practical touch target approximately 48 dp.
- Maintain contrast and do not rely on color alone for selected state.
- Right-side rail remains on the right in English and Persian.
- Content may scroll vertically; logo and navigation remain fixed.

## Implementation order
1. Build static portrait layout and tokens.
2. Add top-center persistent logo.
3. Place content on left and five-button rail on right.
4. Add separate same-size Dashboard shortcut opposite the header.
5. Build Dashboard section with About, Hint, Dashboard pages.
6. Implement cold-launch About vs shortcut-to-Dashboard state rules.
7. Implement horizontal page-turn gestures.
8. Implement launch animation.
9. Implement shared-element button/header transition.
10. Implement top-down section-panel reveal.
11. Test Persian and English without mirroring the rail.
12. Tune on target Android device.

## Acceptance checklist
- [ ] Black launch screen with exact Root Ai logo centered.
- [ ] Logo smoothly scales and travels to top-center, then remains visible.
- [ ] UI assembles bottom-to-top while logo moves.
- [ ] Five equal icon-only primary buttons appear vertically on the right, from mid-screen down.
- [ ] Separate same-size Dashboard icon shortcut is above the rail and opposite the section header.
- [ ] Main content is left of the rail.
- [ ] Dashboard section header shows icon + “Dashboard”.
- [ ] Dashboard contains exactly About, Hint, Dashboard in that order.
- [ ] Cold launch opens Dashboard → About.
- [ ] Shortcut from another section opens Dashboard → Dashboard.
- [ ] Swipe changes only the child page.
- [ ] Primary section button travels into header; previous header returns to its rail slot.
- [ ] New section content reveals top-to-bottom only after the travel animation.
- [ ] Right-side navigation stays on right in RTL and LTR.
- [ ] Reduced-motion preference is respected.

## Explicit non-goals
- Do not design the detailed third Dashboard page yet.
- Do not invent charts, server metrics, model statistics or actions.
- Do not connect backend functionality during this UI-only phase.
- Do not replace the supplied logo.
- Do not move the five-button rail to the left.
- Do not turn About, Hint and Dashboard into separate main navigation destinations.
- Do not make the Dashboard shortcut open About when invoked from another section.
