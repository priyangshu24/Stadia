import type { Metadata } from "next";
import { Button } from "@stadia/ui/components/button";
import { Field, Input } from "@stadia/ui/components/input";
import { Panel, PanelHeader } from "@stadia/ui/components/panel";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { PageHeading } from "@/components/page-shell";

export const metadata: Metadata = { title: "Profile" };

export default function Profile() {
  return (
    <>
      <PageHeading title="Profile" description="Your details for tickets and receipts." />
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel className="p-6">
          <PanelHeader title="Personal details" />
          <div className="mt-5 space-y-4">
            <Field id="p-name" label="Full name"><Input id="p-name" autoComplete="name" disabled /></Field>
            <Field id="p-phone" label="Mobile number"><Input id="p-phone" type="tel" autoComplete="tel" disabled /></Field>
            <Field id="p-email" label="Email" hint="Used to sign in and receive tickets."><Input id="p-email" type="email" disabled /></Field>
            <Button disabled>Save changes</Button>
          </div>
        </Panel>
        <Panel className="p-6">
          <PanelHeader title="Password" />
          <div className="mt-5 space-y-4">
            <Field id="p-cur" label="Current password"><Input id="p-cur" type="password" autoComplete="current-password" disabled /></Field>
            <Field id="p-new" label="New password" hint="At least 10 characters."><Input id="p-new" type="password" autoComplete="new-password" disabled /></Field>
            <Button variant="secondary" disabled>Change password</Button>
          </div>
        </Panel>
      </div>
      <PhaseNote phase={3} className="mt-6">Accounts and sign-in go live with the backend foundation.</PhaseNote>
    </>
  );
}
