import { useState, useEffect } from 'react';
import { Card, Table, Button, Form, Spinner, Alert, Row, Col, Badge } from 'react-bootstrap';
import { FaFileExport, FaSearch, FaChartLine } from 'react-icons/fa';
import { reportsAPI, callPlansAPI, companiesAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { fetchAllPages } from '../utils/fetchAll';
import { extractApiError } from '../utils/errorUtils';
import { formatCurrency } from '../utils/currency';
import ErrorAlert from '../components/common/ErrorAlert';
import { VISIT_OUTCOME_LABELS } from '../utils/constants';

const pct = (n) => `${((n || 0) * 100).toFixed(1)}%`;

const CallPlanReport = () => {
  const { user, isSuperAdmin } = useAuth();
  const currency = user?.company?.currency || 'USD';

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState(null);
  const [byRep, setByRep] = useState([]);
  const [reps, setReps] = useState([]);
  const [companies, setCompanies] = useState([]);

  const [filters, setFilters] = useState({ startDate: '', endDate: '', userId: '', companyId: '' });

  const selectedCompany = isSuperAdmin()
    ? companies.find((c) => String(c.id) === String(filters.companyId))
    : null;

  useEffect(() => {
    if (isSuperAdmin()) {
      fetchAllPages(companiesAPI.getAll)
        .then((companiesData) => setCompanies(companiesData))
        .catch(() => setCompanies([]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isSuperAdmin() && !filters.companyId) {
      setReps([]);
      return;
    }
    const params = isSuperAdmin() && filters.companyId ? { companyId: filters.companyId } : {};
    callPlansAPI.getEligibleReps(params)
      .then((response) => setReps(response.data.data || []))
      .catch(() => setReps([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.companyId]);

  const fetchReport = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await reportsAPI.getCallPlanPerformanceReport(filters);
      setSummary(response.data.data.summary || null);
      setByRep(response.data.data.byRep || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch report'));
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      setExporting(true);

      const response = await reportsAPI.exportCallPlanPerformanceCSV(filters);

      const blob = new Blob(['﻿' + response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `call-plan-performance-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Failed to export report');
    } finally {
      setExporting(false);
    }
  };

  const handleFilterChange = (field, value) => {
    setFilters({ ...filters, [field]: value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    fetchReport();
  };

  const canGenerate = (!isSuperAdmin() || !!filters.companyId) && !!filters.startDate && !!filters.endDate;

  return (
    <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
      <div className="d-flex justify-content-between align-items-center mb-4" style={{ width: '100%' }}>
        <h2>
          <FaChartLine className="me-2" />
          Call Plan Performance
          {isSuperAdmin() && summary && selectedCompany && (
            <small className="text-muted ms-2">— {selectedCompany.name}</small>
          )}
        </h2>
        {summary && (
          <Button variant="success" onClick={handleExport} disabled={exporting || !canGenerate}>
            <FaFileExport className="me-2" />
            {exporting ? 'Exporting...' : 'Export to CSV'}
          </Button>
        )}
      </div>

      <ErrorAlert error={error} dismissible onClose={() => setError(null)} />

      <Card className="mb-4" style={{ width: '100%', maxWidth: '100%' }}>
        <Card.Header>Filters</Card.Header>
        <Card.Body>
          <Form onSubmit={handleSubmit}>
            <Row className="g-3" style={{ margin: 0 }}>
              {isSuperAdmin() && (
                <Col md={3}>
                  <Form.Group>
                    <Form.Label>Company *</Form.Label>
                    <Form.Select
                      value={filters.companyId}
                      onChange={(e) => setFilters({ ...filters, companyId: e.target.value, userId: '' })}
                    >
                      <option value="">Select a company...</option>
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </Form.Select>
                  </Form.Group>
                </Col>
              )}
              <Col md={3}>
                <Form.Group>
                  <Form.Label>Start Date</Form.Label>
                  <Form.Control
                    type="date"
                    required
                    value={filters.startDate}
                    onChange={(e) => handleFilterChange('startDate', e.target.value)}
                  />
                </Form.Group>
              </Col>
              <Col md={3}>
                <Form.Group>
                  <Form.Label>End Date</Form.Label>
                  <Form.Control
                    type="date"
                    required
                    value={filters.endDate}
                    onChange={(e) => handleFilterChange('endDate', e.target.value)}
                  />
                </Form.Group>
              </Col>
              <Col md={3}>
                <Form.Group>
                  <Form.Label>Rep</Form.Label>
                  <Form.Select
                    value={filters.userId}
                    onChange={(e) => handleFilterChange('userId', e.target.value)}
                  >
                    <option value="">All Reps</option>
                    {reps.map((rep) => (
                      <option key={rep.id} value={rep.id}>{rep.name}</option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
            </Row>
            <div className="mt-3">
              <Button variant="primary" type="submit" disabled={loading || !canGenerate}>
                <FaSearch className="me-2" />
                {loading ? 'Loading...' : 'Generate Report'}
              </Button>
              {!canGenerate && (
                <small className="text-muted ms-2">
                  {isSuperAdmin() && !filters.companyId
                    ? 'Select a company, start date, and end date to generate this report.'
                    : 'Select a start and end date to generate this report.'}
                </small>
              )}
            </div>
          </Form>
        </Card.Body>
      </Card>

      {summary && (
        <div style={{ width: '100%', maxWidth: '100%' }}>
          <Row className="g-3 mb-3" style={{ margin: 0 }}>
            <Col md={3}>
              <Card className="text-center h-100">
                <Card.Body>
                  <h6 className="text-muted">Plan Compliance</h6>
                  <h2 className="text-primary">{pct(summary.compliance)}</h2>
                  <small className="text-muted">{summary.plannedVisits} planned visits</small>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="text-center h-100">
                <Card.Body>
                  <h6 className="text-muted">Strike Rate</h6>
                  <h2 className="text-success">{pct(summary.strikeRate)}</h2>
                  <small className="text-muted">{summary.completedVisits} completed visits</small>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="text-center h-100">
                <Card.Body>
                  <h6 className="text-muted">Order Value</h6>
                  <h2 className="text-success">{formatCurrency(summary.orderValue, currency)}</h2>
                  <small className="text-muted">Avg {formatCurrency(summary.avgOrderValuePerCall, currency)}/call</small>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="text-center h-100">
                <Card.Body>
                  <h6 className="text-muted">Avg Time on Site</h6>
                  <h2 className="text-info">
                    {summary.avgTimeOnSiteMinutes != null ? `${Math.round(summary.avgTimeOnSiteMinutes)} min` : 'N/A'}
                  </h2>
                  <small className="text-muted">{summary.customersCovered} customers covered</small>
                </Card.Body>
              </Card>
            </Col>
          </Row>
          <Row className="g-3 mb-3" style={{ margin: 0 }}>
            <Col md={3}>
              <Card className="text-center h-100">
                <Card.Body>
                  <h6 className="text-muted">Total Plans</h6>
                  <h3>{summary.totalPlans}</h3>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="text-center h-100">
                <Card.Body>
                  <h6 className="text-muted">Unplanned Visits</h6>
                  <h3>{summary.unplannedVisits}</h3>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="text-center h-100">
                <Card.Body>
                  <h6 className="text-muted">Skipped / Missed</h6>
                  <h3>{summary.skipped} / {summary.missed}</h3>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="text-center h-100">
                <Card.Body>
                  <h6 className="text-muted">No-GPS Check-ins</h6>
                  <h3 className="text-warning">{summary.noGpsCount}</h3>
                </Card.Body>
              </Card>
            </Col>
          </Row>
          {summary.outcomeCounts?.length > 0 && (
            <Card className="mb-3" style={{ width: '100%', maxWidth: '100%' }}>
              <Card.Header>Outcomes</Card.Header>
              <Card.Body>
                {summary.outcomeCounts.map((o) => (
                  <Badge key={o.outcome} bg="secondary" className="me-2 mb-1">
                    {VISIT_OUTCOME_LABELS[o.outcome] || o.outcome}: {o.count}
                  </Badge>
                ))}
              </Card.Body>
            </Card>
          )}
        </div>
      )}

      <Card style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
        <Card.Header>
          By Rep {byRep.length > 0 && <Badge bg="primary" className="ms-2">{byRep.length} reps</Badge>}
        </Card.Header>
        <Card.Body className="p-0" style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
          {loading ? (
            <div className="text-center py-4">
              <Spinner animation="border" variant="primary" />
            </div>
          ) : byRep.length === 0 ? (
            <Alert variant="info" className="m-3">
              {summary
                ? 'No call plan activity found for this period.'
                : 'Select a date range and click "Generate Report" to view performance by rep.'}
            </Alert>
          ) : (
            <div style={{ width: '100%', overflowX: 'auto' }}>
              <Table striped hover className="mb-0">
                <thead>
                  <tr>
                    <th>Rep</th>
                    <th className="text-end">Plans</th>
                    <th className="text-end">Planned Visits</th>
                    <th className="text-end">Compliance</th>
                    <th className="text-end">Strike Rate</th>
                    <th className="text-end">Order Value</th>
                    <th className="text-end">Avg/Call</th>
                    <th className="text-end">Unplanned</th>
                    <th className="text-end">Skipped</th>
                    <th className="text-end">Missed</th>
                    <th className="text-end">No GPS</th>
                    <th className="text-end">Customers</th>
                  </tr>
                </thead>
                <tbody>
                  {byRep.map((r) => (
                    <tr key={r.userId}>
                      <td>{r.repName}</td>
                      <td className="text-end">{r.totalPlans}</td>
                      <td className="text-end">{r.plannedVisits}</td>
                      <td className="text-end">{pct(r.compliance)}</td>
                      <td className="text-end">{pct(r.strikeRate)}</td>
                      <td className="text-end">{formatCurrency(r.orderValue, currency)}</td>
                      <td className="text-end">{formatCurrency(r.avgOrderValuePerCall, currency)}</td>
                      <td className="text-end">{r.unplannedVisits}</td>
                      <td className="text-end">{r.skipped}</td>
                      <td className="text-end">{r.missed}</td>
                      <td className="text-end">{r.noGpsCount}</td>
                      <td className="text-end">{r.customersCovered}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </Card.Body>
      </Card>
    </div>
  );
};

export default CallPlanReport;
