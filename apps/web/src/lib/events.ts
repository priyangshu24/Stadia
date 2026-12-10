/** Shape of the API's event DTO (apps/api/src/modules/events/service.ts). */
export interface TeamDto { code: string; name: string; shortName: string; primaryColor: string; isDemo: boolean; logoUrl?: string | null }
export interface EventDto {
  id: string; code: string; title: string; sport: "CRICKET" | "FOOTBALL" | "OTHER"; status: string; isDemo: boolean; description: string | null;
  startsAt: string; timezone: string; salesOpenAt: string; salesCloseAt: string;
  gatesOpenAt: string; lastEntryAt: string; gatesCloseAt: string; onSale: boolean;
  lockMinutes: number; maxSeatsPerBooking: number;
  cancellationPolicy: { refundableUntilHours?: number; refundPercent?: number; note?: string };
  homeTeam: TeamDto; awayTeam: TeamDto;
  stadium: { id: string; code: string; name: string; city: string; country: string; timezone: string; isDemo: boolean };
  priceFromPaise: number | null; priceToPaise: number | null;
  categories: { category: string; label: string; pricePaise: number; currency: string }[];
  entryWindows: { category: string; opensAt: string; closesAt: string }[];
}
export interface EventList { items: EventDto[]; total: number; page: number; pageSize: number }
export const SPORT_LABEL = { CRICKET: "Cricket", FOOTBALL: "Football", OTHER: "Other" } as const;
