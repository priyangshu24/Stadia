import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { formatINR } from "@stadia/shared";
import type { TicketDto } from "./service";
import type { getGatePass } from "../gates/service";

const fmt = (d: Date | string, tz: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(new Date(d));

/** One-page A5 ticket PDF: booking QR + separate gate-entry QR, seat, gate and entry window. */
export async function ticketPdf(t: TicketDto, pass: Awaited<ReturnType<typeof getGatePass>>): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A5", margin: 32, info: { Title: `STADIA ticket ${t.reference}`, Author: "STADIA (TEST MODE)" } });
  const chunks: Buffer[] = []; doc.on("data", (c) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  const tz = t.event.timezone;
  doc.rect(0, 0, doc.page.width, 26).fill("#b45309"); doc.fill("#ffffff").fontSize(9).text("TEST MODE · DEMO EVENT · NOT A REAL TICKET", 0, 9, { align: "center" });
  doc.fill("#000000").moveDown(2).fontSize(18).text("STADIA", 32, 40).fontSize(14).text(t.event.title).fontSize(10).fillColor("#444")
    .text(`${t.event.stadium.name}, ${t.event.stadium.city}`).text(`Starts ${fmt(t.event.startsAt, tz)}`).moveDown(0.6).fillColor("#000")
    .fontSize(11).text(`${t.seat.stand} · Block ${t.seat.block} · Row ${t.seat.row} · Seat ${t.seat.seat}`).fontSize(10)
    .text(`${t.seat.categoryLabel} · ${formatINR(t.pricePaise + t.taxPaise)} incl. GST`).text(`Ticket ${t.reference} · Booking ${t.booking.reference}`).text(`Holder: ${t.holderName}`);
  if (pass.gate) {
    doc.moveDown(0.6).fontSize(11).text(`Gate ${pass.gate.code} — ${pass.gate.name}`).fontSize(9).fillColor("#444")
      .text(`${pass.route!.distanceM} m, about ${pass.route!.walkMinutes} min: ${pass.route!.path.join(" → ")}`);
    if (pass.window) doc.text(`Entry ${fmt(pass.window.opensAt, tz)} – ${fmt(pass.window.closesAt, tz)}`);
    doc.fillColor("#000");
  }
  const y = 360, size = 150;
  if (pass.gateQr) {
    doc.image(await QRCode.toBuffer(pass.gateQr.token, { margin: 1, width: 400 }), 32, y, { width: size });
    doc.fontSize(9).text(`GATE ENTRY QR — Gate ${pass.gate!.code} only`, 32, y + size + 4, { width: size, align: "center" });
  }
  if (t.bookingQr) {
    doc.image(await QRCode.toBuffer(t.bookingQr.token, { margin: 1, width: 400 }), doc.page.width - 32 - size, y, { width: size });
    doc.fontSize(9).text("BOOKING QR — does not admit", doc.page.width - 32 - size, y + size + 4, { width: size, align: "center" });
  }
  doc.end();
  return done;
}
