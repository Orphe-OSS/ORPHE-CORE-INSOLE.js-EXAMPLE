# HERO VENUES art pass

The three hero venues and the environment family were revised in place. IDs, existing option keys, existing anchors and state names remain available. Changes are uncommitted. No game, prop, character, registry, manifest or viewer source was edited by this session.

## Changed files

| File | Change |
|---|---|
| `venues/athletics-stadium.js` | Continuous tiered bowl and canopy, concourse and skyline, floodlight halos, local haze, rubber grain, denser animated crowd, LED scroll, live main screen, timing display, flags and photographers. Lane-four spawn; establishing, reverse, eye and portrait cameras. |
| `venues/gymnasium.js` | Interior corner camera, taller/lighter trusses, enclosed upper walls, varnished planks and window reflections, feathered daylight, dust, folded hoops, proscenium and curtains, clock, cage and mats. Painted court circles replace raised tubes. |
| `venues/future-arena.js` | Three layouts, four palettes, gradient/patterned deck, fading outer grid, layered skyline, floating structures, scan-line rings, travelling energy, live screens and reactive light audience. `mono` aliases `monochrome`. |
| `venues/_shared.js` | Existing exports retained. Matching key/fill/rim/hemisphere rigs and opt-in transparent canvas labels. |
| `env/_art.js` | Builder-owned canvas surfaces, soft halos, light pools, feathered shafts, live text screens, grain, vertex gradients, local haze and contact shadow primitives. |
| `env/_effects.js` | Larger confetti, soft dust, elongated sparks, visible weather, feathered beams, elliptical billboard fog and soft camera flashes. No per-update allocation in the added animation paths. |
| `env/crowd.js` | Two-draw, alpha-cut cloth silhouettes and head instances: 12 triangles per spectator. Seeded colour and motion. Zero spectators is supported. |
| `env/sky.js` | Horizon-to-zenith gradient, daytime sun halo, softened aurora edges. |
| `env/light-beams.js` | Stronger default beam opacity while preserving the option range and live state. |
| `env/contact-shadow.js` | Named `createContactShadow(THREE, options)` helper, separate ownership/disposal, live opacity and a `surface` anchor. It is not a new registry descriptor. |
| `env/index.js` | Exposes the contact-shadow helper; the existing 13 descriptors are unchanged in count and IDs. |
| `venues/README.md`, `env/README.md` | Usage, new states and cameras, rendering approximations, helper and reduced-motion guidance. |
| `venues/tests/browser-checks.js` | Optional ID filter; 1024-square texture limit; main-screen, timer, crowd forwarding, pulse/audience, empty crowd and shadow-resource checks. |
| `venues/tests/render.html` | Optional `?ids=` filter for the actual-r160 audit. |
| `venues/tests/contract.test.mjs` | Session-prefixed verification screenshot name. |

## Budget measurements

Asset geometry/material counts, excluding the athlete and test fixture. The same convention is used by the existing kit contract tests. They are not measured hardware FPS. A separate renderer-pass audit is listed below.

| Default asset | Before triangles / draws | After triangles / draws | Largest tested triangles / draws |
|---|---:|---:|---:|
| Stadium | 74,480 / 61 | 119,056 / 116 | 139,900 / 130 |
| Gymnasium | 10,320 / 60 | 15,512 / 91 | 15,512 / 93 |
| Future arena | 22,306 / 35 | 33,616 / 85 | 34,936 / 85 |

The final actual-r160 audit created the defaults in 79.2 ms, 4.8 ms and 6.8 ms respectively on the render bridge. Times are observations, not guarantees on other devices. Final stadium capture runs measured 35–39 ms after the initial module load. Crowd maximum is 5,000 people, 60,000 triangles, two draws. Textures are generated locally and remain at or below 1024 × 1024.

The separate `WebGLRenderer.info.render` audit (four cameras, athlete hidden) observed maxima of **140,278 triangles / 141 calls** for a large/full stadium, **16,038 / 99** for the gym, and **37,302 / 87** for the skyline future arena. These include the transparent double-sided passes and stay within the venue budget. Evidence: `.shots/hero-venues-render-budget.json`.

## Visual work loop

| Observation | Correction |
|---|---|
| Stadium looked like a small island; track-level view had open ends. | Added a continuous three-tier bowl, canopy and surroundings; moved establishing camera inside. |
| Roof underside disappeared and terraces had back-facing top surfaces. | Added restrained emissive fill and corrected terrace winding; light strips are visible from both sides. |
| Lane-number patches looked pasted on. | Used transparent canvas labels, retaining only the numbers. |
| Straight-layout LED boards crossed the curved lanes. | Placed the boards, flags and photographers outside the curve; checked its forward and establishing views. |
| Mobile view looked through the start gantry. | Added a player-height portrait anchor near the gate, with the full athlete in view. |
| Gym looked like a roofless CAD overview. | Enclosed the room and used a 3.1 m corner camera; raised and thinned the trusses. |
| Gym court circles read as ropes. | Replaced them with flat painted rings. |
| A near basketball backboard obstructed the gym portrait view. | Placed the portrait camera beyond it. |
| Future deck had coplanar surfaces producing radial artifacts. | Separated the plinth cap from the playable floor. |
| Future architecture lacked depth. | Added three skyline layers, floating forms, patterned surfaces, haze, soft light and animated audience. |
| Fog sheets exposed intersections at eye height. | Replaced them with elliptical textured point sprites. |
| Aurora had hard ribbon edges. | Added a generated alpha gradient across each ribbon. |
| Particles were too small and hard-edged. | Increased silhouettes and used soft or elongated textures; checked multiple burst phases. |

## Verification and evidence

- `node --test assets/vs-kit/venues/tests/contract.test.mjs`: four offline checks passed; the bridge check is conditional on `VS_KIT_BRIDGE`.
- Actual three.js r160 bridge run of `venues/tests/render.html`: **69/69 assets passed**, including every select value, opposite boolean values, range maxima, large stadium layouts, deterministic fingerprints, state transitions and disposal of every constructed geometry/material/texture/instance resource. Logs empty. Report: `.shots/hero-venues-final-audit.json`.
- `node assets/vs-kit/core/contract.test.mjs`: 77 modules/fixtures, zero structural failures. This fake-THREE result is supplementary to the browser audit.
- `node scripts/check-syntax.mjs`: passed, 352 scripts in the shared worktree at that check.
- Scope-limited `git diff --check`: passed.
- `node scripts/check-links.mjs`: reports 12 references in the three concurrently authored `ASSET-KIT/starters/` pages. All 12 targets exist; the current checker rejects any URL beginning `../../` at line 75. This session did not change those pages or the checker.
- The bridge reference images of `GAME-SUPER-HURDLE/` and `GAME-SUPER-PINGPONG/` were inspected. The reference run reported an existing `/favicon.ico` 404; asset preview and audit runs have no console errors or failed requests.
- Desktop viewport 1440 × 900, portrait viewport 390 × 844; scratch WebGL buffers capped at 1280 × 720. The 3 stadium times, 3 gym times and all 4 future palettes × 3 layouts each have establishing/player/reverse/portrait screenshots: **72 views**. `monochrome` and `mono` are aliases; `mono` is exercised in the option audit.
- All 13 environment descriptors were inspected with an athlete; skies have six styles and particles five styles, with two phases. The new helper and mobile environment preview were also checked. Screen updates, cheering, waves, footstep ripples and travelling energy have additional live-state images.
- Venue before/after sheets: `.shots/hero-venues-stadium-before-after.jpg`, `hero-venues-gym-before-after.jpg`, `hero-venues-future-before-after.jpg`.
- Variant sheets: `.shots/hero-venues-stadium-variants-0.jpg`, `hero-venues-gym-variants-0.jpg`, `hero-venues-future-variants-0.jpg` through `-3.jpg`.
- Environment sheets: `.shots/hero-venues-environment-sheet-0.jpg`, `hero-venues-environment-sheet-1.jpg`; individual before/after sheets use `hero-venues-env-*-before-after.jpg`. Environment “before” images are the prior review captures, with different framing. Characters were being revised concurrently; before/after images therefore do not isolate character changes.
- The final viewer integration run loaded all three venues without errors; desktop and mobile gym framing were inspected in `hero-venues-viewer-gym-desktop.png` and `hero-venues-viewer-gym-mobile.png`. The exact lane-four eye view is `hero-venues-stadium-first-person.png`. Camera flashes were also captured at a known visible phase (2.47 seconds), rather than mistaking an interval between flashes for failure.
- Extra straight and curve layouts were visually inspected. After the final curve furniture/camera change, its actual-r160 option/state/disposal audit passed again, with unchanged budgets and empty logs: `.shots/hero-venues-curve-audit.json`. A transparent-label erase probe returned `cleared: true`: `.shots/hero-venues-last-check.json`.
- Scratch render pages and capture scripts are under `.preview/hero-*`; screenshots and logs are under `.shots/hero-venues-*`. They are ignored worktree review artifacts, not public pages.

## Decisions, limitations and source facts

- Window reflections, ground contact, haze and shafts are authored approximations. No post-processing, external textures, new runtime dependencies or scene-global fog/background mutations are used. This was a deliberate portability/performance choice.
- Geometry and camera conventions came from the existing venue modules and the kit README. Track/room dimensions are fictional illustrative scene geometry; no certified sporting layout or new device specification is claimed.
- Visual references: the supplied LP tokens and the source/rendered scenes in `GAME-SUPER-HURDLE/{world,runner,fx}.js`, `GAME-SUPER-PINGPONG/{world,characters}.js`, `GAME-SUPER-JUMP/field.js` and `GAME-SUPER-START/stage.js`. Their code was not copied into the kit.
- three.js documentation was consulted through Context7; all executable geometry/resource validation uses r160. Other versions, Safari/Firefox/Bluefy, real sensors and integrated-GPU 60 fps were not tested. No FW fields were filled.
- Existing IDs/options/anchor names remain supported. The stadium default crowd density is now 0.82, and the gym default cutaway is false. The new camera anchors should be used instead of moving an interior camera outside the building to fit a narrow viewport.
- TODO(owner): confirm performance and visual acceptance on the intended desktop/Android/iOS hardware. No unverified hardware fact was needed for this art pass.
- Outside scope: the starter-relative-link checker rule, viewer camera/control presentation, registry/catalog integration and all character/prop/other-venue source changes belong to their respective sessions. No commits, pushes, branches or PRs were made.
