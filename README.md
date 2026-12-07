# When to charge?

**Live demo:** https://uk-clean-charge-timer.vercel.app
[![CI](https://github.com/ottonielmorais2008-rgb/uk-clean-charge-timer/actions/workflows/ci.yml/badge.svg)](https://github.com/ottonielmorais2008-rgb/uk-clean-charge-timer/actions/workflows/ci.yml)

![The app showing the current carbon intensity of the Great Britain grid, a choice of task durations, the cleanest 3-hour window in the next 48 hours and a bar chart of the forecast with that window highlighted](docs/screenshot.png)

A small web app that finds the cleanest time in the next 48 hours to charge an electric car or run an appliance, using the official Carbon Intensity forecast for Great Britain. Pick how long the task takes (dishwasher 1.5 h, washing machine 2 h, EV charge 3 h or 6 h, or a custom length) and the app slides a window of that length across the half-hourly forecast to find the stretch with the lowest average emissions per kWh. It also compares that window with starting now.

The data comes straight from the public Carbon Intensity API in the browser. There is no API key, no backend and no account.

## Features

- **Current intensity** for the half-hour period happening now, with its index (very low, low, moderate, high, very high).
- **48-hour forecast chart** of forecast gCO2/kWh in half-hour steps, with the cleanest window highlighted by colour, a dashed outline and a label.
- **Task duration presets** and a custom duration from 30 minutes to 24 hours, in 30-minute steps.
- **Cleanest window** with its average intensity, the average if you start now, and how much lower the cleanest window is.
- **Ties**: when several windows share the lowest average, the earliest is shown and the others are listed.
- **Regional forecast** by postcode district (for example `M1`, `SW1A` or `EH1`), using the regional Carbon Intensity forecast. Northern Ireland and the Channel Islands are not covered by the regional data, and the app says so.
- **UK time everywhere.** All times are shown in Europe/London time with the zone name (GMT or BST), so the clock changes in March and October are handled correctly.
- **Shareable links.** The duration and postcode district are kept in the URL, for example `?hours=2&postcode=M1`.
- **Loading, error and empty states**, with a Try again button. If a postcode district is not covered, a button switches back to Great Britain.

## How the cleanest window is found

The forecast is a list of half-hour settlement periods, 96 of them for 48 hours.

1. The chosen duration is converted to a number of half-hour slots: 3 hours is 6 slots.
2. A window of that many slots slides across the forecast one slot at a time. The sum of the intensities inside the window is kept as a running sum (add the period that enters, subtract the one that leaves), so the whole forecast is scanned in linear time.
3. A window is skipped if it contains a missing forecast value or a gap in the timeline, so an average is never computed over incomplete data.
4. Periods that have already ended are dropped first, so the app only suggests windows you can still start.
5. The window with the lowest sum wins. Every window with the same sum is kept as a tie, earliest first.

`src/lib/windows.ts` contains the algorithm. The tests compare it with a brute-force search on 200 random forecasts that include gaps and missing values.

## Accessibility

WCAG 2.1 AA was a goal from the start:

- A skip link to the results, semantic landmarks and headings, and native radio buttons, inputs and buttons that all work with the keyboard.
- A visible focus ring on every interactive element, including the radio chips.
- Colour contrast of at least 4.5:1 for text and 3:1 for control borders.
- The cleanest window is marked by a dashed outline, a label and a legend entry, not by colour alone.
- The chart is an image with a text description, and a **Show data table** button opens the same forecast as a table, with the cleanest window rows marked "Yes".
- Loading, results and errors are announced in one polite live region (`role="status"`).
- Reduced motion is respected.

Automated checks: `axe-core` runs in the Vitest suite on the loaded, error, custom-duration and data-table states, with the WCAG 2 A/AA, WCAG 2.1 A/AA and best-practice rules.

| Desktop | Mobile |
| --- | --- |
| ![Desktop view](docs/screenshot.png) | ![Mobile view, regional forecast for postcode district M1](docs/screenshot-mobile.png) |

## Tech

- React 19, TypeScript, Vite
- Vitest unit tests, Testing Library and axe-core for the UI and accessibility checks
- GitHub Actions: lint, typecheck, test and build on every push and pull request
- Deployed on Vercel as a static site

```
src/lib/api.ts            Carbon Intensity API client and response parsing
src/lib/windows.ts        Sliding-window search for the cleanest window
src/lib/time.ts           UK time formatting with GMT/BST
src/lib/postcode.ts       Postcode district validation
src/lib/tasks.ts          Task presets and custom duration parsing
src/components/           SVG forecast chart and data table
src/App.tsx               Page, controls and states
tests/                    Vitest tests, including axe checks and captured API responses
```

## Data

- 48-hour forecast for Great Britain: `https://api.carbonintensity.org.uk/intensity/{from}/fw48h`
- 48-hour regional forecast by postcode district: `https://api.carbonintensity.org.uk/regional/intensity/{from}/fw48h/postcode/{outcode}`
- Current half-hour: `https://api.carbonintensity.org.uk/intensity` and `https://api.carbonintensity.org.uk/regional/postcode/{outcode}`

The API sends `Access-Control-Allow-Origin: *`, so the browser calls it directly and no proxy is needed.

## Limits

- Forecasts are indicative and change as the forecast is updated.
- The regional forecast is for a distribution region (for example North West England), not for a single street.
- The app does not know your tariff, charger or appliance. It only compares carbon intensity.
- It is not advice from the grid operator.

## Running it yourself

Requires Node.js 20.9+.

```bash
npm install
npm test
npm run dev
```

## Data attribution

Carbon intensity data from the [Carbon Intensity API for Great Britain](https://carbonintensity.org.uk/), National Grid ESO (National Energy System Operator), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## License

The code is under the [MIT license](LICENSE).
