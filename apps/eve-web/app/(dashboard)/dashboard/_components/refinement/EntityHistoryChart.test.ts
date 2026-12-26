// @vitest-environment happy-dom
import type { DashboardEntitySeries } from "@mobility/contracts";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EntityHistoryChart } from "./EntityHistoryChart";

vi.mock("@/i18n/provider", () => ({
  useUi: () => ({ numberLocale: "en-GB", t: (key: string) => key }),
}));

const at = (minute: number) => `2026-10-05T08:0${minute}:00.000Z`;
const data = {
  unit: "places",
  gapSeconds: 180,
  reduced: false,
  points: [41, 43, 47].map((value, minute) => ({
    observedAt: at(minute),
    ingestedAt: at(minute),
    revisionId: `r${minute}`,
    value,
  })),
} as unknown as DashboardEntitySeries;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // The environment has no layout, so the chart gets its size from here.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(240);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("shows the observation time and value of the selected point", async () => {
  await act(async () =>
    root.render(
      React.createElement(EntityHistoryChart, { data, label: "Free places" }),
    ),
  );
  const surface = host.querySelector<SVGElement>("svg.recharts-surface");
  await act(async () => surface?.focus());
  for (let i = 0; i < 2; i++)
    await act(async () => {
      surface?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      );
    });
  const tooltip = host.querySelector(".rf-tooltip")?.textContent;
  expect(tooltip).toContain("05 Oct, 10:02:00 CEST");
  expect(tooltip).toContain("47");
});
