/**
 * Page headers were removed by request so pages fill the viewport.
 * We keep this component (and its API) so pages don't need editing — it now
 * renders only the action control (right-aligned), or nothing when absent.
 */
export function PageHeader({
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  if (!action) return null;
  return <div className="mb-4 flex flex-wrap justify-end gap-2">{action}</div>;
}
