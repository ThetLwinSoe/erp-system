import { useState, useEffect, useCallback } from 'react';
import { Card, Table, Button, Spinner, Modal, Form, Badge } from 'react-bootstrap';
import { FaRoute, FaEdit, FaArrowLeft } from 'react-icons/fa';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { callPlansAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../utils/errorUtils';
import ErrorAlert from '../components/common/ErrorAlert';
import StatusBadge from '../components/common/StatusBadge';
import { CALL_PLAN_STATUS_LABELS } from '../utils/constants';

const maxDateStr = () => {
  const d = new Date();
  d.setDate(d.getDate() + 60);
  return d.toISOString().split('T')[0];
};

const CallPlanDetails = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const companyIdParam = searchParams.get('companyId');
  const { user, isSaleRep, canApproveCallPlan } = useAuth();

  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [copyDate, setCopyDate] = useState('');

  const params = companyIdParam ? { companyId: companyIdParam } : undefined;

  const fetchPlan = useCallback(() => {
    setLoading(true);
    callPlansAPI.getById(id, params)
      .then((res) => setPlan(res.data.data))
      .catch((err) => setError(extractApiError(err, 'Failed to load call plan').message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, companyIdParam]);

  useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  const changeStatus = async (status, reason) => {
    setActionLoading(true);
    setError(null);
    try {
      await callPlansAPI.updateStatus(id, status, reason, params);
      fetchPlan();
    } catch (err) {
      setError(extractApiError(err, 'Failed to update call plan').message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    await changeStatus('rejected', rejectReason);
    setShowRejectModal(false);
    setRejectReason('');
  };

  const handleCopy = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const response = await callPlansAPI.copy(id, { planDate: copyDate }, params);
      const newId = response.data.data.id;
      setShowCopyModal(false);
      navigate(companyIdParam ? `/call-plans/${newId}/edit?companyId=${companyIdParam}` : `/call-plans/${newId}/edit`);
    } catch (err) {
      setError(extractApiError(err, 'Failed to copy call plan').message);
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-4">
        <Spinner animation="border" variant="primary" />
      </div>
    );
  }

  if (!plan) {
    return <ErrorAlert error={error || 'Call plan not found'} />;
  }

  const isOwnPlan = plan.userId === user?.id || plan.createdById === user?.id;
  const canEdit = ['draft', 'rejected'].includes(plan.status) && (!isSaleRep() || isOwnPlan);
  const canSubmit = plan.status === 'draft' && (!isSaleRep() || isOwnPlan);
  const canApprove = plan.status === 'submitted' && canApproveCallPlan();
  const canBackToDraft = plan.status === 'rejected' && isOwnPlan;
  const canCancel = ['draft', 'submitted', 'rejected', 'approved'].includes(plan.status)
    && (canApproveCallPlan() || (isOwnPlan && plan.status !== 'approved'));

  const editUrl = companyIdParam ? `/call-plans/${id}/edit?companyId=${companyIdParam}` : `/call-plans/${id}/edit`;

  return (
    <div>
      <Button variant="link" className="mb-3 ps-0" onClick={() => navigate(companyIdParam ? `/call-plans?companyId=${companyIdParam}` : '/call-plans')}>
        <FaArrowLeft className="me-2" />
        Back to Call Plans
      </Button>

      <div className="d-flex justify-content-between align-items-start mb-4">
        <div>
          <h2>
            <FaRoute className="me-2" />
            {plan.planNumber}
          </h2>
          <div className="text-muted">
            Rep: {plan.rep?.name || '-'} &middot; Date: {plan.planDate} &middot; Created by: {plan.createdBy?.name || '-'}
            {plan.approvedBy && ['approved', 'rejected'].includes(plan.status) && (
              <> &middot; {plan.status === 'rejected' ? 'Rejected' : 'Approved'} by: {plan.approvedBy.name}</>
            )}
          </div>
          <StatusBadge status={plan.status} label={CALL_PLAN_STATUS_LABELS[plan.status]} />
          {plan.rejectionReason && (
            <div className="text-danger mt-2"><strong>Rejection reason:</strong> {plan.rejectionReason}</div>
          )}
        </div>
        <div className="d-flex gap-2">
          {canEdit && (
            <Button variant="outline-secondary" onClick={() => navigate(editUrl)}>
              <FaEdit className="me-2" />Edit
            </Button>
          )}
          {canBackToDraft && (
            <Button variant="outline-secondary" disabled={actionLoading} onClick={() => changeStatus('draft')}>Back to Draft</Button>
          )}
          {canSubmit && (
            <Button variant="primary" disabled={actionLoading} onClick={() => changeStatus('submitted')}>Submit</Button>
          )}
          {canApprove && (
            <>
              <Button variant="success" disabled={actionLoading} onClick={() => changeStatus('approved')}>Approve</Button>
              <Button variant="danger" disabled={actionLoading} onClick={() => setShowRejectModal(true)}>Reject</Button>
            </>
          )}
          <Button variant="outline-primary" disabled={actionLoading} onClick={() => { setCopyDate(''); setShowCopyModal(true); }}>Copy to new date</Button>
          {canCancel && (
            <Button variant="outline-danger" disabled={actionLoading} onClick={() => changeStatus('cancelled')}>Cancel</Button>
          )}
        </div>
      </div>

      <ErrorAlert error={error} dismissible onClose={() => setError(null)} />

      {plan.notes && (
        <Card className="mb-3">
          <Card.Body><strong>Notes:</strong> {plan.notes}</Card.Body>
        </Card>
      )}

      <Card>
        <Card.Header>
          Visits <Badge bg="secondary" className="ms-2">{plan.visits?.length || 0}</Badge>
        </Card.Header>
        <Card.Body className="p-0">
          <Table responsive className="mb-0">
            <thead>
              <tr>
                <th>Seq</th>
                <th>Customer</th>
                <th>Phone</th>
                <th>Address</th>
                <th>Planned time</th>
                <th>Objective</th>
              </tr>
            </thead>
            <tbody>
              {(plan.visits || []).map((v) => (
                <tr key={v.id}>
                  <td>{v.sequence}</td>
                  <td>{v.customer?.customerCode ? `${v.customer.customerCode} - ${v.customer.name}` : v.customer?.name}</td>
                  <td>{v.customer?.phone || '-'}</td>
                  <td>{[v.customer?.address, v.customer?.city].filter(Boolean).join(', ') || '-'}</td>
                  <td>{v.plannedTime || '-'}</td>
                  <td className="text-capitalize">{(v.objective || '-').replace('_', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      <Modal show={showRejectModal} onHide={() => setShowRejectModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Reject this plan?</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group>
            <Form.Label>Reason *</Form.Label>
            <Form.Control as="textarea" rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowRejectModal(false)}>Cancel</Button>
          <Button variant="danger" disabled={!rejectReason.trim() || actionLoading} onClick={handleReject}>Reject</Button>
        </Modal.Footer>
      </Modal>

      <Modal show={showCopyModal} onHide={() => setShowCopyModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Copy to a new date</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group>
            <Form.Label>New plan date *</Form.Label>
            <Form.Control type="date" max={maxDateStr()} value={copyDate} onChange={(e) => setCopyDate(e.target.value)} />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowCopyModal(false)}>Cancel</Button>
          <Button variant="primary" disabled={!copyDate || actionLoading} onClick={handleCopy}>Copy</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default CallPlanDetails;
