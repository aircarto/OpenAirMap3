import React from "react";
import { useTranslation } from "react-i18next";
import { Link, useRouter } from "../../../../i18n/navigation";
import { useAuth } from "../../../../auth/AuthContext";
import LanguageSwitcher from "../../../controls/LanguageSwitcher";
import AuthRailControl from "../../../auth/AuthRailControl";
import { useMapControls } from "../../../../contexts/mapControlsContext";
import RailItem from "../RailItem";
import RailSection from "../RailSection";
import {
  RAIL_FLYOUT_CLASS,
  RAIL_FLYOUT_SIDE_OFFSET,
  railFlyoutSide,
} from "../railFlyout";
import { IconCampaigns, IconInfo, IconLanguage } from "../railIcons";
import type { RailOrientation } from "../useRailRoving";

export interface RailFooterProps {
  orientation: RailOrientation;
  onItemFocus: (event: React.FocusEvent<HTMLElement>) => void;
}

/**
 * Pied du rail : langue, informations, liens pages SEO.
 *
 * Le replay du tutoriel vit dans la modale d'informations : sur mobile, un
 * troisième item épinglé mangeait la place du mode historique dans la zone
 * défilante. Ce groupe n'est PAS gelé pendant la lecture historique.
 */
export const RailFooter: React.FC<RailFooterProps> = ({
  orientation,
  onItemFocus,
}) => {
  const { ui } = useMapControls();
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const router = useRouter();

  return (
    <RailSection
      label={t("rail.groupUtilities")}
      orientation={orientation}
      separated
    >
      <LanguageSwitcher
        menuSide={railFlyoutSide(orientation)}
        menuAlign="end"
        menuSideOffset={RAIL_FLYOUT_SIDE_OFFSET}
        menuClassName={RAIL_FLYOUT_CLASS}
        renderTrigger={({ displayText, code }) => (
          <RailItem
            itemId="language"
            data-testid="rail-language-trigger"
            aria-label={t("common.chooseLanguage")}
            aria-haspopup="menu"
            title={displayText}
            onFocus={onItemFocus}
            label={t("common.chooseLanguage")}
            icon={<IconLanguage />}
            caption={code}
          />
        )}
      />

      <AuthRailControl orientation={orientation} onItemFocus={onItemFocus} />

      {/* Extraction de campagnes microspot : réservée aux utilisateurs connectés */}
      {isAuthenticated && (
        <RailItem
          itemId="campaigns"
          data-testid="rail-campaigns-link"
          aria-label={t("rail.campaigns")}
          title={t("rail.campaigns")}
          onClick={() => router.push("/campagnes")}
          onFocus={onItemFocus}
          label={t("rail.campaigns")}
          icon={<IconCampaigns />}
          caption={t("rail.campaignsCaption")}
        />
      )}

      <RailItem
        itemId="info"
        data-testid="rail-info-button"
        // Libellé conservé mot pour mot : e2e/smoke.spec.ts cible ce nom
        aria-label={t("app.infoButton")}
        title={t("app.infoButton")}
        onClick={ui.onOpenInfoModal}
        onFocus={onItemFocus}
        label={t("app.infoButton")}
        icon={<IconInfo />}
        dot={ui.hasUnseenNews ? "new" : "none"}
      />

      <Link
        href="/a-propos"
        className="sr-only"
        data-testid="rail-about-link"
      >
        {t("pages.about.metaTitle")}
      </Link>
      <Link
        href="/mentions-legales"
        className="sr-only"
        data-testid="rail-legal-link"
      >
        {t("pages.legal.metaTitle")}
      </Link>
    </RailSection>
  );
};

export default RailFooter;
