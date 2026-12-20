// 404 and 403 pages in the same design as the rest of the app.
import { Link } from 'react-router';
import { buttonClass } from '../components/button';

function ErrorPage({ code, title, text }: { code: string; title: string; text: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-start justify-center gap-5 py-12">
      <span className="tag-mono text-accent-strong">{code}</span>
      <h1 className="text-title font-medium text-ink sm:text-display">{title}</h1>
      <p className="max-w-md text-ink-2">{text}</p>
      <Link to="/dashboard" className={buttonClass('secondary')}>
        Back to the dashboard
      </Link>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <ErrorPage code="Error 404" title="This page isn’t on the shelf." text="The link may be old, or the item belongs to another shop." />
    </div>
  );
}

export function ForbiddenPage() {
  return (
    <ErrorPage
      code="Error 403"
      title="This one is for the owner."
      text="Your staff account can record sales, receive deliveries and look up products. Ask the owner if you need more."
    />
  );
}
