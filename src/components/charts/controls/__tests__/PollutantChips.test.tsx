import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n, { ensureI18n } from "../../../../i18n";
import PollutantChips from "../PollutantChips";

ensureI18n("fr");

describe("PollutantChips", () => {
  it("multiple : une case par polluant mesuré, cochée selon la sélection", () => {
    render(
      <PollutantChips
        mode="multiple"
        label="Polluants affichés"
        pollutantCodes={["pm10", "pm25", "no2"]}
        selected={["pm25"]}
        onToggle={vi.fn()}
      />
    );
    expect(
      screen.getByRole("group", { name: "Polluants affichés" })
    ).toBeInTheDocument();
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes.map((b) => b.textContent)).toEqual(["PM₁₀", "PM₂.₅", "NO₂"]);
    expect(boxes.map((b) => b.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
      "false",
    ]);
  });

  it("multiple : ajoute ou retire un polluant", async () => {
    const onToggle = vi.fn();
    render(
      <PollutantChips
        mode="multiple"
        label="Polluants"
        pollutantCodes={["pm10", "pm25"]}
        selected={["pm25", "pm10"]}
        onToggle={onToggle}
      />
    );
    await userEvent.click(screen.getByRole("checkbox", { name: "PM₁₀" }));
    expect(onToggle).toHaveBeenCalledWith("pm10");
  });

  it("multiple : le dernier polluant reste, et la tentative est expliquée", async () => {
    const onToggle = vi.fn();
    render(
      <PollutantChips
        mode="multiple"
        label="Polluants"
        pollutantCodes={["pm10", "pm25"]}
        selected={["pm25"]}
        onToggle={onToggle}
      />
    );
    const last = screen.getByRole("checkbox", { name: "PM₂.₅" });
    // Pas grisé : il reste focalisable et sa réaction est visible.
    expect(last).toBeEnabled();
    await userEvent.click(last);
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByTestId("pollutant-chips-hint")).toHaveTextContent(
      i18n.t("chart.pollutants.atLeastOne")
    );

    await userEvent.click(screen.getByRole("checkbox", { name: "PM₁₀" }));
    expect(screen.queryByTestId("pollutant-chips-hint")).toBeNull();
  });

  it("single : groupe radio, un seul polluant choisi", async () => {
    const onSelect = vi.fn();
    render(
      <PollutantChips
        mode="single"
        label="Polluant comparé"
        pollutantCodes={["pm10", "pm25"]}
        selected="pm10"
        onSelect={onSelect}
      />
    );
    expect(
      screen.getByRole("radiogroup", { name: "Polluant comparé" })
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "PM₁₀" })).toHaveAttribute(
      "aria-checked",
      "true"
    );
    await userEvent.click(screen.getByRole("radio", { name: "PM₂.₅" }));
    expect(onSelect).toHaveBeenCalledWith("pm25");
  });

  it("désactivé : aucun choix possible", async () => {
    const onToggle = vi.fn();
    render(
      <PollutantChips
        mode="multiple"
        label="Polluants"
        pollutantCodes={["pm10", "pm25"]}
        selected={["pm25"]}
        onToggle={onToggle}
        disabled
      />
    );
    screen.getAllByRole("checkbox").forEach((b) => expect(b).toBeDisabled());
  });

  it("ne rend rien sans polluant mesuré", () => {
    const { container } = render(
      <PollutantChips
        mode="multiple"
        label="Polluants"
        pollutantCodes={[]}
        selected={[]}
        onToggle={vi.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
