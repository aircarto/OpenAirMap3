// @vitest-environment jsdom
import React from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n, { ensureI18n } from "../../../i18n";
import InformationModal from "../InformationModal";
import { DOMAIN_CONFIG } from "../../../config/domainConfig";

// Bouton « Revoir la visite » : hors sujet ici, il exige le contexte des visites.
vi.mock("../../tour/TourReplayButton", () => ({
  default: () => null,
}));

// Le Link next-intl demande le routeur Next, absent sous Vitest.
vi.mock("../../../i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={String(href)} {...rest}>
      {children}
    </a>
  ),
}));

beforeAll(() => {
  ensureI18n("fr");
});

describe("InformationModal", () => {
  it("garde le focus dans la modale quand le parent se re-rend", async () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();

    const renderModal = () => (
      <I18nextProvider i18n={i18n}>
        {/* Fonction fléchée recréée à chaque rendu, comme dans App */}
        <InformationModal
          isOpen
          onClose={() => undefined}
          domainConfig={DOMAIN_CONFIG.atmosud}
        />
      </I18nextProvider>
    );
    const { rerender } = render(renderModal());
    const dialog = screen.getByRole("dialog");
    const inside = dialog.querySelector<HTMLElement>("button");
    inside?.focus();
    expect(dialog.contains(document.activeElement)).toBe(true);

    await act(async () => {
      rerender(renderModal());
    });

    expect(dialog.contains(document.activeElement)).toBe(true);
    opener.remove();
  });

  it("rend le focus à l'élément d'origine à la fermeture", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const onClose = vi.fn();

    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <InformationModal isOpen onClose={onClose} domainConfig={DOMAIN_CONFIG.atmosud} />
      </I18nextProvider>
    );
    rerender(
      <I18nextProvider i18n={i18n}>
        <InformationModal isOpen={false} onClose={onClose} domainConfig={DOMAIN_CONFIG.atmosud} />
      </I18nextProvider>
    );

    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it.each([
    ["fr", "Pierre-Charles MARIA, Président", "Dominique ROBIN, Directeur général", "Denis PLANAT, Directeur général"],
    ["en", "Pierre-Charles MARIA, President", "Dominique ROBIN, Managing Director", "Denis PLANAT, Managing Director"],
  ])("affiche la fonction des responsables dans les mentions légales (%s)", async (lang, ...roles) => {
    await act(async () => {
      await i18n.changeLanguage(lang);
    });
    const { unmount } = render(
      <I18nextProvider i18n={i18n}>
        <InformationModal isOpen onClose={() => undefined} domainConfig={DOMAIN_CONFIG.atmosud} />
      </I18nextProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: i18n.t("infoModal.legal.link") }));
    const text = screen.getByRole("dialog").textContent ?? "";
    roles.forEach((role) => expect(text).toContain(role));
    unmount();
    await act(async () => {
      await i18n.changeLanguage("fr");
    });
  });
});
