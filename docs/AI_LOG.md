# AI assistance log

## Design and implementation

The supplied ChatGPT notes covered architecture, threat modeling, scenario design and submission planning. The design used independently checkable task receipts instead of open peer ratings.

Codex implemented the TypeScript service, deterministic workers, Ed25519 identity checks, ledger, attack fixtures, React interface, tests, deployment and submission materials. It ran npm, Git, Chromium checks and PDF rendering. The runtime uses bounded tools and makes zero model calls.

## Changes and verification

- The user directed the project to `samyaksrijan/aisocial` after the initial scaffold push. Codex changed the Git remote, pushed the app there and linked Render to that repository.
- The user requested a light Material 3-inspired interface with Lucide icons. Codex replaced the initial dark palette, made the three stages interactive and added an attack result panel. A browser screenshot showed the blocked-road label crossing the hub. Moving the direct road onto a separate arc fixed the overlap.
- The first browser check expected one receipt after STOP. The hosted service had committed two before receiving the stop request. Codex corrected the check to compare the returned stopped snapshot with a later read. Both the API and browser confirmed no later commits.
- A browser test initially used broad selectors that matched multiple discovery entries. Scoping the checks to the open dialog and expanded entry verified the actual recovery evidence.
- The first recording showed rejection icons on unassigned stages after STOP. The UI matched an absent agent ID to events without receipts. Codex required a matching assignment stage and agent, then checked the corrected interface in a fresh run.

The initial 13 automated tests and four CLI scenarios passed. Codex captured the live browser screenshot and prepared a one-page proposal from the verified outcomes. The initial 86-second walkthrough uses a Chromium recording of the hosted application, text captions and FFmpeg encoding. The recorded STOP retained one receipt.

## Upgrade

Codex implemented a four-screen workspace, an original animated logo, bounded changes to road access and inventory, Relay’s signed impact assessment, and browser replay. The user supplied the redesign brief. The GitHub connector denied tree writes. A direct checkout revealed a newer main branch. Codex checked out the latest main branch directly, preserved its search and help features, and pushed the tested application through Git.

The expanded suite passed 17 tests. Browser checks covered all four screens, search, replanning, the attack cases and cancellation across navigation. The earlier recording covered the light interface.

## Integrated release

The local push encountered newer commits on main. Codex merged the two-round engine and its tests with the dark atlas workspace, global search, help, and structured evidence. The rejected shortcut originally appeared as a generic closure because the map read the signed output from the wrong level. Reading the envelope payload restored the rejected route and the inspector output. The combined suite passed 19 tests.

Codex recorded the redesigned workspace from the local production build and verified the public Render service separately. The live checks covered both what-if cases, each attack, search, replay, keyboard navigation, reduced motion, mobile layout and STOP after switching screens.
