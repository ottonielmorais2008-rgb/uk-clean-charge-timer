// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import nationalForecast from "./fixtures/national-fw48h.json";
import regionalForecast from "./fixtures/regional-fw48h-M1.json";
import nationalCurrent from "./fixtures/national-current.json";
import regionalCurrent from "./fixtures/regional-current-M1.json";

function json(body: unknown, status = 200): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockApi(handler?: (url: string) => Response | Promise<Response>) {
  return vi.fn(async (input: string) => {
    if (handler) return handler(input);
    if (input.includes("/regional/") && input.includes("fw48h")) return json(regionalForecast);
    if (input.includes("/regional/postcode/")) return json(regionalCurrent);
    if (input.includes("fw48h")) return json(nationalForecast);
    return json(nationalCurrent);
  });
}

async function runAxe(container: HTMLElement) {
  const results = await axe.run(container, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
  });
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("loads the national forecast and shows the cleanest window", async () => {
    vi.stubGlobal("fetch", mockApi());
    render(<App />);
    const results = screen.getByRole("region", { name: "Cleanest window" });
    await waitFor(() => expect(within(results).getByText(/Best 3 hours/)).toBeTruthy());
    expect(screen.getByRole("img", { name: /Forecast carbon intensity/ })).toBeTruthy();
  });

  it("has no axe violations once the forecast is loaded", async () => {
    vi.stubGlobal("fetch", mockApi());
    const { container } = render(<App />);
    await screen.findByText(/Best 3 hours/);
    expect(await runAxe(container)).toEqual([]);
  });

  it("has no axe violations in the error state", async () => {
    vi.stubGlobal(
      "fetch",
      mockApi(() => json({ error: "boom" }, 503)),
    );
    const { container } = render(<App />);
    await screen.findAllByText(/HTTP 503/);
    expect(await runAxe(container)).toEqual([]);
  });

  it("has no axe violations with the data table open and a custom duration", async () => {
    vi.stubGlobal("fetch", mockApi());
    const user = userEvent.setup();
    const { container } = render(<App />);
    await screen.findByText(/Best 3 hours/);
    await user.click(screen.getByRole("radio", { name: "Custom" }));
    await user.click(screen.getByRole("button", { name: "Show data table" }));
    expect(screen.getByRole("table")).toBeTruthy();
    expect(await runAxe(container)).toEqual([]);
  });

  it("changes the window when a different task is chosen, using the keyboard", async () => {
    vi.stubGlobal("fetch", mockApi());
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/Best 3 hours/);
    const ev = screen.getByRole("radio", { name: /EV charge 3 hours/ });
    ev.focus();
    await user.keyboard("{ArrowLeft}");
    expect((screen.getByRole("radio", { name: /Washing machine/ }) as HTMLInputElement).checked).toBe(true);
    await screen.findByText(/Best 2 hours/);
  });

  it("marks the cleanest window rows in the data table", async () => {
    vi.stubGlobal("fetch", mockApi());
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/Best 3 hours/);
    await user.click(screen.getByRole("button", { name: "Show data table" }));
    const table = screen.getByRole("table");
    // 3 hours = 6 half-hour slots.
    expect(within(table).getAllByText("Yes")).toHaveLength(6);
  });

  it("uses the regional forecast for a valid postcode district", async () => {
    const fetchMock = mockApi();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/Best 3 hours/);
    await user.type(screen.getByLabelText("Postcode district (optional)"), "m1");
    await user.click(screen.getByRole("button", { name: "Use postcode" }));
    await screen.findAllByText(/North West England/);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/postcode/M1"))).toBe(true);
    expect(window.location.search).toContain("postcode=M1");
  });

  it("shows a validation message for an invalid postcode district", async () => {
    vi.stubGlobal("fetch", mockApi());
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/Best 3 hours/);
    await user.type(screen.getByLabelText("Postcode district (optional)"), "123");
    await user.click(screen.getByRole("button", { name: "Use postcode" }));
    expect(screen.getByText(/Enter a postcode district such as/)).toBeTruthy();
    expect(screen.getByLabelText("Postcode district (optional)").getAttribute("aria-invalid")).toBe("true");
  });

  it("explains when a postcode district is not covered and offers Great Britain", async () => {
    vi.stubGlobal(
      "fetch",
      mockApi((url) => {
        if (url.includes("/postcode/BT1")) return json("null");
        if (isForecastUrl(url)) return json(nationalForecast);
        return json(nationalCurrent);
      }),
    );
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/Best 3 hours/);
    await user.type(screen.getByLabelText("Postcode district (optional)"), "BT1");
    await user.click(screen.getByRole("button", { name: "Use postcode" }));
    const alert = (await screen.findAllByText(/Great Britain only/)).map((el) => el.closest(".notice-error")).find(Boolean)!;
    expect(alert.textContent).toMatch(/Great Britain only/);
    await user.click(screen.getByRole("button", { name: "Show Great Britain instead" }));
    await screen.findByText(/Best 3 hours/);
  });

  it("shows an empty state when the forecast has no periods", async () => {
    vi.stubGlobal(
      "fetch",
      mockApi((url) => (isForecastUrl(url) ? json({ data: [] }) : json(nationalCurrent))),
    );
    render(<App />);
    await screen.findByText(/returned no forecast/);
  });

  it("announces results in a polite live region", async () => {
    vi.stubGlobal("fetch", mockApi());
    const { container } = render(<App />);
    await screen.findByText(/Best 3 hours/);
    const live = container.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toMatch(/Cleanest 3 hours window/);
  });

  it("has a skip link to the results", async () => {
    vi.stubGlobal("fetch", mockApi());
    render(<App />);
    const skip = screen.getByRole("link", { name: "Skip to results" });
    expect(skip.getAttribute("href")).toBe("#results");
  });
});

function isForecastUrl(url: string): boolean {
  return url.includes("fw48h");
}
