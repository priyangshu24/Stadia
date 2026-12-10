import type { SeatCategory } from "@stadia/stadium-engine";

/** What the explorer needs to sell seats for a real (database) event. Built server-side from the API. */
export interface BookingContext {
  eventId: string; eventCode: string; title: string; isDemo: boolean; onSale: boolean;
  configKey: string; layoutHash: string;
  maxSeats: number; lockMinutes: number;
  categories: { category: SeatCategory; label: string; pricePaise: number }[];
}

/** Category colours (shared by the price map, legend and hover card). */
export const CATEGORY_COLOR: Record<SeatCategory, string> = {
  GENERAL: "#2bf07f", UPPER: "#7dd3fc", LOWER: "#c9d3df", PREMIUM: "#ffc53d", VIP: "#3da9ff", HOSPITALITY: "#f472b6",
};
export const CATEGORY_ORDER: SeatCategory[] = ["GENERAL", "UPPER", "LOWER", "PREMIUM", "VIP", "HOSPITALITY"];
