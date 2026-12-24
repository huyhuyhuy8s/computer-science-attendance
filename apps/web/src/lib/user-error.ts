import type { RefusalReason } from "@db/schema";

/** A problem to show to the person using the app. `refusal`: how a check-in counts it in the refusal log. */
export class UserError extends Error {
  constructor(
    message: string,
    readonly refusal?: RefusalReason,
  ) {
    super(message);
  }
}
