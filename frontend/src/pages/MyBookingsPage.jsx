import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchBookings = async () => {
      try {
        const { data } = await api.get('/bookings/my-bookings');
        setBookings(data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load bookings');
      } finally {
        setLoading(false);
      }
    };
    fetchBookings();
  }, []);

  if (loading) return <div className="loading">Loading your bookings...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>My Bookings</h1>
        <p>Track your concert ticket reservations and payment statuses.</p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {bookings.length === 0 ? (
        <div className="card">
          <p style={{ marginBottom: 14 }}>You have no bookings yet.</p>
          <Link to="/" className="btn btn-primary">
            Browse Concerts
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {bookings.map((booking) => (
            <div
              key={booking._id}
              className="card"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16,
              }}
            >
              <div>
                <h2 style={{ fontSize: '1.15rem', marginBottom: 6 }}>
                  {booking.concertId?.title || 'Concert'}
                </h2>
                <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
                  📍 {booking.concertId?.venue} • Seats: <strong>{booking.seats.join(', ')}</strong>
                </p>
                <p style={{ fontSize: '0.9rem', marginTop: 4 }}>
                  Booking ID: <code>{booking._id}</code>
                </p>
              </div>

              <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
                <span className="price-tag">₹{booking.totalAmount}</span>
                <span className={`badge badge-${booking.status.toLowerCase()}`}>
                  {booking.status}
                </span>
                {booking.status === 'PENDING' && (
                  <Link to={`/payment/${booking._id}`} className="btn btn-primary btn-sm">
                    Complete Payment
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
