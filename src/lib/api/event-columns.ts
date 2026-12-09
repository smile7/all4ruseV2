/**
 * Every events column except `description`. Card, map and calendar views never
 * render the description, but it is ~1.8 KB of HTML per row and ends up in the
 * client payload for all of them, so listing it out beats `*` here. Only the
 * detail page and the edit form need it. Keep in sync with the events table
 * when columns are added.
 */
export const EVENT_LIST_COLUMNS = [
  "id",
  "created_at",
  "updated_at",
  "published_at",
  "createdBy",
  "created_by_full_name",
  "title",
  "slug",
  "startDate",
  "endDate",
  "startTime",
  "endTime",
  "address",
  "town",
  "place",
  "lat",
  "lng",
  "coords_source",
  "price",
  "image",
  "images",
  "organizers",
  "ticketsLink",
  "fbLink",
  "youtubeUrl",
  "phoneNumber",
  "email",
  "seriesId",
  "host_id",
  "isEventActive",
  "isEventCancelled",
  "isEventPremium",
  "isSoldOut",
].join(", ");
