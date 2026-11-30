# Root AI

Root AI is an Android-first local AI application built around a custom glass-style interface and an on-device AI runtime.

## UI identity and motion specification

The startup sequence and page-navigation motion are core parts of Root AI's visual identity. They must be implemented on top of the existing approved UI layout; do not redesign, reposition, or replace the established interface while adding motion.

### 1. Startup sequence

1. **Black launch screen:** When the app opens, show a completely black screen with the Root AI logo large and centered, with the text `Root AI` directly underneath.
2. **Required permissions:** Request the permissions the app actually needs during this startup stage. Keep the centered logo visible while permission requests are being handled. Do not request permissions that are not needed; for example, use Android's document picker for file selection rather than requesting broad storage access.
3. **Logo-to-header transition:** Once the required startup permission flow is complete, smoothly scale the centered logo down and move it to its existing position at the top of the app.
4. **Bottom-up interface reveal:** At the same time as the logo moves, transform/reveal the black launch screen into the real application screen, beginning at the bottom and progressing upward.
5. **Staggered navigation entrance:** Once the main interface is revealed, animate the vertical navigation keys one after another. Each key should fall from above, make a brief spring/bounce contact with the preceding key, and settle into its exact existing final position. Each key's icon should also perform its own subtle motion.
6. **Initial destination:** After the entrance sequence finishes, show the Dashboard header and the About page content as the initial visible Dashboard page.

### 2. Animated navigation between pages

Use a coordinated, continuous handoff between the selected vertical navigation key and the page header:

1. When the user selects another navigation key (for example, Models), the current page header (for example, Dashboard) smoothly contracts until it is approximately the same size as its corresponding Dashboard navigation key.
2. The contracted header travels back to the exact position of its matching navigation key.
3. At the same time, the newly selected navigation key travels to the header position and smoothly expands to become the new page header.
4. The selected page's content is then shown inside the existing large main content frame.
5. Apply the same interaction pattern consistently to all main navigation destinations (Chat, Models, Server, API Tools, and Settings, plus Dashboard).

The header and selected navigation key should appear to exchange places. Avoid a simple abrupt hide/show or unrelated fade transition. Preserve the existing main content frame and all established page layouts.

### 3. Global animation performance setting

The Settings page must provide one global animation control with two modes:

- **Animations On (default):** Enable the complete smooth startup sequence, navigation handoffs, animated icons, button feedback, panel transitions, and other intentional UI motion.
- **Animations Off / Static Mode:** Disable all decorative and interface animations throughout the entire app, including startup and page-navigation motion. Present the logo, interface, navigation keys, headers, and page content directly in their final positions.

The setting must be persisted across app restarts and applied consistently to every screen and future UI animation. Turning animations off must not remove or disable any feature, button action, permission flow, or navigation behavior; only motion and animation effects are skipped. The static mode is intended to reduce animation-related resource use on lower-resource devices.

### 4. Implementation and quality requirements

- Respect the existing approved UI design, element dimensions, positions, colors, glass effects, and page structure.
- Use the existing Root AI logo and established navigation controls; do not invent a different visual identity.
- Coordinate the logo movement and bottom-up screen reveal so they feel like one continuous transition.
- Use smooth, restrained timing and spring easing for the falling navigation keys; avoid excessive or continuous motion.
- Keep animations lightweight and suitable for Android WebView and lower-resource devices. Prefer CSS transforms/opacity and efficient animation techniques; avoid adding a large animation runtime solely for these effects.
- Honor the global Static Mode setting in every animation implementation, including animations added in the future.
- Request only permissions required by features the user is actually using, and handle denied permissions gracefully.
- Verify both animation modes, startup permission flow, initial Dashboard/About state, and every navigation handoff in an Android build. Do not consider the work complete based on code inspection alone; device testing is required.

## Current implementation note

This document records the intended behavior and is a design/implementation specification. It does not claim that the startup sequence or animated navigation handoffs have already been implemented.
