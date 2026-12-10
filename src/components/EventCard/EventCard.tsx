"use client";

import { type MouseEvent, useState, ViewTransition } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import { useLocale, useMessages, useTranslations } from "next-intl";

import {
  CopyPlus,
  Loader2,
  MapPin,
  MapPinOff,
  Pencil,
  User,
} from "lucide-react";

import { CancelledStamp } from "~/components/CancelledStamp";
import { EventTag } from "~/components/EventTag";
import { PremiumBadge } from "~/components/PremiumBadge";
import { Badge } from "~/components/ui/badge";
import { localizedEventTagTitle } from "~/i18n/event-tag-label";
import { Link, useRouter } from "~/i18n/navigation";
import { HIDDEN_TAG_KEYS, normalizeEventTagKey } from "~/lib/event-tag-styles";
import {
  formatDateBadge,
  formatEventTitle,
  formatLiveElapsed,
  getEventImageUrl,
  getFirstHostName,
  isLiveNow,
  todayInSofia,
} from "~/lib/event-utils";
import { cn } from "~/lib/utils";
import type { Event } from "~/types";

import { EventLikeButton } from "./EventLikeButton";
import { EventSaveButton } from "./EventSaveButton";

// ─── Component ────────────────────────────────────────────────────────────────

function shouldShowNavigationPending(event: MouseEvent<HTMLAnchorElement>) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

type Props = {
  event: Event;
  /** When true, shows organizer actions (edit / duplicate) and approval status. */
  showManageActions?: boolean;
  initialSaved?: boolean;
  onUnsaveSuccess?: (eventId: number) => void;
  /** Published since the visitor's previous session. */
  isNew?: boolean;
};

export function EventCard({
  event,
  showManageActions = false,
  initialSaved = false,
  onUnsaveSuccess,
  isNew = false,
}: Props) {
  const messages = useMessages() as { EventTags?: Record<string, string> };
  const eventTagLabels = messages.EventTags;
  const t = useTranslations("SingleEvent");
  const tHome = useTranslations("HomePage");
  const locale = useLocale();
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  const dateBadge = formatDateBadge(event.startDate, locale, {
    today: tHome("today"),
    tomorrow: tHome("tomorrow"),
  });
  const live = isLiveNow(event);
  const liveElapsed = live ? formatLiveElapsed(event, locale) : null;
  const imageUrl = getEventImageUrl(event.image);
  const formattedTitle = formatEventTitle(event.title);
  const host = getFirstHostName(event.organizers);
  const detailHref =
    event.isEventActive &&
    typeof event.slug === "string" &&
    event.slug.trim() !== ""
      ? `/${event.slug.trim()}`
      : null;
  const manageFallbackHref =
    showManageActions && !detailHref
      ? `/create-event?editId=${event.id}`
      : null;
  const href = detailHref ?? manageFallbackHref;

  const todayIso = todayInSofia();
  const showGeocodeStatus = showManageActions && event.endDate >= todayIso;
  const hasMapCoords = event.lat != null && event.lng != null;

  function handleEdit(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    router.push(`/create-event?editId=${event.id}`);
  }

  function handleDuplicate(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    router.push(`/create-event?duplicateId=${event.id}`);
  }

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    if (!shouldShowNavigationPending(e)) return;
    flushSync(() => setIsPending(true));
  }

  const article = (
    <article
      className={cn(
        // content-visibility keeps off-screen cards cheap during fast flings;
        // without it, mobile WebKit can OOM decoding every dual-layer image.
        "bg-card text-card-foreground group-focus-visible:ring-ring relative flex h-full flex-col overflow-hidden rounded-2xl border shadow-sm transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-lg group-focus-visible:ring-2 [content-visibility:auto] [contain-intrinsic-size:auto_320px]",
        !showManageActions &&
          event.isEventPremium &&
          "ring-1 shadow-amber-500/20 ring-amber-400",
      )}
    >
      {/* ── Image ──────────────────────────────────────────────────────── */}
      <ViewTransition name={`event-image-${event.id}`}>
        <div className="bg-muted relative aspect-video overflow-hidden">
          {/* Single image + muted letterbox. A second full-size blur-2xl twin
              made fast mobile/PWA flings OOM (blank white / “error on
              all4ruse.com”). Keep letterboxing with bg-muted instead. */}
          <Image
            src={imageUrl}
            alt={formattedTitle}
            fill
            className="object-contain"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          />

          {/* Date + time badge — top left */}
          <div className="bg-background/50 absolute top-2.5 left-2.5 z-20 min-w-14 rounded-xl px-2.5 py-2 text-center shadow backdrop-blur-sm">
            {live ? (
              <>
                {/* Pulsing live indicator */}
                <div className="mb-1.5 flex items-center justify-center gap-1">
                  <span className="relative flex size-2 shrink-0">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex size-2 rounded-full bg-green-500" />
                  </span>
                  <span className="text-[10px] leading-none font-semibold text-green-600 dark:text-green-400">
                    {t("liveNow")}
                  </span>
                </div>
                <p className="text-[10px] leading-none font-bold tracking-wide">
                  {liveElapsed}
                </p>
              </>
            ) : (
              /* Today/tomorrow → single large label; other days → "11 ЮНИ" + weekday */
              <>
                <p
                  className={cn(
                    "leading-none font-bold tracking-wide",
                    dateBadge.secondary ? "text-sm" : "text-base",
                  )}
                >
                  {dateBadge.primary}
                </p>
                {dateBadge.secondary && (
                  <p className="text-muted-foreground mt-1 text-[11px] leading-none">
                    {dateBadge.secondary}
                  </p>
                )}
              </>
            )}
            <p className="mt-2 text-sm leading-none font-semibold tabular-nums">
              {(event.startTime ?? "").slice(0, 5)}
            </p>
          </div>

          {/* Top-right badges — approval state (manage mode) or status labels */}
          {!live && showManageActions && !event.isEventActive ? (
            <div className="bg-background/92 text-muted-foreground absolute top-2.5 right-2.5 z-20 rounded-full px-3 py-1.5 text-xs font-semibold shadow backdrop-blur-sm">
              {tHome("waitingForApproval")}
            </div>
          ) : (
            !showManageActions &&
            (event.isEventPremium || isNew) && (
              <div className="absolute top-2.5 right-2.5 z-20 flex flex-col items-end gap-1.5">
                {event.isEventPremium && <PremiumBadge label={t("premium")} />}
                {isNew && (
                  <Badge className="rounded-full px-3 py-1 font-semibold shadow-md">
                    {tHome("newEvent")}
                  </Badge>
                )}
              </div>
            )
          )}

          {/* Cancelled overlay */}
          {event.isEventCancelled && (
            <div className="absolute inset-0 z-20 flex items-center justify-center overflow-hidden bg-black/35">
              <CancelledStamp label={t("cancelled")} size="sm" />
            </div>
          )}

          {/* Sold out overlay — diagonal banner across the whole image, below other badges */}
          {event.isSoldOut && !event.isEventCancelled && (
            <div className="absolute inset-0 z-15 flex items-center justify-center bg-black/50">
              <span className="bg-background text-foreground w-[70%] rotate-[-25deg] py-2 text-center text-base font-bold tracking-widest uppercase shadow-lg">
                {t("soldOut")}
              </span>
            </div>
          )}

          {showManageActions && (
            <>
              <div
                className="pointer-events-none absolute inset-0 z-15 bg-black/55 backdrop-blur-[1px]"
                aria-hidden
              />
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 p-4">
                <button
                  type="button"
                  onClick={handleEdit}
                  aria-label={tHome("edit")}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 flex w-full max-w-52 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition-colors"
                >
                  <Pencil className="size-4 shrink-0" />
                  {tHome("edit")}
                </button>
                <button
                  type="button"
                  onClick={handleDuplicate}
                  aria-label={tHome("duplicate")}
                  className="bg-background/95 text-foreground hover:bg-background flex w-full max-w-52 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg ring-1 ring-black/10 backdrop-blur-sm transition-colors dark:ring-white/15"
                >
                  <CopyPlus className="size-4 shrink-0" />
                  {tHome("duplicate")}
                </button>
              </div>
            </>
          )}

          {!showManageActions && (
            <>
              <EventSaveButton
                eventId={event.id}
                initialSaved={initialSaved}
                onUnsaveSuccess={onUnsaveSuccess}
              />
              <EventLikeButton eventId={event.id} />
            </>
          )}
        </div>
      </ViewTransition>

      {/* ── Content ────────────────────────────────────────────────────── */}
      <div className="flex flex-1 flex-col gap-3 px-3 py-6">
        <h3 className="line-clamp-2 min-h-11 text-left leading-snug wrap-anywhere">
          {formattedTitle}
        </h3>

        {showGeocodeStatus && (
          <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
            {hasMapCoords ? (
              <MapPin className="size-3.5 shrink-0" aria-hidden />
            ) : (
              <MapPinOff className="size-3.5 shrink-0" aria-hidden />
            )}
            {hasMapCoords ? tHome("geocodeOnMap") : tHome("geocodeMissing")}
          </p>
        )}

        <div className="flex flex-col gap-4">
          {host && (
            <div className="text-muted-foreground flex items-center gap-1.5 truncate">
              <User className="size-3 shrink-0" />
              <span className="truncate text-xs">{host}</span>
            </div>
          )}

          {(event.tags?.length ?? 0) > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {event
                .tags!.filter(
                  (tag) =>
                    !HIDDEN_TAG_KEYS.has(normalizeEventTagKey(tag.title)),
                )
                .slice(0, 3)
                .map((tag) => (
                  <EventTag
                    key={tag.id}
                    title={tag.title}
                    label={localizedEventTagTitle(tag.title, eventTagLabels)}
                    size="sm"
                  />
                ))}
            </div>
          )}
        </div>
      </div>
      {isPending && (
        <div className="bg-background/45 pointer-events-none absolute inset-0 z-40 flex items-center justify-center backdrop-blur-[1px]">
          <span className="bg-background/80 flex items-center justify-center rounded-full border p-2 shadow-sm">
            <Loader2 className="text-primary size-5 animate-spin" />
          </span>
        </div>
      )}
    </article>
  );

  if (!href)
    return <div className="group h-full cursor-default">{article}</div>;

  return (
    <Link
      href={href}
      scroll
      className={cn(
        "group block h-full focus-visible:outline-none",
        isPending && "cursor-progress",
      )}
      aria-busy={isPending}
      onClick={handleClick}
    >
      {article}
    </Link>
  );
}
