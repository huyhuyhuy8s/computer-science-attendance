import { redirect } from "next/navigation";
import { currentUser, HOME } from "@lib/current-user";

export default async function Root() {
  const user = await currentUser();
  redirect(user ? HOME[user.role] : "/login");
}
