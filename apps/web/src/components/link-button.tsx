import { Button, type ButtonProps } from "@cone-labs/design/button";
import Link from "next/link";

/** The one main action of a phone screen. */
export const BIG_BUTTON = "h-16 w-full rounded-2xl text-xl font-semibold";

export function LinkButton({ href, ...props }: ButtonProps & { href: string }) {
  return <Button nativeButton={false} render={<Link href={href} />} {...props} />;
}
