// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n, { ensureI18n } from "../../../../i18n";
import ChartToolbar from "../ChartToolbar";

ensureI18n("fr");

describe("ChartToolbar", () => {
  it("graphique entier : zoom + seul actif, pas de « Tout afficher »", async () => {
    const onZoomIn = vi.fn();
    render(
      <ChartToolbar
        isZoomed={false}
        onZoomIn={onZoomIn}
        onZoomOut={vi.fn()}
        onReset={vi.fn()}
      />
    );
    expect(
      screen.getByRole("toolbar", { name: i18n.t("chart.toolbar.label") })
    ).toBeVisible();
    expect(screen.queryByTestId("chart-zoom-reset")).not.toBeInTheDocument();
    expect(screen.getByTestId("chart-zoom-out")).toBeDisabled();

    await userEvent.click(
      screen.getByRole("button", { name: i18n.t("chart.toolbar.zoomIn") })
    );
    expect(onZoomIn).toHaveBeenCalledTimes(1);
  });

  it("graphique zoomé : dézoomer et « Tout afficher »", async () => {
    const onZoomOut = vi.fn();
    const onReset = vi.fn();
    render(
      <ChartToolbar
        isZoomed
        onZoomIn={vi.fn()}
        onZoomOut={onZoomOut}
        onReset={onReset}
        exportMenu={<button type="button">export</button>}
      />
    );
    await userEvent.click(screen.getByTestId("chart-zoom-out"));
    expect(onZoomOut).toHaveBeenCalledTimes(1);

    await userEvent.click(
      screen.getByRole("button", { name: i18n.t("chart.toolbar.reset") })
    );
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "export" })).toBeVisible();
  });

  it("« Tout afficher » au clavier : le focus reste dans la barre", async () => {
    const Harness = () => {
      const [zoomed, setZoomed] = React.useState(true);
      return (
        <>
          <button type="button">ailleurs</button>
          <ChartToolbar
            isZoomed={zoomed}
            onZoomIn={() => setZoomed(true)}
            onZoomOut={vi.fn()}
            onReset={() => setZoomed(false)}
          />
        </>
      );
    };
    render(<Harness />);
    const reset = screen.getByTestId("chart-zoom-reset");
    reset.focus();
    await userEvent.keyboard("{Enter}");

    expect(screen.queryByTestId("chart-zoom-reset")).not.toBeInTheDocument();
    expect(screen.getByTestId("chart-zoom-in")).toHaveFocus();
  });

  it("ne vole pas le focus parti ailleurs au dézoom", async () => {
    const { rerender } = render(
      <>
        <button type="button">ailleurs</button>
        <ChartToolbar
          isZoomed
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
          onReset={vi.fn()}
        />
      </>
    );
    screen.getByTestId("chart-zoom-in").focus();
    const elsewhere = screen.getByRole("button", { name: "ailleurs" });
    elsewhere.focus();
    expect(elsewhere).toHaveFocus();

    rerender(
      <>
        <button type="button">ailleurs</button>
        <ChartToolbar
          isZoomed={false}
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
          onReset={vi.fn()}
        />
      </>
    );
    expect(elsewhere).toHaveFocus();
  });
});
