# Release review and handoff · Escape City Drift 2.4.27

## Decision

Review the code in [pull request #5](https://github.com/AbdulSamadAhsan/EscapeCity/pull/5). It includes the two QA commits from #4. Treat them as one set of changes. The current review keeps the original game source and the deployable snapshot separately. No merge is authorized by this document.

- The local merge simulation against main `b1905ab` had no conflicts or deleted paths.
- The owner should review the rebuilt room service, check the test game on a target device and accept the archive size before merging. Keep the pull request in draft until that decision.
- A merge does not publish the game. The original Vercel project and its domain are outside this workflow. Never use the repository root or legacy `web/` as the 2.4.27 deployment root.

## What changed

| Compared paths | Identical | Different | Total |
|---|---:|---:|---:|
| Main web files vs 2.4.27 site | 46 | 46 | 92 |
| QA branch web files vs 2.4.27 site | 49 | 43 | 92 |
| Main vs QA web files | 84 | 8 | 92 |
| Saved production release vs separate Test reference | 199 | 0 | 199 |
| Saved production release vs review branch site | 198 | 1 | 199 |
| Review branch site vs separate Test preview | 199 | 0 | 199 |

All 92 existing web paths have a counterpart in `site/`. There are 107 additional paths. The distribution contains 322,409,138 bytes, including 30 APKs, eight ZIPs, seven MP4 files and six JPGs. The 51 media and archive files matched the reference. Expect a large first download. All counts refer to the 29 December 2026 review.

At review time, the reference deployment was `dpl_DbET4pzevxtPUYkXv3GiYPucHGU6` and the branch preview was `dpl_7xBTsmvHdnnGk3Vqs4CP4AjTKbMg`. The latter matched the `site/` files at `f3c85a3`. Both belong to `escape-city-drift-test`. The Test project does not automatically deploy branch pushes.

The [stable Test URL](https://escape-city-drift-test.vercel.app/) uses an independent Vercel project. It holds the reference snapshot. A separate protected preview in that same Test project holds the branch version. Each has its own storage origin. A new player profile there is expected. No save was copied from a live player.

## Verification record

| Scope | Observed result |
|---|---|
| Clean checkout | Node.js 24.22.3, no installed packages. Both start pages use bundled gameplay scripts. Chromium completed desktop and emulated touch play with external requests blocked. No remote requests or uncaught page errors occurred during the sampled session. |
| Local HTTP | All 51 media and archive paths had expected lengths. A temporary room allowed a host and guest to join and leave. |
| Test URL | All 145 ordinary static responses matched expected source digests. All 51 media and archive HEAD checks passed. Desktop driving, reverse, railway return, Adventure, City Life and touch controls passed the smoke test. |
| World and modes | 58/58 hosted world, 58/58 embedded world, 20/20 mode and storage checks and 139/139 additional checks. |
| Race and career fixtures | 48 seeded race rows matched. Exercised 22 job routes, ten professions, 34 destinations and 23 tour completions through controlled game states. |
| Legacy checks | Original npm suite passed. World checks passed 56/56 for the older game and 58/58 for its embedded City Life game. Four original network tests passed. |
| API comparison | 12 streamed and 12 pre-parsed request pairs matched between GitHub and the packaged room service. Random codes and tokens were normalized. Three additional screenshot tests used a simulated upstream response. |

The public Test reference and protected Test preview each passed the same ten live room operations. The two response sequences matched after omitting random room codes and session tokens. The sequence covered creation, joining, position updates, two route marks, relay start, host handover and departure. Both screenshot endpoints returned HTTP 200 and a 690,867-byte response with a PNG signature. These tests took place only in the separate Test project.

Source IDs came from the saved deployment records. They are different from Git blob IDs. The room service was rebuilt because only the first 1,500 bytes of the deployed source were returned. That prefix matches. The new file is 11,142 bytes. The full original source remains in Vercel. Do not assume byte identity or complete behavioral parity.

## Gameplay differences

- Seed 73 constructor checks found the same five route names and four car names. Main and QA start standard and Endless races with three pursuing units. Hosted races deliberately initialize zero. Free Roam patrols are separate. All eight daily objectives retain their keys, thresholds and rewards.
- Main and QA use a 60-second toll check. Hosted gameplay uses 30 seconds. In Auto mode, the older renderer can switch to 2D after eight consecutive frames over 115 ms under its camera and visibility conditions. The hosted game offers a choice on rendering failure.
- Hosted gameplay uses bundles plus Adventure, optional modes, expanded rail and fuel systems and 3D refinements. Editing same-named legacy scripts alone can leave the active bundles unchanged. Keep the deployment directory and readable source under regression tests.

## City Life and path checks

All 38 City Life paths are present. Main and the assembled site match on 32. QA and the assembled site match on 35. The three differences are the career page’s cache keys, the retained hosted drive script and a railway keyboard handler that implements the QA shortcut through the Hub’s Close action. The launcher enters `city-life/career.html`. Exit uses `../index.html`. Keep root artwork and `dispatch.mp3` in place. The separate save keys are `escape-city.save.1`, `escape-city.life.drive.1` and `escape-city.life.profile.1`. A different preview origin has separate browser storage.

The static scan counted 192 local references to 124 paths across 11 HTML and 18 CSS files, allowing extensionless function routes. Three targets are absent from the manifest. Android build **20441** has a download link but no matching file. Two City Life fallback font URLs resolve inside its subdirectory while the TTFs live at the root. Both primary WOFF2 files are present. The main and portal pages also rely on two external game scripts, each with a byte-identical copy in City Life.

## Server verification and limits

`tools/build-room.mjs` combines the GitHub room service and adapter into `site/api/room.mjs`. Its digest differs from the hosted function, whose full source was unavailable. Both repository and assembled handlers passed in-process create and join checks with parsed and streamed requests in both orders. The Vercel client uses `/api/room`. Other hosts use `/_city/v1`. Rooms remain instance-local and temporary. The screenshot function and `vercel.json` match the captured live digests.

## How to repeat this review

1. Check out the branch and run `npm run test:site` and `npm test` with Node.js 24. The inventory check compares against the current release baseline. For intended future edits review the changed paths and digests independently before updating the baseline. Preserve the archive list.
2. Run `npm start`. Open http://127.0.0.1:8042/ in a fresh browser profile. Try a race, pause, retry, steering, reverse and the garage. Reload and verify the selected vehicle. Try Free Roam, Railway Hub, Adventure Continue and one City Life job. Then try a second browser and a temporary private room.
3. Compare the same actions on the Test URL. Check a portrait phone and landscape touch controls. Record the browser and device. Compare the same car, map, graphics and weather. Include a longer session and a second network for room stability.
4. For another candidate, target only the existing **escape-city-drift-test** project. Submit the contents of `site/` at the deployment root as a preview, including both API handlers and `vercel.json`. Validate project identity, files, gameplay and downloads before changing the stable Test address. Keep the last verified deployment available for rollback in Test.
5. Check the pull request against the latest main commit. The reviewed main branch did not require automated checks. Review the local results, resolve any new conflicts, and obtain owner approval before merging. A release to the original project requires a separate decision.

## Transfer considerations

The hosted HTML uses two external Vercel Blob scripts. The local Node server substitutes identical copies and omits the deployment feedback widget. The hosted screenshot service, some links and media, advertising and portal integrations depend on external services. Review destination URLs, asset ownership, commercial rights and service configuration before transfer. Keep credentials and signing keys outside Git. The repository was public during the review.

The Node server is for local development. It serves local multiplayer and static files. The screenshot download endpoint requires Vercel or equivalent function hosting. For room service changes regenerate the standalone handler with `node tools/build-room.mjs` and review the diff. The default 8042 port isolates the new local profile from legacy port 8000. The old version remains available through `npm run start:legacy`.

No physical Android, native APK, Safari or long-duration hardware sign-off is implied. Rendering warnings occurred with the cloud software GPU. The checks cover the documented paths and cannot establish universal crash freedom.
