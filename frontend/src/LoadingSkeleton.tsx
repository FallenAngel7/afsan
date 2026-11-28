type Props = { label?: string; variant?: 'page' | 'list' | 'editor' | 'map' | 'detail'; className?: string };

export default function LoadingSkeleton({ label = 'در حال بارگذاری…', variant = 'detail', className = '' }: Props) {
  return <div className={`loading-skeleton loading-skeleton--${variant} ${className}`} role="status" aria-label={label} dir="rtl">
    <span className="loading-skeleton__label">{label}</span>
    <div className="loading-skeleton__body" aria-hidden="true">
      <div className="loading-skeleton__heading"/>
      <div className="loading-skeleton__line"/>
      <div className="loading-skeleton__line loading-skeleton__line--short"/>
      <div className="loading-skeleton__blocks"><div/><div/><div/></div>
    </div>
  </div>;
}
