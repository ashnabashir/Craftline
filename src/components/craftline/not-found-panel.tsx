import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/layout/empty-state";

export function NotFoundPanel({
  entity,
  backHref,
  backLabel,
}: {
  entity: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <EmptyState
      title={`${entity} not found`}
      description="It may have been deleted, or the link is out of date."
      action={
        <Button asChild>
          <Link href={backHref}>{backLabel}</Link>
        </Button>
      }
    />
  );
}
