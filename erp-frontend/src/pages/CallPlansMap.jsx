import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, Form, Button, Row, Col, Spinner, Badge, Alert } from 'react-bootstrap';
import { FaSyncAlt, FaMapMarkedAlt } from 'react-icons/fa';
import { callPlansAPI, companiesAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { fetchAllPages } from '../utils/fetchAll';
import { extractApiError } from '../utils/errorUtils';
import ErrorAlert from '../components/common/ErrorAlert';
import CallPlanMap from '../components/callplans/CallPlanMap';
import { callPlanRepColor, VISIT_OUTCOME_LABELS } from '../utils/constants';

// Local date (not UTC), matching planDate's plain-date shape.
const toDateStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const formatTime = (value) => (value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-');

const AUTO_REFRESH_MS = 60000;

const CallPlansMap = () => {
  const { isSuperAdmin, isSaleRep, canAccessCallPlan } = useAuth();
  const hasAccess = canAccessCallPlan() && !isSaleRep();

  const [companies, setCompanies] = useState([]);
  const [companyId, setCompanyId] = useState('');
  const [reps, setReps] = useState([]);
  const [date, setDate] = useState(() => toDateStr(new Date()));
  const [userId, setUserId] = useState('');

  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(null);

  useEffect(() => {
    if (isSuperAdmin()) {
      fetchAllPages(companiesAPI.getAll).then(setCompanies).catch(() => setCompanies([]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canQuery = hasAccess && (!isSuperAdmin() || !!companyId);
  const params = isSuperAdmin() && companyId ? { companyId } : {};

  useEffect(() => {
    if (!canQuery) {
      setReps([]);
      return;
    }
    callPlansAPI.getEligibleReps(params)
      .then((res) => setReps(res.data.data || []))
      .catch(() => setReps([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canQuery, companyId]);

  const fetchMap = useCallback(() => {
    if (!canQuery) return;
    setLoading(true);
    callPlansAPI.getMap({ date, userId: userId || undefined, ...params })
      .then((res) => {
        setVisits(res.data.data?.visits || []);
        setLastRefreshed(new Date());
        setError(null);
      })
      .catch((err) => setError(extractApiError(err, 'Failed to load the map').message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canQuery, date, userId, companyId]);

  useEffect(() => {
    fetchMap();
  }, [fetchMap]);

  useEffect(() => {
    if (!canQuery) return;
    const interval = setInterval(fetchMap, AUTO_REFRESH_MS);
    return () => clearInterval(interval);
  }, [canQuery, fetchMap]);

  const repSummaries = useMemo(() => {
    const byRep = new Map();
    visits.forEach((v) => {
      if (!byRep.has(v.rep.id)) {
        byRep.set(v.rep.id, { id: v.rep.id, name: v.rep.name, total: 0, completed: 0, inProgress: 0, planned: 0, skipped: 0, missed: 0 });
      }
      const s = byRep.get(v.rep.id);
      s.total += 1;
      if (v.status === 'completed') s.completed += 1;
      else if (v.status === 'checked_in') s.inProgress += 1;
      else if (v.status === 'skipped') s.skipped += 1;
      else if (v.status === 'missed') s.missed += 1;
      else s.planned += 1;
    });
    return Array.from(byRep.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [visits]);

  const mapPoints = useMemo(
    () =>
      visits
        .filter((v) => v.checkInLat != null && v.checkInLng != null)
        .map((v) => ({
          id: v.visitId,
          lat: parseFloat(v.checkInLat),
          lng: parseFloat(v.checkInLng),
          order: v.actualSequence || 1,
          groupKey: v.rep.id,
          color: callPlanRepColor(v.rep.id),
          title: `${v.rep.name} - ${v.customer?.name || 'Customer'}`,
          isUnplanned: v.isUnplanned,
          lines: [
            `Check-in: ${formatTime(v.checkInAt)}`,
            v.checkOutAt ? `Check-out: ${formatTime(v.checkOutAt)}` : 'Still checked in',
            v.outcome ? `Outcome: ${VISIT_OUTCOME_LABELS[v.outcome] || v.outcome}` : null,
          ].filter(Boolean),
        })),
    [visits]
  );

  const noGpsLabels = useMemo(
    () =>
      visits
        .filter((v) => ['checked_in', 'completed'].includes(v.status) && (v.checkInLat == null || v.checkInLng == null))
        .map((v) => `${v.rep.name} - ${v.customer?.name || 'Customer'}`),
    [visits]
  );

  if (!hasAccess) {
    return (
      <div>
        <h2>
          <FaMapMarkedAlt className="me-2" />
          Call Plans Map
        </h2>
        <Alert variant="info" className="mt-3">
          {isSuperAdmin() ? 'Select a company to view its call plan map.' : 'This view is not available to your role.'}
        </Alert>
      </div>
    );
  }

  return (
    <div>
      <h2 className="mb-4">
        <FaMapMarkedAlt className="me-2" />
        Call Plans Map
      </h2>

      <Card className="mb-3">
        <Card.Body>
          <Row className="g-3 align-items-end">
            {isSuperAdmin() && (
              <Col md={3}>
                <Form.Group>
                  <Form.Label>Company</Form.Label>
                  <Form.Select value={companyId} onChange={(e) => { setCompanyId(e.target.value); setUserId(''); }}>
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
                <Form.Label>Date</Form.Label>
                <Form.Control type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Form.Group>
            </Col>
            <Col md={3}>
              <Form.Group>
                <Form.Label>Rep</Form.Label>
                <Form.Select value={userId} onChange={(e) => setUserId(e.target.value)}>
                  <option value="">All reps</option>
                  {reps.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>
            <Col md="auto">
              <Button variant="outline-primary" onClick={fetchMap} disabled={loading || !canQuery}>
                <FaSyncAlt className="me-2" />
                {loading ? 'Refreshing...' : 'Refresh'}
              </Button>
            </Col>
            <Col md="auto" className="text-muted small">
              {lastRefreshed && <>Updated {lastRefreshed.toLocaleTimeString()} &middot; auto-refreshes every 60s</>}
            </Col>
          </Row>
        </Card.Body>
      </Card>

      <ErrorAlert error={error} dismissible onClose={() => setError(null)} />

      {!canQuery ? (
        <Alert variant="info">Select a company to view its call plan map.</Alert>
      ) : (
        <Row className="g-3">
          <Col lg={8}>
            <Card>
              <Card.Body>
                {loading && visits.length === 0 ? (
                  <div className="text-center py-4">
                    <Spinner animation="border" variant="primary" />
                  </div>
                ) : (
                  <CallPlanMap points={mapPoints} noGpsLabels={noGpsLabels} height={520} />
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={4}>
            <Card>
              <Card.Header>
                Reps today <Badge bg="secondary" className="ms-2">{repSummaries.length}</Badge>
              </Card.Header>
              <Card.Body className="p-0">
                {repSummaries.length === 0 ? (
                  <div className="text-muted p-3">No plans for this date.</div>
                ) : (
                  repSummaries.map((r) => (
                    <div key={r.id} className="d-flex justify-content-between align-items-start px-3 py-2 border-bottom">
                      <div>
                        <span
                          className="d-inline-block rounded-circle me-2"
                          style={{ width: 10, height: 10, backgroundColor: callPlanRepColor(r.id) }}
                        />
                        <strong>{r.name}</strong>
                        <div className="text-muted small ms-3">
                          planned {r.planned} &middot; skipped {r.skipped} &middot; missed {r.missed}
                          {r.inProgress > 0 && <> &middot; in progress {r.inProgress}</>}
                        </div>
                      </div>
                      <Badge bg="success">{r.completed}/{r.total} done</Badge>
                    </div>
                  ))
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default CallPlansMap;
