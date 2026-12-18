import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../services/api';
import CountdownTimer from '../components/CountdownTimer';

export default function PaymentPage() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [resultMsg, setResultMsg] = useState('');

  const fetchBooking = useCallback(async () => {
    try {
      const { data } = await api.get(`/bookings/${bookingId}`);
      setBooking(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load booking for payment');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    fetchBooking();
  }, [fetchBooking]);

  const handlePaymentAction = async (action) => {
    setProcessing(true);
    setError('');
    setResultMsg('');
    try {
      const { data } = await api.post('/payments/process', {
        bookingId,
        action,
      });
      setBooking(data.booking);
      setResultMsg(data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Payment request failed');
      await fetchBooking();
    } finally {
      setProcessing(false);
    }
  };

  if (loading) return <div className="loading">Loading payment gateway...</div>;
  if (!booking) return <div className="alert alert-error">{error || 'Booking not found'}</div>;

  return (
    <div className="card" style={{ maxWidth: 520, margin: '0 auto' }}>
      <h1 style={{ marginBottom: 6 }}>Simulated Payment</h1>
      <p style={{ color: 'var(--muted)', marginBottom: 18 }}>
        Complete your payment before the 5-minute hold expires.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {resultMsg && (
        <div
          className={`alert ${
            booking.status === 'CONFIRMED' ? 'alert-success' : 'alert-warning'
          }`}
        >
          {resultMsg}
        </div>
      )}

      {booking.status === 'PENDING' && (
        <CountdownTimer expiresAt={booking.holdExpiresAt} onExpire={fetchBooking} />
      )}

      <div className="summary-row">
        <span>Concert</span>
        <strong>{booking.concertId?.title}</strong>
      </div>
      <div className="summary-row">
        <span>Seats</span>
        <strong>{booking.seats.join(', ')}</strong>
      </div>
      <div className="summary-row">
        <span>Booking Status</span>
        <span className={`badge badge-${booking.status.toLowerCase()}`}>{booking.status}</span>
      </div>
      <div className="summary-row" style={{ borderBottom: 'none', fontSize: '1.2rem' }}>
        <strong>Total Payable</strong>
        <strong style={{ color: 'var(--primary)' }}>₹{booking.totalAmount}</strong>
      </div>

      {booking.status === 'PENDING' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 20 }}>
          <button
            onClick={() => handlePaymentAction('PAY')}
            disabled={processing}
            className="btn btn-success"
          >
            {processing ? 'Processing...' : `Pay Now (₹${booking.totalAmount})`}
          </button>
          <button
            onClick={() => handlePaymentAction('CANCEL')}
            disabled={processing}
            className="btn btn-danger"
          >
            Cancel Payment
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
          <Link to="/my-bookings" className="btn btn-primary">
            View My Bookings
          </Link>
          <Link to="/" className="btn btn-outline">
            Back to Concerts
          </Link>
        </div>
      )}
    </div>
  );
}
