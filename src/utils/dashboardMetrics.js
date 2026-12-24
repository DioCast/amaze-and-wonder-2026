/**
 * Pure client-side metric helpers for the Management Console Dashboard.
 * All functions accept raw Firestore arrays (events, leads, clients) and
 * return chart-ready datasets with zero extra backend reads.
 */

const ATTRIBUTION_COLORS = {
  "Social Media": "#EAB308", // Gold
  "Word of Mouth / Referral": "#38BDF8", // Sky
  "Live Performance": "#A855F7", // Purple
  "Online Search / Directory": "#10B981", // Emerald
  "Returning Client": "#F97316", // Orange
  Other: "#94A3B8", // Slate
  Unspecified: "#52525B", // Muted Zinc
};

/**
 * Safely converts a Firestore Timestamp, Date, number, or ISO string to a Date.
 */
function toValidDate(value) {
  if (!value) return null;
  if (typeof value?.toDate === "function") {
    const d = value.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Builds the Lead Attribution donut dataset.
 * Combines Clients (First-Touch Attribution) and unconverted Leads so
 * early-stage inquiries and booked clients are both represented without double-counting.
 */
export function computeLeadAttribution(leads = [], clients = []) {
  const counts = new Map();

  const addSource = (rawSource) => {
    const label = (rawSource || "").trim() || "Unspecified";
    counts.set(label, (counts.get(label) || 0) + 1);
  };

  // Count all clients (first-touch attribution)
  clients.forEach((client) => addSource(client.leadSource));

  // Add unconverted leads (those not yet linked to a client)
  leads.forEach((lead) => {
    if (!lead.clientId && lead.status !== "Converted") {
      addSource(lead.leadSource);
    }
  });

  const total = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);

  return Array.from(counts.entries())
    .map(([name, value]) => ({
      name,
      value,
      percent: total > 0 ? Math.round((value / total) * 100) : 0,
      color: ATTRIBUTION_COLORS[name] || ATTRIBUTION_COLORS.Other,
    }))
    .sort((a, b) => b.value - a.value);
}

/**
 * Builds the 6-Month Activity & Conversion Trend grouped bar dataset:
 * Inquiries Received (leads + direct booking requests) vs. Confirmed Bookings.
 */
export function computeMonthlyActivityTrend(
  leads = [],
  events = [],
  monthsCount = 6,
) {
  const now = new Date();
  const buckets = [];
  const bucketByKey = new Map();

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short" });
    const bucket = {
      key,
      month: label,
      inquiries: 0,
      confirmed: 0,
    };
    buckets.push(bucket);
    bucketByKey.set(key, bucket);
  }

  const getMonthKey = (dateObj) => {
    if (!dateObj) return null;
    return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}`;
  };

  // Count eligible leads as inquiries (excludes spam/duplicate/test/invalid)
  leads.filter(isEligibleLead).forEach((lead) => {
    const key = getMonthKey(toValidDate(lead.dateReceived || lead.createdAt));
    if (key && bucketByKey.has(key)) {
      bucketByKey.get(key).inquiries += 1;
    }
  });

  // Count direct bookings (not converted from a lead) as inquiries,
  // and all Confirmed bookings under confirmed
  events.forEach((evt) => {
    const createdKey = getMonthKey(toValidDate(evt.createdAt || evt.eventDate));
    if (createdKey && bucketByKey.has(createdKey)) {
      if (!evt.leadId) {
        bucketByKey.get(createdKey).inquiries += 1;
      }
      if (CONFIRMED_HISTORICAL_STATUSES.has(evt.eventStatus)) {
        bucketByKey.get(createdKey).confirmed += 1;
      }
    }
  });

  return buckets;
}

const NEEDS_ATTENTION_EVENT_STATUSES = new Set(["New Inquiry", "New Request"]);
const ACTIVE_EVENT_PIPELINE_STATUSES = new Set([
  "Contacted",
  "Quote Sent",
  "Negotiating",
  "Accepted",
]);
const ACTIVE_LEAD_PIPELINE_STATUSES = new Set(["Contacted", "Discussion"]);
const CONFIRMED_HISTORICAL_STATUSES = new Set(["Confirmed", "Completed"]);
const INVALID_INQUIRY_PATTERN = /\b(spam|duplicate|invalid|test|junk)\b/i;

/**
 * Excludes spam, duplicate, or invalid inquiries from conversion denominators
 * while keeping legitimate closed/lost opportunities intact.
 */
function isEligibleLead(lead) {
  if (!lead) return false;
  const reasonText = [
    lead.ClosedCategory,
    lead.ClosedReason,
    lead.ClosedDetails,
  ]
    .filter(Boolean)
    .join(" ");
  return !INVALID_INQUIRY_PATTERN.test(reasonText);
}

/**
 * Returns today's calendar date in Pacific Time as "YYYY-MM-DD"
 * to match eventService.js show-day boundaries.
 */
function getPacificTodayISO() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

/**
 * Computes the 4 Tier-1 KPI cards for the Greenroom Overview.
 */
export function computeKpiMetrics(events = [], leads = []) {
  const todayISO = getPacificTodayISO();

  // 1. Needs Attention: unique open inquiries & booking requests awaiting human response
  const newLeadsCount = leads.filter(
    (lead) => (lead.status || "New Inquiry") === "New Inquiry",
  ).length;

  const newEventsCount = events.filter((evt) =>
    NEEDS_ATTENTION_EVENT_STATUSES.has(evt.eventStatus || "New Inquiry"),
  ).length;

  const needsAttentionTotal = newLeadsCount + newEventsCount;

  // 2. Active Pipeline: qualified leads in Discussion + active bookings (no double-counting)
  const activeDiscussionLeads = leads.filter(
    (lead) =>
      !lead.convertedBookingId &&
      ACTIVE_LEAD_PIPELINE_STATUSES.has(lead.status),
  ).length;

  const activeBookingOpportunities = events.filter((evt) =>
    ACTIVE_EVENT_PIPELINE_STATUSES.has(evt.eventStatus),
  ).length;

  const activePipelineTotal =
    activeDiscussionLeads + activeBookingOpportunities;

  // 3. Confirmed Upcoming Events: Confirmed + eventDate >= today (Pacific)
  const confirmedUpcoming = events.filter(
    (evt) =>
      evt.eventStatus === "Confirmed" &&
      typeof evt.eventDate === "string" &&
      evt.eventDate >= todayISO,
  );
  const publishedUpcomingCount = confirmedUpcoming.filter(
    (evt) => evt.isPublished === true,
  ).length;
  const privateUpcomingCount =
    confirmedUpcoming.length - publishedUpcomingCount;

  // 4. Booking Conversion Rate (Inquiry-to-Confirmed Engagement)
  // Unique eligible inquiries = eligible leads + direct bookings (not converted from a lead)
  const eligibleLeads = leads.filter(isEligibleLead);
  const directBookings = events.filter((evt) => !evt.leadId);
  const uniqueEligibleInquiries = eligibleLeads.length + directBookings.length;

  // Preserve historical confirmations even after events move to Completed
  const confirmedEngagements = events.filter((evt) =>
    CONFIRMED_HISTORICAL_STATUSES.has(evt.eventStatus),
  ).length;

  const conversionRate =
    uniqueEligibleInquiries > 0
      ? Math.round((confirmedEngagements / uniqueEligibleInquiries) * 100)
      : 0;

  return {
    needsAttention: {
      total: needsAttentionTotal,
      newLeadsCount,
      newEventsCount,
      sublabel: `${newLeadsCount} ${newLeadsCount === 1 ? "lead" : "leads"} · ${newEventsCount} ${newEventsCount === 1 ? "booking" : "bookings"}`,
    },
    activePipeline: {
      total: activePipelineTotal,
      activeDiscussionLeads,
      activeBookingOpportunities,
      sublabel: `${activeDiscussionLeads} in discussion · ${activeBookingOpportunities} active bookings`,
    },
    confirmedUpcoming: {
      total: confirmedUpcoming.length,
      publishedCount: publishedUpcomingCount,
      privateCount: privateUpcomingCount,
      sublabel: `${publishedUpcomingCount} public · ${privateUpcomingCount} private`,
    },
    conversionRate: {
      percent: conversionRate,
      confirmedEngagements,
      uniqueEligibleInquiries,
      sublabel: `${confirmedEngagements} of ${uniqueEligibleInquiries} inquiries confirmed`,
    },
  };
}

function getImminentLabel(eventDateISO, todayISO, imminentCutoffISO) {
  if (
    typeof eventDateISO !== "string" ||
    eventDateISO < todayISO ||
    eventDateISO > imminentCutoffISO
  ) {
    return null;
  }

  const [y1, m1, d1] = todayISO.split("-").map(Number);
  const [y2, m2, d2] = eventDateISO.split("-").map(Number);
  const utcToday = Date.UTC(y1, m1 - 1, d1);
  const utcEvent = Date.UTC(y2, m2 - 1, d2);
  const daysUntil = Math.round((utcEvent - utcToday) / (1000 * 60 * 60 * 24));

  if (daysUntil === 0) return "Event Today";
  if (daysUntil === 1) return "Event Tomorrow";
  return `Event in ${daysUntil}d`;
}

/**
 * Builds the prioritized "Action Required" queue for Tier 2.
 * Combines unreviewed Leads ("New Inquiry") and unreviewed Bookings
 * ("New Inquiry" / "New Request"), sorted oldest-first so nothing slips
 * through the cracks, while flagging imminent event dates (within 14 days).
 */
export function computeActionQueue(events = [], leads = [], limit = 5) {
  const now = new Date();
  const todayISO = getPacificTodayISO();
  const imminentCutoff = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const imminentCutoffISO = imminentCutoff.toISOString().slice(0, 10);

  const getDaysElapsed = (dateObj) => {
    if (!dateObj) return 0;
    const diffMs = Math.max(0, now.getTime() - dateObj.getTime());
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
  };

  const formatWaitLabel = (dateObj) => {
    if (!dateObj) return "Recently";
    const diffMs = Math.max(0, now.getTime() - dateObj.getTime());
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    if (hours < 1) return "Just now";
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const leadItems = leads
    .filter((lead) => (lead.status || "New Inquiry") === "New Inquiry")
    .map((lead) => {
      const receivedAt = toValidDate(lead.dateReceived || lead.createdAt);
      const name =
        [lead.firstName, lead.lastName].filter(Boolean).join(" ").trim() ||
        lead.name ||
        lead.email ||
        "Unnamed Lead";

      const imminentLabel = getImminentLabel(
        lead.eventDate,
        todayISO,
        imminentCutoffISO,
      );

      return {
        id: lead.id,
        recordType: "lead",
        targetSection: "leads",
        name,
        subtitle: lead.eventType || lead.inquiryType || "General Inquiry",
        status: lead.status || "New Inquiry",
        eventDate: lead.eventDate || null,
        receivedAtMs: receivedAt
          ? receivedAt.getTime()
          : Number.MAX_SAFE_INTEGER,
        waitLabel: formatWaitLabel(receivedAt),
        daysWaiting: getDaysElapsed(receivedAt),
        isImminent: Boolean(imminentLabel),
        imminentLabel,
      };
    });

  const eventItems = events
    .filter((evt) =>
      NEEDS_ATTENTION_EVENT_STATUSES.has(evt.eventStatus || "New Inquiry"),
    )
    .map((evt) => {
      const receivedAt = toValidDate(evt.createdAt || evt.dateReceived);
      const name =
        evt.clientName ||
        [evt.firstName, evt.lastName].filter(Boolean).join(" ").trim() ||
        evt.email ||
        "Unnamed Client";

      const imminentLabel = getImminentLabel(
        evt.eventDate,
        todayISO,
        imminentCutoffISO,
      );

      return {
        id: evt.id,
        recordType: "event",
        targetSection: "events",
        name,
        subtitle: evt.eventTitle || evt.eventType || "Booking Request",
        status: evt.eventStatus || "New Request",
        eventDate: evt.eventDate || null,
        receivedAtMs: receivedAt
          ? receivedAt.getTime()
          : Number.MAX_SAFE_INTEGER,
        waitLabel: formatWaitLabel(receivedAt),
        daysWaiting: getDaysElapsed(receivedAt),
        isImminent: Boolean(imminentLabel),
        imminentLabel,
      };
    });

  const combined = [...leadItems, ...eventItems].sort((a, b) => {
    // Imminent show dates float to the top; otherwise oldest inquiry first
    if (a.isImminent !== b.isImminent) return a.isImminent ? -1 : 1;
    return a.receivedAtMs - b.receivedAtMs;
  });

  return {
    totalCount: combined.length,
    items: combined.slice(0, limit),
  };
}

/**
 * Builds the chronological Upcoming Events list for Tier 2.
 * Includes Confirmed events from today (Pacific Time) onward, soonest first.
 */
export function computeUpcomingShows(events = []) {
  const todayISO = getPacificTodayISO();

  return events
    .filter(
      (evt) =>
        evt.eventStatus === "Confirmed" &&
        typeof evt.eventDate === "string" &&
        evt.eventDate >= todayISO,
    )
    .sort((a, b) => {
      if (a.eventDate !== b.eventDate) {
        return a.eventDate.localeCompare(b.eventDate);
      }
      return (a.eventTime || "").localeCompare(b.eventTime || "");
    })
    .map((evt) => ({
      id: evt.id,
      title: evt.eventTitle || evt.eventType || "Confirmed Show",
      clientName: evt.clientName || "Client",
      venue: evt.venueName || evt.venue || evt.location || "Venue TBD",
      eventDate: evt.eventDate,
      eventTime: evt.eventTime || "",
      isPublished: evt.isPublished === true,
      eventType: evt.eventType || "",
      status: evt.eventStatus,
    }));
}

/**
 * Builds the P1 Source-Level Conversion Performance table dataset:
 * Lead Source | Inquiries | Responded | Confirmed Gigs | Conversion %
 * Includes an expandable `breakdown` array (from leadSourceDetails) whenever
 * platform/channel details exist (e.g., Instagram, Facebook, Yelp).
 */
export function computeSourcePerformance(leads = [], events = []) {
  const eventById = new Map();
  const eventByLeadId = new Map();

  events.forEach((evt) => {
    if (evt.id) eventById.set(evt.id, evt);
    if (evt.leadId) eventByLeadId.set(evt.leadId, evt);
  });

  const statsBySource = new Map();

  const recordInquiry = (rawSource, rawDetail, hasResponse, isConfirmed) => {
    const source = (rawSource || "").trim() || "Unspecified";
    const detail = (rawDetail || "").trim() || "Unspecified";

    if (!statsBySource.has(source)) {
      statsBySource.set(source, {
        source,
        inquiries: 0,
        responded: 0,
        confirmed: 0,
        hasNamedDetail: false,
        detailsMap: new Map(),
      });
    }

    const bucket = statsBySource.get(source);
    bucket.inquiries += 1;
    if (hasResponse) bucket.responded += 1;
    if (isConfirmed) bucket.confirmed += 1;
    if (detail !== "Unspecified") bucket.hasNamedDetail = true;

    if (!bucket.detailsMap.has(detail)) {
      bucket.detailsMap.set(detail, {
        label: detail,
        inquiries: 0,
        responded: 0,
        confirmed: 0,
      });
    }

    const detailBucket = bucket.detailsMap.get(detail);
    detailBucket.inquiries += 1;
    if (hasResponse) detailBucket.responded += 1;
    if (isConfirmed) detailBucket.confirmed += 1;
  };

  // 1. Eligible leads (each counts as 1 originating inquiry)
  leads.filter(isEligibleLead).forEach((lead) => {
    const leadStatus = lead.status || "New Inquiry";
    const linkedEvent =
      (lead.convertedBookingId && eventById.get(lead.convertedBookingId)) ||
      eventByLeadId.get(lead.id);

    const hasResponse =
      leadStatus !== "New Inquiry" ||
      (linkedEvent &&
        !NEEDS_ATTENTION_EVENT_STATUSES.has(
          linkedEvent.eventStatus || "New Inquiry",
        ));

    const isConfirmed = Boolean(
      linkedEvent && CONFIRMED_HISTORICAL_STATUSES.has(linkedEvent.eventStatus),
    );

    recordInquiry(
      lead.leadSource,
      lead.leadSourceDetails || linkedEvent?.leadSourceDetails,
      hasResponse,
      isConfirmed,
    );
  });

  // 2. Direct booking requests (not converted from a lead)
  events
    .filter((evt) => !evt.leadId)
    .forEach((evt) => {
      const hasResponse = !NEEDS_ATTENTION_EVENT_STATUSES.has(
        evt.eventStatus || "New Inquiry",
      );
      const isConfirmed = CONFIRMED_HISTORICAL_STATUSES.has(evt.eventStatus);

      recordInquiry(
        evt.leadSource,
        evt.leadSourceDetails,
        hasResponse,
        isConfirmed,
      );
    });

  const rows = Array.from(statsBySource.values())
    .map((bucket) => {
      const breakdown = bucket.hasNamedDetail
        ? Array.from(bucket.detailsMap.values())
            .map((item) => ({
              ...item,
              conversionRate:
                item.inquiries > 0
                  ? Math.round((item.confirmed / item.inquiries) * 100)
                  : 0,
            }))
            .sort((a, b) => {
              if (b.confirmed !== a.confirmed) return b.confirmed - a.confirmed;
              return b.inquiries - a.inquiries;
            })
        : [];

      return {
        source: bucket.source,
        inquiries: bucket.inquiries,
        responded: bucket.responded,
        confirmed: bucket.confirmed,
        conversionRate:
          bucket.inquiries > 0
            ? Math.round((bucket.confirmed / bucket.inquiries) * 100)
            : 0,
        color: ATTRIBUTION_COLORS[bucket.source] || ATTRIBUTION_COLORS.Other,
        breakdown,
      };
    })
    .sort((a, b) => {
      if (b.confirmed !== a.confirmed) return b.confirmed - a.confirmed;
      return b.inquiries - a.inquiries;
    });

  const totals = rows.reduce(
    (acc, row) => ({
      inquiries: acc.inquiries + row.inquiries,
      responded: acc.responded + row.responded,
      confirmed: acc.confirmed + row.confirmed,
    }),
    { inquiries: 0, responded: 0, confirmed: 0 },
  );

  totals.conversionRate =
    totals.inquiries > 0
      ? Math.round((totals.confirmed / totals.inquiries) * 100)
      : 0;

  return { rows, totals };
}

/**
 * Builds the Tier-3 Pipeline Snapshot dataset.
 * Groups open leads and active/upcoming bookings into 4 sequential stages
 * that reconcile 1:1 with Tier-1 KPIs (Needs Attention, Active Pipeline,
 * and Confirmed Upcoming).
 */
export function computePipelineSnapshot(events = [], leads = []) {
  const todayISO = getPacificTodayISO();

  // Stage 1: New / Unreviewed (matches Needs Attention)
  const newLeads = leads.filter(
    (lead) => (lead.status || "New Inquiry") === "New Inquiry",
  ).length;
  const newEvents = events.filter((evt) =>
    NEEDS_ATTENTION_EVENT_STATUSES.has(evt.eventStatus || "New Inquiry"),
  ).length;
  const newTotal = newLeads + newEvents;

  // Stage 2: In Discussion (unconverted active leads + Contacted bookings)
  const discussionLeads = leads.filter(
    (lead) =>
      !lead.convertedBookingId &&
      ACTIVE_LEAD_PIPELINE_STATUSES.has(lead.status),
  ).length;
  const contactedEvents = events.filter(
    (evt) => evt.eventStatus === "Contacted",
  ).length;
  const discussionTotal = discussionLeads + contactedEvents;

  // Stage 3: Quote / Negotiating (late-stage active bookings)
  const quoteEvents = events.filter((evt) =>
    ["Quote Sent", "Negotiating", "Accepted"].includes(evt.eventStatus),
  ).length;

  // Stage 4: Confirmed Upcoming (matches Confirmed Upcoming KPI)
  const confirmedUpcoming = events.filter(
    (evt) =>
      evt.eventStatus === "Confirmed" &&
      typeof evt.eventDate === "string" &&
      evt.eventDate >= todayISO,
  ).length;

  const totalActiveFunnel =
    newTotal + discussionTotal + quoteEvents + confirmedUpcoming;

  const stages = [
    {
      key: "new",
      label: "New / Unreviewed",
      count: newTotal,
      sublabel: `${newLeads} ${newLeads === 1 ? "lead" : "leads"} · ${newEvents} ${newEvents === 1 ? "booking" : "bookings"}`,
      targetSection: newEvents > newLeads ? "events" : "leads",
      color: "#eab308",
    },
    {
      key: "discussion",
      label: "In Discussion",
      count: discussionTotal,
      sublabel: `${discussionLeads} ${discussionLeads === 1 ? "lead" : "leads"} · ${contactedEvents} ${contactedEvents === 1 ? "booking" : "bookings"}`,
      targetSection: discussionLeads >= contactedEvents ? "leads" : "events",
      color: "#38bdf8",
    },
    {
      key: "quote",
      label: "Quote / Negotiating",
      count: quoteEvents,
      sublabel: "Quotes sent & active terms",
      targetSection: "events",
      color: "#a855f7",
    },
    {
      key: "confirmed",
      label: "Confirmed Upcoming",
      count: confirmedUpcoming,
      sublabel: "Booked on calendar",
      targetSection: "events",
      color: "#10b981",
    },
  ].map((stage) => ({
    ...stage,
    percent:
      totalActiveFunnel > 0
        ? Math.round((stage.count / totalActiveFunnel) * 100)
        : 0,
  }));

  return {
    totalActiveFunnel,
    stages,
  };
}
