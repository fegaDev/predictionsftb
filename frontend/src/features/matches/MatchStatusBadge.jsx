import { Badge } from '../../components/ui/badge.jsx';

const STATUS_LABELS = {
  scheduled: 'Programado',
  live: 'En juego',
  finished: 'Finalizado',
  postponed: 'Aplazado',
  cancelled: 'Cancelado',
};

const STATUS_VARIANTS = {
  scheduled: 'info',
  live: 'danger',
  finished: 'success',
  postponed: 'warning',
  cancelled: 'neutral',
};

export function MatchStatusBadge({ status }) {
  return (
    <Badge variant={STATUS_VARIANTS[status] ?? 'neutral'}>
      {status === 'live' && (
        <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
      )}
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
