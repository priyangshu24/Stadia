import { CalendarPlus, Download } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";
import { googleCalendarUrl, icsHref, type CalendarEntry } from "@/lib/calendar";

export function AddToCalendar({ entry, size = "md", className }: { entry: CalendarEntry; size?: "md" | "sm" | "lg"; className?: string }) {
  return (
    <div className={`flex flex-wrap gap-2 ${className ?? ""}`}>
      <a href={googleCalendarUrl(entry)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "secondary", size })}><CalendarPlus />Add to Google Calendar</a>
      <a href={icsHref(entry)} download={`${entry.uid}.ics`} className={buttonVariants({ variant: "ghost", size })}><Download />Apple / Outlook</a>
    </div>
  );
}
