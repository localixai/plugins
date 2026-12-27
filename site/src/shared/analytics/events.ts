// Every event a site sends beyond Google's own (page views, scrolls, outbound clicks, downloads),
// with what each may carry. A value is a member of a closed set or a boolean, never free text:
// nothing a visitor typed, no search query, no address but the page's own.

export type AnalyticsEvents = {
  /** A docs code block copied. */
  code_copied: Record<string, never>;
  /** A docs page copied as markdown, from its "Copy page". */
  page_copied: Record<string, never>;
  /** The docs' search closed after a query; `found` is whether its last query had results. */
  docs_searched: { found: boolean };
};

export type AnalyticsEvent = keyof AnalyticsEvents;

/** The event's parameters as GA4 takes them: strings. */
export function wireParams(params: Record<string, boolean>): Record<string, string> {
  return Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)]));
}
