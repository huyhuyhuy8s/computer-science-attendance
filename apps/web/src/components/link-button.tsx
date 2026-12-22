import { Button, type ButtonProps } from "@cone-labs/design/button";
import Link from "next/link";

export function LinkButton({ href, ...props }: ButtonProps & { href: string }) {
  return <Button nativeButton={false} render={<Link href={href} />} {...props} />;
}
