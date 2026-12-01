import { useState, useEffect, useMemo } from 'react';
import { Card, Table, Button, Form, Spinner, Alert, Badge, ButtonGroup, Modal } from 'react-bootstrap';
import { FaPlus, FaEye, FaRoute, FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { callPlansAPI, companiesAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { fetchAllPages } from '../utils/fetchAll';
import Pagination from '../components/common/Pagination';
import StatusBadge from '../components/common/StatusBadge';
import { CALL_PLAN_STATUS, CALL_PLAN_STATUS_LABELS } from '../utils/constants';

// Local date (not UTC) as "YYYY-MM-DD", matching planDate's plain-date shape - using
// toISOString() here would shift the date near midnight depending on the viewer's timezone.
const toDateStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const CALL_PLAN_MAX_DAYS_AHEAD = 60;

// A plan's day-cell/legend/popover color is keyed by rep, not status (status is shown as
// text/badge instead) - so at a glance you can tell which rep owns which days even before
// reading anything. Cycles deterministically by userId; a qualitative, colorblind-friendly set.
const REP_COLOR_PALETTE = ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac'];
const repColor = (userId) => REP_COLOR_PALETTE[userId % REP_COLOR_PALETTE.length];

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CallPlans = () => {
  const navigate = useNavigate();
  const { isSuperAdmin, isSaleRep, canAccessCallPlan, canApproveCallPlan } = useAuth();
  const hasAccess = canAccessCallPlan();

  const [viewMode, setViewMode] = useState('list');

  const [callPlans, setCallPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [calendarPlans, setCalendarPlans] = useState([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [dayModalDate, setDayModalDate] = useState(null);

  const [searchParams] = useSearchParams();
  const [companies, setCompanies] = useState([]);
  const [reps, setReps] = useState([]);
  const [companyId, setCompanyId] = useState(searchParams.get('companyId') || '');
  const [userId, setUserId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);

  useEffect(() => {
    if (isSuperAdmin()) {
      fetchAllPages(companiesAPI.getAll).then(setCompanies).catch(() => setCompanies([]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hasAccess) return;
    if (isSuperAdmin() && !companyId) {
      setReps([]);
      return;
    }
    const params = isSuperAdmin() && companyId ? { companyId } : {};
    callPlansAPI.getEligibleReps(params).then((res) => setReps(res.data.data || [])).catch(() => setReps([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, hasAccess]);

  const canQuery = hasAccess && (!isSuperAdmin() || !!companyId);

  const sharedFilterParams = () => {
    const params = {};
    if (isSuperAdmin() && companyId) params.companyId = companyId;
    if (userId) params.userId = userId;
    if (pendingOnly) {
      params.status = CALL_PLAN_STATUS.SUBMITTED;
    } else if (statusFilter) {
      params.status = statusFilter;
    }
    return params;
  };

  useEffect(() => {
    if (viewMode !== 'list') return;
    if (!canQuery) {
      setCallPlans([]);
      setLoading(false);
      return;
    }

    const fetchPlans = async () => {
      try {
        setLoading(true);
        const params = { page, limit: 20, ...sharedFilterParams() };
        const response = await callPlansAPI.getAll(params);
        setCallPlans(response.data.data || []);
        setPagination(response.data.pagination || { total: 0, totalPages: 1 });
      } catch (error) {
        console.error('Error fetching call plans:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchPlans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, page, companyId, userId, statusFilter, pendingOnly, canQuery]);

  // Grid spans whole weeks, so it pads a few days from the adjacent months on either end.
  const gridStart = new Date(calYear, calMonth, 1);
  gridStart.setDate(gridStart.getDate() - gridStart.getDay());
  const gridEnd = new Date(calYear, calMonth + 1, 0);
  gridEnd.setDate(gridEnd.getDate() + (6 - gridEnd.getDay()));

  useEffect(() => {
    if (viewMode !== 'calendar') return;
    if (!canQuery) {
      setCalendarPlans([]);
      setCalendarLoading(false);
      return;
    }

    const params = { dateFrom: toDateStr(gridStart), dateTo: toDateStr(gridEnd), ...sharedFilterParams() };
    setCalendarLoading(true);
    fetchAllPages(callPlansAPI.getAll, params)
      .then(setCalendarPlans)
      .catch(() => setCalendarPlans([]))
      .finally(() => setCalendarLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, calYear, calMonth, companyId, userId, statusFilter, pendingOnly, canQuery]);

  const plansByDate = useMemo(() => {
    const map = {};
    calendarPlans.forEach((p) => {
      if (!map[p.planDate]) map[p.planDate] = [];
      map[p.planDate].push(p);
    });
    return map;
  }, [calendarPlans]);

  const legendReps = useMemo(() => {
    const seen = new Map();
    calendarPlans.forEach((p) => {
      if (p.rep && !seen.has(p.rep.id)) seen.set(p.rep.id, p.rep.name);
    });
    return Array.from(seen, ([id, name]) => ({ id, name }));
  }, [calendarPlans]);

  const viewUrl = (planId) => (isSuperAdmin() && companyId ? `/call-plans/${planId}?companyId=${companyId}` : `/call-plans/${planId}`);
  const newUrlForDate = (dateStr) => {
    const base = `/call-plans/new?date=${dateStr}`;
    return isSuperAdmin() && companyId ? `${base}&companyId=${companyId}` : base;
  };

  const shiftMonth = (delta) => {
    let newMonth = calMonth + delta;
    let newYear = calYear;
    if (newMonth < 0) { newMonth = 11; newYear -= 1; }
    else if (newMonth > 11) { newMonth = 0; newYear += 1; }
    setCalMonth(newMonth);
    setCalYear(newYear);
  };
  const goToday = () => { setCalMonth(now.getMonth()); setCalYear(now.getFullYear()); };

  const todayStr = toDateStr(now);
  const maxCreateDate = new Date(now);
  maxCreateDate.setDate(maxCreateDate.getDate() + CALL_PLAN_MAX_DAYS_AHEAD);
  const maxCreateStr = toDateStr(maxCreateDate);

  const handleDayClick = (dateStr, dayPlans) => {
    if (dayPlans.length === 1) {
      navigate(viewUrl(dayPlans[0].id));
    } else if (dayPlans.length > 1) {
      setDayModalDate(dateStr);
    } else if (dateStr >= todayStr && dateStr <= maxCreateStr) {
      navigate(newUrlForDate(dateStr));
    }
  };

  const calendarDays = [];
  for (let d = new Date(gridStart); d <= gridEnd; d.setDate(d.getDate() + 1)) {
    calendarDays.push(new Date(d));
  }

  const dayModalPlans = dayModalDate ? (plansByDate[dayModalDate] || []) : [];

  if (!hasAccess) {
    return (
      <div>
        <h2>
          <FaRoute className="me-2" />
          Call Plans
        </h2>
        <Alert variant="info" className="mt-3">
          {isSuperAdmin() ? 'Select a company to view its call plans.' : 'Call Plan is not available to your account.'}
        </Alert>
      </div>
    );
  }

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2>
          <FaRoute className="me-2" />
          Call Plans
        </h2>
        <Button variant="primary" onClick={() => navigate('/call-plans/new')}>
          <FaPlus className="me-2" />
          New Call Plan
        </Button>
      </div>

      <Card>
        <Card.Header className="d-flex flex-wrap gap-3 align-items-center">
          {isSuperAdmin() && (
            <Form.Select style={{ maxWidth: '240px' }} value={companyId} onChange={(e) => { setCompanyId(e.target.value); setUserId(''); setPage(1); }}>
              <option value="">Select a company...</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Form.Select>
          )}
          {!isSaleRep() && (
            <Form.Select style={{ maxWidth: '200px' }} value={userId} onChange={(e) => { setUserId(e.target.value); setPage(1); }}>
              <option value="">All Reps</option>
              {reps.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </Form.Select>
          )}
          {canApproveCallPlan() ? (
            <ButtonGroup>
              <Button variant={!pendingOnly ? 'primary' : 'outline-primary'} onClick={() => { setPendingOnly(false); setPage(1); }}>All plans</Button>
              <Button variant={pendingOnly ? 'primary' : 'outline-primary'} onClick={() => { setPendingOnly(true); setStatusFilter(''); setPage(1); }}>Pending approval</Button>
            </ButtonGroup>
          ) : (
            <Form.Select style={{ maxWidth: '200px' }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
              <option value="">All Status</option>
              {Object.values(CALL_PLAN_STATUS).map((s) => (
                <option key={s} value={s} className="text-capitalize">{s}</option>
              ))}
            </Form.Select>
          )}
          <div className="ms-auto">
            <ButtonGroup>
              <Button variant={viewMode === 'list' ? 'primary' : 'outline-primary'} onClick={() => setViewMode('list')}>List</Button>
              <Button variant={viewMode === 'calendar' ? 'primary' : 'outline-primary'} onClick={() => setViewMode('calendar')}>Calendar</Button>
            </ButtonGroup>
          </div>
        </Card.Header>
        <Card.Body>
          {!canQuery ? (
            <Alert variant="info" className="mb-0">Select a company to view its call plans.</Alert>
          ) : viewMode === 'list' ? (
            loading ? (
              <div className="text-center py-4">
                <Spinner animation="border" variant="primary" />
              </div>
            ) : callPlans.length === 0 ? (
              <Alert variant="info" className="mb-0">No call plans found.</Alert>
            ) : (
              <Table striped hover responsive>
                <thead>
                  <tr>
                    <th>Plan #</th>
                    <th>Rep</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Visits</th>
                    <th>Created By</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {callPlans.map((plan) => (
                    <tr key={plan.id}>
                      <td><code>{plan.planNumber}</code></td>
                      <td>{plan.rep?.name || '-'}</td>
                      <td>{plan.planDate}</td>
                      <td><StatusBadge status={plan.status} label={CALL_PLAN_STATUS_LABELS[plan.status]} /></td>
                      <td><Badge bg="secondary">{plan.visitCount}</Badge></td>
                      <td>{plan.createdBy?.name || '-'}</td>
                      <td>
                        <Button variant="outline-info" size="sm" onClick={() => navigate(viewUrl(plan.id))}>
                          <FaEye />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )
          ) : (
            <div>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <div className="d-flex align-items-center gap-2">
                  <Button variant="outline-secondary" size="sm" onClick={() => shiftMonth(-1)}><FaChevronLeft /></Button>
                  <h5 className="mb-0" style={{ minWidth: 160, textAlign: 'center' }}>
                    {new Date(calYear, calMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </h5>
                  <Button variant="outline-secondary" size="sm" onClick={() => shiftMonth(1)}><FaChevronRight /></Button>
                </div>
                <Button variant="outline-secondary" size="sm" onClick={goToday}>Today</Button>
              </div>

              {legendReps.length > 0 && (
                <div className="d-flex flex-wrap gap-3 mb-3">
                  {legendReps.map((r) => (
                    <span key={r.id} className="d-flex align-items-center gap-1 small text-muted">
                      <span style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: repColor(r.id), display: 'inline-block' }} />
                      {r.name}
                    </span>
                  ))}
                </div>
              )}

              {calendarLoading ? (
                <div className="text-center py-4">
                  <Spinner animation="border" variant="primary" />
                </div>
              ) : (
                <div style={{ border: '1px solid #dee2e6', borderRight: 'none', borderBottom: 'none' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
                    {WEEKDAY_LABELS.map((d) => (
                      <div key={d} className="text-center text-muted small fw-bold py-1" style={{ borderRight: '1px solid #dee2e6', borderBottom: '1px solid #dee2e6', backgroundColor: '#f8f9fa' }}>
                        {d}
                      </div>
                    ))}
                    {calendarDays.map((day) => {
                      const dateStr = toDateStr(day);
                      const dayPlans = plansByDate[dateStr] || [];
                      const isCurrentMonth = day.getMonth() === calMonth;
                      const isToday = dateStr === todayStr;
                      const canCreate = dateStr >= todayStr && dateStr <= maxCreateStr;
                      const visible = dayPlans.slice(0, 2);
                      const overflow = dayPlans.length - visible.length;

                      return (
                        <div
                          key={dateStr}
                          onClick={() => handleDayClick(dateStr, dayPlans)}
                          style={{
                            minHeight: 92,
                            borderRight: '1px solid #dee2e6',
                            borderBottom: '1px solid #dee2e6',
                            padding: 4,
                            opacity: isCurrentMonth ? 1 : 0.45,
                            boxShadow: isToday ? 'inset 0 0 0 2px #0d6efd' : 'none',
                            cursor: dayPlans.length > 0 || canCreate ? 'pointer' : 'default',
                            backgroundColor: '#fff',
                          }}
                        >
                          <div className="small text-muted">{day.getDate()}</div>
                          {visible.map((p) => (
                            <div
                              key={p.id}
                              onClick={(e) => { e.stopPropagation(); dayPlans.length === 1 ? navigate(viewUrl(p.id)) : setDayModalDate(dateStr); }}
                              style={{
                                borderLeft: `3px solid ${repColor(p.userId)}`,
                                backgroundColor: '#f8f9fa',
                                padding: '2px 4px',
                                marginTop: 2,
                                fontSize: 11,
                                borderRadius: 2,
                              }}
                            >
                              <div>{p.visitCount} customer{p.visitCount === 1 ? '' : 's'}</div>
                              <StatusBadge status={p.status} label={CALL_PLAN_STATUS_LABELS[p.status]} />
                            </div>
                          ))}
                          {overflow > 0 && (
                            <div
                              className="small text-primary"
                              style={{ cursor: 'pointer', marginTop: 2 }}
                              onClick={(e) => { e.stopPropagation(); setDayModalDate(dateStr); }}
                            >
                              +{overflow} more
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card.Body>
        {viewMode === 'list' && (
          <Card.Footer className="d-flex justify-content-between align-items-center">
            <span className="text-muted">Total: {pagination.total} plans</span>
            <Pagination currentPage={page} totalPages={pagination.totalPages} onPageChange={setPage} />
          </Card.Footer>
        )}
      </Card>

      <Modal show={!!dayModalDate} onHide={() => setDayModalDate(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Call plans &mdash; {dayModalDate}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {dayModalPlans.map((p) => (
            <div key={p.id} className="d-flex justify-content-between align-items-center py-2 border-bottom">
              <div className="d-flex align-items-center gap-2">
                <span style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: repColor(p.userId), display: 'inline-block' }} />
                <span>{p.rep?.name || '-'}</span>
              </div>
              <div className="d-flex align-items-center gap-2">
                <span className="text-muted small">{p.visitCount} customer{p.visitCount === 1 ? '' : 's'}</span>
                <StatusBadge status={p.status} label={CALL_PLAN_STATUS_LABELS[p.status]} />
                <Button size="sm" variant="outline-info" onClick={() => navigate(viewUrl(p.id))}><FaEye /></Button>
              </div>
            </div>
          ))}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setDayModalDate(null)}>Close</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default CallPlans;
