import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { SUPER_ADMIN_ONLY, accessSummary, parseAccess, roleLabel } from "@/lib/permissions";
import { AccessFields } from "@/components/access-fields";
import { DeleteLink } from "@/components/delete-link";
import { Card, Field, Input, PageHeader, Table, Td, Th, Badge } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { createUser, toggleUserActive, updateUser } from "@/server/auth-actions";
import { formatDate } from "@/lib/utils";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const me = await requireRole(SUPER_ADMIN_ONLY);
  const [users, sp] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, email: true, role: true, access: true, active: true, createdAt: true },
    }),
    searchParams,
  ]);
  return (
    <div>
      <PageHeader
        title="Staff & users"
        subtitle="Add a login for each person and choose what they can open. Changes apply on their next click."
      />
      {sp.saved ? <p className="mb-4 text-sm text-ok">Saved.</p> : null}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="h-fit p-6 xl:order-2">
          <h2 className="font-display mb-1 text-xl">Add staff</h2>
          <p className="mb-4 text-sm text-muted">Give them the email and password you set here. There is no public sign-up.</p>
          {/* A new key after each save clears the form for the next person. */}
          <ActionForm key={users.length} action={createUser} className="space-y-3">
            <Field label="Name">
              <Input name="name" required autoComplete="off" />
            </Field>
            <Field label="Email">
              <Input name="email" type="email" required autoComplete="off" />
            </Field>
            <Field label="Password (min 8 characters)">
              <Input name="password" type="password" required minLength={8} autoComplete="new-password" />
            </Field>
            <AccessFields />
            <SubmitButton>Add staff</SubmitButton>
          </ActionForm>
        </Card>

        <div className="space-y-4">
          <Card className="p-2">
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Email</Th>
                  <Th>Role</Th>
                  <Th>Status</Th>
                  <Th>Since</Th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <Td>{u.name}</Td>
                    <Td>{u.email}</Td>
                    <Td>
                      {roleLabel(u.role)}
                      {u.role === "LIMITED" ? (
                        <div className="text-xs text-muted">{accessSummary(parseAccess(u.access))}</div>
                      ) : null}
                    </Td>
                    <Td>
                      {u.active ? <Badge tone="ok">Active</Badge> : <Badge tone="bad">Inactive</Badge>}
                    </Td>
                    <Td>{formatDate(u.createdAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          {users.map((u) => (
            <Card key={u.id} className="p-6">
              <h2 className="font-display mb-3 text-lg">{u.name}</h2>
              <p className="mb-3 text-sm text-muted">{u.email}</p>
              <ActionForm action={updateUser.bind(null, u.id)} className="space-y-3">
                <Field label="Name">
                  <Input name="name" required defaultValue={u.name} />
                </Field>
                <AccessFields role={u.role} access={parseAccess(u.access)} />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={u.active}
                    className="accent-[var(--saffron,#fe7733)]"
                  />
                  Active (can sign in)
                </label>
                <Field label="New password (optional, min 8 chars)">
                  <Input
                    name="password"
                    type="password"
                    minLength={8}
                    placeholder="Leave blank to keep"
                    autoComplete="new-password"
                  />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <SubmitButton>Save user</SubmitButton>
                </div>
              </ActionForm>
              {u.id !== me.id ? (
                <div className="mt-3 flex flex-wrap items-start gap-2">
                  <ActionForm action={toggleUserActive.bind(null, u.id)}>
                    <SubmitButton variant="secondary">
                      {u.active ? "Deactivate quickly" : "Reactivate quickly"}
                    </SubmitButton>
                  </ActionForm>
                  <DeleteLink user={me} kind="user" id={u.id} />
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
