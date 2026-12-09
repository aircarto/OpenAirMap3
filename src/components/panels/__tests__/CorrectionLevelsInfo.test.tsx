import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ensureI18n } from "../../../i18n";
import CorrectionLevelsInfo from "../CorrectionLevelsInfo";

const i18n = ensureI18n("fr");
const k = "panels.microSidePanel.correctionLevelsInfo";
const originalFr = {
  level1Body: i18n.t(`${k}.level1Body`, { lng: "fr" }),
  level2Body: i18n.t(`${k}.level2Body`, { lng: "fr" }),
};

const setBodies = (level1Body: string, level2Body: string) => {
  i18n.addResourceBundle(
    "fr",
    "translation",
    { panels: { microSidePanel: { correctionLevelsInfo: { level1Body, level2Body } } } },
    true,
    true
  );
};

describe("CorrectionLevelsInfo", () => {
  afterEach(() => setBodies(originalFr.level1Body, originalFr.level2Body));

  it("ne rend rien tant que les textes explicatifs sont vides", async () => {
    await i18n.changeLanguage("fr");
    setBodies("", "");
    const { container } = render(<CorrectionLevelsInfo />);
    expect(container).toBeEmptyDOMElement();
  });

  it("ne publie pas un seul des deux textes", async () => {
    await i18n.changeLanguage("fr");
    setBodies("Texte du niveau 1.", "");
    const { container } = render(<CorrectionLevelsInfo />);
    expect(container).toBeEmptyDOMElement();
  });

  it("affiche le bouton quand les deux textes sont renseignés", async () => {
    await i18n.changeLanguage("fr");
    setBodies("Texte du niveau 1.", "Texte du niveau 2.");
    render(<CorrectionLevelsInfo />);
    expect(
      screen.getByRole("button", { name: i18n.t(`${k}.buttonAria`) })
    ).toBeInTheDocument();
  });
});
