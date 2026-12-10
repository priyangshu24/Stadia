import type { Metadata } from "next";
import { Button } from "@stadia/ui/components/button";
import { Field, Input, Select } from "@stadia/ui/components/input";
import { Panel, PanelHeader } from "@stadia/ui/components/panel";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { Screen } from "@/components/screen";

export const metadata: Metadata = { title: "New event" };

export default function NewEvent() {
  return (
    <Screen title="New event" crumbs={[{ href: "/events", label: "Events" }]} actions={<Button size="sm" disabled>Save draft</Button>}>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel className="space-y-4 p-6">
          <PanelHeader title="Match" />
          <Field id="sport" label="Sport"><Select id="sport" disabled defaultValue="FOOTBALL"><option value="FOOTBALL">Football</option><option value="CRICKET">Cricket</option><option value="OTHER">Other</option></Select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="home" label="Home team"><Select id="home" disabled defaultValue=""><option value="">Choose team</option></Select></Field>
            <Field id="away" label="Away team"><Select id="away" disabled defaultValue=""><option value="">Choose team</option></Select></Field>
          </div>
          <Field id="title" label="Title" hint="Shown on listings and tickets."><Input id="title" disabled /></Field>
        </Panel>
        <Panel className="space-y-4 p-6">
          <PanelHeader title="Venue & timing" />
          <Field id="stadium" label="Stadium"><Select id="stadium" disabled defaultValue=""><option value="">Choose stadium</option></Select></Field>
          <Field id="layout" label="Layout version" hint="Only published versions can be used."><Select id="layout" disabled defaultValue=""><option value="">Choose version</option></Select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="starts" label="Starts at (venue time)"><Input id="starts" type="datetime-local" disabled /></Field>
            <Field id="max" label="Max seats per booking"><Input id="max" type="number" defaultValue={10} disabled /></Field>
            <Field id="sale-start" label="Sale opens"><Input id="sale-start" type="datetime-local" disabled /></Field>
            <Field id="sale-end" label="Sale closes"><Input id="sale-end" type="datetime-local" disabled /></Field>
          </div>
        </Panel>
      </div>
      <PhaseNote phase={4} className="mt-6">Event creation with teams, stadium layout version and sale window.</PhaseNote>
    </Screen>
  );
}
