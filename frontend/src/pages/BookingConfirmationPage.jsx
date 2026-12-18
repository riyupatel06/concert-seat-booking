import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import CountdownTimer from '../components/CountdownTimer';

export default function BookingConfirmationPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchBooking = useCallback(async () => {
    try {
      const { data } = await api.get(`/bookings/${id}`);
      setBooking(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load booking');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchBooking();
  }, [fetchBooking]);

  if (loading) return <div className="loading">Loading booking details...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!booking) return null;

  const badgeClass = `badge badge-${booking.status.toLowerCase()}`;

  return (
    <div className="card" style={{ maxWidth: 600, margin: '0 auto' }}>
      <h1 style={{ marginBottom: 8 }}>Booking Confirmation</h1>
      <p style={{ color: 'var(--muted)', marginBottom: 18 }}>
        Review your reservation details below.
      </p>

      {booking.status === 'PENDING' && (
        <CountdownTimer expiresAt={booking.holdExpiresAt} onExpire={fetchBooking} />
      )}

      <div className="summary-row">
        <span>Booking ID</span>
        <code>{booking._id}</code>
      </div>
      <div className="summary-row">
        <span>Concert</span>
        <strong>{booking.concertId?.title}</strong>
      </div>
      <div className="summary-row">
        <span>Venue</span>
        <span>{booking.concertId?.venue}</span>
      </div>
      <div className="summary-row">
        <span>Selected Seats</span>
        <strong>{booking.seats.join(', ')}</strong>
      </div>
      <div className="summary-row">
        <span>Total Amount</span>
        <strong style={{ color: 'var(--primary)' }}>₹{booking.totalAmount}</strong>
      </div>
      <div className="summary-row" style={{ borderBottom: 'none' }}>
        <span>Booking Status</span>
        <span className={badgeClass}>{booking.status}</span>
      </div>

      <div style={{ display: 'flex', gap: 12, marginTop: 22, flexWrap: 'wrap' }}>
        {booking.status === 'PENDING' && (
          <button
            onClick={() => navigate(`/payment/${booking._id}`)}
            className="btn btn-primary"
          >
            Proceed to Payment
          </button>
        )}
        <Link to="/my-bookings" className="btn btn-outline">
          Go to My Bookings
        </Link>
      </div>
    </div>
  );
}
