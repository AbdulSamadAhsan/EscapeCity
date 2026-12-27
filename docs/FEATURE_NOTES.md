# Escape City Drift 2.4.19

Run `python -m http.server 8000 --directory web` from this folder, then open http://localhost:8000/ to play. The production game is available at [Escape City Drift](https://escape-city-drift.vercel.app/). APKs, download archives and hosting configuration are managed separately. Use the live site for Android downloads.

Open Free Roam → Taxi Mode → Go online. Accept or reject a passenger, stop at the pickup within 90 seconds and follow GPS to the destination. Safe driving and meeting the target can add up to five credits. Remaining offline prevents further requests.

Watch & Earn is inactive until a provider is configured. For a Google H5 Games Ads approved production domain, add the approved public ca-pub- ID as the content of a meta tag named h5-publisher in index.html. After CrazyGames rewarded ads approval, add a meta tag named crazygames-rewarded with content enabled to the portal entry. Test on the approved platforms before release. The limit of five rewards of ten credits per UTC day is per save, using the device clock.

Run node QA/regression.cjs taxi16 and node QA/regression.cjs police15, then node QA/regression.cjs, node QA/features.cjs and node QA/races.cjs from this directory. For the Python browser checks install Playwright and Chromium. Run python layout.py and python reward.py. Provider callbacks in reward.py are mocked only in the local browser. Only the web files are published.

Free Roam has Realistic Police Mode on unless disabled by the player. Enable Fuel in Free Roam settings. Use free petrol at a station or stop with an empty tank and choose Fuel help. Tow and patrol assistance deliver a free 20% reserve after 8 simulation seconds. Dispatch uses a timed local appearance when a parking space is available, with delivery even if the road is crowded. No vehicle relocation. The instant reserve is also available.

Run node QA/regression.cjs fuel17 taxi16 blocked police15 toll16 signal highway2410 and python fuelui.py for the mobile check. The browser test adjusts fuel and timing in a local test page.

At any of the six highway entrances, stop and show a pass. Press F again or tap Lower window during the first ten seconds to open the window optionally. Keep the vehicle stopped for the full 60 seconds. Pause → City services → Latest toll receipt shows the most recent payment or free pass. Only the most recent receipt is saved. Run node QA/regression.cjs plaza18 toll16 toll2410 for the three automated toll suites. The Playwright smoke test python tollui.py accelerates inspection time in a local browser tab. The simulation tests cover the full duration.

Enable Fuel in Free Roam settings. At East Point Fuel or West End Fuel stop beside the pump and follow the existing engine and gear requirements. Open Fuel station and choose Call attendant. The animated service panel pauses driving, uses the existing window switch, and offers a free fill and paid quantity options when affordable. The transaction commits only after dispensing finishes. Run python staffui.py to exercise the flow in Chromium with Playwright.

The web release grants 100,000,000,000,000 credits once per save on load. Run python grantui.py with Playwright and Chromium to check fresh and existing saves, reloads and purchases.
