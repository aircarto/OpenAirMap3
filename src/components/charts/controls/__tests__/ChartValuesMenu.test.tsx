// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ensureI18n } from "../../../../i18n";
import ChartValuesMenu from "../ChartValuesMenu";

ensureI18n("fr");

const OPTIONS = [
  { key: "quartHeure", label: "Moyenne 15 min", shortLabel: "15 min" },
  { key: "heure", label: "Horaires", shortLabel: "Heure" },
  {
    key: "jour",
    label: "Journalières",
    shortLabel: "Jour",
    disabled: true,
    title: "Pas disponible pour ce polluant",
  },
];

describe("ChartValuesMenu", () => {
  it("affiche le choix en cours et liste les choix en radio", async () => {
    const onTimeStepChange = vi.fn();
    render(
      <ChartValuesMenu
        timeStep="heure"
        options={OPTIONS}
        onTimeStepChange={onTimeStepChange}
      />
    );
    const trigger = screen.getByTestId("chart-values-trigger");
    expect(trigger).toHaveAttribute("data-time-step", "heure");
    expect(trigger).toHaveTextContent("Horaires");

    await userEvent.click(trigger);
    const items = screen.getAllByRole("menuitemradio");
    expect(items).toHaveLength(3);
    expect(items[1]).toHaveAttribute("aria-checked", "true");

    await userEvent.click(items[0]);
    expect(onTimeStepChange).toHaveBeenCalledWith("quartHeure");
  });

  it("un choix indisponible est grisé et dit pourquoi, sans survol", async () => {
    const onTimeStepChange = vi.fn();
    render(
      <ChartValuesMenu
        timeStep="heure"
        options={OPTIONS}
        onTimeStepChange={onTimeStepChange}
      />
    );
    await userEvent.click(screen.getByTestId("chart-values-trigger"));

    const daily = screen.getAllByRole("menuitemradio")[2];
    expect(daily).toHaveAttribute("aria-disabled", "true");
    expect(daily).toHaveTextContent("Pas disponible pour ce polluant");
  });

  it("un choix indisponible reste atteignable aux flèches et ne s'applique pas", async () => {
    const onTimeStepChange = vi.fn();
    render(
      <ChartValuesMenu
        timeStep="heure"
        options={OPTIONS}
        onTimeStepChange={onTimeStepChange}
      />
    );
    screen.getByTestId("chart-values-trigger").focus();
    await userEvent.keyboard("{Enter}");
    const daily = screen.getAllByRole("menuitemradio")[2];
    // Premier choix → Horaires → Journalières : le choix indisponible n'est
    // pas sauté.
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(daily).toHaveFocus();
    expect(daily).not.toHaveAttribute("data-disabled");

    await userEvent.keyboard("{Enter}");
    expect(onTimeStepChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("chart-values-menu")).toBeInTheDocument();
  });
});
