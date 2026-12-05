import { Link } from 'react-router-dom';

interface BrandLogoProps {
  to?: string;
  size?: 'sm' | 'md' | 'lg';
  onDark?: boolean;
}

export function BrandLogo({ to = '/', size = 'md', onDark = true }: BrandLogoProps) {
  const sizeClass =
    size === 'lg' ? 'text-3xl tracking-tight' : size === 'sm' ? 'text-lg tracking-tight' : 'text-2xl tracking-tight';

  const content = (
    <span className={`inline-flex items-baseline gap-1 font-display font-extrabold whitespace-nowrap shrink-0 select-none ${sizeClass}`} dir="ltr">
      <span className="text-emerald-500">M</span>
      <span className={onDark ? 'text-white' : 'text-slate-900'}>DRIVE</span>
    </span>
  );

  if (!to) return content;

  return (
    <Link to={to} className="inline-flex items-center whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-500 rounded">
      {content}
    </Link>
  );
}
