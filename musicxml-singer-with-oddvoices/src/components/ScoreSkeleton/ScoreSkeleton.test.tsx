import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material";

import { createAppTheme } from "../../theme";
import { PartsSkeleton, ScoreColumnSkeleton, TransportSkeleton } from ".";

const renderWith = (ui: React.ReactElement, reducedMotion = false) =>
  render(
    <ThemeProvider theme={createAppTheme("light", { reducedMotion })}>
      {ui}
    </ThemeProvider>,
  );

describe("ScoreSkeleton", () => {
  it("is a busy region named for what it is, with its shapes hidden from screen readers", () => {
    const { container } = renderWith(<PartsSkeleton layout="desktop" />);
    const region = screen.getByRole("region", { name: "Loading the score" });
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(container.querySelectorAll("[data-skeleton-part]")).toHaveLength(4);
    expect(region.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("lays a part's mixer out in two rows in phone portrait and one row otherwise, as the parts do", () => {
    const rows = (layout: "portrait" | "landscape") => {
      const { container, unmount } = renderWith(
        <PartsSkeleton layout={layout} />,
      );
      const card = container.querySelector("[data-skeleton-part]")!;
      const count = card.children.length - 1; // after the heading
      unmount();
      return count;
    };
    expect(rows("portrait")).toBe(2);
    expect(rows("landscape")).toBe(1);
  });

  it("pulses, and stays still under reduced motion", () => {
    const pulsing = renderWith(<TransportSkeleton layout="desktop" />);
    expect(
      pulsing.container.querySelector(".MuiSkeleton-pulse"),
    ).not.toBeNull();
    pulsing.unmount();
    const still = renderWith(<ScoreColumnSkeleton />, true);
    expect(still.container.querySelector(".MuiSkeleton-root")).not.toBeNull();
    expect(still.container.querySelector(".MuiSkeleton-pulse")).toBeNull();
  });
});
