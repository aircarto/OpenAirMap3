// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n, { ensureI18n } from "../../../i18n";
import ExpertMenu from "../ExpertMenu";

ensureI18n("fr");

const open = () => userEvent.click(screen.getByTestId("expert-menu-trigger"));

describe("ExpertMenu", () => {
  it("Correction : un seul choix parmi les modes proposés", async () => {
    const onCorrectionModeChange = vi.fn();
    render(
      <ExpertMenu
        correctionMode="corrected"
        onCorrectionModeChange={onCorrectionModeChange}
        correctionModes={["corrected", "raw", "levels"]}
      />
    );
    await open();

    expect(screen.getByText(i18n.t("controls.correction.label"))).toBeVisible();
    const radios = screen.getAllByRole("menuitemradio");
    expect(radios).toHaveLength(3);
    expect(radios[0]).toHaveAttribute("aria-checked", "true");

    await userEvent.click(screen.getByTestId("expert-menu-correction-levels"));
    expect(onCorrectionModeChange).toHaveBeenCalledWith("levels");
  });

  it("signale sur le bouton un mode de correction autre que le défaut", () => {
    render(
      <ExpertMenu
        correctionMode="raw"
        onCorrectionModeChange={vi.fn()}
        correctionModes={["corrected", "raw"]}
      />
    );
    expect(screen.getByTestId("expert-menu-trigger")).toHaveTextContent("1");
  });

  it("modélisation hors horaire : proposée, avec le passage en horaire annoncé", async () => {
    const onModelingChange = vi.fn();
    render(
      <ExpertMenu
        onModelingChange={onModelingChange}
        modelingSwitchesToHourly
      />
    );
    await open();

    const modeling = screen.getByTestId("expert-menu-modeling");
    expect(modeling).not.toHaveAttribute("data-disabled");
    expect(modeling).toHaveTextContent(
      i18n.t("controls.modelingSwitchesToHourly")
    );
    await userEvent.click(modeling);
    expect(onModelingChange).toHaveBeenCalledWith(true);
  });

  it("mode historique : la modélisation est bloquée, la correction reste libre", async () => {
    render(
      <ExpertMenu
        onModelingChange={vi.fn()}
        correctionMode="corrected"
        onCorrectionModeChange={vi.fn()}
        correctionModes={["corrected", "raw"]}
        historicalLocked
      />
    );
    await open();
    expect(screen.getByTestId("expert-menu-modeling")).toHaveAttribute(
      "data-disabled"
    );
    expect(
      screen.getByTestId("expert-menu-correction-raw")
    ).not.toHaveAttribute("data-disabled");
  });

  it("ne s'affiche pas sans option à proposer", () => {
    const { container } = render(
      <ExpertMenu
        correctionMode="corrected"
        onCorrectionModeChange={vi.fn()}
        correctionModes={["corrected"]}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
