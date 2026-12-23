import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { isPhone } from "@lib/device";
import { currentUser, HOME } from "@lib/current-user";

export default async function Root() {
  const user = await currentUser();
  if (user) redirect(HOME[user.role]);
  redirect(isPhone((await headers()).get("user-agent")) ? "/check-in" : "/login");
}
