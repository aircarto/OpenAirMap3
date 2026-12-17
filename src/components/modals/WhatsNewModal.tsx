import React, { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  WhatsNewCategory,
  WhatsNewGroup,
} from '../../config/whatsNew/types';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

const CATEGORY_STYLES: Record<WhatsNewCategory, string> = {
  feature: 'bg-[#4271B3]/10 text-[#325A96] border-[#4271B3]/30',
  improvement: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  fix: 'bg-amber-50 text-amber-800 border-amber-200',
};

export interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
  groups: WhatsNewGroup[];
  /** Nouveautés pas encore vues au moment de l'ouverture : mises en avant. */
  unseenIds: ReadonlySet<string>;
}

const formatDate = (isoDate: string, locale: string): string => {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'long',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return isoDate;
  }
};

/**
 * Modale « Quoi de neuf » : nouveautés regroupées par version.
 *
 * Même gabarit et même gestion du focus que InformationModal (piège Tab,
 * Échap, retour du focus à l'élément d'origine).
 */
const WhatsNewModal: React.FC<WhatsNewModalProps> = ({
  isOpen,
  onClose,
  groups,
  unseenIds,
}) => {
  const { t, i18n } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);

  const getFocusables = useCallback(() => {
    if (!dialogRef.current) return [];
    return Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
    ).filter((el) => !el.hasAttribute('disabled'));
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    previousActiveRef.current = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = getFocusables();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previousActiveRef.current?.focus) {
        previousActiveRef.current.focus({ preventScroll: true });
      }
    };
  }, [isOpen, onClose, getFocusables]);

  if (!isOpen) {
    return null;
  }

  const locale = i18n.language || 'fr';

  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center overflow-y-auto bg-slate-900/40 backdrop-blur-sm px-3 py-4 sm:py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-title"
      aria-describedby="whats-new-intro"
      data-testid="whats-new-modal"
      ref={dialogRef}
    >
      <div
        className="relative w-full max-w-2xl max-h-[85vh] md:max-h-[80vh]"
        dir={i18n.dir(locale)}
      >
        <div className="relative flex h-full max-h-[85vh] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl md:max-h-[80vh]">
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="absolute end-4 top-4 rounded-full border border-gray-200 p-1.5 text-gray-600 shadow-sm transition hover:bg-gray-50 hover:text-gray-900"
            aria-label={t('whatsNew.close')}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>

          <header className="border-b border-slate-200 bg-gradient-to-br from-[#f4f8ff] via-white to-white ps-6 pe-14 pb-5 pt-8 sm:ps-10">
            <h2
              id="whats-new-title"
              className="text-2xl font-semibold text-slate-800"
            >
              {t('whatsNew.title')}
            </h2>
            <p id="whats-new-intro" className="mt-1 text-sm text-slate-600">
              {t('whatsNew.intro')}
            </p>
          </header>

          <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-10">
            {groups.length === 0 ? (
              <p className="text-sm text-slate-600">{t('whatsNew.empty')}</p>
            ) : (
              <div className="flex flex-col gap-8">
                {groups.map((group) => (
                  <section
                    key={group.version ?? 'upcoming'}
                    aria-labelledby={`whats-new-group-${group.version ?? 'upcoming'}`}
                  >
                    <h3
                      id={`whats-new-group-${group.version ?? 'upcoming'}`}
                      className="text-sm font-semibold uppercase tracking-wide text-slate-500"
                    >
                      {group.version === null
                        ? t('whatsNew.upcoming')
                        : t('whatsNew.version', { version: group.version })}
                    </h3>
                    {group.version === null && (
                      <p className="mt-1 text-xs text-amber-700">
                        {t('whatsNew.upcomingNote')}
                      </p>
                    )}

                    <ul className="mt-3 flex flex-col gap-3">
                      {group.entries.map((entry) => {
                        const isUnseen = unseenIds.has(entry.id);
                        return (
                          <li
                            key={entry.id}
                            data-testid={`whats-new-entry-${entry.id}`}
                            className={
                              isUnseen
                                ? 'rounded-xl border border-[#4271B3]/40 bg-[#f4f8ff] px-5 py-4 shadow-sm'
                                : 'rounded-xl border border-slate-200 bg-white px-5 py-4'
                            }
                          >
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${CATEGORY_STYLES[entry.category]}`}
                              >
                                {t(`whatsNew.categories.${entry.category}`)}
                              </span>
                              {isUnseen && (
                                <span className="inline-flex items-center rounded-full bg-[#4271B3] px-2 py-0.5 font-semibold text-white">
                                  {t('whatsNew.newBadge')}
                                </span>
                              )}
                              <time
                                dateTime={entry.date}
                                className="text-slate-500"
                              >
                                {formatDate(entry.date, locale)}
                              </time>
                            </div>
                            <h4 className="mt-2 text-base font-semibold text-slate-800">
                              {t(`whatsNew.entries.${entry.id}.title`)}
                            </h4>
                            <p className="mt-1 text-sm leading-relaxed text-slate-600">
                              {t(`whatsNew.entries.${entry.id}.body`)}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>

          <footer className="flex justify-end border-t border-slate-200 bg-white px-6 py-4 sm:px-10">
            <button
              type="button"
              onClick={onClose}
              data-testid="whats-new-got-it"
              className="inline-flex items-center rounded-md bg-[#4271B3] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#325a96]"
            >
              {t('whatsNew.gotIt')}
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
};

export default WhatsNewModal;
