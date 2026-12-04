import { Badge } from 'react-bootstrap';
import { STATUS_COLORS } from '../../utils/constants';

const StatusBadge = ({ status, label }) => {
  const color = STATUS_COLORS[status] || 'secondary';

  return (
    <Badge bg={color} className={label ? undefined : 'text-capitalize'}>
      {label || status}
    </Badge>
  );
};

export default StatusBadge;
