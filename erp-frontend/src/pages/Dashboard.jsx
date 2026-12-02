import { useState, useEffect } from 'react';
import { Row, Col, Card, Table, Alert, Spinner, Badge } from 'react-bootstrap';
import { FaUsers, FaBoxes, FaShoppingCart, FaExclamationTriangle, FaRoute } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import { customersAPI, productsAPI, salesAPI, inventoryAPI, callPlansAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

// Local date (not UTC), matching planDate's plain-date shape.
const toDateStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const StatCard = ({ title, value, icon: Icon, color }) => (
  <Card className="h-100">
    <Card.Body className="d-flex align-items-center">
      <div className={`rounded-circle p-3 me-3 bg-${color} bg-opacity-10`}>
        <Icon size={24} className={`text-${color}`} />
      </div>
      <div>
        <h6 className="text-muted mb-1">{title}</h6>
        <h3 className="mb-0">{value}</h3>
      </div>
    </Card.Body>
  </Card>
);

const Dashboard = () => {
  const { isSaleRep, canAccessCallPlan } = useAuth();
  // Map/Reports is never a Sale Rep view (role matrix) - this card is for approvers/managers
  // watching the day unfold, not for the rep running it (mobile already shows them their own day).
  const showCallPlanCard = canAccessCallPlan() && !isSaleRep();

  const [stats, setStats] = useState({
    customers: 0,
    suppliers: 0,
    products: 0,
    sales: 0,
    lowStock: [],
    lowStockUnavailable: false,
  });
  const [loading, setLoading] = useState(true);
  const [callPlanSummary, setCallPlanSummary] = useState(null);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [customersRes, suppliersRes, productsRes, salesRes, lowStockRes] = await Promise.allSettled([
          customersAPI.getAll({ limit: 1, type: 'customer' }),
          customersAPI.getAll({ limit: 1, type: 'supplier' }),
          productsAPI.getAll({ limit: 1 }),
          salesAPI.getAll({ limit: 1 }),
          inventoryAPI.getLowStock(),
        ]);

        setStats({
          customers: customersRes.status === 'fulfilled' ? (customersRes.value.data.pagination?.total || 0) : 0,
          suppliers: suppliersRes.status === 'fulfilled' ? (suppliersRes.value.data.pagination?.total || 0) : 0,
          products: productsRes.status === 'fulfilled' ? (productsRes.value.data.pagination?.total || 0) : 0,
          sales: salesRes.status === 'fulfilled' ? (salesRes.value.data.pagination?.total || 0) : 0,
          lowStock: lowStockRes.status === 'fulfilled' ? (lowStockRes.value.data.data || []) : [],
          lowStockUnavailable: lowStockRes.status === 'rejected',
        });
      } catch (error) {
        console.error('Error fetching stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  useEffect(() => {
    if (!showCallPlanCard) return;

    const today = toDateStr(new Date());

    const fetchCallPlanSummary = async () => {
      // Each count reads pagination.total from a limit:1 request rather than counting a
      // capped row list, so none of these silently undercount once a company has more than
      // one page of call plans active on a single day.
      const [pendingRes, totalRes, inProgressRes, completedRes, approvedRes] = await Promise.allSettled([
        callPlansAPI.getAll({ status: 'submitted', limit: 1 }),
        callPlansAPI.getAll({ dateFrom: today, dateTo: today, limit: 1 }),
        callPlansAPI.getAll({ dateFrom: today, dateTo: today, status: 'in_progress', limit: 1 }),
        callPlansAPI.getAll({ dateFrom: today, dateTo: today, status: 'completed', limit: 1 }),
        callPlansAPI.getAll({ dateFrom: today, dateTo: today, status: 'approved', limit: 1 }),
      ]);

      const total = (res) => (res.status === 'fulfilled' ? (res.value.data.pagination?.total || 0) : 0);

      setCallPlanSummary({
        pendingApproval: total(pendingRes),
        totalToday: total(totalRes),
        inProgress: total(inProgressRes),
        completed: total(completedRes),
        approvedNotStarted: total(approvedRes),
      });
    };

    fetchCallPlanSummary();
  }, [showCallPlanCard]);

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ height: '400px' }}>
        <Spinner animation="border" variant="primary" />
      </div>
    );
  }

  return (
    <div>
      <h2 className="mb-4">Dashboard</h2>

      <Row className="g-4 mb-4">
        <Col md={2}>
          <StatCard title="Customers" value={stats.customers} icon={FaUsers} color="primary" />
        </Col>
        <Col md={2}>
          <StatCard title="Suppliers" value={stats.suppliers} icon={FaUsers} color="secondary" />
        </Col>
        <Col md={2}>
          <StatCard title="Products" value={stats.products} icon={FaBoxes} color="success" />
        </Col>
        <Col md={2}>
          <StatCard title="Total Sales" value={stats.sales} icon={FaShoppingCart} color="info" />
        </Col>
        <Col md={2}>
          <StatCard
            title="Low Stock Items"
            value={stats.lowStockUnavailable ? 'N/A' : stats.lowStock.length}
            icon={FaExclamationTriangle}
            color="warning"
          />
        </Col>
      </Row>

      {showCallPlanCard && callPlanSummary && (
        <Card className="mb-4">
          <Card.Header>
            <FaRoute className="me-2" />
            Today's Calls
          </Card.Header>
          <Card.Body className="d-flex justify-content-between align-items-center flex-wrap gap-3">
            <div>
              {callPlanSummary.pendingApproval > 0 && (
                <Badge bg="warning" text="dark" className="me-2">{callPlanSummary.pendingApproval} pending approval</Badge>
              )}
              <span className="text-muted">
                {callPlanSummary.totalToday === 0
                  ? 'No call plans for today.'
                  : `${callPlanSummary.inProgress} in progress · ${callPlanSummary.completed} completed · ${callPlanSummary.approvedNotStarted} not started`}
              </span>
            </div>
            <Link to="/call-plans" className="btn btn-sm btn-outline-primary">View Call Plans</Link>
          </Card.Body>
        </Card>
      )}

      {stats.lowStock.length > 0 && (
        <Card>
          <Card.Header className="bg-warning bg-opacity-10">
            <FaExclamationTriangle className="me-2 text-warning" />
            Low Stock Alerts
          </Card.Header>
          <Card.Body>
            <Table striped hover responsive>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product Name</th>
                  <th>Current Stock</th>
                  <th>Min Stock Level</th>
                  <th>Location</th>
                </tr>
              </thead>
              <tbody>
                {stats.lowStock.map((item) => (
                  <tr key={item.id}>
                    <td>{item.product?.sku}</td>
                    <td>{item.product?.name}</td>
                    <td className="text-danger fw-bold">{item.quantity}</td>
                    <td>{item.minStockLevel}</td>
                    <td>{item.location || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      )}

      {stats.lowStockUnavailable && (
        <Alert variant="secondary">
          Low stock data is unavailable for your role.
        </Alert>
      )}

      {!stats.lowStockUnavailable && stats.lowStock.length === 0 && (
        <Alert variant="success">
          All inventory levels are healthy. No low stock items detected.
        </Alert>
      )}
    </div>
  );
};

export default Dashboard;
