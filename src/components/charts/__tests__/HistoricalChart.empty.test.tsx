// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ensureI18n } from "../../../i18n";
import HistoricalChart from "../HistoricalChart";

ensureI18n("fr");

const renderEmpty = (
  emptyAction?: { label: string; onClick: () => void } | null
) =>
  render(
    <HistoricalChart
      data={{}}
      selectedPollutants={["pm25"]}
      source="atmoMicro"
      emptyAction={emptyAction}
    />
  );

afterEach(cleanup);

describe("HistoricalChart : aucune mesure", () => {
  it("affiche le message et l'action proposée, qui réagit au clic", () => {
    const onClick = vi.fn();
    renderEmpty({ label: "Élargir aux 30 derniers jours", onClick });

    expect(screen.getByText("Aucune mesure sur cette période")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Élargir aux 30 derniers jours" })
    );
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("sans action : le message seul, aucun bouton", () => {
    renderEmpty(null);

    expect(screen.getByText("Aucune mesure sur cette période")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
