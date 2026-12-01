import { useState, useEffect, useMemo } from 'react';
import { Card, Table, Button, Form, Spinner, Row, Col } from 'react-bootstrap';
import { FaRoute, FaTrash, FaArrowUp, FaArrowDown } from 'react-icons/fa';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { callPlansAPI, companiesAPI, customersAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { fetchAllPages } from '../utils/fetchAll';
import { extractApiError } from '../utils/errorUtils';
import ErrorAlert from '../components/common/ErrorAlert';
import SearchableSelect from '../components/common/SearchableSelect';
import { VISIT_OBJECTIVES } from '../utils/constants';

const todayStr = () => new Date().toISOString().split('T')[0];
const maxDateStr = () => {
  const d = new Date();
  d.setDate(d.getDate() + 60);
  return d.toISOString().split('T')[0];
};

const CreateCallPlan = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEditMode = !!id;
  const { isSuperAdmin, isSaleRep, canAccessCallPlan } = useAuth();
  const hasAccess = canAccessCallPlan();

  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  const [companies, setCompanies] = useState([]);
  const [reps, setReps] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [companyId, setCompanyId] = useState(searchParams.get('companyId') || '');
  const [addCustomerValue, setAddCustomerValue] = useState('');

  // Set when arriving from a calendar day click (CallPlans.jsx) - ignored once editing an
  // existing plan, which prefills its own date from the loaded plan instead.
  const prefillDate = searchParams.get('date') || '';
  const [formData, setFormData] = useState({ userId: '', planDate: isEditMode ? '' : prefillDate, notes: '', visits: [] });
  const [planStatus, setPlanStatus] = useState(null);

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
      setCustomers([]);
      return;
    }
    const params = isSuperAdmin() && companyId ? { companyId } : {};
    callPlansAPI.getEligibleReps(params).then((res) => setReps(res.data.data || [])).catch(() => setReps([]));
    fetchAllPages(customersAPI.getAll, { ...params, type: 'customer', status: 'active' })
      .then(setCustomers)
      .catch(() => setCustomers([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, hasAccess]);

  useEffect(() => {
    if (!isEditMode) return;
    const params = isSuperAdmin() && companyId ? { companyId } : {};
    callPlansAPI.getById(id, params)
      .then((res) => {
        const plan = res.data.data;
        setCompanyId(String(plan.companyId));
        setPlanStatus(plan.status);
        setFormData({
          userId: String(plan.userId),
          planDate: plan.planDate,
          notes: plan.notes || '',
          visits: (plan.visits || [])
            .slice()
            .sort((a, b) => a.sequence - b.sequence)
            .map((v) => ({ customerId: String(v.customerId), customerLabel: v.customer?.name || `Customer #${v.customerId}`, plannedTime: v.plannedTime || '', objective: v.objective || '' })),
        });
      })
      .catch((err) => setError(extractApiError(err, 'Failed to load call plan').message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEditMode]);

  const customerOptions = useMemo(() => customers
    .filter((c) => !formData.visits.some((v) => String(v.customerId) === String(c.id)))
    .map((c) => ({
      value: String(c.id),
      label: c.customerCode ? `${c.customerCode} - ${c.name}` : c.name,
      searchText: `${c.customerCode || ''} ${c.name}`,
    })), [customers, formData.visits]);

  const canAddVisit = hasAccess && (!isSuperAdmin() || !!companyId);

  const handleAddVisit = () => {
    if (!addCustomerValue) return;
    const customer = customers.find((c) => String(c.id) === addCustomerValue);
    if (!customer) return;
    setFormData((prev) => ({
      ...prev,
      visits: [...prev.visits, { customerId: addCustomerValue, customerLabel: customer.name, plannedTime: '', objective: '' }],
    }));
    setAddCustomerValue('');
  };

  const handleRemoveVisit = (index) => {
    setFormData((prev) => ({ ...prev, visits: prev.visits.filter((_, i) => i !== index) }));
  };

  const handleMoveVisit = (index, direction) => {
    setFormData((prev) => {
      const visits = [...prev.visits];
      const target = index + direction;
      if (target < 0 || target >= visits.length) return prev;
      [visits[index], visits[target]] = [visits[target], visits[index]];
      return { ...prev, visits };
    });
  };

  const handleVisitFieldChange = (index, field, value) => {
    setFormData((prev) => {
      const visits = [...prev.visits];
      visits[index] = { ...visits[index], [field]: value };
      return { ...prev, visits };
    });
  };

  const buildPayload = () => {
    const payload = {
      planDate: formData.planDate,
      notes: formData.notes || undefined,
      visits: formData.visits.map((v) => ({
        customerId: parseInt(v.customerId),
        plannedTime: v.plannedTime || undefined,
        objective: v.objective || undefined,
      })),
    };
    if (!isSaleRep() && formData.userId) payload.userId = parseInt(formData.userId);
    if (isSuperAdmin() && companyId) payload.companyId = parseInt(companyId);
    return payload;
  };

  const handleSave = async (submit) => {
    setAttemptedSubmit(true);
    setError(null);

    if (isSuperAdmin() && !companyId) {
      setError('Select a company');
      return;
    }
    if (!formData.planDate) {
      setError('Select a plan date');
      return;
    }
    if (formData.visits.length === 0) {
      setError('Add at least one customer to the plan');
      return;
    }

    setSaving(true);
    try {
      const payload = buildPayload();
      const params = isSuperAdmin() && companyId ? { companyId } : undefined;
      let planId = id;
      if (isEditMode) {
        await callPlansAPI.update(id, payload, params);
      } else {
        const response = await callPlansAPI.create({ ...payload, submit }, params);
        planId = response.data.data.id;
      }
      if (isEditMode && submit) {
        // A rejected plan can't go straight to submitted - it has to pass through draft first
        // (clearing the rejection reason), matching CALL_PLAN_TRANSITIONS on the backend.
        if (planStatus === 'rejected') {
          await callPlansAPI.updateStatus(id, 'draft', undefined, params);
          setPlanStatus('draft');
        }
        try {
          await callPlansAPI.updateStatus(id, 'submitted', undefined, params);
        } catch (submitErr) {
          // The edit above (and, for a rejected plan, the draft transition) already
          // succeeded - only resubmission failed, leaving a valid draft rather than a
          // corrupt state. Say so specifically instead of falling through to the generic
          // save-failed message below, since "resubmit when ready" just means clicking
          // Submit again on this same page.
          const { message } = extractApiError(submitErr, 'Resubmitting failed.');
          setError(`Saved as draft, but ${message} Your edits were kept - click Submit when ready to resubmit.`);
          return;
        }
      }
      navigate(isSuperAdmin() && companyId ? `/call-plans/${planId}?companyId=${companyId}` : `/call-plans/${planId}`);
    } catch (err) {
      setError(extractApiError(err, 'Failed to save call plan').message);
    } finally {
      setSaving(false);
    }
  };

  if (!hasAccess) {
    return (
      <div>
        <h2><FaRoute className="me-2" />Call Plan</h2>
        <ErrorAlert error="Call Plan is not available to your account." />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="text-center py-4">
        <Spinner animation="border" variant="primary" />
      </div>
    );
  }

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2>
          <FaRoute className="me-2" />
          {isEditMode ? 'Edit Call Plan' : 'New Call Plan'}
        </h2>
        <div>
          <Button variant="secondary" className="me-2" onClick={() => navigate(-1)}>Cancel</Button>
          <Button variant="outline-primary" className="me-2" disabled={saving} onClick={() => handleSave(false)}>
            {saving ? 'Saving...' : 'Save Draft'}
          </Button>
          <Button variant="primary" disabled={saving} onClick={() => handleSave(true)}>
            {saving ? 'Saving...' : 'Save & Submit'}
          </Button>
        </div>
      </div>

      <ErrorAlert error={error} dismissible onClose={() => setError(null)} />

      <Card className="mb-4">
        <Card.Body>
          <Row className="g-3">
            {isSuperAdmin() && (
              <Col md={3}>
                <Form.Group>
                  <Form.Label>Company *</Form.Label>
                  <Form.Select
                    value={companyId}
                    disabled={isEditMode}
                    onChange={(e) => { setCompanyId(e.target.value); setFormData((p) => ({ ...p, userId: '', visits: [] })); }}
                    isInvalid={attemptedSubmit && !companyId}
                  >
                    <option value="">Select a company...</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
            )}
            {!isSaleRep() && (
              <Col md={3}>
                <Form.Group>
                  <Form.Label>Rep</Form.Label>
                  <Form.Select value={formData.userId} onChange={(e) => setFormData({ ...formData, userId: e.target.value })}>
                    <option value="">Myself</option>
                    {reps.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
            )}
            <Col md={3}>
              <Form.Group>
                <Form.Label>Date *</Form.Label>
                <Form.Control
                  type="date"
                  min={todayStr()}
                  max={maxDateStr()}
                  value={formData.planDate}
                  onChange={(e) => setFormData({ ...formData, planDate: e.target.value })}
                  isInvalid={attemptedSubmit && !formData.planDate}
                />
              </Form.Group>
            </Col>
            <Col md={3}>
              <Form.Group>
                <Form.Label>Notes</Form.Label>
                <Form.Control value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} />
              </Form.Group>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      <Card>
        <Card.Header>
          <Row className="g-2 align-items-center">
            <Col md={6}>
              <SearchableSelect
                options={customerOptions}
                value={addCustomerValue}
                onChange={setAddCustomerValue}
                placeholder="Search customers to add..."
                disabled={!canAddVisit}
              />
            </Col>
            <Col md="auto">
              <Button variant="outline-primary" disabled={!addCustomerValue} onClick={handleAddVisit}>Add</Button>
            </Col>
          </Row>
        </Card.Header>
        <Card.Body className="p-0">
          {formData.visits.length === 0 ? (
            <div className="text-muted p-3">No customers added yet.</div>
          ) : (
            <Table responsive className="mb-0">
              <thead>
                <tr>
                  <th style={{ width: '60px' }}>#</th>
                  <th>Customer</th>
                  <th style={{ width: '160px' }}>Planned time</th>
                  <th style={{ width: '200px' }}>Objective</th>
                  <th style={{ width: '120px' }}></th>
                </tr>
              </thead>
              <tbody>
                {formData.visits.map((v, index) => (
                  <tr key={`${v.customerId}-${index}`}>
                    <td>
                      {index + 1}
                      <Button variant="link" size="sm" className="p-0 ms-2" disabled={index === 0} onClick={() => handleMoveVisit(index, -1)}><FaArrowUp /></Button>
                      <Button variant="link" size="sm" className="p-0 ms-1" disabled={index === formData.visits.length - 1} onClick={() => handleMoveVisit(index, 1)}><FaArrowDown /></Button>
                    </td>
                    <td>{v.customerLabel}</td>
                    <td>
                      <Form.Control type="time" value={v.plannedTime} onChange={(e) => handleVisitFieldChange(index, 'plannedTime', e.target.value)} />
                    </td>
                    <td>
                      <Form.Select value={v.objective} onChange={(e) => handleVisitFieldChange(index, 'objective', e.target.value)}>
                        <option value="">-</option>
                        {VISIT_OBJECTIVES.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </Form.Select>
                    </td>
                    <td>
                      <Button variant="outline-danger" size="sm" onClick={() => handleRemoveVisit(index)}><FaTrash /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card.Body>
      </Card>
    </div>
  );
};

export default CreateCallPlan;
