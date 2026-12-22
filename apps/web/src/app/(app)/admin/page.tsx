import { Badge } from "@cone-labs/design/badge";
import { Input } from "@cone-labs/design/input";
import type { Metadata } from "next";
import Form from "next/form";
import { CreateAccountForm } from "@components/create-account-form";
import { ActionButton } from "@components/action-form";
import { setAccountActiveAction } from "@app/(app)/admin/actions";
import { schoolDomains } from "@lib/auth";
import { requireRole } from "@lib/current-user";
import { ROLE_LABEL } from "@lib/labels";
import { ACCOUNTS_LISTED, listAccounts } from "@server/accounts";

export const metadata: Metadata = { title: "Tài khoản" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireRole("admin");
  const { q = "" } = await searchParams;
  const accounts = await listAccounts(q);
  return (
    <>
      <h1 className="text-32 font-semibold">Tài khoản</h1>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="space-y-4 max-lg:order-2" aria-label="Danh sách tài khoản">
          <Form action="/admin">
            <Input
              key={q}
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Tìm theo tên, email hoặc MSSV"
              aria-label="Tìm tài khoản"
            />
          </Form>
          {accounts.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">Không tìm thấy tài khoản nào.</p>
          ) : (
            <ul className="divide-y border-y">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium break-words">{a.name}</span>
                      <Badge variant={a.role === "student" ? "outline" : "secondary"}>{ROLE_LABEL[a.role]}</Badge>
                      {!a.isActive && <Badge variant="destructive">Đã khoá</Badge>}
                    </p>
                    <p className="text-sm break-all text-muted-foreground">{a.email}</p>
                  </div>
                  {a.id !== me.id && (
                    <ActionButton
                      action={setAccountActiveAction.bind(null, a.id, !a.isActive)}
                      aria-label={`${a.isActive ? "Khoá" : "Mở khoá"} ${a.name}`}
                    >
                      {a.isActive ? "Khoá" : "Mở khoá"}
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          )}
          {accounts.length === ACCOUNTS_LISTED && (
            <p className="text-sm text-muted-foreground">
              Chỉ hiện {ACCOUNTS_LISTED} tài khoản mới nhất. Hãy tìm kiếm để thu hẹp.
            </p>
          )}
        </section>
        <CreateAccountForm domains={schoolDomains()} />
      </div>
    </>
  );
}
